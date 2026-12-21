<script setup lang="ts">
/**
 * 设计令牌积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('design-tokens')` 的颜色 / 字体 / 间距 / 圆角 / 阴影；
 * 色块与阴影预览前校验 CSS 值，禁止 url()/expression() 等注入；点击令牌可复制值。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'design-tokens';

interface ColorToken {
  name: string;
  value: string;
  role: string;
  note: string;
}
interface TypeToken {
  name: string;
  size: string;
  weight: string;
  lineHeight: string;
  note: string;
}
interface SimpleToken {
  name: string;
  value: string;
  note: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

function str(value: unknown): string {
  return String(value ?? '').trim();
}

function mapRows(raw: unknown): Array<Record<string, unknown>> {
  return Array.isArray(raw)
    ? raw.map(entry => (entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : {}))
    : [];
}

const colors = computed<ColorToken[]>(() =>
  mapRows(other.value.colors)
    .map(row => ({ name: str(row.name), value: str(row.value), role: str(row.role), note: str(row.note) }))
    .filter(row => row.name || row.value)
);

const typography = computed<TypeToken[]>(() =>
  mapRows(other.value.typography)
    .map(row => ({
      name: str(row.name),
      size: str(row.size),
      weight: str(row.weight),
      lineHeight: str(row.lineHeight),
      note: str(row.note)
    }))
    .filter(row => row.name)
);

const spacing = computed<SimpleToken[]>(() =>
  mapRows(other.value.spacing)
    .map(row => ({ name: str(row.name), value: str(row.value), note: str(row.note) }))
    .filter(row => row.name || row.value)
);

const radii = computed<SimpleToken[]>(() =>
  mapRows(other.value.radii)
    .map(row => ({ name: str(row.name), value: str(row.value), note: '' }))
    .filter(row => row.name || row.value)
);

const shadows = computed<SimpleToken[]>(() =>
  mapRows(other.value.shadows)
    .map(row => ({ name: str(row.name), value: str(row.value), note: '' }))
    .filter(row => row.name || row.value)
);

/** 是否存在任何令牌 */
const hasAny = computed(
  () =>
    colors.value.length ||
    typography.value.length ||
    spacing.value.length ||
    radii.value.length ||
    shadows.value.length
);

/**
 * 校验并返回安全 CSS 值（浏览器端 CSS.supports；拒绝 url()/expression() 等）
 *
 * @param property CSS 属性名
 * @param value 用户填写的值
 * @returns 合法返回原值，否则空串
 */
function safeCss(property: string, value: string): string {
  const raw = String(value || '').trim();
  if (!raw || /url\s*\(|expression\s*\(|javascript:/i.test(raw)) return '';
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports(property, raw) ? raw : '';
  }
  return /^[#a-zA-Z0-9(),.%\s-]+$/.test(raw) ? raw : '';
}

function swatchStyle(value: string): Record<string, string> {
  const color = safeCss('color', value);
  return color ? { background: color } : {};
}

function shadowStyle(value: string): Record<string, string> {
  const shadow = safeCss('box-shadow', value);
  return shadow ? { boxShadow: shadow } : {};
}

function typeStyle(token: TypeToken): Record<string, string> {
  const style: Record<string, string> = {};
  const size = safeCss('font-size', token.size);
  const weight = safeCss('font-weight', token.weight);
  const lh = safeCss('line-height', token.lineHeight);
  if (size) style.fontSize = size;
  if (weight) style.fontWeight = weight;
  if (lh) style.lineHeight = lh;
  return style;
}

const copiedKey = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyToken(key: string, value: string): Promise<void> {
  if (!value) return;
  const ok = await copyText(value);
  if (!ok) return;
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
  <section class="dt" aria-label="设计令牌">
    <template v-if="hasAny">
      <div v-if="colors.length" class="dt__sec">
        <h3 class="dt__h3">颜色 <span>{{ colors.length }}</span></h3>
        <div class="dt__colors">
          <button
            v-for="(token, index) in colors"
            :key="`color-${token.name}-${index}`"
            type="button"
            class="dt__color"
            :title="`复制 ${token.value || token.name}`"
            @click="copyToken(`color-${index}`, token.value)"
          >
            <span class="dt__swatch" :style="swatchStyle(token.value)" aria-hidden="true"></span>
            <span class="dt__color-main">
              <span class="dt__name">{{ token.name || '未命名' }}</span>
              <span class="dt__value">
                <code>{{ token.value || '—' }}</code>
                <em v-if="copiedKey === `color-${index}`">已复制</em>
              </span>
              <span v-if="token.role || token.note" class="dt__meta">
                {{ [token.role, token.note].filter(Boolean).join(' · ') }}
              </span>
            </span>
          </button>
        </div>
      </div>

      <div v-if="typography.length" class="dt__sec">
        <h3 class="dt__h3">字体层级 <span>{{ typography.length }}</span></h3>
        <div class="dt__list">
          <button
            v-for="(token, index) in typography"
            :key="`type-${token.name}-${index}`"
            type="button"
            class="dt__row"
            :title="`复制 ${token.name}`"
            @click="copyToken(`type-${index}`, token.name)"
          >
            <span class="dt__sample" :style="typeStyle(token)">{{ token.name || '示例文字' }}</span>
            <span class="dt__row-meta">
              {{ [token.size, token.weight ? `字重 ${token.weight}` : '', token.lineHeight ? `行高 ${token.lineHeight}` : ''].filter(Boolean).join(' · ') }}
              <template v-if="token.note"> · {{ token.note }}</template>
            </span>
          </button>
        </div>
      </div>

      <div v-if="spacing.length" class="dt__sec">
        <h3 class="dt__h3">间距 <span>{{ spacing.length }}</span></h3>
        <div class="dt__list">
          <button
            v-for="(token, index) in spacing"
            :key="`space-${token.name}-${index}`"
            type="button"
            class="dt__row dt__row--inline"
            :title="`复制 ${token.value}`"
            @click="copyToken(`space-${index}`, token.value)"
          >
            <span class="dt__bar" :style="{ width: safeCss('width', token.value) || '12px' }" aria-hidden="true"></span>
            <span class="dt__name">{{ token.name || '—' }}</span>
            <code class="dt__value-code">{{ token.value || '—' }}</code>
            <span v-if="token.note" class="dt__row-meta">{{ token.note }}</span>
            <em v-if="copiedKey === `space-${index}`" class="dt__copied">已复制</em>
          </button>
        </div>
      </div>

      <div v-if="radii.length" class="dt__sec">
        <h3 class="dt__h3">圆角 <span>{{ radii.length }}</span></h3>
        <div class="dt__chips">
          <button
            v-for="(token, index) in radii"
            :key="`radius-${token.name}-${index}`"
            type="button"
            class="dt__chip"
            :title="`复制 ${token.value}`"
            @click="copyToken(`radius-${index}`, token.value)"
          >
            <span
              class="dt__radius-box"
              :style="{ borderRadius: safeCss('border-radius', token.value) || '6px' }"
              aria-hidden="true"
            ></span>
            <span class="dt__name">{{ token.name || '—' }}</span>
            <code class="dt__value-code">{{ token.value || '—' }}</code>
          </button>
        </div>
      </div>

      <div v-if="shadows.length" class="dt__sec">
        <h3 class="dt__h3">阴影 <span>{{ shadows.length }}</span></h3>
        <div class="dt__chips">
          <button
            v-for="(token, index) in shadows"
            :key="`shadow-${token.name}-${index}`"
            type="button"
            class="dt__chip dt__chip--shadow"
            :title="`复制 ${token.value}`"
            @click="copyToken(`shadow-${index}`, token.value)"
          >
            <span class="dt__shadow-box" :style="shadowStyle(token.value)" aria-hidden="true"></span>
            <span class="dt__name">{{ token.name || '—' }}</span>
            <code class="dt__value-code dt__value-code--wrap">{{ token.value || '—' }}</code>
          </button>
        </div>
      </div>
    </template>

    <div v-else class="dt__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.dt {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.dt__sec {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dt__h3 {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
  color: var(--mauth-text);
  font-size: 13px;
  font-weight: 650;
}

.dt__h3 span {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 400;
}

.dt__colors {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
}

.dt__color {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background-color 0.15s;
}

.dt__color:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: var(--mauth-surface-2);
}

.dt__swatch {
  flex: none;
  width: 34px;
  height: 34px;
  border: 1px solid color-mix(in srgb, var(--mauth-text) 12%, transparent);
  border-radius: 7px;
  background: repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 50% / 8px 8px;
}

.dt__color-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}

.dt__name {
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dt__value {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--mauth-text-mid);
  font-size: 11px;
}

.dt__value code,
.dt__value-code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11px;
}

.dt__value em,
.dt__copied {
  color: var(--mauth-ok, #16a34a);
  font-size: 10px;
  font-style: normal;
}

.dt__meta {
  margin-top: 2px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.45;
}

.dt__list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
  overflow: hidden;
}

.dt__row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-bottom: 1px solid var(--mauth-border);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.dt__row:last-child {
  border-bottom: 0;
}

.dt__row:hover {
  background: color-mix(in srgb, var(--mauth-primary) 4%, transparent);
}

.dt__row--inline {
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dt__sample {
  max-width: 100%;
  overflow: hidden;
  color: var(--mauth-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dt__row-meta {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.5;
}

.dt__bar {
  flex: none;
  min-width: 4px;
  max-width: 160px;
  height: 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-primary) 65%, var(--mauth-surface-2));
}

.dt__chips {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 8px;
}

.dt__chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 9px 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.dt__chip:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: var(--mauth-surface-2);
}

.dt__radius-box {
  width: 30px;
  height: 30px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 40%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 10%, transparent);
}

.dt__shadow-box {
  width: 46px;
  height: 28px;
  border-radius: 6px;
  background: var(--mauth-surface);
}

.dt__value-code {
  color: var(--mauth-text-mid);
}

.dt__value-code--wrap {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-all;
}

.dt__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .dt__colors {
    grid-template-columns: 1fr;
  }

  .dt__chips {
    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  }
}
</style>
