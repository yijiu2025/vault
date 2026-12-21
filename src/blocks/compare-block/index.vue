<script setup lang="ts">
/**
 * 方案对比积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('compare-block')` 的 columns / rows / summary，
 * 渲染为 2–3 列对比表；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'compare-block';

interface CompareColumn {
  title: string;
  note: string;
}

interface CompareRow {
  label: string;
  cells: string[];
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

function rowsOf(raw: unknown): Array<Record<string, unknown>> {
  return Array.isArray(raw)
    ? raw.map(entry => (entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : {}))
    : [];
}

const columns = computed<CompareColumn[]>(() =>
  rowsOf(other.value.columns)
    .map(row => ({ title: String(row.title ?? '').trim(), note: String(row.note ?? '').trim() }))
    .filter(col => col.title || col.note)
    .slice(0, 3)
);

const rawRows = computed<CompareRow[]>(() =>
  rowsOf(other.value.rows)
    .map(row => ({
      label: String(row.label ?? '').trim(),
      cells: [String(row.cell1 ?? '').trim(), String(row.cell2 ?? '').trim(), String(row.cell3 ?? '').trim()]
    }))
    .filter(row => row.label || row.cells.some(Boolean))
);

/** 有效列数：以 columns 声明为准，缺省 2 列；若第三列有内容但 columns 只写 2 列，也把第三列展示出来 */
const columnCount = computed(() => {
  const declared = Math.max(columns.value.length, 2);
  if (declared >= 3) return 3;
  const hasThird = rawRows.value.some(row => row.cells[2]);
  return hasThird ? 3 : declared;
});

const headers = computed<CompareColumn[]>(() => {
  const list = columns.value.slice();
  while (list.length < columnCount.value) {
    list.push({ title: `方案 ${String.fromCharCode(65 + list.length)}`, note: '' });
  }
  return list.slice(0, columnCount.value);
});

const rows = computed(() => rawRows.value.map(row => ({ label: row.label, cells: row.cells.slice(0, columnCount.value) })));
const summary = computed(() => String(other.value.summary ?? '').trim());

const hasContent = computed(() => rows.value.length > 0 || summary.value.length > 0);
</script>

<template>
  <section class="cp" aria-label="方案对比">
    <template v-if="hasContent">
      <div v-if="rows.length" class="cp__tablewrap">
        <table class="cp__table" :style="{ minWidth: columnCount >= 3 ? '640px' : '460px' }">
          <thead>
            <tr>
              <th class="cp__corner">对比维度</th>
              <th v-for="(col, index) in headers" :key="index">
                <span class="cp__coltitle">{{ col.title || `方案 ${String.fromCharCode(65 + index)}` }}</span>
                <span v-if="col.note" class="cp__colnote">{{ col.note }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, ri) in rows" :key="ri">
              <th class="cp__label">{{ row.label || '—' }}</th>
              <td v-for="(cell, ci) in row.cells" :key="ci">{{ cell || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="summary" class="cp__summary">
        <strong>结论</strong>
        <span>{{ summary }}</span>
      </p>
    </template>

    <div v-else class="cp__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.cp {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.cp__tablewrap {
  overflow-x: auto;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
}

.cp__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  line-height: 1.6;
}

.cp__table th,
.cp__table td {
  padding: 9px 11px;
  border-bottom: 1px solid var(--mauth-border);
  text-align: left;
  vertical-align: top;
}

.cp__table tbody tr:last-child th,
.cp__table tbody tr:last-child td {
  border-bottom: 0;
}

.cp__table thead th {
  background: var(--mauth-surface-2);
  border-bottom-color: var(--mauth-border);
}

.cp__corner {
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.cp__coltitle {
  display: block;
  color: var(--mauth-text);
  font-size: 12.5px;
  font-weight: 650;
}

.cp__colnote {
  display: block;
  margin-top: 2px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 400;
}

.cp__label {
  width: 110px;
  min-width: 90px;
  background: color-mix(in srgb, var(--mauth-surface-2) 55%, transparent);
  color: var(--mauth-text-mid);
  font-weight: 600;
}

.cp__table td {
  color: var(--mauth-text-mid);
  white-space: pre-wrap;
  word-break: break-word;
}

.cp__table tbody tr:hover td {
  background: color-mix(in srgb, var(--mauth-primary) 4%, transparent);
}

.cp__summary {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  padding: 9px 11px;
  border-left: 3px solid color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--mauth-primary) 6%, transparent);
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.cp__summary strong {
  flex: none;
  color: var(--mauth-primary);
  font-size: 11.5px;
}

.cp__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .cp {
    padding: 12px;
  }
}
</style>
