<script setup lang="ts">
/**
 * 属性规格表积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('props-table').rows[]`，按 group 分组（props/events/slots/cssVar/method 等），
 * 支持分组标签、搜索过滤、点击复制名称；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'props-table';

interface SpecRow {
  group: string;
  name: string;
  type: string;
  default: string;
  required: string;
  description: string;
}

const GROUP_LABEL: Record<string, string> = {
  props: '属性',
  prop: '属性',
  events: '事件',
  event: '事件',
  emits: '事件',
  slots: '插槽',
  slot: '插槽',
  cssVar: 'CSS 变量',
  cssVars: 'CSS 变量',
  method: '方法',
  methods: '方法',
  api: 'API',
  params: '参数'
};

function groupLabel(raw: string): string {
  return GROUP_LABEL[raw] || raw || '规格';
}

function isRequiredText(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === '是' || v === 'true' || v === 'yes' || v === '必填' || v === 'y';
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const rows = computed<SpecRow[]>(() => {
  const raw = Array.isArray(other.value.rows) ? other.value.rows : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        group: String(obj.group ?? '').trim() || 'props',
        name: String(obj.name ?? '').trim(),
        type: String(obj.type ?? '').trim(),
        default: String(obj.default ?? '').trim(),
        required: String(obj.required ?? '').trim(),
        description: String(obj.description ?? '').trim()
      };
    })
    .filter(row => row.name);
});

const groups = computed(() => {
  const seen: string[] = [];
  for (const row of rows.value) if (!seen.includes(row.group)) seen.push(row.group);
  return seen;
});

const activeGroup = ref('all');
const query = ref('');

watch(groups, list => {
  if (activeGroup.value !== 'all' && !list.includes(activeGroup.value)) activeGroup.value = 'all';
});

const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return rows.value.filter(row => {
    if (activeGroup.value !== 'all' && row.group !== activeGroup.value) return false;
    if (!q) return true;
    return [row.name, row.type, row.default, row.description].some(text => text.toLowerCase().includes(q));
  });
});

const copiedKey = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyName(row: SpecRow, index: number): Promise<void> {
  const ok = await copyText(row.name);
  if (!ok) return;
  const key = `${row.group}#${row.name}#${index}`;
  copiedKey.value = key;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedKey.value = '';
  }, 1500);
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer);
});
</script>

<template>
  <section class="pt" aria-label="属性规格表">
    <template v-if="rows.length">
      <div class="pt__toolbar">
        <div class="pt__groups" role="tablist" aria-label="规格分组">
          <button
            type="button"
            role="tab"
            class="pt__group"
            :class="{ 'is-active': activeGroup === 'all' }"
            :aria-selected="activeGroup === 'all'"
            @click="activeGroup = 'all'"
          >
            全部 <span>{{ rows.length }}</span>
          </button>
          <button
            v-for="group in groups"
            :key="group"
            type="button"
            role="tab"
            class="pt__group"
            :class="{ 'is-active': activeGroup === group }"
            :aria-selected="activeGroup === group"
            @click="activeGroup = group"
          >
            {{ groupLabel(group) }}
            <span>{{ rows.filter(row => row.group === group).length }}</span>
          </button>
        </div>
        <input
          v-model="query"
          class="pt__search"
          type="search"
          placeholder="筛选属性 / 说明…"
          aria-label="筛选属性规格"
        />
      </div>

      <div v-if="filteredRows.length" class="pt__tablewrap">
        <table class="pt__table">
          <thead>
            <tr>
              <th>名称</th>
              <th>类型</th>
              <th>默认值</th>
              <th>必填</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in filteredRows" :key="`${row.group}-${row.name}-${index}`">
              <td class="pt__name-cell">
                <button
                  type="button"
                  class="pt__name"
                  :class="{ 'is-copied': copiedKey === `${row.group}#${row.name}#${index}` }"
                  :title="`复制 ${row.name}`"
                  @click="copyName(row, index)"
                >
                  <code>{{ row.name }}</code>
                  <span class="pt__copy">{{ copiedKey === `${row.group}#${row.name}#${index}` ? '已复制' : '复制' }}</span>
                </button>
              </td>
              <td>
                <code v-if="row.type" class="pt__type">{{ row.type }}</code>
                <span v-else class="pt__dash">—</span>
              </td>
              <td>
                <code v-if="row.default" class="pt__default">{{ row.default }}</code>
                <span v-else class="pt__dash">—</span>
              </td>
              <td>
                <span class="pt__req" :class="{ 'is-on': isRequiredText(row.required) }">
                  {{ isRequiredText(row.required) ? '必填' : '选填' }}
                </span>
              </td>
              <td class="pt__desc">{{ row.description || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="pt__nomatch">没有匹配的规格项</p>
    </template>

    <div v-else class="pt__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.pt {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.pt__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pt__groups {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.pt__group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}

.pt__group span {
  color: var(--mauth-text-faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.pt__group.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

.pt__search {
  width: 180px;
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

.pt__search:focus {
  border-color: var(--mauth-primary);
}

.pt__tablewrap {
  overflow-x: auto;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
  scrollbar-width: thin;
}

.pt__table {
  width: 100%;
  min-width: 620px;
  border-collapse: collapse;
  font-size: 12.5px;
  line-height: 1.55;
}

.pt__table th,
.pt__table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--mauth-border);
  text-align: left;
  vertical-align: top;
}

.pt__table th {
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.pt__table tbody tr:last-child td {
  border-bottom: 0;
}

.pt__table tbody tr:hover td {
  background: color-mix(in srgb, var(--mauth-primary) 4%, transparent);
}

.pt__name-cell {
  white-space: nowrap;
}

.pt__name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mauth-primary);
  font: inherit;
  cursor: pointer;
}

.pt__name code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
  font-weight: 600;
}

.pt__copy {
  color: var(--mauth-text-faint);
  font-size: 10px;
  opacity: 0;
  transition: opacity 0.15s;
}

.pt__name:hover .pt__copy,
.pt__name.is-copied .pt__copy {
  opacity: 1;
}

.pt__name.is-copied .pt__copy {
  color: var(--mauth-ok, #16a34a);
}

.pt__type,
.pt__default {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
}

.pt__default {
  color: var(--mauth-primary);
}

.pt__dash {
  color: var(--mauth-text-faint);
}

.pt__req {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  white-space: nowrap;
}

.pt__req.is-on {
  background: color-mix(in srgb, var(--mauth-warn, #d97706) 14%, transparent);
  color: var(--mauth-warn, #d97706);
  font-weight: 600;
}

.pt__desc {
  min-width: 220px;
  color: var(--mauth-text-mid);
  white-space: pre-wrap;
  word-break: break-word;
}

.pt__nomatch,
.pt__empty {
  margin: 0;
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}
</style>
