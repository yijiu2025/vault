<script setup lang="ts">
/**
 * 代码片段积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('code-block').files[]`（name / language / code / note），
 * 多文件标签切换；代码高亮复用 markdown-block 的安全 tokenizer，支持行号与复制。
 * 不请求接口，空内容显示空态占位。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';
import { highlightCodeParts } from '../markdown-block/markdown';

const BLOCK_CODE = 'code-block';

interface CodeFile {
  name: string;
  language: string;
  code: string;
  note: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const files = computed<CodeFile[]>(() => {
  const raw = Array.isArray(other.value.files) ? other.value.files : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        name: String(obj.name ?? '').trim(),
        language: String(obj.language ?? '').trim(),
        code: typeof obj.code === 'string' ? obj.code : '',
        note: String(obj.note ?? '').trim()
      };
    })
    .filter(file => file.code.trim());
});

const activeIndex = ref(0);

watch(files, list => {
  if (!list.length) {
    activeIndex.value = 0;
    return;
  }
  if (activeIndex.value >= list.length) activeIndex.value = list.length - 1;
  if (activeIndex.value < 0) activeIndex.value = 0;
});

const activeFile = computed(() => files.value[activeIndex.value] ?? null);

const highlighted = computed(() => highlightCodeParts(activeFile.value?.code ?? '', activeFile.value?.language ?? ''));
const gutter = computed(() =>
  highlighted.value.lineCount > 1
    ? Array.from({ length: highlighted.value.lineCount }, (_v, i) => i + 1).join('\n')
    : ''
);

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyCode(): Promise<void> {
  if (!activeFile.value) return;
  const ok = await copyText(activeFile.value.code);
  if (!ok) return;
  copied.value = true;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, 1600);
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer);
});
</script>

<template>
  <section class="cb" aria-label="代码片段">
    <template v-if="activeFile">
      <div v-if="files.length > 1" class="cb__tabs" role="tablist" aria-label="代码文件切换">
        <button
          v-for="(file, index) in files"
          :key="`${file.name}-${index}`"
          type="button"
          role="tab"
          class="cb__tab"
          :class="{ 'is-active': index === activeIndex }"
          :aria-selected="index === activeIndex"
          @click="activeIndex = index"
        >
          {{ file.name || `文件 ${index + 1}` }}
        </button>
      </div>

      <div class="cb__frame">
        <div class="cb__bar">
          <span class="cb__lang">{{ activeFile.language || 'text' }}</span>
          <span class="cb__name">{{ activeFile.name || `文件 ${activeIndex + 1}` }}</span>
          <button type="button" class="cb__copy" :class="{ 'is-copied': copied }" @click="copyCode">
            {{ copied ? '已复制' : '复制' }}
          </button>
        </div>
        <div class="cb__body">
          <pre v-if="gutter" class="cb__gutter" aria-hidden="true">{{ gutter }}</pre>
          <pre class="cb__code"><code v-html="highlighted.html"></code></pre>
        </div>
      </div>

      <p v-if="activeFile.note" class="cb__note">{{ activeFile.note }}</p>
    </template>

    <div v-else class="cb__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.cb {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.cb__tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: thin;
}

.cb__tab {
  flex: none;
  height: 28px;
  max-width: 200px;
  padding: 0 10px;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.cb__tab.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

.cb__frame {
  min-width: 0;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: #15171c;
  color: #e6e8ee;
}

.cb__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px 6px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.cb__lang {
  flex: none;
  color: rgba(255, 255, 255, 0.56);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.cb__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.72);
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cb__copy {
  flex: none;
  height: 22px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 5px;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.cb__copy:hover {
  border-color: rgba(255, 255, 255, 0.4);
  color: #fff;
}

.cb__copy.is-copied {
  border-color: transparent;
  background: var(--mauth-primary, #6366f1);
  color: #fff;
}

.cb__body {
  display: flex;
  align-items: stretch;
  overflow-x: auto;
  scrollbar-width: thin;
}

.cb__gutter {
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

.cb__code {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12.5px;
  line-height: 1.65;
  tab-size: 2;
  white-space: pre;
}

.cb__code :deep(code) {
  color: inherit;
  white-space: pre;
}

.cb__code :deep(.md-tok-kw) {
  color: #c792ea;
}

.cb__code :deep(.md-tok-string) {
  color: #c3e88d;
}

.cb__code :deep(.md-tok-comment) {
  color: #6b7280;
  font-style: italic;
}

.cb__code :deep(.md-tok-number) {
  color: #f78c6c;
}

.cb__code :deep(.md-tok-fn) {
  color: #82aaff;
}

.cb__code :deep(.md-tok-tag) {
  color: #f07178;
}

.cb__code :deep(.md-tok-attr) {
  color: #ffcb6b;
}

.cb__code :deep(.md-tok-var) {
  color: #89ddff;
}

.cb__note {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.cb__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}
</style>
