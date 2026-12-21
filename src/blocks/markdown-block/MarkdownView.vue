<script setup lang="ts">
/**
 * Markdown 展示组件（安全渲染 + 主题排版 + 代码交互 + 目录 + 图片放大）
 *
 * 唯一数据入口是 `source` 字符串；解析 / 转义 / 高亮全部由同目录 markdown.ts 完成，
 * 本组件只负责 v-html 渲染、目录、事件委托（复制 / 行号 / 换行 / 折叠 / 锚点）
 * 以及点击图片打开全站通用 Lightbox。空内容不渲染任何外壳。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import { copyText } from '@/utils/format';
import ImageLightbox from '@/components/ImageLightbox.vue';
import type { LightboxImage } from '@/components/ImageLightbox.vue';
import { renderMarkdownDocument } from './markdown';

const props = withDefaults(
  defineProps<{
    /** Markdown 原文 */
    source: string;
    /** 是否显示目录（h2–h4 自动生成，标题不足 2 个时不显示） */
    showToc?: boolean;
  }>(),
  { showToc: false }
);

/** 组件根节点（目录跳转 / 图片收集限定在本组件内） */
const rootEl = ref<HTMLElement | null>(null);

/** 渲染结果（HTML + 标题清单） */
const documentResult = computed(() => renderMarkdownDocument(props.source ?? ''));
const html = computed(() => documentResult.value.html);

/** 目录条目：仅 h2–h4，至少 2 个标题才显示 */
const tocHeadings = computed(() => {
  if (!props.showToc) return [];
  const list = documentResult.value.headings.filter(item => item.level >= 2 && item.level <= 4);
  return list.length >= 2 ? list : [];
});
const hasToc = computed(() => tocHeadings.value.length > 0);

/* ── 图片 Lightbox ─────────────────────────────────────────────────────── */

const lightboxImages = ref<LightboxImage[]>([]);
const lightboxActive = ref<number | null>(null);

function openImage(image: HTMLImageElement): void {
  const nodes = Array.from(rootEl.value?.querySelectorAll('.md__body img') ?? []) as HTMLImageElement[];
  const images = nodes
    .map((node, index) => ({
      src: node.getAttribute('src') || '',
      name: node.getAttribute('alt') || node.getAttribute('title') || `图片 ${index + 1}`
    }))
    .filter(item => item.src);
  if (!images.length) return;
  const src = image.getAttribute('src') || '';
  const index = images.findIndex(item => item.src === src);
  lightboxImages.value = images;
  lightboxActive.value = index >= 0 ? index : 0;
}

/* ── 按钮反馈定时器 ────────────────────────────────────────────────────── */

const feedbackTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
const activeTimers = new Set<ReturnType<typeof setTimeout>>();

/**
 * 短暂反馈按钮文案（复制 / 复制锚点）
 *
 * @param button 触发按钮
 * @param doneText 成功态文案
 * @param restoreText 恢复态文案
 * @returns 无
 */
function flashButton(button: HTMLElement, doneText: string, restoreText: string): void {
  button.textContent = doneText;
  button.classList.add('is-copied');
  const prev = feedbackTimers.get(button);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    button.textContent = restoreText;
    button.classList.remove('is-copied');
    feedbackTimers.delete(button);
    activeTimers.delete(timer);
  }, 1600);
  feedbackTimers.set(button, timer);
  activeTimers.add(timer);
}

/* ── 事件委托：复制 / 代码视图开关 / 复制锚点 / 图片放大 ─────────────────── */

/**
 * 点击事件委托（v-html 内容不绑事件）
 *
 * @param event 点击事件
 * @returns 无
 */
async function onMarkdownClick(event: MouseEvent): Promise<void> {
  const target = event.target as HTMLElement | null;
  if (!target) return;

  const actionEl = target.closest<HTMLElement>('[data-md-action]');
  if (actionEl) {
    const action = actionEl.getAttribute('data-md-action');
    const codeBlock = actionEl.closest<HTMLElement>('.md-code');

    if (action === 'copy' && codeBlock) {
      const code = codeBlock.querySelector('pre:not(.md-code__gutter) code')?.textContent ?? '';
      if (!code) return;
      const ok = await copyText(code);
      if (ok) flashButton(actionEl, '已复制', '复制');
      return;
    }

    if (action === 'wrap' && codeBlock) {
      const on = codeBlock.classList.toggle('is-wrap');
      actionEl.classList.toggle('is-on', on);
      return;
    }

    if (action === 'lines' && codeBlock) {
      const on = codeBlock.classList.toggle('is-lines');
      actionEl.classList.toggle('is-on', on);
      return;
    }

    if (action === 'collapse' && codeBlock) {
      const collapsed = codeBlock.classList.toggle('is-collapsed');
      actionEl.textContent = collapsed ? '展开' : '收起';
      actionEl.classList.toggle('is-on', !collapsed);
      return;
    }

    if (action === 'copy-anchor') {
      const id = actionEl.getAttribute('data-anchor') || '';
      if (!id) return;
      const link = `${window.location.href.split('#')[0]}#${id}`;
      const ok = await copyText(link);
      if (ok) flashButton(actionEl, '✓', '#');
      return;
    }
  }

  if (target.tagName === 'IMG' && target.closest('.md__body')) {
    openImage(target as HTMLImageElement);
  }
}

/**
 * 目录点击：组件内查找锚点并平滑滚动（不触发整页刷新）
 *
 * @param id 标题锚点 id
 * @param event 点击事件
 * @returns 无
 */
function onTocClick(id: string, event: MouseEvent): void {
  event.preventDefault();
  const el = rootEl.value?.querySelector<HTMLElement>(`[id="${id}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    window.history.replaceState(null, '', `#${id}`);
  } catch {
    /* file:// 或受限环境忽略 */
  }
}

onBeforeUnmount(() => {
  for (const timer of activeTimers) clearTimeout(timer);
  activeTimers.clear();
});
</script>

<template>
  <div v-if="html" ref="rootEl" class="md" @click="onMarkdownClick">
    <div class="md__layout" :class="{ 'has-toc': hasToc }">
      <aside v-if="hasToc" class="md-toc" aria-label="目录">
        <div class="md-toc__title">目录</div>
        <nav class="md-toc__list">
          <a
            v-for="item in tocHeadings"
            :key="item.id"
            class="md-toc__link"
            :class="`md-toc__link--h${item.level}`"
            :href="`#${item.id}`"
            @click="onTocClick(item.id, $event)"
          >
            {{ item.text }}
          </a>
        </nav>
      </aside>

      <div class="md__main">
        <div class="md__body" v-html="html"></div>
      </div>
    </div>

    <ImageLightbox :images="lightboxImages" v-model:active="lightboxActive" />
  </div>
</template>

<style scoped>
.md {
  container-type: inline-size;
  min-width: 0;
  color: var(--mauth-text);
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.md__layout {
  min-width: 0;
}

.md__layout.has-toc {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 210px;
  grid-template-areas: 'main toc';
  gap: 24px;
  align-items: start;
}

.md__main {
  grid-area: main;
  min-width: 0;
}

.md-toc {
  grid-area: toc;
  position: sticky;
  top: 84px;
  max-height: calc(100vh - 120px);
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface-2);
  scrollbar-width: thin;
}

.md-toc__title {
  margin-bottom: 6px;
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.md-toc__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.md-toc__link {
  display: block;
  padding: 3px 6px;
  border-radius: 5px;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.5;
  text-decoration: none;
  transition:
    color 0.15s,
    background-color 0.15s;
}

.md-toc__link:hover {
  background: color-mix(in srgb, var(--mauth-primary) 10%, transparent);
  color: var(--mauth-primary);
}

.md-toc__link--h3 {
  padding-left: 16px;
  font-size: 11.5px;
}

.md-toc__link--h4 {
  padding-left: 26px;
  color: var(--mauth-text-faint);
  font-size: 11px;
}

.md__body :deep(:first-child) {
  margin-top: 0;
}

.md__body :deep(:last-child) {
  margin-bottom: 0;
}

/* ── 标题与锚点 ── */

.md :deep(h1),
.md :deep(h2),
.md :deep(h3),
.md :deep(h4),
.md :deep(h5),
.md :deep(h6) {
  margin: 22px 0 10px;
  color: var(--mauth-text);
  font-weight: 650;
  line-height: 1.35;
  scroll-margin-top: 84px;
}

.md :deep(h1) {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--mauth-border);
  font-size: 24px;
}

.md :deep(h2) {
  padding-bottom: 6px;
  border-bottom: 1px solid color-mix(in srgb, var(--mauth-border) 72%, transparent);
  font-size: 19px;
}

.md :deep(h3) {
  font-size: 16px;
}

.md :deep(h4) {
  font-size: 14.5px;
}

.md :deep(h5) {
  font-size: 13.5px;
}

.md :deep(h6) {
  color: var(--mauth-text-mid);
  font-size: 13px;
}

.md :deep(.md-anchor) {
  margin-left: 6px;
  padding: 0 4px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mauth-text-faint);
  font: inherit;
  font-size: 0.72em;
  font-weight: 500;
  vertical-align: middle;
  opacity: 0;
  cursor: pointer;
  transition:
    opacity 0.15s,
    color 0.15s,
    background-color 0.15s;
}

.md :deep(h1:hover .md-anchor),
.md :deep(h2:hover .md-anchor),
.md :deep(h3:hover .md-anchor),
.md :deep(h4:hover .md-anchor),
.md :deep(h5:hover .md-anchor),
.md :deep(h6:hover .md-anchor),
.md :deep(.md-anchor:focus-visible),
.md :deep(.md-anchor.is-copied) {
  opacity: 1;
}

.md :deep(.md-anchor:hover) {
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
}

.md :deep(.md-anchor.is-copied) {
  color: var(--mauth-ok, #16a34a);
}

/* ── 段落与行内 ── */

.md :deep(p) {
  margin: 0 0 12px;
}

.md :deep(a) {
  color: var(--mauth-primary);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  word-break: break-all;
}

.md :deep(a:hover) {
  text-decoration-thickness: 2px;
}

.md :deep(strong) {
  color: var(--mauth-text);
  font-weight: 650;
}

.md :deep(em) {
  font-style: italic;
}

.md :deep(del) {
  color: var(--mauth-text-faint);
  text-decoration: line-through;
}

.md :deep(code) {
  padding: 1px 5px;
  border: 1px solid var(--mauth-border);
  border-radius: 4px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 0.9em;
}

/* ── 代码块（深色底，亮/暗主题一致） ── */

.md :deep(.md-code) {
  margin: 14px 0;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: #15171c;
  color: #e6e8ee;
  overflow: hidden;
}

.md :deep(.md-code__bar) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 10px 6px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.md :deep(.md-code__lang) {
  overflow: hidden;
  color: rgba(255, 255, 255, 0.56);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.4;
  text-overflow: ellipsis;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.md :deep(.md-code__tools) {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 4px;
}

.md :deep(.md-code__btn),
.md :deep(.md-code__copy) {
  flex: none;
  height: 22px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 5px;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.md :deep(.md-code__btn:hover),
.md :deep(.md-code__copy:hover) {
  border-color: rgba(255, 255, 255, 0.42);
  color: #fff;
}

.md :deep(.md-code__btn.is-on),
.md :deep(.md-code__copy.is-copied) {
  border-color: transparent;
  background: var(--mauth-primary, #6366f1);
  color: #fff;
}

.md :deep(.md-code__body) {
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  scrollbar-width: thin;
}

.md :deep(.md-code__gutter) {
  display: none;
  flex: none;
  margin: 0;
  padding: 12px 8px 12px 12px;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.025);
  color: rgba(255, 255, 255, 0.32);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12.5px;
  line-height: 1.65;
  text-align: right;
  user-select: none;
  white-space: pre;
}

.md :deep(.md-code.is-lines .md-code__gutter) {
  display: block;
}

.md :deep(.md-code__body > pre:not(.md-code__gutter)) {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  background: transparent;
  color: inherit;
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12.5px;
  line-height: 1.65;
  tab-size: 2;
  white-space: pre;
  scrollbar-width: thin;
}

.md :deep(.md-code__body > pre code) {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font-size: inherit;
  white-space: pre;
}

/* 自动换行 */
.md :deep(.md-code.is-wrap .md-code__gutter) {
  display: none;
}

.md :deep(.md-code.is-wrap .md-code__body > pre:not(.md-code__gutter)) {
  overflow-x: hidden;
}

.md :deep(.md-code.is-wrap .md-code__body > pre code) {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* 长代码折叠 */
.md :deep(.md-code.is-collapsed .md-code__body) {
  position: relative;
  max-height: 300px;
  overflow: hidden;
}

.md :deep(.md-code.is-collapsed .md-code__body::after) {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 44px;
  background: linear-gradient(180deg, transparent, #15171c);
  pointer-events: none;
}

/* 轻量高亮 token */
.md :deep(.md-tok-kw) {
  color: #c792ea;
}

.md :deep(.md-tok-string) {
  color: #c3e88d;
}

.md :deep(.md-tok-comment) {
  color: #6b7280;
  font-style: italic;
}

.md :deep(.md-tok-number) {
  color: #f78c6c;
}

.md :deep(.md-tok-fn) {
  color: #82aaff;
}

.md :deep(.md-tok-tag) {
  color: #f07178;
}

.md :deep(.md-tok-attr) {
  color: #ffcb6b;
}

.md :deep(.md-tok-var) {
  color: #89ddff;
}

/* ── 引用 ── */

.md :deep(blockquote) {
  margin: 12px 0;
  padding: 6px 14px;
  border-left: 3px solid color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--mauth-primary) 5%, transparent);
  color: var(--mauth-text-mid);
}

.md :deep(blockquote > :last-child) {
  margin-bottom: 0;
}

.md :deep(blockquote blockquote) {
  margin: 8px 0;
}

/* ── 列表 ── */

.md :deep(ul),
.md :deep(ol) {
  margin: 0 0 12px;
  padding-left: 1.55em;
}

.md :deep(li) {
  margin: 4px 0;
}

.md :deep(li > ul),
.md :deep(li > ol) {
  margin: 4px 0 0;
}

.md :deep(li > p) {
  margin: 4px 0;
}

.md :deep(li.md-task) {
  position: relative;
  margin-left: -1.4em;
  padding-left: 1.45em;
  list-style: none;
}

.md :deep(li.md-task > input[type='checkbox']) {
  position: absolute;
  top: 0.36em;
  left: 0;
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: var(--mauth-primary);
  cursor: default;
}

/* ── 表格 ── */

.md :deep(.md-table) {
  margin: 14px 0;
  overflow-x: auto;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
}

.md :deep(.md-table table) {
  width: 100%;
  min-width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  line-height: 1.55;
}

.md :deep(.md-table th),
.md :deep(.md-table td) {
  padding: 8px 12px;
  border-bottom: 1px solid var(--mauth-border);
  text-align: left;
  vertical-align: top;
}

.md :deep(.md-table th) {
  background: var(--mauth-surface-2);
  color: var(--mauth-text);
  font-weight: 600;
  white-space: nowrap;
}

.md :deep(.md-table tbody tr:last-child td) {
  border-bottom: 0;
}

.md :deep(.md-table tbody tr:hover td) {
  background: color-mix(in srgb, var(--mauth-primary) 4%, transparent);
}

/* ── 其他块级 ── */

.md :deep(hr) {
  height: 1px;
  margin: 20px 0;
  border: 0;
  background: var(--mauth-border);
}

.md :deep(img) {
  max-width: 100%;
  height: auto;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  vertical-align: middle;
  cursor: zoom-in;
}

/* 容器查询：分栏预览 / 窄弹窗里自动收成上下布局，不挤压正文 */
@container (max-width: 760px) {
  .md__layout.has-toc {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'toc'
      'main';
    gap: 14px;
  }

  .md-toc {
    position: static;
    max-height: none;
  }
}

@media (max-width: 640px) {
  .md {
    font-size: 13.5px;
    line-height: 1.68;
  }

  .md :deep(h1) {
    font-size: 21px;
  }

  .md :deep(h2) {
    font-size: 17.5px;
  }

  .md :deep(h3) {
    font-size: 15.5px;
  }

  .md :deep(.md-table th),
  .md :deep(.md-table td) {
    padding: 6px 8px;
    font-size: 12.5px;
  }

  .md :deep(.md-code__body > pre:not(.md-code__gutter)) {
    padding: 10px 12px;
    font-size: 12px;
  }

  .md :deep(.md-code__btn),
  .md :deep(.md-code__copy) {
    padding: 0 6px;
    font-size: 10.5px;
  }
}
</style>
