<script setup lang="ts">
/**
 * 审核内容通用渲染：把积木字段值（字符串 / 数组 / 对象）递归渲染成可读结构
 *
 * 只做展示：字符串保留换行，数组元素逐项成卡，对象渲染为键值网格；
 * 键名可传 labelMap 映射成中文。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
defineOptions({ name: 'ReviewValue' });

defineProps<{
  value: unknown;
  depth?: number;
  labelMap?: Record<string, string>;
}>();

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}
</script>

<template>
  <div v-if="isEmpty(value)" class="rv-empty">—</div>
  <div v-else-if="typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'" class="rv-text">
    {{ value }}
  </div>
  <template v-else-if="Array.isArray(value)">
    <div v-if="value.length === 0" class="rv-empty">—</div>
    <div v-else-if="value.every(item => item === null || typeof item !== 'object')" class="rv-chips">
      <span v-for="(item, index) in value" :key="index" class="rv-chip">{{ item }}</span>
    </div>
    <div v-else class="rv-list">
      <article v-for="(item, index) in value" :key="index" class="rv-item">
        <ReviewValue :value="item" :depth="(depth || 0) + 1" :label-map="labelMap" />
      </article>
    </div>
  </template>
  <div v-else-if="typeof value === 'object'" class="rv-grid">
    <template v-for="(val, key) in value as Record<string, unknown>" :key="key">
      <div class="rv-key">{{ labelMap?.[String(key)] || key }}</div>
      <div class="rv-val">
        <ReviewValue :value="val" :depth="(depth || 0) + 1" :label-map="labelMap" />
      </div>
    </template>
  </div>
  <div v-else class="rv-text">{{ String(value) }}</div>
</template>

<style scoped>
.rv-empty {
  color: var(--mauth-text-faint, #6b7280);
  font-size: 12px;
}

.rv-text {
  color: var(--mauth-text, #111827);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.rv-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.rv-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--mauth-surface-2, rgba(127, 127, 127, 0.12));
  color: var(--mauth-text-soft, #4b5563);
  font-size: 11px;
}

.rv-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.rv-item {
  padding: 8px 10px;
  border: 1px solid var(--mauth-border, #e5e7eb);
  border-radius: 8px;
  background: var(--mauth-surface-2, rgba(127, 127, 127, 0.06));
}

.rv-grid {
  display: grid;
  grid-template-columns: minmax(78px, max-content) minmax(0, 1fr);
  gap: 5px 10px;
  align-items: start;
}

.rv-key {
  color: var(--mauth-text-soft, #4b5563);
  font-size: 11.5px;
  line-height: 1.65;
  word-break: break-word;
}

.rv-val {
  min-width: 0;
}
</style>
