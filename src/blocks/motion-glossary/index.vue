<script setup lang="ts">
/**
 * 动效词典积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('motion-glossary')` 的 items[]，按 group 分组展示动效名称、
 * 英文术语、画面描述与可直接复制的「跟 AI 怎么说」提示语；支持分组切换、搜索与复制。
 * 不请求接口、不判身份；样式统一使用 --mauth-* 主题令牌。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'motion-glossary';

interface GlossaryItem {
  group: string;
  name: string;
  en: string;
  desc: string;
  say: string;
  params: string;
  keywords: string;
}

interface GlossaryGroup {
  name: string;
  items: GlossaryItem[];
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const subtitle = computed(() => String(other.value.subtitle ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

const items = computed<GlossaryItem[]>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        group: String(obj.group ?? '').trim() || '动效',
        name: String(obj.name ?? '').trim(),
        en: String(obj.en ?? '').trim(),
        desc: String(obj.desc ?? '').trim(),
        say: String(obj.say ?? '').trim(),
        params: String(obj.params ?? '').trim(),
        keywords: String(obj.keywords ?? '').trim()
      };
    })
    .filter(item => item.name || item.desc || item.say);
});

const groups = computed<string[]>(() => {
  const seen: string[] = [];
  for (const item of items.value) if (!seen.includes(item.group)) seen.push(item.group);
  return seen;
});

const activeGroup = ref('all');
const query = ref('');

watch(groups, list => {
  if (activeGroup.value !== 'all' && !list.includes(activeGroup.value)) activeGroup.value = 'all';
});

const filteredItems = computed<GlossaryItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  return items.value.filter(item => {
    if (activeGroup.value !== 'all' && item.group !== activeGroup.value) return false;
    if (!q) return true;
    return [item.group, item.name, item.en, item.desc, item.say, item.params, item.keywords].some(text =>
      text.toLowerCase().includes(q)
    );
  });
});

const groupedItems = computed<GlossaryGroup[]>(() => {
  const out: GlossaryGroup[] = [];
  for (const item of filteredItems.value) {
    let group = out.find(g => g.name === item.group);
    if (!group) {
      group = { name: item.group, items: [] };
      out.push(group);
    }
    group.items.push(item);
  }
  return out;
});

function countOf(group: string): number {
  return items.value.filter(item => item.group === group).length;
}

const copiedKey = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copySay(item: GlossaryItem, index: number): Promise<void> {
  const ok = await copyText(item.say || item.name);
  if (!ok) return;
  const key = `${item.group}#${item.name}#${index}`;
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
  <section class="mg" aria-label="动效词典">
    <template v-if="items.length">
      <header v-if="title || subtitle" class="mg__head">
        <h3 v-if="title" class="mg__title">{{ title }}</h3>
        <p v-if="subtitle" class="mg__sub">{{ subtitle }}</p>
      </header>

      <div class="mg__toolbar">
        <div class="mg__groups" role="tablist" aria-label="动效分组">
          <button
            type="button"
            role="tab"
            class="mg__group"
            :class="{ 'is-active': activeGroup === 'all' }"
            :aria-selected="activeGroup === 'all'"
            @click="activeGroup = 'all'"
          >
            全部 <span>{{ items.length }}</span>
          </button>
          <button
            v-for="group in groups"
            :key="group"
            type="button"
            role="tab"
            class="mg__group"
            :class="{ 'is-active': activeGroup === group }"
            :aria-selected="activeGroup === group"
            @click="activeGroup = group"
          >
            {{ group }}
            <span>{{ countOf(group) }}</span>
          </button>
        </div>
        <input
          v-model="query"
          class="mg__search"
          type="search"
          placeholder="搜索中文名 / 英文 / 描述…"
          aria-label="搜索动效"
        />
      </div>

      <div v-if="groupedItems.length" class="mg__sections">
        <section v-for="group in groupedItems" :key="group.name" class="mg__section">
          <h4 class="mg__section-title">
            {{ group.name }}
            <span>{{ group.items.length }}</span>
          </h4>
          <div class="mg__grid">
            <article
              v-for="(item, index) in group.items"
              :key="`${group.name}-${item.name}-${index}`"
              class="mg__card"
            >
              <header class="mg__cardhead">
                <div class="mg__names">
                  <strong class="mg__name">{{ item.name }}</strong>
                  <span v-if="item.en" class="mg__en">{{ item.en }}</span>
                </div>
                <button
                  type="button"
                  class="mg__copy"
                  :class="{ 'is-copied': copiedKey === `${item.group}#${item.name}#${index}` }"
                  :title="`复制 ${item.name} 的提示语`"
                  @click="copySay(item, index)"
                >
                  {{ copiedKey === `${item.group}#${item.name}#${index}` ? '已复制' : '复制说法' }}
                </button>
              </header>

              <p v-if="item.desc" class="mg__desc">{{ item.desc }}</p>
              <p v-if="item.say" class="mg__say">
                <span class="mg__label">跟 AI 说</span>
                <span>{{ item.say }}</span>
              </p>
              <footer v-if="item.params || item.keywords" class="mg__meta">
                <span v-if="item.params" class="mg__pill">{{ item.params }}</span>
                <code v-if="item.keywords" class="mg__keywords">{{ item.keywords }}</code>
              </footer>
            </article>
          </div>
        </section>
      </div>
      <p v-else class="mg__nomatch">没有匹配的动效</p>

      <p v-if="note" class="mg__note">{{ note }}</p>
    </template>

    <div v-else class="mg__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.mg {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.mg__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mg__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.mg__sub {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.mg__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mg__groups {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}

.mg__group {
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
  white-space: nowrap;
}

.mg__group span {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.mg__group:hover {
  border-color: var(--mauth-border-strong);
  color: var(--mauth-text);
}

.mg__group.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, var(--mauth-surface));
  color: var(--mauth-primary);
  font-weight: 650;
}

.mg__group.is-active span {
  color: var(--mauth-primary);
}

.mg__search {
  height: 30px;
  min-width: 180px;
  flex: 1 1 180px;
  max-width: 280px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font: inherit;
  font-size: 12px;
  outline: none;
}

.mg__search:focus {
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--mauth-primary) 14%, transparent);
}

.mg__sections {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mg__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mg__section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.mg__section-title span {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.mg__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

.mg__card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.mg__card:hover {
  border-color: var(--mauth-border-strong);
  box-shadow: 0 4px 16px -12px color-mix(in srgb, var(--mauth-text) 30%, transparent);
}

.mg__cardhead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.mg__names {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.mg__name {
  font-size: 13px;
  font-weight: 650;
  line-height: 1.35;
}

.mg__en {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  letter-spacing: 0.01em;
}

.mg__copy {
  flex: none;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
  white-space: nowrap;
}

.mg__copy:hover {
  border-color: var(--mauth-border-strong);
  color: var(--mauth-text);
}

.mg__copy.is-copied {
  border-color: color-mix(in srgb, var(--mauth-primary) 50%, var(--mauth-border));
  color: var(--mauth-primary);
}

.mg__desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.mg__say {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 8px 9px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  border-radius: 0 7px 7px 0;
  background: color-mix(in srgb, var(--mauth-primary) 6%, var(--mauth-surface-2));
  color: var(--mauth-text);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.mg__label {
  color: var(--mauth-primary);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.mg__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: auto;
}

.mg__pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.mg__keywords {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  word-break: break-word;
}

.mg__nomatch,
.mg__empty {
  margin: 0;
  padding: 24px 12px;
  border: 1px dashed var(--mauth-border-strong);
  border-radius: 10px;
  text-align: center;
  color: var(--mauth-text-mid);
  font-size: 12px;
}

.mg__note {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  line-height: 1.65;
}

@media (max-width: 560px) {
  .mg__search {
    max-width: none;
  }
  .mg__grid {
    grid-template-columns: 1fr;
  }
}
</style>
