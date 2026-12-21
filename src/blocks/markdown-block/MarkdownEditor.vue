<script setup lang="ts">
/**
 * Markdown 编辑器（工具栏 / 快捷键 / 分栏实时预览 / 全屏 / 拖拽调高 / 字数统计）
 *
 * 受控组件：`modelValue` ↔ `update:modelValue` 字符串。
 * 样式全部走 `--mauth-*` 令牌；预览复用同目录 MarkdownView，编辑与展示的解析规则同源。
 * 用于 markdown-block 的每篇文档编辑，以及集合说明（docMd）编辑。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import MarkdownView from './MarkdownView.vue';

type EditorMode = 'edit' | 'split' | 'preview';

const props = withDefaults(
  defineProps<{
    /** Markdown 原文 */
    modelValue: string;
    /** 字数上限（超出截断并提示） */
    maxLength?: number;
    /** 空内容占位 */
    placeholder?: string;
    /** 是否在预览里显示目录 */
    showToc?: boolean;
    /** 全屏标题里的文档名 */
    docTitle?: string;
    /** 初始视图模式 */
    defaultMode?: EditorMode;
    /** 必填标记：空内容时显示提示 */
    required?: boolean;
    /** 初始编辑区高度（px；全屏时自动撑满） */
    initialHeight?: number;
  }>(),
  {
    maxLength: 20000,
    placeholder: '# 标题\n\n开始写 Markdown…',
    showToc: false,
    docTitle: '',
    defaultMode: 'edit',
    required: false,
    initialHeight: 380
  }
);

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

/** 当前受控值 */
const value = computed(() => props.modelValue ?? '');

const editorRef = ref<HTMLTextAreaElement | null>(null);
const mode = ref<EditorMode>(props.defaultMode);
const fullscreen = ref(false);
const stageHeight = ref(props.initialHeight);
const resizing = ref(false);
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

/** 兼容父级传入的 defaultMode 变化（例如切换文档） */
watch(
  () => props.defaultMode,
  next => {
    if (!fullscreen.value) mode.value = next;
  }
);

/* ── 统计信息 ─────────────────────────────────────────────────────────── */

const charCount = computed(() => value.value.length);
const lineCount = computed(() => (value.value ? value.value.split('\n').length : 0));
const wordCount = computed(() => {
  const text = value.value;
  const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const latin = (text.replace(/[\u3400-\u9fff]/g, ' ').match(/[A-Za-z0-9_'-]+/g) || []).length;
  return cjk + latin;
});
const readingMinutes = computed(() => {
  if (!wordCount.value) return 0;
  return Math.max(1, Math.ceil(wordCount.value / 300));
});

/* ── 提示条 ───────────────────────────────────────────────────────────── */

function flashNotice(message: string): void {
  notice.value = message;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice.value = '';
  }, 2800);
}

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer);
});

/* ── 文本写入与选区恢复 ───────────────────────────────────────────────── */

/**
 * 写回内容并在下一帧恢复选区
 *
 * @param next 新文本
 * @param selStart 选区起点
 * @param selEnd 选区终点（缺省 = 起点）
 * @returns 无
 */
function applyValue(next: string, selStart: number, selEnd: number = selStart): void {
  emit('update:modelValue', next);
  void nextTick(() => {
    const el = editorRef.value;
    if (!el) return;
    const max = next.length;
    el.focus();
    el.setSelectionRange(Math.min(selStart, max), Math.min(selEnd, max));
  });
}

/** 当前选区（无焦点时视为文末） */
function currentSelection(): { start: number; end: number } {
  const el = editorRef.value;
  const raw = value.value;
  if (!el) return { start: raw.length, end: raw.length };
  return { start: el.selectionStart ?? raw.length, end: el.selectionEnd ?? raw.length };
}

/**
 * 在光标处插入文本
 *
 * @param text 插入文本
 * @param selectLen 插入后选中的字符数（缺省 0 = 光标落到末尾）
 * @returns 无
 */
function insertAtCursor(text: string, selectLen = 0): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const next = raw.slice(0, start) + text + raw.slice(end);
  const caret = start + text.length;
  applyValue(next, selectLen ? caret - selectLen : caret, caret);
}

/**
 * 包裹选区
 *
 * @param before 前缀标记
 * @param after 后缀标记
 * @param placeholder 空选区时的占位文本
 * @returns 无
 */
function wrapSelection(before: string, after: string, placeholder: string): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const selected = raw.slice(start, end) || placeholder;
  const next = raw.slice(0, start) + before + selected + after + raw.slice(end);
  const selStart = start + before.length;
  applyValue(next, selStart, selStart + selected.length);
}

/**
 * 取选区覆盖的起始/结束行边界
 *
 * @param raw 原文
 * @param start 选区起点
 * @param end 选区终点
 * @returns 行起止下标
 */
function lineBounds(raw: string, start: number, end: number): { lineStart: number; lineEnd: number } {
  const lineStart = raw.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  let lineEnd = raw.indexOf('\n', end);
  if (lineEnd === -1) lineEnd = raw.length;
  return { lineStart, lineEnd };
}

/**
 * 给选中行（或当前行）加行首前缀
 *
 * @param prefix 行首前缀（如 `- ` / `## `）
 * @returns 无
 */
function prefixLines(prefix: string): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const { lineStart, lineEnd } = lineBounds(raw, start, end);
  const segment = raw.slice(lineStart, lineEnd);
  const lines = segment.split('\n');
  const nextLines = lines.map(line => (line.trim() ? prefix + line : prefix));
  const replacement = nextLines.join('\n');
  const next = raw.slice(0, lineStart) + replacement + raw.slice(lineEnd);
  applyValue(next, lineStart + replacement.length);
}

/** 插入链接：选中文本作为链接文字，光标选中 URL 待替换 */
function insertLink(): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const selected = raw.slice(start, end) || '链接文字';
  const snippet = `[${selected}](https://)`;
  const next = raw.slice(0, start) + snippet + raw.slice(end);
  const urlStart = start + 1 + selected.length + 2;
  applyValue(next, urlStart, urlStart + 8);
}

/** 插入图片：选中文本作为 alt，光标选中 URL 待替换 */
function insertImage(): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const selected = raw.slice(start, end) || '图片说明';
  const snippet = `![${selected}](https://)`;
  const next = raw.slice(0, start) + snippet + raw.slice(end);
  const urlStart = start + 2 + selected.length + 2;
  applyValue(next, urlStart, urlStart + 8);
}

/** 插入围栏代码块（有选区则包住选区） */
function insertCodeBlock(): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const selected = raw.slice(start, end) || '代码';
  const leading = start > 0 && raw[start - 1] !== '\n' ? '\n' : '';
  const snippet = `${leading}\`\`\`\n${selected}\n\`\`\`\n`;
  const next = raw.slice(0, start) + snippet + raw.slice(end);
  const contentStart = start + leading.length + 4;
  applyValue(next, contentStart, contentStart + selected.length);
}

/**
 * 插入块级片段（表格 / 分割线等），自动补前后换行
 *
 * @param snippet 片段文本
 * @returns 无
 */
function insertSnippet(snippet: string): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const before = raw.slice(0, start);
  const after = raw.slice(end);
  const lead = before && !before.endsWith('\n') ? '\n' : '';
  const tail = after && !after.startsWith('\n') ? '\n' : '';
  const insert = lead + snippet + (snippet.endsWith('\n') ? '' : '\n') + tail;
  const next = before + insert + after;
  applyValue(next, start + insert.length);
}

/** 工具栏动作表 */
const tools: Array<{ label: string; title: string; run: () => void }> = [
  { label: 'H2', title: '二级标题', run: () => prefixLines('## ') },
  { label: 'B', title: '粗体（Ctrl/⌘+B）', run: () => wrapSelection('**', '**', '粗体') },
  { label: 'I', title: '斜体（Ctrl/⌘+I）', run: () => wrapSelection('*', '*', '斜体') },
  { label: 'S', title: '删除线', run: () => wrapSelection('~~', '~~', '删除线') },
  { label: '`', title: '行内代码', run: () => wrapSelection('`', '`', '代码') },
  { label: '链接', title: '链接（Ctrl/⌘+K）', run: insertLink },
  { label: '图片', title: '图片', run: insertImage },
  { label: '列表', title: '无序列表', run: () => prefixLines('- ') },
  { label: '编号', title: '有序列表', run: () => prefixLines('1. ') },
  { label: '任务', title: '任务列表', run: () => prefixLines('- [ ] ') },
  { label: '引用', title: '引用', run: () => prefixLines('> ') },
  { label: '代码块', title: '代码块', run: insertCodeBlock },
  {
    label: '表格',
    title: '表格',
    run: () => insertSnippet('| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |')
  },
  { label: '分割线', title: '分割线', run: () => insertSnippet('---') }
];

/* ── 输入、粘贴与超限处理 ─────────────────────────────────────────────── */

/**
 * textarea 输入：超上限时截断并提示（避免静默丢失或保存时才 400）
 *
 * @param event 输入事件
 * @returns 无
 */
function onInput(event: Event): void {
  const el = event.target as HTMLTextAreaElement;
  let next = el.value;
  if (next.length > props.maxLength) {
    next = next.slice(0, props.maxLength);
    el.value = next;
    flashNotice(`已超出 ${props.maxLength} 字上限，超出部分已截断`);
  }
  emit('update:modelValue', next);
}

/* ── 快捷键与缩进 ─────────────────────────────────────────────────────── */

/**
 * Tab / Shift+Tab 缩进（多行按行缩进，单行在光标处插两个空格）
 *
 * @param outdent true = 反缩进
 * @returns 无
 */
function changeIndent(outdent: boolean): void {
  const { start, end } = currentSelection();
  const raw = value.value;
  const multiLine = raw.slice(start, end).includes('\n');
  if (multiLine) {
    const { lineStart, lineEnd } = lineBounds(raw, start, end);
    const segment = raw.slice(lineStart, lineEnd);
    const lines = segment.split('\n').map(line => {
      if (!outdent) return `  ${line}`;
      if (line.startsWith('  ')) return line.slice(2);
      if (line.startsWith('\t')) return line.slice(1);
      if (line.startsWith(' ')) return line.slice(1);
      return line;
    });
    const replacement = lines.join('\n');
    const next = raw.slice(0, lineStart) + replacement + raw.slice(lineEnd);
    applyValue(next, lineStart, lineStart + replacement.length);
    return;
  }
  if (outdent) {
    const before = raw.slice(0, start);
    if (before.endsWith('  ')) applyValue(raw.slice(0, start - 2) + raw.slice(start), start - 2);
    else if (before.endsWith('\t') || before.endsWith(' ')) {
      applyValue(raw.slice(0, start - 1) + raw.slice(start), start - 1);
    }
    return;
  }
  applyValue(raw.slice(0, start) + '  ' + raw.slice(start), start + 2);
}

/**
 * 列表 / 引用自动续行
 *
 * @param event 键盘事件
 * @returns 是否已处理（true = 阻止默认换行）
 */
function continueBlockOnEnter(event: KeyboardEvent): boolean {
  const el = editorRef.value;
  if (!el || event.shiftKey || el.selectionStart !== el.selectionEnd) return false;
  const raw = value.value;
  const start = el.selectionStart;
  const lineStart = raw.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const line = raw.slice(lineStart, start);

  const quoteMatch = line.match(/^(\s*>\s?)(.*)$/);
  if (quoteMatch) {
    event.preventDefault();
    if (!quoteMatch[2].trim()) {
      // 空引用行再回车：退出引用
      const next = raw.slice(0, lineStart) + raw.slice(start);
      applyValue(next, lineStart);
      return true;
    }
    insertAtCursor(`\n${quoteMatch[1]}`);
    return true;
  }

  const listMatch = line.match(/^(\s*)([-+*]|\d+[.)])(\s+)(\[[ xX]\]\s+)?(.*)$/);
  if (!listMatch) return false;
  event.preventDefault();
  const [, indent, marker, gap, task, rest] = listMatch;
  if (!rest.trim()) {
    const next = raw.slice(0, lineStart) + raw.slice(start);
    applyValue(next, lineStart);
    return true;
  }
  let nextMarker = marker;
  if (/\d/.test(marker)) {
    const num = Number.parseInt(marker, 10) || 1;
    nextMarker = `${num + 1}${marker.endsWith(')') ? ')' : '.'}`;
  }
  insertAtCursor(`\n${indent}${nextMarker}${gap}${task ? '[ ] ' : ''}`);
  return true;
}

/** textarea 键盘事件：快捷键 / Tab / 列表续行 */
function onEditorKeydown(event: KeyboardEvent): void {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (mod && !event.altKey && key === 'b') {
    event.preventDefault();
    wrapSelection('**', '**', '粗体');
    return;
  }
  if (mod && !event.altKey && key === 'i') {
    event.preventDefault();
    wrapSelection('*', '*', '斜体');
    return;
  }
  if (mod && !event.altKey && key === 'k') {
    event.preventDefault();
    insertLink();
    return;
  }
  if (event.key === 'Tab') {
    event.preventDefault();
    changeIndent(event.shiftKey);
    return;
  }
  if (event.key === 'Enter' && !mod) {
    continueBlockOnEnter(event);
  }
}

/* ── 全屏编辑 ─────────────────────────────────────────────────────────── */

let previousMode: EditorMode | null = null;
let previousBodyOverflow = '';

function onFullscreenKey(event: KeyboardEvent): void {
  if (!fullscreen.value) return;
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  exitFullscreen();
}

function enterFullscreen(): void {
  if (fullscreen.value) return;
  previousMode = mode.value;
  if (mode.value === 'edit') mode.value = 'split';
  fullscreen.value = true;
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onFullscreenKey, true);
}

function exitFullscreen(): void {
  if (!fullscreen.value) return;
  fullscreen.value = false;
  document.removeEventListener('keydown', onFullscreenKey, true);
  document.body.style.overflow = previousBodyOverflow;
  if (previousMode) mode.value = previousMode;
  previousMode = null;
  void nextTick(() => editorRef.value?.focus());
}

function toggleFullscreen(): void {
  if (fullscreen.value) exitFullscreen();
  else enterFullscreen();
}

/* ── 拖拽调整编辑区高度 ───────────────────────────────────────────────── */

const MIN_STAGE = 200;
const MAX_STAGE = 820;
let resizeCleanup: (() => void) | null = null;

function startResize(event: PointerEvent): void {
  if (fullscreen.value) return;
  event.preventDefault();
  resizing.value = true;
  const startY = event.clientY;
  const startHeight = stageHeight.value;
  const onMove = (ev: PointerEvent): void => {
    const next = startHeight + (ev.clientY - startY);
    stageHeight.value = Math.min(MAX_STAGE, Math.max(MIN_STAGE, next));
  };
  const onUp = (): void => {
    resizing.value = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    resizeCleanup = null;
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  resizeCleanup = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    resizing.value = false;
  };
}

const stageStyle = computed(() => (fullscreen.value ? undefined : { height: `${stageHeight.value}px` }));

onBeforeUnmount(() => {
  if (resizeCleanup) resizeCleanup();
  if (fullscreen.value) {
    document.removeEventListener('keydown', onFullscreenKey, true);
    document.body.style.overflow = previousBodyOverflow;
  }
});
</script>

<template>
  <div
    class="mde"
    :class="{
      'is-fullscreen': fullscreen,
      'is-split': mode === 'split',
      'is-preview': mode === 'preview',
      'is-edit': mode === 'edit',
      'is-resizing': resizing
    }"
  >
    <div class="mde__head">
      <div class="mde__heading">
        <span v-if="fullscreen" class="mde__fulltitle">全屏编辑 · {{ docTitle || 'Markdown 文档' }}</span>
        <span v-else-if="required" class="mde__reqdot" title="必填">必填</span>
      </div>
      <div class="mde__actions">
        <div class="mde__modes" role="tablist" aria-label="编辑视图">
          <button
            type="button"
            role="tab"
            class="mde__mode"
            :class="{ 'is-active': mode === 'edit' }"
            :aria-selected="mode === 'edit'"
            @click="mode = 'edit'"
          >
            编辑
          </button>
          <button
            type="button"
            role="tab"
            class="mde__mode"
            :class="{ 'is-active': mode === 'split' }"
            :aria-selected="mode === 'split'"
            @click="mode = 'split'"
          >
            分栏
          </button>
          <button
            type="button"
            role="tab"
            class="mde__mode"
            :class="{ 'is-active': mode === 'preview' }"
            :aria-selected="mode === 'preview'"
            @click="mode = 'preview'"
          >
            预览
          </button>
        </div>
        <button type="button" class="mde__fullbtn" :title="fullscreen ? '退出全屏（Esc）' : '全屏编辑'" @click="toggleFullscreen">
          <svg v-if="!fullscreen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M8 21v-3a2 2 0 0 0-2-2H3M16 21v-3a2 2 0 0 1 2-2h3" />
          </svg>
          <span>{{ fullscreen ? '退出全屏' : '全屏' }}</span>
        </button>
      </div>
    </div>

    <div v-if="mode !== 'preview'" class="mde__toolbar" role="toolbar" aria-label="Markdown 格式工具栏">
      <button
        v-for="tool in tools"
        :key="tool.label"
        type="button"
        class="mde__tool"
        :title="tool.title"
        @mousedown.prevent
        @click="tool.run"
      >
        {{ tool.label }}
      </button>
    </div>

    <div class="mde__stage" :style="stageStyle">
      <div v-if="mode === 'edit' || mode === 'split'" class="mde__pane mde__pane--edit">
        <textarea
          ref="editorRef"
          class="mde__area"
          :value="value"
          :placeholder="placeholder"
          spellcheck="false"
          aria-label="Markdown 内容"
          @input="onInput"
          @keydown="onEditorKeydown"
        ></textarea>
      </div>
      <div v-if="mode === 'split' || mode === 'preview'" class="mde__pane mde__pane--preview">
        <MarkdownView v-if="value.trim()" :source="value" :show-toc="showToc" />
        <p v-else class="mde__empty">暂无内容，切换到「编辑」写点 Markdown 试试。</p>
      </div>
    </div>

    <div v-if="!fullscreen" class="mde__resize" title="拖拽调整编辑区高度" @pointerdown="startResize"></div>

    <div class="mde__meta">
      <div class="mde__metaleft">
        <span v-if="notice" class="mde__notice">{{ notice }}</span>
        <span v-else-if="required && !value.trim()" class="mde__warn">内容为空（必填）</span>
        <span v-else class="mde__hint">支持标题、列表、任务列表、表格、代码块、引用、链接与图片；原始 HTML 会转义显示</span>
      </div>
      <span class="mde__stats">
        {{ charCount }} / {{ maxLength }} 字
        <template v-if="lineCount"> · {{ lineCount }} 行</template>
        <template v-if="readingMinutes"> · 约 {{ readingMinutes }} 分钟</template>
      </span>
    </div>
  </div>
</template>

<style scoped>
.mde {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  color: var(--mauth-text);
}

.mde.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 3400;
  box-sizing: border-box;
  padding: 14px 18px;
  background: var(--mauth-bg, #f6f7f9);
  overflow: hidden;
}

.mde.is-resizing {
  user-select: none;
}

.mde__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
}

.mde__heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mde__fulltitle {
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mde__reqdot {
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-size: 10.5px;
  line-height: 1.6;
}

.mde__actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.mde__modes {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface-2);
}

.mde__mode {
  height: 24px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.mde__mode:hover {
  color: var(--mauth-text);
}

.mde__mode.is-active {
  background: color-mix(in srgb, var(--mauth-primary) 14%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

.mde__fullbtn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s;
}

.mde__fullbtn:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.mde__fullbtn svg {
  width: 13px;
  height: 13px;
}

.mde__toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
  padding: 4px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface-2);
  overflow-x: auto;
  scrollbar-width: thin;
}

.mde__tool {
  flex: none;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.mde__tool:hover {
  border-color: var(--mauth-border);
  background: var(--mauth-surface);
  color: var(--mauth-text);
}

.mde__stage {
  display: flex;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  flex: none;
}

.mde.is-fullscreen .mde__stage {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.mde.is-split .mde__stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.mde__pane {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
}

.mde__pane--preview {
  padding: 12px 14px;
  overflow: auto;
  scrollbar-width: thin;
}

.mde__area {
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  resize: none;
  border: 0;
  background: transparent;
  color: var(--mauth-text);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12.5px;
  line-height: 1.65;
  tab-size: 2;
  outline: none;
}

.mde__pane--edit:focus-within {
  border-color: var(--mauth-primary);
}

.mde__empty {
  margin: 0;
  padding: 28px 8px;
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

.mde__resize {
  position: relative;
  flex: none;
  height: 10px;
  margin: -4px 0;
  cursor: row-resize;
}

.mde__resize::after {
  content: '';
  position: absolute;
  top: 4px;
  left: 50%;
  width: 36px;
  height: 2px;
  border-radius: 999px;
  background: var(--mauth-border);
  transform: translateX(-50%);
  transition: background-color 0.15s;
}

.mde__resize:hover::after {
  background: var(--mauth-primary);
}

.mde__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
  color: var(--mauth-text-faint);
  font-size: 11px;
  line-height: 1.5;
  flex: none;
}

.mde__metaleft {
  flex: 1 1 240px;
  min-width: 0;
}

.mde__hint,
.mde__notice,
.mde__warn {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mde__notice {
  color: var(--mauth-primary);
}

.mde__warn {
  color: var(--mauth-warn, #d97706);
}

.mde__stats {
  flex: none;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 760px) {
  .mde.is-split .mde__stage {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }

  .mde__pane--preview {
    padding: 10px;
  }

  .mde__hint {
    white-space: normal;
  }
}
</style>
