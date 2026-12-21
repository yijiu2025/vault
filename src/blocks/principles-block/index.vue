<script setup lang="ts">
/**
 * 原则铁律积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('principles-block')`，把 principles[] 渲染为编号原则卡；
 * 不请求接口、不判身份。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'principles-block';

interface Principle {
  no: string;
  title: string;
  rule: string;
  why: string;
  example: string;
  antiPattern: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const subtitle = computed(() => String(other.value.subtitle ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

const principles = computed<Principle[]>(() => {
  const raw = Array.isArray(other.value.principles) ? other.value.principles : [];
  return raw
    .map((entry, index) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        no: String(obj.no ?? '').trim() || String(index + 1).padStart(2, '0'),
        title: String(obj.title ?? '').trim(),
        rule: String(obj.rule ?? '').trim(),
        why: String(obj.why ?? '').trim(),
        example: String(obj.example ?? '').trim(),
        antiPattern: String(obj.antiPattern ?? '').trim()
      };
    })
    .filter(item => item.title || item.rule);
});

const hasContent = computed(() => Boolean(title.value || subtitle.value || principles.value.length || note.value));
</script>

<template>
  <section class="pr" aria-label="原则铁律">
    <template v-if="hasContent">
      <header v-if="title || subtitle" class="pr__head">
        <h3 v-if="title" class="pr__title">{{ title }}</h3>
        <p v-if="subtitle" class="pr__sub">{{ subtitle }}</p>
      </header>

      <ol v-if="principles.length" class="pr__list">
        <li v-for="(item, index) in principles" :key="index" class="pr__card">
          <div class="pr__top">
            <span class="pr__no" aria-hidden="true">{{ item.no }}</span>
            <strong class="pr__name">{{ item.title || `原则 ${index + 1}` }}</strong>
          </div>
          <p v-if="item.rule" class="pr__rule">{{ item.rule }}</p>
          <p v-if="item.why" class="pr__why"><span>为什么</span>{{ item.why }}</p>
          <div v-if="item.example || item.antiPattern" class="pr__pair">
            <p v-if="item.example" class="pr__example"><span>正例</span>{{ item.example }}</p>
            <p v-if="item.antiPattern" class="pr__anti"><span>反例</span>{{ item.antiPattern }}</p>
          </div>
        </li>
      </ol>

      <p v-if="note" class="pr__note">{{ note }}</p>
    </template>

    <div v-else class="pr__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.pr {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.pr__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pr__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.pr__sub {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.pr__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pr__card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.pr__top {
  display: flex;
  align-items: center;
  gap: 9px;
}

.pr__no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 26px;
  height: 22px;
  padding: 0 6px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.pr__name {
  font-size: 13px;
  font-weight: 650;
}

.pr__rule {
  margin: 0;
  color: var(--mauth-text);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.pr__why {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.pr__why span {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 600;
}

.pr__pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.pr__example,
.pr__anti {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.pr__example {
  border-left: 2px solid color-mix(in srgb, var(--mauth-ok, #16a34a) 55%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 6%, transparent);
  color: var(--mauth-text-mid);
}

.pr__anti {
  border-left: 2px solid color-mix(in srgb, var(--mauth-danger, #dc2626) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-danger, #dc2626) 5%, transparent);
  color: var(--mauth-text-mid);
}

.pr__example span,
.pr__anti span {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 650;
}

.pr__note {
  margin: 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.pr__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .pr {
    padding: 12px;
  }
}
</style>
