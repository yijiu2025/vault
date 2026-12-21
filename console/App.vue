<script setup lang="ts">
/**
 * 藏宝阁控制台 · 内容审核页
 *
 * 业务内容只有审核工作台：状态筛选 / 审核列表 / 完整内容预览 / 通过公开 / 驳回 / 重新待审。
 * 页面骨架（顶栏、返回、应用名、二级导航、主题切换）全部由平台 AppConsole 提供，
 * 这里**不自绘侧栏、品牌、用户菜单**（见 docs/standards/app-console-integration.md §9.10.1）。
 *
 * iframe 里是独立文档，CSS 变量不会从父页继承：挂载时从同源父页读取 `--mauth-*` 令牌
 * 同步到本页，主题切换时重新同步。审核工作台是固定视口高度 + 列表/详情各自内部滚动，
 * 不调用 `console:height` 上报内容高度（否则长详情会把 iframe 撑到 4000px 上限并让
 * 外层后台整页滚动）；不报高度时平台按视口兜底高度展示，正是这里要的整屏工作台。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  approveVaultReview,
  exportVaultReview,
  fetchVaultPermissions,
  getVaultReviewDetail,
  listVaultReview,
  rejectVaultReview,
  reopenVaultReview,
  type VaultPermissionSnapshot,
  type VaultReviewDetail,
  type VaultReviewRow
} from './api';
import ReviewValue from './ReviewValue.vue';

type StatusKey = 'pending' | 'rejected' | 'approved' | 'all';

const STATUS_TABS: Array<{ key: StatusKey; label: string; countKey: keyof Counts }> = [
  { key: 'pending', label: '待审核', countKey: 'pending' },
  { key: 'rejected', label: '已驳回', countKey: 'rejected' },
  { key: 'approved', label: '已通过', countKey: 'approved' },
  { key: 'all', label: '全部', countKey: 'all' }
];

interface Counts {
  pending: number;
  rejected: number;
  approved: number;
  all: number;
}

const perms = ref<VaultPermissionSnapshot | null>(null);
const permLoading = ref(true);
const permError = ref('');

/** 当前账号是否有审核权限（服务端权限码 vault:item:review） */
const canReview = computed(() => {
  const list = perms.value?.permissions || [];
  return list.includes('vault:item:review') || list.includes('vault:*') || list.includes('*');
});

const status = ref<StatusKey>('pending');
const rows = ref<VaultReviewRow[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const counts = ref<Counts>({ pending: 0, rejected: 0, approved: 0, all: 0 });
const loading = ref(false);
const listError = ref('');

const selectedId = ref('');
const detail = ref<VaultReviewDetail | null>(null);
const detailLoading = ref(false);
const detailError = ref('');

const rejectNote = ref('');
const actionBusy = ref('');
const pendingAction = ref<'approve' | 'reopen' | ''>('');
const exporting = ref('');
const feedback = ref<{ tone: 'ok' | 'danger'; text: string } | null>(null);
let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

/** 审核字段中文标签（积木 other 的 key 映射） */
const FIELD_LABELS: Record<string, string> = {
  title: '标题',
  subtitle: '副标题',
  intro: '引言',
  note: '备注',
  description: '说明',
  summary: '摘要 / 总评',
  verdict: '结论',
  stages: '阶段',
  roles: '角色',
  shots: '镜头',
  principles: '原则',
  items: '条目',
  steps: '步骤',
  columns: '对比列',
  rows: '数据行',
  links: '链接',
  entries: '记录',
  documents: '文档',
  toc: '显示目录',
  files: '文件',
  groups: '分组',
  no: '编号',
  name: '名称',
  tool: '工具 / 角色',
  output: '阶段产出',
  hint: '要点',
  role: '职位',
  agent: '模型 / 工具',
  responsibility: '负责什么',
  strength: '强项',
  tip: '建议',
  time: '时间',
  scene: '场景',
  visual: '画面',
  narration: '旁白',
  onscreen: '字幕 / 花字',
  dimension: '维度',
  score: '得分',
  fullScore: '满分',
  weight: '权重',
  comment: '评语',
  rule: '规则',
  why: '为什么',
  example: '正例',
  antiPattern: '反例',
  question: '问题',
  answer: '回答',
  url: '地址',
  tag: '标签',
  prompt: '提示词',
  content: '内容',
  code: '代码',
  language: '语言',
  before: '修改前',
  after: '修改后',
  label: '维度',
  cell1: '第 1 列',
  cell2: '第 2 列',
  cell3: '第 3 列',
  duration: '时长',
  ratio: '画幅',
  tech: '技术栈',
  useCase: '适用场景',
  version: '版本',
  date: '日期',
  type: '类型',
  changes: '变更'
};

const STATUS_LABEL: Record<string, string> = { pending: '待审核', approved: '已通过', rejected: '已驳回' };
const VISIBILITY_LABEL: Record<string, string> = { public: '公开', vip_only: 'VIP 可见', admin_only: '仅管理员' };

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

function formatSize(bytes: number): string {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function statusLabel(value: string): string {
  return STATUS_LABEL[value] || value || '—';
}

function visibilityLabel(value: string): string {
  return VISIBILITY_LABEL[value] || value || '—';
}

function fileInlineUrl(url: string): string {
  if (!url) return '';
  if (url.includes('inline=1')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}inline=1`;
}

function isImage(mime: string): boolean {
  return String(mime || '').startsWith('image/');
}
function isVideo(mime: string): boolean {
  return String(mime || '').startsWith('video/');
}
function isHtml(mime: string): boolean {
  return String(mime || '') === 'text/html';
}

function showFeedback(tone: 'ok' | 'danger', text: string): void {
  feedback.value = { tone, text };
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    feedback.value = null;
  }, tone === 'danger' ? 4200 : 2600);
}

async function loadDetail(publicId: string): Promise<void> {
  if (!publicId) {
    detail.value = null;
    return;
  }
  detailLoading.value = true;
  detailError.value = '';
  try {
    detail.value = await getVaultReviewDetail(publicId);
    rejectNote.value = detail.value.review.note || '';
    pendingAction.value = '';
  } catch (err) {
    detail.value = null;
    detailError.value = err instanceof Error ? err.message : '读取审核详情失败';
  } finally {
    detailLoading.value = false;
  }
}

async function loadList(keepSelection = true): Promise<void> {
  if (!canReview.value) return;
  loading.value = true;
  listError.value = '';
  try {
    const result = await listVaultReview({ status: status.value, page: page.value, pageSize });
    rows.value = result.rows;
    total.value = result.total;
    counts.value = result.counts;
    const exists = keepSelection && rows.value.some(row => row.publicId === selectedId.value);
    if (!exists) selectedId.value = rows.value[0]?.publicId || '';
    if (selectedId.value) await loadDetail(selectedId.value);
    else detail.value = null;
  } catch (err) {
    listError.value = err instanceof Error ? err.message : '读取审核列表失败';
    rows.value = [];
    detail.value = null;
  } finally {
    loading.value = false;
  }
}

function switchStatus(next: StatusKey): void {
  if (status.value === next) return;
  status.value = next;
  page.value = 1;
  selectedId.value = '';
  detail.value = null;
  void loadList(false);
}

function selectRow(row: VaultReviewRow): void {
  if (selectedId.value === row.publicId) return;
  selectedId.value = row.publicId;
  rejectNote.value = '';
  pendingAction.value = '';
  void loadDetail(row.publicId);
}

function changePage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return;
  page.value = next;
  void loadList(false);
}

async function runApprove(): Promise<void> {
  const d = detail.value;
  if (!d || actionBusy.value) return;
  actionBusy.value = 'approve';
  pendingAction.value = '';
  try {
    await approveVaultReview(d.item.publicId, rejectNote.value.trim());
    showFeedback('ok', '已通过并公开');
    await loadList(false);
  } catch (err) {
    showFeedback('danger', err instanceof Error ? err.message : '审核通过失败');
  } finally {
    actionBusy.value = '';
  }
}

async function doReject(): Promise<void> {
  const d = detail.value;
  if (!d || actionBusy.value) return;
  const note = rejectNote.value.trim();
  if (!note) {
    showFeedback('danger', '驳回时必须填写审核意见');
    return;
  }
  actionBusy.value = 'reject';
  pendingAction.value = '';
  try {
    await rejectVaultReview(d.item.publicId, note);
    showFeedback('ok', '已驳回');
    await loadList(false);
  } catch (err) {
    showFeedback('danger', err instanceof Error ? err.message : '驳回失败');
  } finally {
    actionBusy.value = '';
  }
}

async function runReopen(): Promise<void> {
  const d = detail.value;
  if (!d || actionBusy.value) return;
  actionBusy.value = 'reopen';
  pendingAction.value = '';
  try {
    await reopenVaultReview(d.item.publicId);
    showFeedback('ok', '已置为待审核');
    await loadList(false);
  } catch (err) {
    showFeedback('danger', err instanceof Error ? err.message : '操作失败');
  } finally {
    actionBusy.value = '';
  }
}

async function copyMarkdown(): Promise<void> {
  const d = detail.value;
  if (!d || exporting.value) return;
  exporting.value = 'md';
  try {
    const result = await exportVaultReview(d.item.publicId, 'md', true);
    try {
      await navigator.clipboard.writeText(result.content);
    } catch {
      const area = document.createElement('textarea');
      area.value = result.content;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    showFeedback('ok', '已复制 Markdown');
  } catch (err) {
    showFeedback('danger', err instanceof Error ? err.message : '导出失败');
  } finally {
    exporting.value = '';
  }
}

function openInVault(): void {
  const id = detail.value?.item.publicId;
  if (!id) return;
  window.open(`/vault/item/${encodeURIComponent(id)}`, '_blank', 'noopener,noreferrer');
}

/* ── 平台协议：主题令牌同步 + 高度上报 ───────────────────────────────── */

const THEME_VARS = [
  '--mauth-bg',
  '--mauth-canvas',
  '--mauth-surface',
  '--mauth-surface-2',
  '--mauth-surface-3',
  '--mauth-surface-muted',
  '--mauth-text',
  '--mauth-text-soft',
  '--mauth-text-mid',
  '--mauth-text-faint',
  '--mauth-border',
  '--mauth-border-strong',
  '--mauth-primary',
  '--mauth-primary-soft',
  '--mauth-primary-fg',
  '--mauth-success',
  '--mauth-danger',
  '--mauth-radius-sm',
  '--mauth-radius-md',
  '--mauth-radius',
  '--mauth-radius-xl',
  '--mauth-shadow-color',
  '--mauth-input-bg',
  '--mauth-table-head-bg',
  '--mauth-table-row-hover'
];

function syncThemeFromParent(): void {
  try {
    if (window.parent === window) return;
    const doc = window.parent.document;
    const win = window.parent;
    const sources = [doc.documentElement, doc.body].filter(Boolean);
    for (const name of THEME_VARS) {
      let value = '';
      for (const el of sources) {
        value = win.getComputedStyle(el).getPropertyValue(name).trim();
        if (value) break;
      }
      if (value) document.documentElement.style.setProperty(name, value);
    }
  } catch {
    // 非同源父页时使用本地兜底令牌
  }
}

let themeObserver: MutationObserver | null = null;

function watchParentTheme(): void {
  try {
    if (window.parent === window) return;
    const target = window.parent.document.documentElement;
    themeObserver = new MutationObserver(() => syncThemeFromParent());
    themeObserver.observe(target, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
    if (window.parent.document.body) {
      themeObserver.observe(window.parent.document.body, {
        attributes: true,
        attributeFilter: ['style', 'class', 'data-theme']
      });
    }
  } catch {
    // 忽略
  }
}

async function boot(): Promise<void> {
  permLoading.value = true;
  permError.value = '';
  try {
    perms.value = await fetchVaultPermissions();
  } catch (err) {
    permError.value = err instanceof Error ? err.message : '读取账号权限失败';
  } finally {
    permLoading.value = false;
  }
  if (canReview.value) await loadList(false);
}

onMounted(() => {
  syncThemeFromParent();
  watchParentTheme();
  void boot();
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  if (feedbackTimer) clearTimeout(feedbackTimer);
});
</script>

<template>
  <div class="vc">
    <!-- 权限检查中 -->
    <div v-if="permLoading" class="vc__state">正在检查账号权限…</div>

    <!-- 权限加载失败 -->
    <div v-else-if="permError" class="vc__state vc__state--error">
      <strong>无法读取账号权限</strong>
      <p>{{ permError }}</p>
      <button class="vc-btn" type="button" @click="boot">重试</button>
    </div>

    <!-- 无审核权限 -->
    <div v-else-if="!canReview" class="vc__state vc__state--error">
      <strong>没有藏宝阁内容审核权限</strong>
      <p>需要藏宝阁管理员角色或 <code>vault:item:review</code> 权限码，请联系管理员授权后重新进入控制台。</p>
    </div>

    <!-- 审核工作台（仅业务内容，不重绘平台壳/侧栏/顶栏） -->
    <template v-else>
      <div class="vc__bar">
        <nav class="vc__tabs" role="tablist" aria-label="审核状态">
          <button
            v-for="tab in STATUS_TABS"
            :key="tab.key"
            type="button"
            role="tab"
            class="vc__tab"
            :class="{ 'is-on': status === tab.key }"
            :aria-selected="status === tab.key"
            @click="switchStatus(tab.key)"
          >
            <span>{{ tab.label }}</span>
            <em>{{ counts[tab.countKey] }}</em>
          </button>
        </nav>
        <button class="vc-btn" type="button" :disabled="loading" @click="loadList(true)">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>

      <p v-if="feedback" class="vc__alert" :class="`is-${feedback.tone}`" role="status">{{ feedback.text }}</p>
      <p v-if="listError" class="vc__alert is-danger" role="alert">{{ listError }}</p>

      <div class="vc__split">
        <!-- 左侧列表 -->
        <aside class="vc-panel vc__list">
          <div v-if="loading && !rows.length" class="vc__state vc__state--small">正在加载…</div>
          <div v-else-if="!rows.length" class="vc__state vc__state--small">
            <span>{{ status === 'pending' ? '没有待审核的条目' : '这个筛选下没有条目' }}</span>
          </div>
          <ul v-else class="vc__rows">
            <li v-for="row in rows" :key="row.publicId">
              <button
                type="button"
                class="vc__row"
                :class="{ 'is-on': row.publicId === selectedId }"
                @click="selectRow(row)"
              >
                <div class="vc__rowtop">
                  <strong class="vc__rowtitle">{{ row.title }}</strong>
                  <span class="vc-badge" :class="`is-${row.reviewStatus}`">{{ statusLabel(row.reviewStatus) }}</span>
                </div>
                <p v-if="row.summary" class="vc__rowsummary">{{ row.summary }}</p>
                <div class="vc__rowmeta">
                  <span>{{ row.templateName || row.templateCode || '未知模板' }}</span>
                  <span>{{ visibilityLabel(row.visibility) }}</span>
                  <span>{{ row.fileCount }} 个文件</span>
                  <span>{{ formatDate(row.updatedAt) }}</span>
                </div>
              </button>
            </li>
          </ul>
          <footer v-if="total > pageSize" class="vc__pager">
            <button class="vc-btn" type="button" :disabled="page <= 1" @click="changePage(page - 1)">上一页</button>
            <span>{{ page }} / {{ totalPages }}</span>
            <button class="vc-btn" type="button" :disabled="page >= totalPages" @click="changePage(page + 1)">
              下一页
            </button>
          </footer>
        </aside>

        <!-- 右侧详情 -->
        <section class="vc-panel vc__detail">
          <div v-if="detailLoading && !detail" class="vc__state vc__state--small">正在读取内容…</div>
          <p v-else-if="detailError" class="vc__alert is-danger vc__alert--inline" role="alert">{{ detailError }}</p>
          <div v-else-if="!detail" class="vc__state vc__state--small">从左侧选择一条内容开始审核</div>
          <template v-else>
            <header class="vc__detailhead">
              <div class="vc__detailtitle">
                <h3>{{ detail.item.title }}</h3>
                <p v-if="detail.item.summary">{{ detail.item.summary }}</p>
                <div class="vc__tags">
                  <span v-for="tag in detail.item.tags" :key="tag" class="vc-tag">{{ tag }}</span>
                </div>
              </div>
              <div class="vc__detailactions">
                <button class="vc-btn" type="button" :disabled="Boolean(exporting)" @click="copyMarkdown">
                  {{ exporting ? '导出中…' : '复制 Markdown' }}
                </button>
                <button class="vc-btn" type="button" @click="openInVault">在藏宝阁打开</button>
              </div>
            </header>

            <div class="vc__facts">
              <span><b>模板</b>{{ detail.template?.name || detail.item.templateCode || '—' }}</span>
              <span><b>集合</b>{{ detail.collection?.name || '未归类' }}</span>
              <span><b>可见性</b>{{ visibilityLabel(detail.item.visibility) }}</span>
              <span><b>审核状态</b>{{ statusLabel(detail.review.status) }}</span>
              <span><b>创建者</b>{{ detail.creator?.username || '—' }}</span>
              <span><b>更新时间</b>{{ formatDate(detail.item.updatedAt) }}</span>
              <span v-if="detail.review.reviewedAt">
                <b>审核记录</b>{{ detail.review.reviewedByName || '—' }} · {{ formatDate(detail.review.reviewedAt) }}
              </span>
              <span v-if="detail.review.note"><b>审核意见</b>{{ detail.review.note }}</span>
            </div>

            <!-- 审核操作 -->
            <section class="vc__reviewbox">
              <label class="vc__notefield">
                <span>审核意见（驳回时必填）</span>
                <textarea
                  v-model="rejectNote"
                  class="vc__textarea"
                  rows="2"
                  maxlength="500"
                  placeholder="如：脚本前 5 秒钩子不够强；音频盖过人声，需重新混音。"
                ></textarea>
              </label>
              <div class="vc__actionrow">
                <button
                  class="vc-btn vc-btn--primary"
                  type="button"
                  :disabled="Boolean(actionBusy) || detail.review.status === 'approved'"
                  @click="pendingAction = 'approve'"
                >
                  {{ actionBusy === 'approve' ? '处理中…' : '通过并公开' }}
                </button>
                <button
                  class="vc-btn vc-btn--danger"
                  type="button"
                  :disabled="Boolean(actionBusy) || detail.review.status === 'rejected'"
                  @click="doReject"
                >
                  {{ actionBusy === 'reject' ? '处理中…' : '驳回' }}
                </button>
                <button
                  v-if="detail.review.status === 'approved' || detail.review.status === 'rejected'"
                  class="vc-btn"
                  type="button"
                  :disabled="Boolean(actionBusy)"
                  @click="pendingAction = 'reopen'"
                >
                  {{ actionBusy === 'reopen' ? '处理中…' : '重新待审' }}
                </button>
              </div>

              <div v-if="pendingAction" class="vc__confirm" role="alertdialog" aria-live="polite">
                <span v-if="pendingAction === 'approve'">
                  确认将「{{ detail.item.title }}」发布为公开条目？所有登录用户可见。
                </span>
                <span v-else>确认将「{{ detail.item.title }}」撤回为仅管理员可见并重新待审？</span>
                <div class="vc__confirmactions">
                  <button
                    class="vc-btn vc-btn--primary"
                    type="button"
                    :disabled="Boolean(actionBusy)"
                    @click="pendingAction === 'approve' ? runApprove() : runReopen()"
                  >
                    确认
                  </button>
                  <button class="vc-btn" type="button" :disabled="Boolean(actionBusy)" @click="pendingAction = ''">
                    取消
                  </button>
                </div>
              </div>
            </section>

            <!-- 文件预览 -->
            <section v-if="detail.item.files.length" class="vc__files">
              <h4>文件（{{ detail.item.files.length }} · {{ formatSize(detail.item.totalBytes) }}）</h4>
              <div class="vc__filegrid">
                <article v-for="file in detail.item.files" :key="`${file.role}#${file.index}`" class="vc__filecard">
                  <div class="vc__filemedia">
                    <img v-if="isImage(file.mime)" :src="file.url" :alt="file.name" loading="lazy" />
                    <video v-else-if="isVideo(file.mime)" :src="file.url" controls preload="metadata"></video>
                    <iframe
                      v-else-if="isHtml(file.mime)"
                      :src="fileInlineUrl(file.url)"
                      sandbox="allow-scripts"
                      title="HTML 演示预览"
                    ></iframe>
                    <span v-else class="vc__fileicon">FILE</span>
                  </div>
                  <div class="vc__filemeta">
                    <strong>{{ file.name || `${file.role}-${file.index + 1}` }}</strong>
                    <span>{{ file.role }} · {{ file.mime }} · {{ formatSize(file.size) }}</span>
                  </div>
                </article>
              </div>
            </section>

            <!-- 积木内容 -->
            <section class="vc__blocks">
              <h4>内容（{{ detail.item.blocks.length }} 个积木）</h4>
              <article v-for="(block, index) in detail.item.blocks" :key="`${block.code}-${index}`" class="vc__block">
                <header class="vc__blockhead">
                  <strong>{{ block.name || block.code }}</strong>
                  <code>{{ block.code }}</code>
                </header>
                <ReviewValue
                  v-if="block.other && Object.keys(block.other).length"
                  :value="block.other"
                  :label-map="FIELD_LABELS"
                />
                <p v-else class="vc__hint">该积木没有结构化字段（纯展示或文件型积木）。</p>
              </article>
            </section>
          </template>
        </section>
      </div>
    </template>
  </div>
</template>

<style>
:root {
  --mauth-bg: #f5f6fa;
  --mauth-canvas: #f5f6fa;
  --mauth-surface: #ffffff;
  --mauth-surface-2: #f1f3f8;
  --mauth-surface-3: #e7eaf2;
  --mauth-surface-muted: rgba(15, 23, 42, 0.05);
  --mauth-text: #111827;
  --mauth-text-soft: #4b5563;
  --mauth-text-mid: #4b5563;
  --mauth-text-faint: #6b7280;
  --mauth-border: #e5e7eb;
  --mauth-border-strong: #d1d5db;
  --mauth-primary: #6366f1;
  --mauth-primary-soft: rgba(99, 102, 241, 0.1);
  --mauth-primary-fg: #ffffff;
  --mauth-success: #16a34a;
  --mauth-danger: #dc2626;
  --mauth-radius-sm: 8px;
  --mauth-radius-md: 10px;
  --mauth-radius: 14px;
  --mauth-radius-xl: 16px;
  --mauth-shadow-color: rgba(15, 23, 42, 0.16);
  --mauth-input-bg: #ffffff;
  --mauth-table-head-bg: #f8fafc;
  --mauth-table-row-hover: rgba(99, 102, 241, 0.04);
  color-scheme: light;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body,
#app {
  margin: 0;
  min-height: 100%;
}

body {
  background: var(--mauth-bg);
  color: var(--mauth-text);
  font-family:
    'SF Pro Text',
    'PingFang SC',
    -apple-system,
    BlinkMacSystemFont,
    'Noto Sans SC',
    'Microsoft YaHei',
    sans-serif;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

h1,
h2,
h3,
h4,
p {
  margin: 0;
}

button,
input,
select,
textarea {
  font: inherit;
  color: inherit;
}
</style>

<style scoped>
.vc {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  /* 控制台是平台 iframe 里的一整屏工作台：高度锁定在 iframe 视口内，列表与详情各自内部滚动，
     不把 iframe 撑到 4000px 让外层后台整页滚动 */
  height: 100vh;
  min-height: 0;
  overflow: hidden;
  padding: 12px 14px 14px;
  background: var(--mauth-bg);
  color: var(--mauth-text);
}

.vc__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.vc__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vc__tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface);
  color: var(--mauth-text-soft);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.vc__tab em {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  font-style: normal;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.vc__tab.is-on {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 10%, transparent);
  color: var(--mauth-primary);
}

.vc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 5px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.vc-btn:hover:not(:disabled) {
  border-color: var(--mauth-border-strong);
  background: var(--mauth-surface-2);
}

.vc-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.vc-btn--primary {
  border-color: transparent;
  background: var(--mauth-primary);
  color: var(--mauth-primary-fg, #fff);
}

.vc-btn--primary:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--mauth-primary) 86%, #000);
}

.vc-btn--danger {
  color: var(--mauth-danger);
}

.vc-btn--danger:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--mauth-danger) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-danger) 7%, transparent);
}

.vc__alert {
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface-2);
  color: var(--mauth-text-soft);
  font-size: 12.5px;
}

.vc__alert.is-ok {
  border-color: color-mix(in srgb, var(--mauth-success) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-success) 7%, transparent);
  color: var(--mauth-success);
}

.vc__alert.is-danger {
  border-color: color-mix(in srgb, var(--mauth-danger) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-danger) 7%, transparent);
  color: var(--mauth-danger);
}

.vc__alert--inline {
  margin: 12px 14px;
}

.vc__split {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: minmax(230px, 310px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 10px;
  align-items: stretch;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.vc-panel {
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: auto;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-md);
  background: var(--mauth-surface);
}

.vc__rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 8px;
  list-style: none;
}

.vc__row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: var(--mauth-radius-sm);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.vc__row:hover {
  background: var(--mauth-surface-2);
}

.vc__row.is-on {
  border-color: color-mix(in srgb, var(--mauth-primary) 40%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 8%, transparent);
}

.vc__rowtop {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.vc__rowtitle {
  font-size: 12.5px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.vc-badge {
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 650;
  white-space: nowrap;
}

.vc-badge.is-pending {
  background: color-mix(in srgb, #d97706 14%, transparent);
  color: #b45309;
}

.vc-badge.is-approved {
  background: color-mix(in srgb, var(--mauth-success) 14%, transparent);
  color: var(--mauth-success);
}

.vc-badge.is-rejected {
  background: color-mix(in srgb, var(--mauth-danger) 12%, transparent);
  color: var(--mauth-danger);
}

.vc__rowsummary {
  margin: 0;
  color: var(--mauth-text-soft);
  font-size: 11.5px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.vc__rowmeta {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 8px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

.vc__pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px;
  border-top: 1px solid var(--mauth-border);
  color: var(--mauth-text-soft);
  font-size: 12px;
}

.vc__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 220px;
  padding: 24px 16px;
  color: var(--mauth-text-soft);
  font-size: 12.5px;
  text-align: center;
}

.vc__state--small {
  min-height: 120px;
}

.vc__state--error strong {
  color: var(--mauth-text);
  font-size: 14px;
}

.vc__state--error p {
  margin: 0;
  max-width: 460px;
  line-height: 1.65;
}

.vc__state code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--mauth-surface-2);
  font-size: 11.5px;
}

.vc__detailhead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px 14px 9px;
  border-bottom: 1px solid var(--mauth-border);
}

.vc__detailtitle {
  min-width: 0;
  flex: 1 1 260px;
}

.vc__detailtitle h3 {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.vc__detailtitle p {
  margin: 5px 0 0;
  color: var(--mauth-text-soft);
  font-size: 12.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.vc__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}

.vc-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-soft);
  font-size: 10.5px;
}

.vc__detailactions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vc__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--mauth-border);
  color: var(--mauth-text-soft);
  font-size: 11.5px;
}

.vc__facts span {
  display: inline-flex;
  gap: 5px;
  align-items: baseline;
}

.vc__facts b {
  color: var(--mauth-text);
  font-weight: 600;
}

.vc__reviewbox {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 14px;
  padding: 10px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface-2);
}

.vc__notefield {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--mauth-text-soft);
  font-size: 11.5px;
}

.vc__textarea {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font-size: 12.5px;
  line-height: 1.55;
  resize: vertical;
}

.vc__actionrow {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.vc__confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
  border-radius: var(--mauth-radius-sm);
  background: color-mix(in srgb, var(--mauth-primary) 6%, transparent);
  color: var(--mauth-text);
  font-size: 12px;
  line-height: 1.55;
}

.vc__confirmactions {
  display: flex;
  gap: 6px;
  flex: none;
}

.vc__hint {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11.5px;
}

.vc__files,
.vc__blocks {
  padding: 2px 14px 14px;
}

.vc__files h4,
.vc__blocks h4 {
  margin: 6px 0 8px;
  font-size: 12.5px;
}

.vc__filegrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px;
}

.vc__filecard {
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface);
}

.vc__filemedia {
  display: grid;
  place-items: center;
  height: 112px;
  background: var(--mauth-surface-2);
  overflow: hidden;
}

.vc__filemedia img,
.vc__filemedia video {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.vc__filemedia iframe {
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}

.vc__fileicon {
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.vc__filemeta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  font-size: 11px;
}

.vc__filemeta strong {
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vc__filemeta span {
  color: var(--mauth-text-soft);
  overflow-wrap: anywhere;
}

.vc__blocks {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vc__block {
  padding: 9px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm);
  background: var(--mauth-surface);
}

.vc__blockhead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.vc__blockhead strong {
  font-size: 12.5px;
}

.vc__blockhead code {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

@media (max-width: 820px) {
  .vc__split {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }

  .vc__list {
    height: auto;
    max-height: 32vh;
  }
}
</style>
