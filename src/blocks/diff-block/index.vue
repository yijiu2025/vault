<script setup lang="ts">
/**
 * 代码对比积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('diff-block')` 的 before / after，计算行级 LCS 统一 diff，
 * 展示行号与增删高亮；支持复制新版代码；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'diff-block';

interface DiffLine {
  type: 'ctx' | 'add' | 'del';
  oldNo: number;
  newNo: number;
  text: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const field = (key: string): string => {
  const value = other.value[key];
  return typeof value === 'string' ? value : '';
};

const title = computed(() => field('title').trim());
const language = computed(() => field('language').trim());
const beforeLabel = computed(() => field('beforeLabel').trim() || '修改前');
const afterLabel = computed(() => field('afterLabel').trim() || '修改后');
const before = computed(() => field('before'));
const after = computed(() => field('after'));
const note = computed(() => field('note').trim());

const hasContent = computed(() => Boolean(before.value.trim() || after.value.trim()));

/**
 * 行级 LCS diff（行数乘积过大时退化为整段删除 + 整段新增，避免内存暴涨）
 *
 * @param a 修改前文本
 * @param b 修改后文本
 * @returns 统一 diff 行数组
 */
function computeDiff(aText: string, bText: string): DiffLine[] {
  const a = aText.replace(/\r\n?/g, '\n').split('\n');
  const b = bText.replace(/\r\n?/g, '\n').split('\n');
  // 去掉末尾空行造成的无意义差异
  if (a.length && a[a.length - 1] === '') a.pop();
  if (b.length && b[b.length - 1] === '') b.pop();
  const m = a.length;
  const n = b.length;
  const out: DiffLine[] = [];

  if (m * n > 160000) {
    a.forEach((line, i) => out.push({ type: 'del', oldNo: i + 1, newNo: 0, text: line }));
    b.forEach((line, j) => out.push({ type: 'add', oldNo: 0, newNo: j + 1, text: line }));
    return out;
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'ctx', oldNo: i + 1, newNo: j + 1, text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', oldNo: i + 1, newNo: 0, text: a[i] });
      i += 1;
    } else {
      out.push({ type: 'add', oldNo: 0, newNo: j + 1, text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    out.push({ type: 'del', oldNo: i + 1, newNo: 0, text: a[i] });
    i += 1;
  }
  while (j < n) {
    out.push({ type: 'add', oldNo: 0, newNo: j + 1, text: b[j] });
    j += 1;
  }
  return out;
}

const diffLines = computed(() => computeDiff(before.value, after.value));
const addedCount = computed(() => diffLines.value.filter(line => line.type === 'add').length);
const removedCount = computed(() => diffLines.value.filter(line => line.type === 'del').length);

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyAfter(): Promise<void> {
  if (!after.value) return;
  const ok = await copyText(after.value);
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
  <section class="df" aria-label="代码对比">
    <template v-if="hasContent">
      <header class="df__head">
        <div class="df__heading">
          <h3 v-if="title" class="df__title">{{ title }}</h3>
          <span v-if="language" class="df__lang">{{ language }}</span>
        </div>
        <div class="df__stats">
          <span class="df__stat df__stat--add">+{{ addedCount }}</span>
          <span class="df__stat df__stat--del">-{{ removedCount }}</span>
          <button v-if="after" type="button" class="df__copy" :class="{ 'is-copied': copied }" @click="copyAfter">
            {{ copied ? '已复制' : '复制新版' }}
          </button>
        </div>
      </header>

      <div class="df__labels">
        <span class="df__label df__label--before">{{ beforeLabel }}</span>
        <span class="df__label df__label--after">{{ afterLabel }}</span>
      </div>

      <div class="df__frame">
        <div class="df__rows" role="table" aria-label="代码差异">
          <div
            v-for="(line, index) in diffLines"
            :key="index"
            class="df__row"
            :class="`df__row--${line.type}`"
            role="row"
          >
            <span class="df__no">{{ line.oldNo || '' }}</span>
            <span class="df__no">{{ line.newNo || '' }}</span>
            <span class="df__sign" aria-hidden="true">{{ line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' ' }}</span>
            <code class="df__text">{{ line.text || ' ' }}</code>
          </div>
        </div>
      </div>

      <p v-if="note" class="df__note">{{ note }}</p>
    </template>

    <div v-else class="df__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.df {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.df__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.df__heading {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.df__title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
}

.df__lang {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10.5px;
  text-transform: uppercase;
}

.df__stats {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.df__stat {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.df__stat--add {
  color: var(--mauth-ok, #16a34a);
}

.df__stat--del {
  color: var(--mauth-danger, #d03050);
}

.df__copy {
  height: 26px;
  padding: 0 9px;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.df__copy:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.df__copy.is-copied {
  border-color: transparent;
  background: var(--mauth-ok, #16a34a);
  color: #fff;
}

.df__labels {
  display: flex;
  gap: 8px;
  font-size: 10.5px;
  color: var(--mauth-text-faint);
}

.df__label {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--mauth-surface-2);
}

.df__label--before::before {
  content: '− ';
  color: var(--mauth-danger, #d03050);
}

.df__label--after::before {
  content: '+ ';
  color: var(--mauth-ok, #16a34a);
}

.df__frame {
  overflow: auto;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: #15171c;
  color: #e6e8ee;
  scrollbar-width: thin;
}

.df__rows {
  min-width: max-content;
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 1.65;
}

.df__row {
  display: flex;
  align-items: stretch;
}

.df__row--add {
  background: rgba(34, 197, 94, 0.13);
  color: #d7f5df;
}

.df__row--del {
  background: rgba(239, 68, 68, 0.13);
  color: #ffd7d7;
}

.df__no {
  flex: none;
  width: 34px;
  padding: 0 6px;
  border-right: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(255, 255, 255, 0.025);
  color: rgba(255, 255, 255, 0.34);
  font-size: 11px;
  text-align: right;
  user-select: none;
}

.df__sign {
  flex: none;
  width: 22px;
  color: rgba(255, 255, 255, 0.42);
  text-align: center;
  user-select: none;
}

.df__row--add .df__sign {
  color: #4ade80;
}

.df__row--del .df__sign {
  color: #f87171;
}

.df__text {
  display: block;
  padding: 0 12px 0 4px;
  color: inherit;
  font: inherit;
  white-space: pre;
}

.df__note {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.df__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .df {
    padding: 12px;
  }
}
</style>
