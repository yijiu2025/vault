<script setup lang="ts">
/**
 * 评审打分卡积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('scorecard-block')`，把 items[] 渲染为带进度条的评分卡；
 * 分数解析失败时只显示数字不显示进度条；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'scorecard-block';

interface ScoreItem {
  dimension: string;
  score: string;
  fullScore: string;
  weight: string;
  comment: string;
  ratio: number | null;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const verdict = computed(() => String(other.value.verdict ?? '').trim());
const summary = computed(() => String(other.value.summary ?? '').trim());

/**
 * 解析分值（容许多余文字，如 "8.6 分"）
 * @param raw 原始文本
 * @returns 数值；解析失败返回 null
 */
function parseNumber(raw: string): number | null {
  const m = raw.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

const items = computed<ScoreItem[]>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const score = String(obj.score ?? '').trim();
      const fullScore = String(obj.fullScore ?? '').trim();
      const scoreNum = parseNumber(score);
      const fullNum = parseNumber(fullScore);
      let ratio: number | null = null;
      if (scoreNum !== null && fullNum !== null && fullNum > 0) {
        ratio = Math.max(0, Math.min(1, scoreNum / fullNum));
      }
      return {
        dimension: String(obj.dimension ?? '').trim(),
        score,
        fullScore,
        weight: String(obj.weight ?? '').trim(),
        comment: String(obj.comment ?? '').trim(),
        ratio
      };
    })
    .filter(item => item.dimension || item.score || item.comment);
});

const hasContent = computed(() => Boolean(title.value || verdict.value || items.value.length || summary.value));
</script>

<template>
  <section class="sc" aria-label="评审打分卡">
    <template v-if="hasContent">
      <header v-if="title || verdict" class="sc__head">
        <h3 v-if="title" class="sc__title">{{ title }}</h3>
        <span v-if="verdict" class="sc__verdict">{{ verdict }}</span>
      </header>

      <div v-if="items.length" class="sc__items">
        <article v-for="(item, index) in items" :key="index" class="sc__item">
          <header class="sc__itemhead">
            <strong class="sc__dim">{{ item.dimension || `维度 ${index + 1}` }}</strong>
            <span class="sc__score">
              <b>{{ item.score || '—' }}</b>
              <template v-if="item.fullScore"><i>/ {{ item.fullScore }}</i></template>
            </span>
          </header>
          <div v-if="item.ratio !== null" class="sc__bar" aria-hidden="true">
            <span :style="{ width: `${Math.round(item.ratio * 100)}%` }"></span>
          </div>
          <div v-if="item.weight" class="sc__weight">权重 {{ item.weight }}</div>
          <p v-if="item.comment" class="sc__comment">{{ item.comment }}</p>
        </article>
      </div>

      <p v-if="summary" class="sc__summary">{{ summary }}</p>
    </template>

    <div v-else class="sc__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.sc {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.sc__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.sc__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.sc__verdict {
  padding: 3px 9px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-primary) 11%, transparent);
  color: var(--mauth-primary);
  font-size: 11px;
  font-weight: 650;
}

.sc__items {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}

.sc__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.sc__itemhead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.sc__dim {
  font-size: 12.5px;
  font-weight: 650;
}

.sc__score {
  flex: none;
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sc__score b {
  color: var(--mauth-primary);
  font-size: 16px;
  font-weight: 700;
}

.sc__score i {
  margin-left: 2px;
  font-style: normal;
}

.sc__bar {
  height: 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  overflow: hidden;
}

.sc__bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--mauth-primary);
}

.sc__weight {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

.sc__comment {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.sc__summary {
  margin: 0;
  padding: 9px 11px;
  border-left: 3px solid color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--mauth-primary) 6%, transparent);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.sc__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .sc {
    padding: 12px;
  }

  .sc__items {
    grid-template-columns: 1fr;
  }
}
</style>
