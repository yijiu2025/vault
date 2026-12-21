<script setup lang="ts">
/**
 * Markdown 文档积木 · 编辑组件（新建页 / 条目编辑页共用）
 *
 * 支持多篇 Markdown 文档：标签切换、新建 / 删除 / 改名、上传 / 拖拽导入 .md 文件；
 * 每篇文档的编辑区复用 MarkdownEditor（工具栏 / 快捷键 / 分栏预览 / 全屏 / 拖拽高度）。
 * 数据写回 `other.documents = [{ title, content }]`，同时读写 `other.toc` 目录开关。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { BlockEditContext, BlockGroup } from '@/theme/views/block-edit';
import MarkdownEditor from './MarkdownEditor.vue';
import {
  MAX_CONTENT,
  MAX_DOCS,
  MAX_TITLE,
  docDisplayTitle,
  downloadMarkdownDoc,
  isBlankDocument,
  normalizeDocuments,
  uniqueDocTitle,
  type MarkdownDoc
} from './documents';

const props = defineProps<{
  /** 新建 / 编辑页共用的积木编辑上下文 */
  ctx: BlockEditContext;
  /** 当前积木分组（含本积木 fieldSchema 派生字段） */
  group: BlockGroup;
}>();

/* ── 字段声明 ─────────────────────────────────────────────────────────── */

const documentsField = computed(() => props.group.fields.find(item => item.key === 'documents'));
const tocField = computed(() => props.group.fields.find(item => item.key === 'toc'));
const fieldRequired = computed(() => Boolean(documentsField.value?.required));

/** 单篇内容上限：从 columns 声明读取（兜底 20000） */
const contentMaxLength = computed(() => {
  const cols = documentsField.value?.fields as Array<{ key?: string; maxLength?: number }> | undefined;
  const raw = Number(cols?.find(col => col.key === 'content')?.maxLength);
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, MAX_CONTENT) : MAX_CONTENT;
});

/** 字段值集合（兼容父级传纯对象或 Ref） */
const fieldValues = computed<Record<string, unknown>>(() => {
  const raw = props.ctx.fieldValues as unknown;
  if (raw && typeof raw === 'object' && 'value' in raw) {
    const inner = (raw as { value?: unknown }).value;
    return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : {};
  }
  return (raw as Record<string, unknown> | undefined) ?? {};
});

const showToc = computed(() => Boolean(fieldValues.value.toc));

/** 本积木的 .md 附件槽位（fileSlots: docs / role=markdown-doc）；上传 .md 时原文件同步暂存到该槽位 */
const docSlot = computed(() =>
  props.group.slots.find(slot => slot.key === 'docs' || slot.defaultRole === 'markdown-doc')
);

/** 附件槽位当前文件行（含暂存待上传与已落库文件） */
const docSlotFiles = computed(() => docSlot.value?.files ?? []);

/* ── 多文档状态 ───────────────────────────────────────────────────────── */

const docs = ref<MarkdownDoc[]>([{ title: '', content: '' }]);
const activeIndex = ref(0);
const activeDoc = computed<MarkdownDoc | null>(() => docs.value[activeIndex.value] ?? null);

/** 外部字段变化 → 同步本地草稿（比较内容避免编辑中被覆盖） */
function syncFromFieldValues(): void {
  const incoming = normalizeDocuments(fieldValues.value);
  const next = incoming.length ? incoming : [{ title: '', content: '' }];
  if (JSON.stringify(next) === JSON.stringify(docs.value)) return;
  docs.value = next;
  if (activeIndex.value >= docs.value.length) activeIndex.value = docs.value.length - 1;
}

watch(fieldValues, syncFromFieldValues, { immediate: true, deep: true });

/** 写回 documents 字段 */
function emitDocs(): void {
  props.ctx.updateField?.(
    'documents',
    docs.value.map(doc => ({ title: doc.title, content: doc.content }))
  );
}

/** 切换当前编辑文档 */
function selectDoc(index: number): void {
  if (index < 0 || index >= docs.value.length) return;
  activeIndex.value = index;
}

/** 内容输入写回 */
function updateActiveContent(value: string): void {
  const doc = docs.value[activeIndex.value];
  if (!doc) return;
  doc.content = value;
  emitDocs();
}

/** 文档改名写回 */
function onTitleInput(event: Event): void {
  const doc = docs.value[activeIndex.value];
  if (!doc) return;
  doc.title = (event.target as HTMLInputElement).value.slice(0, MAX_TITLE);
  emitDocs();
}

/** 目录开关写回 */
function onTocChange(event: Event): void {
  props.ctx.updateField?.('toc', (event.target as HTMLInputElement).checked);
}

/* ── 新建 / 删除文档 ─────────────────────────────────────────────────── */

const pendingDeleteIndex = ref<number | null>(null);
let pendingDeleteTimer: ReturnType<typeof setTimeout> | undefined;

function clearPendingDelete(): void {
  if (pendingDeleteTimer) clearTimeout(pendingDeleteTimer);
  pendingDeleteTimer = undefined;
  pendingDeleteIndex.value = null;
}

function addDoc(): void {
  if (docs.value.length >= MAX_DOCS) {
    setFeedback('error', `最多保存 ${MAX_DOCS} 篇文档`);
    return;
  }
  docs.value.push({ title: '', content: '' });
  activeIndex.value = docs.value.length - 1;
  emitDocs();
  setFeedback('ok', '已新建文档');
}

function doDeleteDoc(index: number): void {
  if (docs.value.length <= 1) {
    setFeedback('error', '至少保留一篇文档');
    return;
  }
  docs.value.splice(index, 1);
  if (activeIndex.value >= docs.value.length) activeIndex.value = docs.value.length - 1;
  else if (activeIndex.value > index) activeIndex.value -= 1;
  clearPendingDelete();
  emitDocs();
  setFeedback('ok', '已删除文档');
}

/** 删除二次确认：第一次点击变「确认」，2.5 秒内再点才真正删除 */
function requestDelete(index: number, event: Event): void {
  event.stopPropagation();
  if (docs.value.length <= 1) {
    setFeedback('error', '至少保留一篇文档');
    return;
  }
  if (pendingDeleteIndex.value === index) {
    doDeleteDoc(index);
    return;
  }
  clearPendingDelete();
  pendingDeleteIndex.value = index;
  pendingDeleteTimer = setTimeout(() => {
    pendingDeleteIndex.value = null;
    pendingDeleteTimer = undefined;
  }, 2500);
}

/* ── .md 上传与拖拽导入 ───────────────────────────────────────────────── */

const fileInputRef = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const feedback = ref<{ type: 'ok' | 'error'; text: string }>({ type: 'ok', text: '' });
let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * 显示导入 / 操作反馈
 *
 * @param type 类型
 * @param text 文案
 * @returns 无
 */
function setFeedback(type: 'ok' | 'error', text: string): void {
  feedback.value = { type, text };
  if (feedbackTimer) clearTimeout(feedbackTimer);
  if (type === 'ok') {
    feedbackTimer = setTimeout(() => {
      if (feedback.value.text === text) feedback.value = { type: 'ok', text: '' };
    }, 2600);
  }
}

function pickMarkdownFile(): void {
  fileInputRef.value?.click();
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (files.length) void importMarkdownFiles(files);
}

/**
 * 导入本地 .md 文件为文档（超过上限 / 非 .md 的逐个跳过并提示）
 *
 * @param files 文件列表
 * @returns 无
 */
async function importMarkdownFiles(files: File[]): Promise<void> {
  const errors: string[] = [];
  const working = docs.value.slice();
  // 只有一篇空白占位文档时，导入成功就替换掉它
  const hadOnlyBlank = working.length === 1 && isBlankDocument(working[0]);
  if (hadOnlyBlank) working.length = 0;
  const acceptedFiles: File[] = [];
  let added = 0;
  let lastIndex = -1;

  for (const file of files) {
    const isMd = /\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown';
    if (!isMd) {
      errors.push(`${file.name}：只支持 .md / .markdown 文件`);
      continue;
    }
    if (working.length >= MAX_DOCS) {
      errors.push(`最多保存 ${MAX_DOCS} 篇文档，已跳过后续文件`);
      break;
    }
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      if (text.length > contentMaxLength.value) {
        errors.push(`${file.name}：超过 ${contentMaxLength.value} 字上限（${text.length} 字），已跳过`);
        continue;
      }
      const baseTitle = file.name.replace(/\.(md|markdown)$/i, '');
      const title = uniqueDocTitle(baseTitle, working);
      working.push({ title, content: text });
      acceptedFiles.push(file);
      lastIndex = working.length - 1;
      added += 1;
    } catch {
      errors.push(`${file.name}：读取失败，已跳过`);
    }
  }

  if (!added) {
    if (hadOnlyBlank) working.length = 1;
    setFeedback('error', errors.join('；') || '没有可导入的 .md 文件');
    return;
  }
  docs.value = working;
  activeIndex.value = Math.max(0, lastIndex);
  emitDocs();
  // 原 .md 文件同步暂存到文件槽位：保存条目时随 uploadItemFile 落库，文件积木即可展示并下载
  let staged = 0;
  if (docSlot.value && acceptedFiles.length) {
    props.ctx.pickFiles(docSlot.value.key, acceptedFiles);
    staged = acceptedFiles.length;
  }
  const suffix = staged ? `，原文件已加入附件（${staged} 个）` : '';
  setFeedback(
    errors.length ? 'error' : 'ok',
    errors.length ? `已导入 ${added} 篇${suffix}；${errors.join('；')}` : `已导入 ${added} 篇 .md 文档${suffix}`
  );
}

/** 把当前文档正文下载为 .md 文件 */
function downloadActiveDoc(): void {
  downloadMarkdownDoc(activeDoc.value, activeIndex.value);
}

/** 槽位文件行状态文案 */
function fileStatusText(status: string): string {
  if (status === 'ready') return '待上传';
  if (status === 'uploading') return '上传中';
  if (status === 'done') return '已上传';
  if (status === 'error') return '上传失败';
  return '';
}

/** 移除附件槽位里的某个文件（暂存行直接移除；已落库行由容器确认后删除） */
function removeSlotFile(fileKey: string): void {
  const slot = docSlot.value;
  if (!slot) return;
  void props.ctx.removeFile(slot.key, fileKey);
}

function onDragLeave(event: DragEvent): void {
  const current = event.currentTarget as HTMLElement | null;
  const related = event.relatedTarget as Node | null;
  if (current && related && current.contains(related)) return;
  dragging.value = false;
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (files.length) void importMarkdownFiles(files);
}

onBeforeUnmount(() => {
  if (pendingDeleteTimer) clearTimeout(pendingDeleteTimer);
  if (feedbackTimer) clearTimeout(feedbackTimer);
});
</script>

<template>
  <div
    class="mdocs"
    :class="{ 'is-dragging': dragging }"
    @dragover.prevent="dragging = true"
    @dragenter.prevent="dragging = true"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="mdocs__bar">
      <div class="mdocs__bar-left">
        <span class="mdocs__label">
          <strong>Markdown 文档</strong>
          <span class="mdocs__count">{{ docs.length }} / {{ MAX_DOCS }}</span>
        </span>
        <label v-if="tocField" class="mdocs__toc">
          <input type="checkbox" :checked="showToc" @change="onTocChange" />
          <span>显示目录</span>
        </label>
      </div>
      <div class="mdocs__bar-actions">
        <button type="button" class="mdocs__btn" :disabled="!activeDoc" @click="downloadActiveDoc">下载 .md</button>
        <button type="button" class="mdocs__btn" @click="pickMarkdownFile">上传 .md</button>
        <button type="button" class="mdocs__btn" :disabled="docs.length >= MAX_DOCS" @click="addDoc">+ 新建文档</button>
        <input
          ref="fileInputRef"
          class="mdocs__file"
          type="file"
          accept=".md,.markdown,text/markdown"
          multiple
          @change="onFileChange"
        />
      </div>
    </div>

    <p v-if="feedback.text" class="mdocs__feedback" :class="`is-${feedback.type}`" role="status">
      {{ feedback.text }}
    </p>

    <div v-if="docSlot" class="mdocs__files">
      <div class="mdocs__files-head">
        <span class="mdocs__files-title">附件文件</span>
        <span class="mdocs__files-hint">上传的 .md 原文件同时保存为条目文件，可在文件积木中展示并下载；在线修改后的最新正文用「下载 .md」导出</span>
      </div>
      <p v-if="!docSlotFiles.length" class="mdocs__files-empty">暂无关联文件，上传 .md 后自动添加</p>
      <div v-else class="mdocs__filelist">
        <div v-for="row in docSlotFiles" :key="row.key" class="mdocs__fileitem">
          <span class="mdocs__filename" :title="row.name">{{ row.name }}</span>
          <span class="mdocs__filemeta">{{ row.typeText }} · {{ row.sizeText }} · {{ fileStatusText(row.status) }}</span>
          <button
            type="button"
            class="mdocs__filex"
            :disabled="ctx.busy.value"
            :aria-label="`移除 ${row.name}`"
            @click="removeSlotFile(row.key)"
          >
            移除
          </button>
        </div>
      </div>
    </div>

    <div class="mdocs__tabs" role="tablist" aria-label="Markdown 文档列表">
      <div
        v-for="(doc, index) in docs"
        :key="index"
        class="mdocs__tab"
        :class="{ 'is-active': index === activeIndex }"
      >
        <button
          type="button"
          role="tab"
          class="mdocs__tabbtn"
          :aria-selected="index === activeIndex"
          @click="selectDoc(index)"
        >
          <span class="mdocs__tabname" :title="docDisplayTitle(doc, index)">{{ docDisplayTitle(doc, index) }}</span>
          <span v-if="!doc.content.trim()" class="mdocs__emptydot" title="空文档"></span>
        </button>
        <button
          type="button"
          class="mdocs__tabx"
          :class="{ 'is-confirm': pendingDeleteIndex === index }"
          :disabled="docs.length <= 1"
          :title="docs.length <= 1 ? '至少保留一篇文档' : '删除文档'"
          :aria-label="`删除 ${docDisplayTitle(doc, index)}`"
          @click="requestDelete(index, $event)"
        >
          {{ pendingDeleteIndex === index ? '确认' : '×' }}
        </button>
      </div>
    </div>

    <div v-if="activeDoc" class="mdocs__titlebar">
      <label class="mdocs__titlelabel" for="vault-md-doc-title">文档名</label>
      <input
        id="vault-md-doc-title"
        class="mdocs__titleinput"
        :value="activeDoc.title"
        :maxlength="MAX_TITLE"
        placeholder="文档标题（默认取文件名，可留空）"
        @input="onTitleInput"
      />
    </div>

    <MarkdownEditor
      v-if="activeDoc"
      :key="activeIndex"
      :model-value="activeDoc.content"
      :max-length="contentMaxLength"
      :show-toc="showToc"
      :doc-title="docDisplayTitle(activeDoc, activeIndex)"
      :required="fieldRequired"
      placeholder="# 标题&#10;&#10;开始写 Markdown，或点右上角「上传 .md」导入本地文档…"
      @update:model-value="updateActiveContent"
    />

    <div v-if="dragging" class="mdocs__dropmask" aria-hidden="true">
      <div class="mdocs__dropbox">松开鼠标导入 .md 文档</div>
    </div>
  </div>
</template>

<style scoped>
.mdocs {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.mdocs__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mdocs__bar-left,
.mdocs__bar-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.mdocs__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--mauth-text);
  font-size: 12.5px;
}

.mdocs__label strong {
  font-weight: 600;
}

.mdocs__count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1.7;
}

.mdocs__toc {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  cursor: pointer;
}

.mdocs__toc input {
  width: 13px;
  height: 13px;
  accent-color: var(--mauth-primary);
}

.mdocs__btn {
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.mdocs__btn:hover:not(:disabled) {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.mdocs__btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.mdocs__file {
  display: none;
}

.mdocs__files {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface-2);
}

.mdocs__files-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
}

.mdocs__files-title {
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  font-weight: 600;
}

.mdocs__files-hint {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.5;
}

.mdocs__files-empty {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11px;
}

.mdocs__filelist {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 120px;
  overflow: auto;
  scrollbar-width: thin;
}

.mdocs__fileitem {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--mauth-surface);
}

.mdocs__filename {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdocs__filemeta {
  flex: none;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.mdocs__filex {
  flex: none;
  height: 22px;
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--mauth-text-faint);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
}

.mdocs__filex:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mauth-danger, #d03050) 12%, transparent);
  color: var(--mauth-danger, #d03050);
}

.mdocs__filex:disabled {
  opacity: 0.4;
  cursor: default;
}

.mdocs__feedback {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
}

.mdocs__feedback.is-ok {
  color: var(--mauth-ok, #16a34a);
}

.mdocs__feedback.is-error {
  color: var(--mauth-danger, #d03050);
}

.mdocs__tabs {
  display: flex;
  align-items: stretch;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface-2);
  overflow-x: auto;
  scrollbar-width: thin;
}

.mdocs__tab {
  display: inline-flex;
  align-items: center;
  flex: none;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}

.mdocs__tab.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 26%, var(--mauth-border));
  background: var(--mauth-surface);
}

.mdocs__tabbtn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  max-width: 190px;
  padding: 0 4px 0 10px;
  border: 0;
  background: transparent;
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.mdocs__tab.is-active .mdocs__tabbtn {
  color: var(--mauth-text);
  font-weight: 600;
}

.mdocs__tabname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdocs__emptydot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mauth-text-faint);
  opacity: 0.7;
}

.mdocs__tabx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  margin-right: 2px;
  padding: 0 5px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--mauth-text-faint);
  font: inherit;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
}

.mdocs__tabx:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mauth-danger, #d03050) 12%, transparent);
  color: var(--mauth-danger, #d03050);
}

.mdocs__tabx.is-confirm {
  background: var(--mauth-danger, #d03050);
  color: #fff;
  font-weight: 600;
}

.mdocs__tabx:disabled {
  opacity: 0.35;
  cursor: default;
}

.mdocs__titlebar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mdocs__titlelabel {
  flex: none;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
}

.mdocs__titleinput {
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font: inherit;
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.15s;
}

.mdocs__titleinput:focus {
  border-color: var(--mauth-primary);
}

.mdocs__dropmask {
  position: absolute;
  inset: -8px;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1.5px dashed var(--mauth-primary);
  border-radius: 10px;
  background: color-mix(in srgb, var(--mauth-surface) 88%, transparent);
  pointer-events: none;
}

.mdocs__dropbox {
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--mauth-primary);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}
</style>
