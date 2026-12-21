<script setup lang="ts">
/**
 * 结构图积木 · 响应式版式结构展示（2026-12-21 重构）
 *
 * 数据 = 本积木 other：
 *   · breakpoints[]：各宽度断点（minWidth / maxWidth / simWidth / columns / areas / note）
 *   · regions[]：区域名称、类型与说明；areas 用 ASCII 网格描述区域排布
 *   · title / ratio / tech / useCase
 *
 * 展示：
 *   · 顶部断点标签 + 预览宽度滑杆（初始跟随积木自身容器宽度，拖动滑杆切换断点）；
 *   · 舞台用 CSS Grid Areas 真实渲染当前断点布局，手机断点自动竖向画布；
 *   · 区域 hover 与下方图例联动高亮，侧栏展示全部断点规则与区域列表；
 *   · 窄容器自动收成单列。
 *
 * 外层 `.panel` 由详情页 / 预览弹窗提供，本组件不自带卡片壳；只读 ctx，不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { blockOther } from '@/utils/item-blocks';
import { KIND_LABEL, buildLayoutModel, pickBreakpoint, type LayoutBreakpointView } from './layout';

const BLOCK_CODE = 'layout-structure';
const SLIDER_MIN = 320;

const props = defineProps<{
  /** 条目上下文（详情页 / 预览上下文统一注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config（预留；本积木不读配置） */
  config?: Record<string, unknown>;
}>();

/** 根节点（用于观察容器宽度，默认预览宽度跟随它） */
const rootEl = ref<HTMLElement | null>(null);

/** 积木数据：优先 blockConfig，预览桩只有 item.blocks 时回落 blockOther */
const other = computed<Record<string, unknown>>(() => {
  const direct = props.ctx.blockConfig?.(BLOCK_CODE);
  if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct as Record<string, unknown>;
  return blockOther(props.ctx.item.value?.blocks, BLOCK_CODE);
});

const model = computed(() => buildLayoutModel(other.value));
const breakpoints = computed(() => model.value.breakpoints);

/** 滑杆上限：至少 1440，或所有断点的模拟 / 最小 / 最大宽度中的最大值 */
const sliderMax = computed(() => {
  const nums = breakpoints.value.flatMap(bp => [bp.simWidth, bp.minWidth, bp.maxWidth ?? 0]);
  return Math.max(1440, ...nums);
});

const previewWidth = ref(1280);
/** 用户是否手动调过宽度（手动后窗口尺寸变化不再覆盖滑杆） */
const userAdjusted = ref(false);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** 积木自身可用宽度（去掉左右 padding） */
function containerWidth(): number {
  const el = rootEl.value;
  if (!el) return 1100;
  const style = getComputedStyle(el);
  const pad = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
  return Math.max(SLIDER_MIN, Math.round(el.clientWidth - pad));
}

function syncToContainer(): void {
  if (userAdjusted.value) return;
  previewWidth.value = clamp(containerWidth(), SLIDER_MIN, sliderMax.value);
}

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  syncToContainer();
  if (typeof ResizeObserver === 'function' && rootEl.value) {
    resizeObserver = new ResizeObserver(() => syncToContainer());
    resizeObserver.observe(rootEl.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
});

watch(
  [breakpoints, sliderMax],
  () => {
    previewWidth.value = clamp(previewWidth.value, SLIDER_MIN, sliderMax.value);
    if (!userAdjusted.value) syncToContainer();
  },
  { flush: 'post' }
);

const activeBreakpoint = computed<LayoutBreakpointView | null>(() =>
  pickBreakpoint(breakpoints.value, previewWidth.value)
);

const previewShellStyle = computed(() => ({ width: `min(100%, ${previewWidth.value}px)` }));

const stageStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {};
  const bp = activeBreakpoint.value;
  if (!bp) return style;
  style.aspectRatio = bp.narrow ? '3 / 4' : model.value.ratioCss;
  style.gridTemplateColumns = `repeat(${bp.columns}, minmax(0, 1fr))`;
  style.gridTemplateRows = `repeat(${bp.rows}, minmax(0, 1fr))`;
  style.gridTemplateAreas = bp.gridAreas;
  return style;
});

function selectBreakpoint(bp: LayoutBreakpointView): void {
  userAdjusted.value = true;
  previewWidth.value = clamp(bp.simWidth, SLIDER_MIN, sliderMax.value);
}

function onSliderInput(event: Event): void {
  userAdjusted.value = true;
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value)) previewWidth.value = clamp(value, SLIDER_MIN, sliderMax.value);
}

function fitContainer(): void {
  userAdjusted.value = false;
  syncToContainer();
}

/* ── 区域 hover 联动 ─────────────────────────────────────────────────── */

const hoverId = ref('');

function hoverArea(id: string): void {
  hoverId.value = id;
}

function leaveArea(): void {
  hoverId.value = '';
}

function isLit(id: string): boolean {
  return Boolean(id) && hoverId.value === id;
}

watch(
  () => activeBreakpoint.value?.id,
  () => {
    hoverId.value = '';
  }
);
</script>

<template>
  <div ref="rootEl" class="lsr" :class="{ 'lsr--empty': !model.hasData }">
    <template v-if="model.hasData && activeBreakpoint">
      <header class="lsr__head">
        <div class="lsr__htext">
          <h2 class="lsr__title">{{ model.title || '响应式结构' }}</h2>
          <p v-if="model.useCase" class="lsr__usecase">{{ model.useCase }}</p>
        </div>
        <div class="lsr__chips">
          <span class="lsr__chip">画布 {{ model.ratioCss.replace(' / ', ':') }}</span>
          <span class="lsr__chip">{{ breakpoints.length }} 个断点</span>
        </div>
      </header>

      <div class="lsr__controls">
        <div class="lsr__tabs" role="tablist" aria-label="断点切换">
          <button
            v-for="bp in breakpoints"
            :key="bp.id"
            type="button"
            role="tab"
            class="lsr__tab"
            :class="{ 'is-active': activeBreakpoint.id === bp.id }"
            :aria-selected="activeBreakpoint.id === bp.id"
            @click="selectBreakpoint(bp)"
          >
            <span class="lsr__tablabel">{{ bp.label }}</span>
            <span class="lsr__tabrange">{{ bp.rangeText }}</span>
          </button>
        </div>

        <div class="lsr__slider">
          <label class="lsr__sliderlabel" for="lsr-preview-width">
            预览宽度 <strong>{{ previewWidth }}px</strong>
          </label>
          <input
            id="lsr-preview-width"
            class="lsr__range"
            type="range"
            :min="SLIDER_MIN"
            :max="sliderMax"
            step="10"
            :value="previewWidth"
            aria-label="预览宽度"
            @input="onSliderInput"
          />
          <button type="button" class="lsr__fit" @click="fitContainer">适应容器</button>
        </div>
      </div>

      <div class="lsr__viewportwrap">
        <div class="lsr__viewport" :class="{ 'is-narrow': activeBreakpoint.narrow }" :style="previewShellStyle">
          <div class="lsr__stage" :style="stageStyle" :aria-label="`${activeBreakpoint.label} 排布预览`">
            <div
              v-for="cell in activeBreakpoint.cells"
              :key="cell.cssId"
              class="lsr__area"
              :class="[`lsr__area--${cell.kind}`, { 'is-lit': isLit(cell.id) }]"
              :style="{ gridArea: cell.cssId }"
              :title="cell.note ? `${cell.label} · ${cell.note}` : cell.label"
              @mouseenter="hoverArea(cell.id)"
              @mouseleave="leaveArea"
            >
              <span class="lsr__areaname">{{ cell.label }}</span>
              <span class="lsr__areakind">{{ KIND_LABEL[cell.kind] }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="lsr__summary">
        <div class="lsr__sumhead">
          <span class="lsr__sumbadge">{{ activeBreakpoint.label }}</span>
          <code class="lsr__sumrange">{{ activeBreakpoint.rangeText }}</code>
          <span class="lsr__summeta">{{ activeBreakpoint.columns }} 列 × {{ activeBreakpoint.rows }} 行</span>
          <span class="lsr__summeta">模拟宽度 {{ activeBreakpoint.simWidth }}px</span>
        </div>
        <p v-if="activeBreakpoint.note" class="lsr__sumnote">{{ activeBreakpoint.note }}</p>
      </div>

      <div v-if="activeBreakpoint.cells.length" class="lsr__legend" aria-label="当前断点区域说明">
        <button
          v-for="cell in activeBreakpoint.cells"
          :key="cell.cssId"
          type="button"
          class="lsr__legenditem"
          :class="[`lsr__legenditem--${cell.kind}`, { 'is-lit': isLit(cell.id) }]"
          @mouseenter="hoverArea(cell.id)"
          @mouseleave="leaveArea"
          @focus="hoverArea(cell.id)"
          @blur="leaveArea"
        >
          <span class="lsr__dot" aria-hidden="true"></span>
          <span class="lsr__legendmain">
            <strong>{{ cell.label }}</strong>
            <span v-if="cell.note" class="lsr__legendnote">{{ cell.note }}</span>
          </span>
          <span class="lsr__legendkind">{{ KIND_LABEL[cell.kind] }}</span>
        </button>
      </div>

      <section class="lsr__rules" aria-label="断点规则">
        <h3 class="lsr__sideh">断点规则 <span>{{ breakpoints.length }}</span></h3>
        <div class="lsr__bplist">
          <button
            v-for="bp in breakpoints"
            :key="bp.id"
            type="button"
            class="lsr__bp"
            :class="{ 'is-active': activeBreakpoint.id === bp.id }"
            @click="selectBreakpoint(bp)"
          >
            <span class="lsr__bphead">
              <strong>{{ bp.label }}</strong>
              <code>{{ bp.rangeText }}</code>
            </span>
            <span class="lsr__bpmeta">{{ bp.columns }} 列 · {{ bp.rows }} 行 · 模拟 {{ bp.simWidth }}px</span>
            <span v-if="bp.note" class="lsr__bpnote">{{ bp.note }}</span>
          </button>
        </div>

        <template v-if="model.regions.length">
          <div class="lsr__regionchips">
            <span class="lsr__footlabel">区域</span>
            <span v-for="region in model.regions" :key="region.id" class="lsr__regionchip">
              <em class="lsr__dot" :class="`lsr__dot--${region.kind}`" aria-hidden="true"></em>
              {{ region.label }}
            </span>
          </div>
        </template>
      </section>

      <footer v-if="model.tech.length" class="lsr__foot">
        <span class="lsr__footlabel">技术栈</span>
        <span v-for="item in model.tech" :key="item" class="lsr__tech">{{ item }}</span>
      </footer>
    </template>

    <div v-else class="lsr__empty">此内容为空</div>
  </div>
</template>

<style scoped>
.lsr {
  container: lsr / inline-size;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  padding: 20px 22px 18px;
  color: var(--mauth-text);
  font-size: var(--fs-sm, 12.5px);
  line-height: 1.5;
}

/* ── 头部 ── */

.lsr__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 16px;
}

.lsr__htext {
  flex: 1 1 260px;
  min-width: 0;
}

.lsr__title {
  margin: 0;
  color: var(--mauth-text);
  font-size: var(--fs-lg, 16px);
  font-weight: 700;
  line-height: 1.4;
}

.lsr__usecase {
  margin: 4px 0 0;
  color: var(--mauth-text-mid);
  font-size: var(--fs-sm, 12.5px);
  line-height: 1.6;
}

.lsr__chips {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lsr__chip {
  padding: 2px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: var(--fs-xs, 11px);
  line-height: 1.5;
  white-space: nowrap;
}

/* ── 控制条：断点标签 + 宽度滑杆 ── */

.lsr__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 9px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 11px;
  background: var(--mauth-surface-2);
}

.lsr__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.lsr__tab {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--mauth-text-mid);
  font: inherit;
  cursor: pointer;
  transition:
    color 0.15s,
    background-color 0.15s,
    border-color 0.15s;
}

.lsr__tab:hover {
  color: var(--mauth-text);
}

.lsr__tab.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
  background: var(--mauth-surface);
  color: var(--mauth-primary);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--mauth-shadow-color, rgba(9, 12, 20, 0.14)) 35%, transparent);
}

.lsr__tablabel {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.lsr__tabrange {
  color: var(--mauth-text-faint);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10px;
  white-space: nowrap;
}

.lsr__tab.is-active .lsr__tabrange {
  color: color-mix(in srgb, var(--mauth-primary) 70%, var(--mauth-text-faint));
}

.lsr__slider {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.lsr__sliderlabel {
  flex: none;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  white-space: nowrap;
}

.lsr__sliderlabel strong {
  color: var(--mauth-text-mid);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lsr__range {
  width: 150px;
  max-width: 36vw;
  accent-color: var(--mauth-primary);
  cursor: pointer;
}

.lsr__fit {
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 10.5px;
  white-space: nowrap;
  cursor: pointer;
}

.lsr__fit:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

/* ── 预览舞台 ── */

.lsr__viewportwrap {
  display: flex;
  justify-content: center;
  padding: 14px;
  border: 1px solid var(--mauth-border);
  border-radius: 14px;
  background-color: var(--mauth-surface-2);
  background-image: radial-gradient(
    color-mix(in srgb, var(--mauth-text) 9%, transparent) 1px,
    transparent 1px
  );
  background-size: 14px 14px;
  overflow: hidden;
}

.lsr__viewport {
  max-width: 100%;
  padding: 8px;
  border: 1px solid var(--mauth-border-strong, var(--mauth-border));
  border-radius: 14px;
  background: var(--mauth-surface);
  box-shadow: 0 14px 32px -26px var(--mauth-shadow-color, rgba(9, 12, 20, 0.24));
  transition: width 0.28s ease;
}

.lsr__viewport.is-narrow {
  border-radius: 20px;
  padding: 7px;
}

.lsr__stage {
  display: grid;
  gap: 7px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 7px;
  border: 1px dashed color-mix(in srgb, var(--mauth-primary) 32%, var(--mauth-border));
  border-radius: 9px;
  background: color-mix(in srgb, var(--mauth-surface-2) 65%, transparent);
}

/* ── 区域格 ── */

.lsr__area {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  min-height: 0;
  padding: 7px 9px;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  transition:
    border-color 0.15s,
    background-color 0.15s,
    box-shadow 0.15s;
  cursor: default;
}

.lsr__areaname {
  max-width: 100%;
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 12px;
  font-weight: 650;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lsr__areakind {
  color: var(--mauth-text-faint);
  font-size: 9.5px;
  line-height: 1.3;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.lsr__area--hero {
  border-color: color-mix(in srgb, var(--mauth-primary) 42%, var(--mauth-border));
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--mauth-primary) 16%, var(--mauth-surface)),
    color-mix(in srgb, var(--mauth-primary) 6%, var(--mauth-surface))
  );
}

.lsr__area--hero .lsr__areaname {
  font-size: 13px;
}

.lsr__area--aside {
  border-color: color-mix(in srgb, var(--mauth-accent, var(--mauth-primary)) 42%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-accent, var(--mauth-primary)) 8%, var(--mauth-surface));
}

.lsr__area--bar {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  background: var(--mauth-surface-2);
}

.lsr__area--card {
  border-color: color-mix(in srgb, var(--mauth-primary) 24%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 5%, var(--mauth-surface));
}

.lsr__area--aux {
  border-style: dashed;
  background: transparent;
}

.lsr__area.is-lit {
  border-color: var(--mauth-primary);
  background: color-mix(in srgb, var(--mauth-primary) 15%, var(--mauth-surface));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--mauth-primary) 18%, transparent);
}

/* ── 当前断点摘要 ── */

.lsr__summary {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
}

.lsr__sumhead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.lsr__sumbadge {
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
}

.lsr__sumrange {
  color: var(--mauth-text-mid);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10.5px;
}

.lsr__summeta {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.lsr__sumnote {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

/* ── 区域图例（可 hover 联动） ── */

.lsr__legend {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 6px;
}

.lsr__legenditem {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: default;
  transition:
    border-color 0.15s,
    background-color 0.15s;
}

.lsr__legenditem:hover,
.lsr__legenditem.is-lit {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 5%, var(--mauth-surface));
}

.lsr__dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 4px;
  border-radius: 50%;
  background: var(--mauth-text-faint);
}

.lsr__dot--hero {
  background: var(--mauth-primary);
}

.lsr__dot--aside {
  background: var(--mauth-accent, var(--mauth-primary));
}

.lsr__dot--bar {
  background: var(--mauth-text-mid);
}

.lsr__dot--card {
  background: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-surface));
}

.lsr__dot--aux {
  background: transparent;
  border: 1.5px dashed var(--mauth-text-faint);
}

.lsr__legendmain {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  gap: 1px;
}

.lsr__legendmain strong {
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 11.5px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lsr__legendnote {
  display: -webkit-box;
  overflow: hidden;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.45;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.lsr__legendkind {
  flex: none;
  color: var(--mauth-text-faint);
  font-size: 9.5px;
  white-space: nowrap;
}

/* ── 断点规则 + 区域列表 ── */

.lsr__rules {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding-top: 12px;
  border-top: 1px solid var(--mauth-border);
}

.lsr__sideh {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
  color: var(--mauth-text);
  font-size: 12px;
  font-weight: 700;
}

.lsr__sideh span {
  color: var(--mauth-text-faint);
  font-size: 10px;
  font-weight: 400;
}

.lsr__bplist {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 6px;
}

.lsr__bp {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  padding: 8px 10px;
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

.lsr__bp:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
}

.lsr__bp.is-active {
  border-color: color-mix(in srgb, var(--mauth-primary) 48%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 6%, var(--mauth-surface));
}

.lsr__bphead {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 8px;
  width: 100%;
}

.lsr__bphead strong {
  color: var(--mauth-text);
  font-size: 12px;
  font-weight: 650;
}

.lsr__bphead code {
  color: var(--mauth-primary);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10px;
}

.lsr__bpmeta {
  color: var(--mauth-text-faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.lsr__bpnote {
  margin-top: 1px;
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  line-height: 1.5;
}

.lsr__regionchips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.lsr__regionchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  white-space: nowrap;
}

.lsr__regionchip .lsr__dot {
  width: 6px;
  height: 6px;
  margin-top: 0;
}

/* ── 底部技术栈 ── */

.lsr__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--mauth-border);
}

.lsr__footlabel {
  margin-right: 2px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

.lsr__tech {
  padding: 1px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  line-height: 1.6;
}

.lsr__empty {
  padding: 24px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

/* ── 窄容器精修 ── */

@container lsr (max-width: 600px) {
  .lsr__chips {
    margin-left: 0;
  }

  .lsr__controls {
    align-items: stretch;
  }

  .lsr__slider {
    flex-wrap: wrap;
  }

  .lsr__range {
    flex: 1 1 140px;
    max-width: none;
  }

  .lsr__viewportwrap {
    padding: 9px;
    border-radius: 11px;
  }

  .lsr__areaname {
    font-size: 11px;
  }

  .lsr__areakind {
    display: none;
  }
}

@media (max-width: 640px) {
  .lsr {
    padding: 14px 12px;
  }

  .lsr__legend {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
