<script setup lang="ts">
/**
 * 常见问题积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('faq-block').items[]`，手风琴折叠 + 搜索过滤；
 * 答案复用 MarkdownView 安全渲染（支持代码块 / 列表 / 表格）；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import MarkdownView from '../markdown-block/MarkdownView.vue';

const BLOCK_CODE = 'faq-block';

interface FaqItem {
  question: string;
  answer: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const items = computed<FaqItem[]>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        question: String(obj.question ?? '').trim(),
        answer: String(obj.answer ?? '').trim()
      };
    })
    .filter(item => item.question || item.answer);
});

const query = ref('');

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return items.value;
  return items.value.filter(item => `${item.question}\n${item.answer}`.toLowerCase().includes(q));
});

/** 第一条默认展开；搜索时全部展开便于定位 */
const openSet = ref<Record<number, boolean>>({ 0: true });

function isOpen(index: number): boolean {
  if (query.value.trim()) return true;
  return Boolean(openSet.value[index]);
}

function toggle(index: number): void {
  openSet.value = { ...openSet.value, [index]: !isOpen(index) };
}
</script>

<template>
  <section class="faq" aria-label="常见问题">
    <template v-if="items.length">
      <div class="faq__bar">
        <span class="faq__count">{{ filtered.length }} / {{ items.length }} 个问题</span>
        <input
          v-model="query"
          class="faq__search"
          type="search"
          placeholder="搜索问题…"
          aria-label="搜索常见问题"
        />
      </div>

      <div v-if="filtered.length" class="faq__list">
        <section
          v-for="(item, index) in filtered"
          :id="`faq-item-${index + 1}`"
          :key="`${item.question}-${index}`"
          class="faq__item"
          :class="{ 'is-open': isOpen(index) }"
        >
          <button
            type="button"
            class="faq__q"
            :aria-expanded="isOpen(index)"
            :aria-controls="`faq-answer-${index + 1}`"
            @click="toggle(index)"
          >
            <span class="faq__qindex" aria-hidden="true">Q{{ index + 1 }}</span>
            <span class="faq__qtext">{{ item.question || '未填写问题' }}</span>
            <span class="faq__caret" aria-hidden="true"></span>
          </button>
          <div v-show="isOpen(index)" :id="`faq-answer-${index + 1}`" class="faq__answer">
            <MarkdownView v-if="item.answer" :source="item.answer" />
            <p v-else class="faq__noanswer">暂无回答</p>
          </div>
        </section>
      </div>

      <p v-else class="faq__nomatch">没有匹配的问题</p>
    </template>

    <div v-else class="faq__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.faq {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.faq__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.faq__count {
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.faq__search {
  width: 190px;
  max-width: 100%;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font: inherit;
  font-size: 11.5px;
  outline: none;
}

.faq__search:focus {
  border-color: var(--mauth-primary);
}

.faq__list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
  overflow: hidden;
}

.faq__item + .faq__item {
  border-top: 1px solid var(--mauth-border);
}

.faq__q {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  background: transparent;
  color: var(--mauth-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s;
}

.faq__q:hover {
  background: color-mix(in srgb, var(--mauth-primary) 4%, transparent);
}

.faq__qindex {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--mauth-primary) 10%, transparent);
  color: var(--mauth-primary);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10px;
  font-weight: 600;
}

.faq__qtext {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.55;
}

.faq__caret {
  flex: none;
  width: 0;
  height: 0;
  border-top: 4px solid transparent;
  border-bottom: 4px solid transparent;
  border-left: 5px solid var(--mauth-text-faint);
  transition: transform 0.15s;
}

.faq__item.is-open .faq__caret {
  transform: rotate(90deg);
}

.faq__answer {
  padding: 2px 12px 12px 44px;
  border-top: 1px solid color-mix(in srgb, var(--mauth-border) 60%, transparent);
}

.faq__answer :deep(.md) {
  font-size: 13px;
  line-height: 1.65;
}

.faq__noanswer,
.faq__nomatch,
.faq__empty {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 12px;
  line-height: 1.6;
}

.faq__noanswer {
  padding: 8px 0 0;
}

.faq__nomatch,
.faq__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  text-align: center;
}

@media (max-width: 640px) {
  .faq {
    padding: 12px;
  }

  .faq__answer {
    padding-left: 12px;
  }

  .faq__bar {
    flex-wrap: wrap;
  }
}
</style>
