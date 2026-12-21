<script setup lang="ts">
/**
 * Markdown 文档积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('markdown-block')`：
 *   · `documents = [{ title, content }]` 多篇文档切换（兼容旧单字段 content）；
 *   · `toc` 控制是否显示目录（h2–h4 自动生成）。
 * 文档正文交给同目录 MarkdownView 安全渲染；空内容整块不渲染，不带外框。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import MarkdownView from './MarkdownView.vue';
import { docDisplayTitle, downloadMarkdownDoc, normalizeDocuments } from './documents';

const BLOCK_CODE = 'markdown-block';

const props = defineProps<{
  /** 条目上下文（详情页 / 预览上下文统一注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config（本积木不读配置） */
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

/** 可展示的文档（过滤掉正文为空的文档） */
const docs = computed(() =>
  normalizeDocuments(other.value)
    .map((doc, index) => ({ ...doc, index }))
    .filter(doc => doc.content.trim())
);

const showToc = computed(() => Boolean(other.value.toc));
const activeIndex = ref(0);

/** 文档增减时钳制当前选中下标 */
watch(docs, list => {
  if (!list.length) {
    activeIndex.value = 0;
    return;
  }
  if (activeIndex.value >= list.length) activeIndex.value = list.length - 1;
  if (activeIndex.value < 0) activeIndex.value = 0;
});

const activeDoc = computed(() => docs.value[activeIndex.value] ?? null);

/** 下载当前文档为 .md 文件 */
function downloadCurrent(): void {
  if (!activeDoc.value) return;
  downloadMarkdownDoc(activeDoc.value, activeDoc.value.index);
}
</script>

<template>
  <section v-if="activeDoc" class="mdblock" aria-label="Markdown 文档">
    <div class="mdblock__bar">
      <div v-if="docs.length > 1" class="mdblock__tabs" role="tablist" aria-label="Markdown 文档切换">
        <button
          v-for="(doc, index) in docs"
          :key="doc.index"
          type="button"
          role="tab"
          class="mdblock__tab"
          :class="{ 'is-active': index === activeIndex }"
          :aria-selected="index === activeIndex"
          :title="docDisplayTitle(doc, doc.index)"
          @click="activeIndex = index"
        >
          {{ docDisplayTitle(doc, doc.index) }}
        </button>
      </div>
      <span v-else class="mdblock__single" :title="docDisplayTitle(activeDoc, activeDoc.index)">
        {{ docDisplayTitle(activeDoc, activeDoc.index) }}
      </span>
      <button type="button" class="mdblock__download" @click="downloadCurrent">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
        </svg>
        <span>下载 .md</span>
      </button>
    </div>
    <MarkdownView :source="activeDoc.content" :show-toc="showToc" />
  </section>
</template>

<style scoped>
.mdblock {
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.mdblock__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--mauth-border);
}

.mdblock__tabs {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: thin;
}

.mdblock__single {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--mauth-text-mid);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mdblock__download {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s;
}

.mdblock__download:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.mdblock__download svg {
  width: 13px;
  height: 13px;
}

.mdblock__tab {
  flex: none;
  height: 30px;
  max-width: 220px;
  padding: 0 12px;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.mdblock__tab:hover {
  color: var(--mauth-text);
}

.mdblock__tab.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

@media (max-width: 640px) {
  .mdblock {
    padding: 12px;
  }
}
</style>
