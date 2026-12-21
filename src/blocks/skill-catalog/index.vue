<script setup lang="ts">
/**
 * AI 技能清单积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('skill-catalog')` 的 items[]，按榜单顺序展示 Skill 名称、
 * 方向、简介、亮点、热度、来源仓库与安装命令；支持搜索、打开来源、复制安装命令。
 * 不请求接口、不判身份；外链仅允许 http/https。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'skill-catalog';

interface SkillItem {
  no: string;
  name: string;
  category: string;
  description: string;
  highlights: string[];
  heat: string;
  source: string;
  sourceUrl: string;
  install: string;
  note: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const subtitle = computed(() => String(other.value.subtitle ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

function toHighlights(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(v => String(v ?? '').trim()).filter(Boolean);
  if (typeof raw === 'string') {
    return raw
      .split(/\s*[/／、,，\n]\s*/)
      .map(v => v.trim())
      .filter(Boolean);
  }
  return [];
}

function safeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

const items = computed<SkillItem[]>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  return raw
    .map((entry, index) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        no: String(obj.no ?? '').trim() || String(index + 1).padStart(2, '0'),
        name: String(obj.name ?? '').trim(),
        category: String(obj.category ?? '').trim(),
        description: String(obj.description ?? '').trim(),
        highlights: toHighlights(obj.highlights),
        heat: String(obj.heat ?? '').trim(),
        source: String(obj.source ?? '').trim(),
        sourceUrl: safeUrl(String(obj.sourceUrl ?? '')),
        install: String(obj.install ?? '').trim(),
        note: String(obj.note ?? '').trim()
      };
    })
    .filter(item => item.name || item.description);
});

const query = ref('');
const filtered = computed<SkillItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return items.value;
  return items.value.filter(item =>
    [item.no, item.name, item.category, item.description, item.highlights.join(' '), item.heat, item.source, item.note]
      .join(' ')
      .toLowerCase()
      .includes(q)
  );
});

const copiedKey = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyInstall(item: SkillItem, index: number): Promise<void> {
  if (!item.install) return;
  const ok = await copyText(item.install);
  if (!ok) return;
  const key = `${item.name}#${index}`;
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
  <section class="sc" aria-label="AI 技能清单">
    <template v-if="items.length">
      <header v-if="title || subtitle" class="sc__head">
        <div class="sc__headtext">
          <h3 v-if="title" class="sc__title">{{ title }}</h3>
          <p v-if="subtitle" class="sc__sub">{{ subtitle }}</p>
        </div>
        <input
          v-model="query"
          class="sc__search"
          type="search"
          placeholder="搜索名称 / 方向 / 亮点 / 仓库…"
          aria-label="搜索 Skill"
        />
      </header>
      <div v-else class="sc__toolbar">
        <input
          v-model="query"
          class="sc__search"
          type="search"
          placeholder="搜索名称 / 方向 / 亮点 / 仓库…"
          aria-label="搜索 Skill"
        />
      </div>

      <div v-if="filtered.length" class="sc__list">
        <article v-for="(item, index) in filtered" :key="`${item.name}-${index}`" class="sc__card">
          <header class="sc__cardhead">
            <span class="sc__no">{{ item.no }}</span>
            <div class="sc__names">
              <strong class="sc__name">{{ item.name }}</strong>
              <span v-if="item.category" class="sc__category">{{ item.category }}</span>
            </div>
            <span v-if="item.heat" class="sc__heat" :title="`榜单热度：${item.heat}`">★ {{ item.heat }}</span>
          </header>

          <p v-if="item.description" class="sc__desc">{{ item.description }}</p>

          <div v-if="item.highlights.length" class="sc__highlights">
            <span v-for="(hl, i) in item.highlights" :key="i" class="sc__hl">{{ hl }}</span>
          </div>

          <div v-if="item.source || item.sourceUrl || item.install || item.note" class="sc__meta">
            <div v-if="item.source || item.sourceUrl" class="sc__source">
              <span class="sc__label">来源</span>
              <a
                v-if="item.sourceUrl"
                class="sc__source-link"
                :href="item.sourceUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ item.source || item.sourceUrl }}
              </a>
              <code v-else class="sc__source-text">{{ item.source }}</code>
            </div>

            <div v-if="item.install" class="sc__install">
              <code class="sc__cmd">{{ item.install }}</code>
              <button
                type="button"
                class="sc__copy"
                :class="{ 'is-copied': copiedKey === `${item.name}#${index}` }"
                :title="`复制 ${item.name} 安装命令`"
                @click="copyInstall(item, index)"
              >
                {{ copiedKey === `${item.name}#${index}` ? '已复制' : '复制命令' }}
              </button>
            </div>

            <p v-if="item.note" class="sc__itemnote">{{ item.note }}</p>
          </div>
        </article>
      </div>
      <p v-else class="sc__nomatch">没有匹配的 Skill</p>

      <p v-if="note" class="sc__footnote">{{ note }}</p>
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
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
}

.sc__headtext {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sc__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.sc__sub {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.sc__toolbar {
  display: flex;
  justify-content: flex-end;
}

.sc__search {
  height: 30px;
  min-width: 200px;
  flex: 0 1 280px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font: inherit;
  font-size: 12px;
  outline: none;
}

.sc__search:focus {
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--mauth-primary) 14%, transparent);
}

.sc__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 10px;
}

.sc__card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--mauth-border);
  border-radius: 11px;
  background: var(--mauth-surface);
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.sc__card:hover {
  border-color: var(--mauth-border-strong);
  box-shadow: 0 4px 16px -12px color-mix(in srgb, var(--mauth-text) 30%, transparent);
}

.sc__cardhead {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}

.sc__no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 28px;
  height: 24px;
  padding: 0 6px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, var(--mauth-surface-2));
  color: var(--mauth-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.sc__names {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.sc__name {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.4;
  word-break: break-word;
}

.sc__category {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

.sc__heat {
  flex: none;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, #f59e0b 14%, transparent);
  color: #b45309;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sc__desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
}

.sc__highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.sc__hl {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  white-space: nowrap;
}

.sc__meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: auto;
  padding-top: 4px;
  border-top: 1px dashed var(--mauth-border);
}

.sc__source {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 10.5px;
}

.sc__label {
  flex: none;
  color: var(--mauth-text-faint);
  font-weight: 650;
}

.sc__source-link,
.sc__source-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
}

.sc__source-link {
  color: var(--mauth-primary);
  text-decoration: none;
}

.sc__source-link:hover {
  text-decoration: underline;
}

.sc__source-text {
  color: var(--mauth-text-mid);
}

.sc__install {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--mauth-text) 5%, var(--mauth-surface-2));
}

.sc__cmd {
  flex: 1;
  min-width: 0;
  color: var(--mauth-text-mid);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  line-height: 1.55;
  word-break: break-all;
  white-space: pre-wrap;
}

.sc__copy {
  flex: none;
  height: 22px;
  padding: 0 7px;
  border: 1px solid var(--mauth-border);
  border-radius: 6px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 9.5px;
  cursor: pointer;
  white-space: nowrap;
}

.sc__copy:hover {
  border-color: var(--mauth-border-strong);
  color: var(--mauth-text);
}

.sc__copy.is-copied {
  border-color: color-mix(in srgb, var(--mauth-primary) 50%, var(--mauth-border));
  color: var(--mauth-primary);
}

.sc__itemnote {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 10px;
  line-height: 1.55;
}

.sc__footnote {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11px;
  line-height: 1.65;
}

.sc__nomatch,
.sc__empty {
  margin: 0;
  padding: 24px 12px;
  border: 1px dashed var(--mauth-border-strong);
  border-radius: 10px;
  text-align: center;
  color: var(--mauth-text-mid);
  font-size: 12px;
}

@media (max-width: 560px) {
  .sc__search {
    flex: 1 1 100%;
    max-width: none;
  }
  .sc__list {
    grid-template-columns: 1fr;
  }
}
</style>
