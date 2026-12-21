<script setup lang="ts">
/**
 * 验收清单积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('checklist-block')`，把 groups[].items 每行解析为
 * `[x]` 已完成 / `[ ]` 或普通文本待办；展示整体进度与分组完成度；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'checklist-block';

interface CheckItem {
  done: boolean;
  text: string;
}
interface CheckGroup {
  title: string;
  items: CheckItem[];
  done: number;
  total: number;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const title = computed(() => String(other.value.title ?? '').trim());

/**
 * 解析 items 文本：每行一条，支持 `[x]` / `[ ]` 前缀与 `- ` 列表前缀
 *
 * @param raw 原始文本
 * @returns 条目列表
 */
function parseItems(raw: unknown): CheckItem[] {
  const lines = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const out: CheckItem[] = [];
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    const m = line.match(/^\[([ xX])\]\s*(.*)$/);
    if (m) {
      const text = m[2].trim();
      if (!text) continue;
      out.push({ done: m[1].toLowerCase() === 'x', text });
    } else {
      out.push({ done: false, text: line });
    }
  }
  return out;
}

const groups = computed<CheckGroup[]>(() => {
  const raw = Array.isArray(other.value.groups) ? other.value.groups : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const items = parseItems(obj.items);
      return {
        title: String(obj.title ?? '').trim(),
        items,
        done: items.filter(item => item.done).length,
        total: items.length
      };
    })
    .filter(group => group.title || group.total > 0);
});

const total = computed(() => groups.value.reduce((sum, group) => sum + group.total, 0));
const doneCount = computed(() => groups.value.reduce((sum, group) => sum + group.done, 0));
const percent = computed(() => (total.value ? Math.round((doneCount.value / total.value) * 100) : 0));

function groupPercent(group: CheckGroup): number {
  return group.total ? Math.round((group.done / group.total) * 100) : 0;
}

const hasContent = computed(() => Boolean(title.value || total.value > 0));
</script>

<template>
  <section class="ck" aria-label="验收清单">
    <template v-if="hasContent">
      <header class="ck__head">
        <div class="ck__heading">
          <h3 v-if="title" class="ck__title">{{ title }}</h3>
          <span class="ck__counts">{{ doneCount }} / {{ total }} 已完成</span>
        </div>
        <span class="ck__percent" :class="{ 'is-done': total > 0 && doneCount === total }">{{ percent }}%</span>
      </header>

      <div class="ck__progress" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
        <span class="ck__progressbar" :style="{ width: `${percent}%` }"></span>
      </div>

      <div v-if="groups.length" class="ck__groups">
        <section v-for="(group, gi) in groups" :key="gi" class="ck__group">
          <header class="ck__grouphead">
            <strong class="ck__grouptitle">{{ group.title || `分组 ${gi + 1}` }}</strong>
            <span class="ck__groupmeta">{{ group.done }} / {{ group.total }}</span>
          </header>
          <div class="ck__gbar" aria-hidden="true">
            <span :style="{ width: `${groupPercent(group)}%` }"></span>
          </div>
          <ul v-if="group.items.length" class="ck__items">
            <li v-for="(item, ii) in group.items" :key="ii" class="ck__item" :class="{ 'is-done': item.done }">
              <input type="checkbox" disabled :checked="item.done" :aria-label="item.text" />
              <span>{{ item.text }}</span>
            </li>
          </ul>
          <p v-else class="ck__noitem">暂无条目</p>
        </section>
      </div>
    </template>

    <div v-else class="ck__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.ck {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.ck__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ck__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  min-width: 0;
}

.ck__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.ck__counts {
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.ck__percent {
  flex: none;
  color: var(--mauth-primary);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ck__percent.is-done {
  color: var(--mauth-ok, #16a34a);
}

.ck__progress {
  height: 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  overflow: hidden;
}

.ck__progressbar {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--mauth-primary);
  transition: width 0.25s ease;
}

.ck__groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}

.ck__group {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.ck__grouphead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.ck__grouptitle {
  color: var(--mauth-text);
  font-size: 12.5px;
  font-weight: 650;
}

.ck__groupmeta {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.ck__gbar {
  height: 4px;
  margin-bottom: 8px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  overflow: hidden;
}

.ck__gbar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: color-mix(in srgb, var(--mauth-primary) 72%, var(--mauth-ok, #16a34a));
}

.ck__items {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ck__item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.55;
}

.ck__item input {
  flex: none;
  width: 13px;
  height: 13px;
  margin: 3px 0 0;
  accent-color: var(--mauth-primary);
  cursor: default;
}

.ck__item.is-done > span {
  color: var(--mauth-text-faint);
  text-decoration: line-through;
}

.ck__noitem {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11.5px;
}

.ck__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .ck {
    padding: 12px;
  }

  .ck__groups {
    grid-template-columns: 1fr;
  }
}
</style>
