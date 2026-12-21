<script setup lang="ts">
/**
 * 动效参数积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('motion-block')` 的时长 / 延迟 / 缓动 / 触发 / 变化属性等；
 * 提供可重播的参数预览、cubic-bezier 曲线 SVG 与可复制 CSS 片段；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'motion-block';

interface EasingInfo {
  css: string;
  label: string;
  bezier: [number, number, number, number];
}

const EASING_KEYWORDS: Record<string, [number, number, number, number]> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1]
};

function parseEasing(raw: string): EasingInfo {
  const value = String(raw || '').trim().toLowerCase();
  if (EASING_KEYWORDS[value]) {
    return { css: value, label: value, bezier: EASING_KEYWORDS[value] };
  }
  const m = value.match(/^cubic-bezier\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)$/);
  if (m) {
    const nums = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    if (nums.every(Number.isFinite) && nums[0] >= 0 && nums[0] <= 1 && nums[2] >= 0 && nums[2] <= 1) {
      const bezier: [number, number, number, number] = [nums[0], nums[1], nums[2], nums[3]];
      return { css: `cubic-bezier(${nums.join(', ')})`, label: 'cubic-bezier', bezier };
    }
  }
  return { css: 'ease', label: 'ease（无效值已回退）', bezier: EASING_KEYWORDS.ease };
}

/** 时长 / 延迟只允许纯数字 + ms/s，避免拼接出异常 CSS */
function safeTime(raw: string, fallback: string): string {
  const value = String(raw || '').trim();
  return /^\d+(?:\.\d+)?m?s$/i.test(value) ? value : fallback;
}

function timeMs(raw: string): number {
  const m = raw.match(/^(\d+(?:\.\d+)?)(ms|s)$/i);
  if (!m) return 0;
  const n = Number(m[1]);
  return /^s$/i.test(m[2]) ? n * 1000 : n;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const text = (key: string): string => String(other.value[key] ?? '').trim();

const name = computed(() => text('name'));
const trigger = computed(() => text('trigger'));
const transform = computed(() => text('transform'));
const reducedMotion = computed(() => text('reducedMotion'));
const note = computed(() => text('note'));

const duration = computed(() => safeTime(text('duration'), '300ms'));
const delay = computed(() => safeTime(text('delay'), '0ms'));
const easing = computed(() => parseEasing(text('easing')));

const hasContent = computed(
  () => Boolean(name.value || trigger.value || transform.value || reducedMotion.value || note.value || text('duration') || text('easing'))
);

/** 曲线 SVG path（y 允许超出 0..1，用 -12..112 留出上下空间） */
const curvePath = computed(() => {
  const [x1, y1, x2, y2] = easing.value.bezier;
  return `M 0 100 C ${x1 * 100} ${100 - y1 * 100}, ${x2 * 100} ${100 - y2 * 100}, 100 0`;
});

/** 预览舞台的自定义属性（值均经过校验） */
const stageStyle = computed(() => ({
  '--mo-duration': duration.value,
  '--mo-delay': delay.value,
  '--mo-easing': easing.value.css
}));

const playing = ref(false);
let playTimer: ReturnType<typeof setTimeout> | undefined;

function replay(): void {
  if (playTimer) clearTimeout(playTimer);
  playing.value = false;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      playing.value = true;
      const total = timeMs(duration.value) + timeMs(delay.value) + 260;
      playTimer = setTimeout(() => {
        playing.value = false;
      }, total);
    });
  });
}

onBeforeUnmount(() => {
  if (playTimer) clearTimeout(playTimer);
});

/** 可复制的 CSS 代码片段 */
const cssSnippet = computed(() => {
  const transformNote = transform.value ? ` /* ${transform.value} */` : '';
  return [
    '.motion {',
    '  transition-property: transform, opacity;',
    `  transition-duration: ${duration.value};`,
    `  transition-timing-function: ${easing.value.css};`,
    `  transition-delay: ${delay.value};`,
    '  transform: translateY(16px) scale(0.96);',
    '  opacity: 0.2;',
    '}',
    '.motion.is-active {',
    `  transform: translateY(0) scale(1);${transformNote}`,
    '  opacity: 1;',
    '}',
    reducedMotion.value ? '@media (prefers-reduced-motion: reduce) { .motion { transition: none; } }' : ''
  ]
    .filter(line => line !== '')
    .join('\n');
});

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyCss(): Promise<void> {
  const ok = await copyText(cssSnippet.value);
  if (!ok) return;
  copied.value = true;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, 1600);
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer);
});
</script>

<template>
  <section class="mo" aria-label="动效参数">
    <template v-if="hasContent">
      <div class="mo__grid">
        <div class="mo__stage" :class="{ 'is-play': playing }" :style="stageStyle">
          <span class="mo__stage-label">{{ trigger || '动效预览' }}</span>
          <div class="mo__track" aria-hidden="true">
            <span class="mo__box"></span>
          </div>
          <button type="button" class="mo__replay" @click="replay">重播</button>
        </div>

        <div class="mo__info">
          <h3 v-if="name" class="mo__name">{{ name }}</h3>
          <dl class="mo__params">
            <div>
              <dt>时长</dt>
              <dd><code>{{ duration }}</code></dd>
            </div>
            <div>
              <dt>延迟</dt>
              <dd><code>{{ delay }}</code></dd>
            </div>
            <div>
              <dt>缓动</dt>
              <dd><code>{{ easing.css }}</code></dd>
            </div>
            <div v-if="trigger">
              <dt>触发</dt>
              <dd>{{ trigger }}</dd>
            </div>
            <div v-if="transform" class="mo__param-wide">
              <dt>变化属性</dt>
              <dd>{{ transform }}</dd>
            </div>
          </dl>

          <div class="mo__curve">
            <svg viewBox="0 -12 100 124" preserveAspectRatio="none" aria-hidden="true">
              <line x1="0" y1="100" x2="100" y2="100" class="mo__axis" />
              <line x1="0" y1="0" x2="100" y2="0" class="mo__axis" />
              <path :d="curvePath" class="mo__curvepath" />
            </svg>
            <span class="mo__curvelabel">{{ easing.label }}</span>
          </div>
        </div>
      </div>

      <div v-if="reducedMotion" class="mo__callout">
        <strong>减少动态效果</strong>
        <span>{{ reducedMotion }}</span>
      </div>

      <div class="mo__code">
        <div class="mo__codebar">
          <span>CSS 参考</span>
          <button type="button" class="mo__copy" :class="{ 'is-copied': copied }" @click="copyCss">
            {{ copied ? '已复制' : '复制 CSS' }}
          </button>
        </div>
        <pre><code>{{ cssSnippet }}</code></pre>
      </div>

      <p v-if="note" class="mo__note">{{ note }}</p>
    </template>

    <div v-else class="mo__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.mo {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.mo__grid {
  display: grid;
  grid-template-columns: minmax(220px, 0.9fr) minmax(0, 1.3fr);
  gap: 12px;
  align-items: stretch;
}

.mo__stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 150px;
  padding: 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background:
    radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--mauth-primary) 8%, transparent), transparent 65%),
    var(--mauth-surface-2);
  overflow: hidden;
}

.mo__stage-label {
  position: absolute;
  top: 8px;
  left: 10px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
}

.mo__track {
  width: 100%;
  display: flex;
  justify-content: center;
  padding-top: 8px;
}

.mo__box {
  width: 64px;
  height: 44px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--mauth-primary), color-mix(in srgb, var(--mauth-primary) 55%, #fff));
  box-shadow: 0 8px 18px -8px color-mix(in srgb, var(--mauth-primary) 70%, transparent);
  opacity: 0.25;
  transform: translateY(16px) scale(0.96);
  transition:
    transform var(--mo-duration, 300ms) var(--mo-easing, ease) var(--mo-delay, 0ms),
    opacity var(--mo-duration, 300ms) var(--mo-easing, ease) var(--mo-delay, 0ms);
}

.mo__stage.is-play .mo__box {
  opacity: 1;
  transform: translateY(0) scale(1);
}

.mo__replay {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.mo__replay:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.mo__info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.mo__name {
  margin: 0;
  color: var(--mauth-text);
  font-size: 14px;
  font-weight: 650;
}

.mo__params {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 6px 10px;
  margin: 0;
}

.mo__params > div {
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
}

.mo__param-wide {
  grid-column: 1 / -1;
}

.mo__params dt {
  color: var(--mauth-text-faint);
  font-size: 10px;
  line-height: 1.4;
}

.mo__params dd {
  margin: 2px 0 0;
  color: var(--mauth-text);
  font-size: 11.5px;
  line-height: 1.5;
  word-break: break-word;
}

.mo__params code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11px;
}

.mo__curve {
  position: relative;
  height: 76px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  overflow: hidden;
}

.mo__curve svg {
  width: 100%;
  height: 100%;
  display: block;
}

.mo__axis {
  stroke: var(--mauth-border);
  stroke-width: 0.5;
  stroke-dasharray: 2 2;
}

.mo__curvepath {
  fill: none;
  stroke: var(--mauth-primary);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.mo__curvelabel {
  position: absolute;
  right: 7px;
  bottom: 5px;
  color: var(--mauth-text-faint);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 9.5px;
}

.mo__callout {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 10px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-warn, #d97706) 55%, var(--mauth-border));
  border-radius: 0 7px 7px 0;
  background: color-mix(in srgb, var(--mauth-warn, #d97706) 7%, transparent);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.mo__callout strong {
  flex: none;
  color: var(--mauth-warn, #d97706);
  font-size: 11px;
}

.mo__code {
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 9px;
  background: #15171c;
  color: #e6e8ee;
}

.mo__codebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px 6px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.56);
  font-size: 10.5px;
}

.mo__copy {
  height: 22px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 5px;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
}

.mo__copy:hover {
  border-color: rgba(255, 255, 255, 0.4);
  color: #fff;
}

.mo__copy.is-copied {
  border-color: transparent;
  background: var(--mauth-primary, #6366f1);
  color: #fff;
}

.mo__code pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 11.5px;
  line-height: 1.65;
  white-space: pre;
}

.mo__note {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.mo__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 760px) {
  .mo {
    padding: 12px;
  }

  .mo__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
