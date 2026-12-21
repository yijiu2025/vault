<script setup lang="ts">
/**
 * 更新日志积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('changelog-block').entries[]`，渲染为版本时间线；
 * type 映射为类型徽标（新增 / 修复 / 性能 / 重构 / 文档 / 破坏性变更）；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'changelog-block';

interface ChangelogEntry {
  version: string;
  date: string;
  type: string;
  changes: string[];
  note: string;
}

const TYPE_META: Record<string, { label: string; tone: string }> = {
  feat: { label: '新增', tone: 'feat' },
  feature: { label: '新增', tone: 'feat' },
  fix: { label: '修复', tone: 'fix' },
  perf: { label: '性能', tone: 'perf' },
  refactor: { label: '重构', tone: 'refactor' },
  docs: { label: '文档', tone: 'docs' },
  breaking: { label: '破坏性变更', tone: 'breaking' }
};

function typeMeta(raw: string): { label: string; tone: string } {
  const key = raw.trim().toLowerCase();
  return TYPE_META[key] || { label: raw.trim() || '更新', tone: 'other' };
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const entries = computed<ChangelogEntry[]>(() => {
  const raw = Array.isArray(other.value.entries) ? other.value.entries : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const changesText = String(obj.changes ?? '').trim();
      const changes = changesText
        .split(/\r?\n/)
        .map(line => line.replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/, '').trim())
        .filter(Boolean);
      return {
        version: String(obj.version ?? '').trim(),
        date: String(obj.date ?? '').trim(),
        type: String(obj.type ?? '').trim(),
        changes,
        note: String(obj.note ?? '').trim()
      };
    })
    .filter(entry => entry.version || entry.changes.length);
});
</script>

<template>
  <section class="cl" aria-label="更新日志">
    <ol v-if="entries.length" class="cl__list">
      <li v-for="(entry, index) in entries" :key="`${entry.version}-${index}`" class="cl__item">
        <span class="cl__dot" aria-hidden="true"></span>
        <div class="cl__main">
          <header class="cl__head">
            <span v-if="entry.version" class="cl__version">{{ entry.version }}</span>
            <span v-if="entry.type" class="cl__badge" :class="`cl__badge--${typeMeta(entry.type).tone}`">
              {{ typeMeta(entry.type).label }}
            </span>
            <span v-if="entry.date" class="cl__date">{{ entry.date }}</span>
          </header>
          <ul v-if="entry.changes.length" class="cl__changes">
            <li v-for="(line, i) in entry.changes" :key="i">{{ line }}</li>
          </ul>
          <p v-if="entry.note" class="cl__note">{{ entry.note }}</p>
        </div>
      </li>
    </ol>

    <div v-else class="cl__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.cl {
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.cl__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cl__item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 20px;
}

.cl__item:last-child {
  padding-bottom: 0;
}

.cl__item::before {
  content: '';
  position: absolute;
  top: 12px;
  bottom: -8px;
  left: 5px;
  width: 1px;
  background: var(--mauth-border);
}

.cl__item:last-child::before {
  display: none;
}

.cl__dot {
  position: relative;
  z-index: 1;
  flex: none;
  width: 11px;
  height: 11px;
  margin-top: 4px;
  border: 2px solid var(--mauth-surface);
  border-radius: 50%;
  background: var(--mauth-primary);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
}

.cl__main {
  flex: 1 1 auto;
  min-width: 0;
  padding: 1px 0 0;
}

.cl__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.cl__version {
  color: var(--mauth-text);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 13px;
  font-weight: 700;
}

.cl__badge {
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}

.cl__badge--feat {
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 14%, transparent);
  color: var(--mauth-ok, #16a34a);
}

.cl__badge--fix {
  background: color-mix(in srgb, #3b82f6 14%, transparent);
  color: #3b82f6;
}

.cl__badge--perf {
  background: color-mix(in srgb, var(--mauth-primary) 14%, transparent);
  color: var(--mauth-primary);
}

.cl__badge--refactor,
.cl__badge--docs {
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
}

.cl__badge--breaking {
  background: color-mix(in srgb, var(--mauth-danger, #d03050) 14%, transparent);
  color: var(--mauth-danger, #d03050);
}

.cl__badge--other {
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
}

.cl__date {
  color: var(--mauth-text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.cl__changes {
  margin: 0;
  padding-left: 1.15em;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.7;
}

.cl__changes li + li {
  margin-top: 2px;
}

.cl__note {
  margin: 6px 0 0;
  padding: 4px 8px;
  border-left: 2px solid var(--mauth-border);
  color: var(--mauth-text-faint);
  font-size: 11px;
  line-height: 1.5;
}

.cl__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .cl {
    padding: 12px;
  }
}
</style>
