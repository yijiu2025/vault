<script setup lang="ts">
/**
 * 条目分享弹窗：导出 Markdown / JSON + 管理匿名只读分享链接
 *
 * 三个页签：
 *   · Markdown：按积木类型生成完整文档，默认把图片内嵌为 base64，可复制 / 下载 .md；
 *   · JSON：结构化 bundle（含积木数据与文件清单），可复制 / 下载 .json；
 *   · 分享链接：为公开条目创建匿名只读链接（token 明文只显示一次）、查看列表、撤销。
 *
 * 导出内容全部由后端生成（`/items/:id/export`），前端只负责展示与复制，不在本地拼文档。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { VaultExportResult, VaultItem, VaultShare, VaultShareCreateResult } from '@/api/types';
import { createItemShare, exportItem, fetchItemShares, revokeItemShare } from '@/api/vault';
import { appUrl } from '@/utils/base';
import { copyText, formatBytes, formatDateTime } from '@/utils/format';

const props = defineProps<{
  item: VaultItem;
  publicId: string;
  /** 是否可管理分享链接（条目可写者 / 管理员）；只读查看者只提供导出 */
  canManage?: boolean;
}>();

const emit = defineEmits<{ (e: 'close'): void }>();

type TabKey = 'md' | 'json' | 'links';

const tab = ref<TabKey>('md');
const embedImages = ref(true);

/* ── 导出（Markdown / JSON） ─────────────────────────────────────────── */

const exportResult = ref<VaultExportResult | null>(null);
const exportLoading = ref(false);
const exportError = ref('');
const copiedExport = ref(false);
let exportSeq = 0;

/** 当前页签对应的导出格式 */
const exportFormat = computed<'md' | 'json'>(() => (tab.value === 'json' ? 'json' : 'md'));

/** 导出预览文本（JSON 原样；Markdown 直接展示，超长截断只影响预览） */
const exportPreview = computed(() => {
  const content = exportResult.value?.content || '';
  if (content.length <= 60000) return content;
  return `${content.slice(0, 60000)}\n\n…（预览已截断，完整内容请复制或下载，共 ${formatBytes(content.length)}）`;
});

async function loadExport(): Promise<void> {
  if (tab.value === 'links') return;
  const seq = ++exportSeq;
  exportLoading.value = true;
  exportError.value = '';
  copiedExport.value = false;
  try {
    const result = await exportItem(props.publicId, exportFormat.value, embedImages.value);
    if (seq !== exportSeq) return;
    exportResult.value = result;
  } catch (err) {
    if (seq !== exportSeq) return;
    exportResult.value = null;
    exportError.value = err instanceof Error ? err.message : '导出失败';
  } finally {
    if (seq === exportSeq) exportLoading.value = false;
  }
}

async function copyExport(): Promise<void> {
  const content = exportResult.value?.content;
  if (!content) return;
  const ok = await copyText(content);
  if (!ok) {
    exportError.value = '复制失败（浏览器拒绝了剪贴板写入）';
    return;
  }
  copiedExport.value = true;
  setTimeout(() => {
    copiedExport.value = false;
  }, 1800);
}

function downloadExport(): void {
  const result = exportResult.value;
  if (!result) return;
  const blob = new Blob([result.content], { type: result.mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename || `vault-item.${result.format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ── 分享链接管理 ────────────────────────────────────────────────────── */

const shares = ref<VaultShare[]>([]);
const sharesLoading = ref(false);
const sharesError = ref('');
const shareCreating = ref(false);
const shareLabel = ref('');
const shareExpires = ref<number>(30);
const createdShare = ref<{ url: string; label: string; prefix: string; expiresAt: string | null } | null>(null);
const createdCopied = ref(false);
const revokingId = ref(0);

/** 条目当前是否公开（仅公开条目可创建匿名分享） */
const itemIsPublic = computed(() => props.item.visibility === 'public');

async function loadShares(): Promise<void> {
  if (!props.canManage) return;
  sharesLoading.value = true;
  sharesError.value = '';
  try {
    shares.value = await fetchItemShares(props.publicId);
  } catch (err) {
    sharesError.value = err instanceof Error ? err.message : '读取分享链接失败';
  } finally {
    sharesLoading.value = false;
  }
}

async function createShare(): Promise<void> {
  if (shareCreating.value) return;
  shareCreating.value = true;
  sharesError.value = '';
  createdCopied.value = false;
  try {
    const result: VaultShareCreateResult = await createItemShare(props.publicId, {
      label: shareLabel.value.trim(),
      expiresInDays: shareExpires.value
    });
    const url = `${window.location.origin}${appUrl(`share/${result.token}`)}`;
    createdShare.value = {
      url,
      label: result.share.label,
      prefix: result.share.tokenPrefix,
      expiresAt: result.share.expiresAt
    };
    shareLabel.value = '';
    await loadShares();
  } catch (err) {
    sharesError.value = err instanceof Error ? err.message : '创建分享链接失败';
  } finally {
    shareCreating.value = false;
  }
}

async function copyCreatedLink(): Promise<void> {
  if (!createdShare.value) return;
  const ok = await copyText(createdShare.value.url);
  if (!ok) {
    sharesError.value = '复制失败（浏览器拒绝了剪贴板写入）';
    return;
  }
  createdCopied.value = true;
  setTimeout(() => {
    createdCopied.value = false;
  }, 1800);
}

async function revokeShare(share: VaultShare): Promise<void> {
  if (revokingId.value) return;
  if (!window.confirm(`撤销分享链接 ${share.tokenPrefix}…？撤销后原链接立即失效，且不可恢复。`)) return;
  revokingId.value = share.id;
  sharesError.value = '';
  try {
    await revokeItemShare(props.publicId, share.id);
    await loadShares();
  } catch (err) {
    sharesError.value = err instanceof Error ? err.message : '撤销失败';
  } finally {
    revokingId.value = 0;
  }
}

/** 分享状态文案 */
function shareState(share: VaultShare): string {
  if (share.revokedAt) return '已撤销';
  if (!share.active) return '已过期';
  if (!share.expiresAt) return '永久有效';
  return `有效至 ${formatDateTime(share.expiresAt)}`;
}

/* ── 页签切换与键盘 ──────────────────────────────────────────────────── */

function switchTab(next: TabKey): void {
  if (tab.value === next) return;
  tab.value = next;
}

watch(
  () => [tab.value, embedImages.value] as const,
  ([nextTab]) => {
    if (nextTab === 'links') void loadShares();
    else void loadExport();
  },
  { immediate: true }
);

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div class="shmsk" @click.self="emit('close')">
      <section class="shmdl" role="dialog" aria-modal="true" aria-label="分享条目">
        <header class="shmdl__head">
          <div class="shmdl__headtext">
            <h2 class="shmdl__title">分享「{{ item.title }}」</h2>
            <p class="shmdl__sub">导出完整内容给其他人或其他 AI，或创建匿名只读链接</p>
          </div>
          <button class="shmdl__x" type="button" aria-label="关闭" @click="emit('close')">✕</button>
        </header>

        <nav class="shmdl__tabs" role="tablist" aria-label="分享方式">
          <button
            type="button"
            role="tab"
            class="shmdl__tab"
            :class="{ 'is-on': tab === 'md' }"
            :aria-selected="tab === 'md'"
            @click="switchTab('md')"
          >
            Markdown
          </button>
          <button
            type="button"
            role="tab"
            class="shmdl__tab"
            :class="{ 'is-on': tab === 'json' }"
            :aria-selected="tab === 'json'"
            @click="switchTab('json')"
          >
            JSON
          </button>
          <button
            type="button"
            role="tab"
            class="shmdl__tab"
            :class="{ 'is-on': tab === 'links' }"
            :aria-selected="tab === 'links'"
            @click="switchTab('links')"
          >
            分享链接
          </button>
        </nav>

        <div class="shmdl__body">
          <!-- Markdown / JSON 导出 -->
          <template v-if="tab !== 'links'">
            <div class="shbar">
              <label class="shcheck">
                <input v-model="embedImages" type="checkbox" />
                <span>图片内嵌为 base64（推荐发给其他 AI / 离线阅读）</span>
              </label>
              <div class="shbar__actions">
                <button
                  type="button"
                  class="shbtn"
                  :disabled="exportLoading || !exportResult"
                  @click="copyExport"
                >
                  {{ copiedExport ? '已复制' : `复制 ${tab === 'json' ? 'JSON' : 'Markdown'}` }}
                </button>
                <button
                  type="button"
                  class="shbtn shbtn--primary"
                  :disabled="exportLoading || !exportResult"
                  @click="downloadExport"
                >
                  下载 {{ tab === 'json' ? '.json' : '.md' }}
                </button>
              </div>
            </div>

            <p v-if="exportError" class="shmsg shmsg--error" role="alert">{{ exportError }}</p>
            <div v-else-if="exportLoading" class="shmsg">正在生成导出内容…</div>
            <template v-else-if="exportResult">
              <div class="shmeta">
                <span>{{ exportResult.filename }}</span>
                <span>{{ formatBytes(exportResult.size) }}</span>
                <span>{{ exportResult.embedImages ? '图片已内嵌' : '图片为链接' }}</span>
              </div>
              <pre class="shpre" tabindex="0">{{ exportPreview }}</pre>
            </template>
            <div v-else class="shmsg">暂无导出内容</div>
          </template>

          <!-- 分享链接管理 -->
          <template v-else>
            <p v-if="!canManage" class="shmsg">
              仅条目创建者或管理员可以管理分享链接；你可以先用 Markdown / JSON 导出分享内容。
            </p>
            <template v-else>
              <p v-if="!itemIsPublic" class="shmsg shmsg--warn">
                当前条目不是公开状态（{{ item.visibility }}）。请先在条目页发布，或等待管理后台审核通过后再创建匿名分享链接。
              </p>

              <form class="shform" @submit.prevent="createShare">
                <div class="shform__row">
                  <label class="shfield">
                    <span>备注（选填）</span>
                    <input
                      v-model="shareLabel"
                      class="shinput"
                      maxlength="100"
                      placeholder="如：发给设计群 / 给 AI 读"
                      :disabled="shareCreating"
                    />
                  </label>
                  <label class="shfield shfield--narrow">
                    <span>有效期</span>
                    <select v-model.number="shareExpires" class="shinput" :disabled="shareCreating">
                      <option :value="7">7 天</option>
                      <option :value="30">30 天</option>
                      <option :value="90">90 天</option>
                      <option :value="0">永久有效</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    class="shbtn shbtn--primary shform__submit"
                    :disabled="shareCreating || !itemIsPublic"
                  >
                    {{ shareCreating ? '创建中…' : '创建分享链接' }}
                  </button>
                </div>
              </form>

              <div v-if="createdShare" class="shcreated">
                <div class="shcreated__head">
                  <strong>分享链接已创建（明文只显示这一次，请立即复制保存）</strong>
                </div>
                <div class="shcreated__row">
                  <code class="shcreated__url">{{ createdShare.url }}</code>
                  <button type="button" class="shbtn shbtn--primary" @click="copyCreatedLink">
                    {{ createdCopied ? '已复制' : '复制链接' }}
                  </button>
                </div>
                <p class="shcreated__meta">
                  {{ createdShare.label || '未填写备注' }} ·
                  {{ createdShare.expiresAt ? `有效至 ${formatDateTime(createdShare.expiresAt)}` : '永久有效' }}
                </p>
              </div>

              <p v-if="sharesError" class="shmsg shmsg--error" role="alert">{{ sharesError }}</p>

              <div class="shlist">
                <div class="shlist__head">
                  <span>已创建的链接（只显示前缀，完整链接仅在创建时出现）</span>
                  <button type="button" class="shbtn" :disabled="sharesLoading" @click="loadShares">刷新</button>
                </div>
                <div v-if="sharesLoading" class="shmsg">读取中…</div>
                <div v-else-if="!shares.length" class="shmsg">还没有分享链接</div>
                <ul v-else class="shitems">
                  <li v-for="share in shares" :key="share.id" class="shitem" :class="{ 'is-off': !share.active }">
                    <div class="shitem__main">
                      <div class="shitem__title">
                        <code>{{ share.tokenPrefix }}…</code>
                        <span class="shitem__label">{{ share.label || '未填写备注' }}</span>
                      </div>
                      <div class="shitem__meta">
                        <span>{{ shareState(share) }}</span>
                        <span>访问 {{ share.accessCount }} 次</span>
                        <span>创建于 {{ formatDateTime(share.createdAt) }}</span>
                      </div>
                    </div>
                    <button
                      v-if="share.active"
                      type="button"
                      class="shbtn shbtn--danger"
                      :disabled="revokingId === share.id"
                      @click="revokeShare(share)"
                    >
                      {{ revokingId === share.id ? '撤销中…' : '撤销' }}
                    </button>
                  </li>
                </ul>
              </div>
            </template>
          </template>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.shmsk {
  --fs-xs: 11px;
  --fs-sm: 12.5px;
  --fs-base: 14px;
  --fs-lg: 17px;

  position: fixed;
  inset: 0;
  z-index: 3100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--mauth-text) 38%, transparent);
  backdrop-filter: blur(2px);
  color: var(--mauth-text);
  font-size: var(--fs-base);
}

.shmdl {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: min(880px, 94vw);
  max-height: min(820px, calc(100dvh - 48px));
  overflow: hidden;
  border: 1px solid var(--mauth-border-strong);
  border-radius: var(--mauth-radius, 14px);
  background: var(--mauth-surface);
  box-shadow: 0 24px 60px var(--mauth-shadow-color, rgba(0, 0, 0, 0.25));
}

.shmdl__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--mauth-border);
}

.shmdl__headtext {
  min-width: 0;
}

.shmdl__title {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: 650;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.shmdl__sub {
  margin: 3px 0 0;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

.shmdl__x {
  flex: none;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--mauth-text-mid);
  font-size: 13px;
  cursor: pointer;
}

.shmdl__x:hover {
  background: var(--mauth-surface-3, var(--mauth-surface-2));
  color: var(--mauth-text);
}

.shmdl__tabs {
  display: flex;
  gap: 4px;
  padding: 8px 20px 0;
  border-bottom: 1px solid var(--mauth-border);
}

.shmdl__tab {
  padding: 8px 12px 9px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--mauth-text-mid);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}

.shmdl__tab:hover {
  color: var(--mauth-text);
}

.shmdl__tab.is-on {
  border-bottom-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.shmdl__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 14px 20px 18px;
  overflow: auto;
}

.shbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.shcheck {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--mauth-text-mid);
  font-size: var(--fs-sm);
  cursor: pointer;
}

.shcheck input {
  accent-color: var(--mauth-primary);
}

.shbar__actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.shbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 5px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.shbtn:hover:not(:disabled) {
  border-color: var(--mauth-border-strong);
  background: var(--mauth-surface-2);
}

.shbtn:disabled {
  opacity: 0.5;
  cursor: default;
}

.shbtn--primary {
  border-color: transparent;
  background: var(--mauth-primary);
  color: var(--mauth-on-primary, #fff);
}

.shbtn--primary:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--mauth-primary) 86%, #000);
}

.shbtn--danger {
  color: var(--mauth-danger, #dc2626);
}

.shbtn--danger:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--mauth-danger, #dc2626) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-danger, #dc2626) 7%, transparent);
}

.shmsg {
  margin: 0 0 10px;
  padding: 10px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: var(--fs-sm);
  line-height: 1.6;
}

.shmsg--error {
  border-color: color-mix(in srgb, var(--mauth-danger, #dc2626) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-danger, #dc2626) 6%, transparent);
  color: var(--mauth-danger, #dc2626);
}

.shmsg--warn {
  border-color: color-mix(in srgb, #d97706 35%, var(--mauth-border));
  background: color-mix(in srgb, #d97706 7%, transparent);
  color: var(--mauth-text-mid);
}

.shmeta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-bottom: 8px;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

.shpre {
  margin: 0;
  padding: 12px 13px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 460px;
  overflow: auto;
}

.shform {
  margin-bottom: 12px;
}

.shform__row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}

.shfield {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 240px;
  min-width: 0;
}

.shfield--narrow {
  flex: 0 1 130px;
}

.shfield > span {
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

.shinput {
  width: 100%;
  min-height: 32px;
  padding: 6px 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-input-bg, var(--mauth-surface));
  color: var(--mauth-text);
  font-size: var(--fs-sm);
}

.shinput:focus {
  outline: none;
  border-color: var(--mauth-primary);
}

.shform__submit {
  min-height: 32px;
}

.shcreated {
  margin-bottom: 12px;
  padding: 11px 12px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
  border-radius: 10px;
  background: color-mix(in srgb, var(--mauth-primary) 6%, transparent);
}

.shcreated__head {
  margin-bottom: 8px;
  color: var(--mauth-text);
  font-size: var(--fs-sm);
}

.shcreated__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.shcreated__url {
  flex: 1 1 260px;
  min-width: 0;
  padding: 6px 9px;
  border-radius: 7px;
  background: var(--mauth-surface);
  border: 1px solid var(--mauth-border);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.shcreated__meta {
  margin: 7px 0 0;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

.shlist__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

.shitems {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.shitem {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
}

.shitem.is-off {
  opacity: 0.65;
}

.shitem__main {
  min-width: 0;
}

.shitem__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  font-size: var(--fs-sm);
}

.shitem__title code {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mauth-surface-2);
  font-size: 11.5px;
}

.shitem__label {
  color: var(--mauth-text-mid);
}

.shitem__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 4px;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs);
}

@media (max-width: 640px) {
  .shmsk {
    padding: 10px;
  }

  .shmdl {
    max-width: 100%;
    max-height: calc(100dvh - 20px);
  }

  .shmdl__head,
  .shmdl__tabs,
  .shmdl__body {
    padding-left: 14px;
    padding-right: 14px;
  }
}
</style>
