<script setup lang="ts">
/**
 * 图集展示积木 · 纯展示组件（封面流版）
 *
 * 图片来自 role=gallery-image 的文件（按服务端 index 顺序），采用封面流：
 * 3D 舞台 + 倒影卡 + 环形取邻 + 缩略图带，点击激活卡进灯箱。
 * 纯图片展示，不读 other 字段（无标题 / 描述 / 标签 / 链接）。
 * 删除判据同文件积木（owned + vault:item:delete + 非预览模式）。
 *
 * 与 media-block 的 media-image 使用不同专属 role，互不相通：
 * 需要同时展示截图与 HTML / 视频时，截图放本积木、演示放 media-block。
 *
 * @author yijiu2025
 * @since 2026-12-22（v3：纯图片封面流）
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { VAULT_PERMISSION } from '@/utils/permission';
import ImageLightbox from '@/components/ImageLightbox.vue';
import type { LightboxImage } from '@/components/ImageLightbox.vue';

const props = defineProps<{
  /** 条目上下文（详情页 / 预览上下文统一注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config（预留；图集积木不读 config） */
  config?: Record<string, unknown>;
}>();

/** 本积木专属 role（与 manifest.fileSlots 声明一致，防误传撞车） */
const GALLERY_ROLE = 'gallery-image';

interface GalleryImage {
  key: string;
  name: string;
  url: string;
}

/** 图集文件（顺序即服务端顺序） */
const images = computed<GalleryImage[]>(() => {
  const raw = (props.ctx.item.value?.files ?? []) as unknown as Array<Record<string, unknown>>;
  return raw
    .filter(f => String(f.role || '') === GALLERY_ROLE)
    .map((f, i) => ({
      key: `${GALLERY_ROLE}#${Number.isFinite(Number(f.index)) ? Number(f.index) : i}`,
      name: String(f.name || '未命名'),
      url: String(f.url || '')
    }));
});

/* ── 封面流：3D 舞台、倒影卡、环形取邻、缩略图带 ── */

const flowIndex = ref(0);

watch(
  () => images.value.length,
  () => {
    const total = images.value.length;
    if (!total) {
      flowIndex.value = 0;
      return;
    }
    if (flowIndex.value > total - 1) flowIndex.value = total - 1;
  },
  { immediate: true }
);

/** 封面流 3D 布局常量（与旧版 useCoverFlow / media-block 同源） */
const CF = { baseCard: 290, rotateY: 52, spacing: 115, centerOffset: 65, zDepth: 150 } as const;

/** 视口宽：卡片尺寸与间距都随它重算 */
const viewportW = ref(typeof window === 'undefined' ? 1280 : window.innerWidth);

function syncViewport(): void {
  viewportW.value = window.innerWidth;
}

/**
 * 卡片宽的 JS 读数（CSS 侧 `--gb-card` 用同一条 clamp 公式，两处同源）：
 * `min(400, max(170, 视口宽×0.3))` —— 单条连续公式全范围生效，不在断点分叉。
 */
const cardSize = computed(() => Math.round(Math.min(400, Math.max(170, viewportW.value * 0.3))));

/** 布局比例：间距 / 偏移 / 景深随卡片同比缩放 */
const cfRatio = computed(() => cardSize.value / CF.baseCard);

/** 环形取邻：第 1 张的左邻是最后一张，任意位置左右都有卡片、首尾不断层 */
function offsetFor(index: number): number {
  const total = images.value.length;
  let offset = index - flowIndex.value;
  if (offset > total / 2) offset -= total;
  else if (offset < -total / 2) offset += total;
  return offset;
}

/**
 * 每张卡的完整样式（对照旧版 useCoverFlow#cfCards）
 * 激活卡向前突出；两侧按环形 offset 阶梯后推旋转。
 */
const cfCards = computed(() => {
  const ratio = cfRatio.value;
  return images.value.map((image, index) => {
    const offset = offsetFor(index);
    const abs = Math.abs(offset);
    const active = index === flowIndex.value;
    let style: Record<string, string>;
    if (abs > 5) {
      // 远端卡留 DOM 接 transition，只隐掉
      style = { opacity: '0', pointerEvents: 'none' };
    } else if (offset === 0) {
      style = {
        transform: `translate(-50%, -50%) translateZ(${Math.round(CF.zDepth * ratio)}px) rotateY(0deg) scale(1.04)`,
        zIndex: '100'
      };
    } else {
      const sign = Math.sign(offset);
      const tx = offset * CF.spacing * ratio + sign * CF.centerOffset * ratio;
      style = {
        transform:
          `translate(-50%, -50%) translateX(${tx.toFixed(1)}px) translateZ(${(-abs * 35 * ratio).toFixed(1)}px) ` +
          `rotateY(${-sign * CF.rotateY}deg) scale(0.92)`,
        zIndex: String(100 - abs)
      };
    }
    return { image, index, active, hidden: abs > 5, style };
  });
});

/** 跳到指定张（越界按环形取模——按到边界没反应会让人以为坏了） */
function goTo(index: number): void {
  const total = images.value.length;
  if (total < 2) return;
  flowIndex.value = ((index % total) + total) % total;
}

function step(dir: number): void {
  goTo(flowIndex.value + dir);
}

/** 滚轮切换：横/竖向取大者，阈值 12 + 220ms 节流；编辑 / 灯箱期间不抢 */
let wheelLock = false;
function onFlowWheel(event: WheelEvent): void {
  if (lightboxActive.value != null || props.ctx.editing.value) return;
  event.preventDefault();
  if (wheelLock) return;
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (Math.abs(delta) <= 12) return;
  wheelLock = true;
  step(delta > 0 ? 1 : -1);
  setTimeout(() => {
    wheelLock = false;
  }, 220);
}

/** 触摸滑动（35px 阈值，与旧版一致） */
let touchX = 0;
function onTouchStart(event: TouchEvent): void {
  touchX = event.changedTouches[0]?.clientX ?? 0;
}
function onTouchEnd(event: TouchEvent): void {
  const end = event.changedTouches[0]?.clientX ?? 0;
  const diff = touchX - end;
  if (Math.abs(diff) >= 35) step(diff > 0 ? 1 : -1);
}

/** 键盘切换：输入焦点在表单控件、编辑弹窗打开或灯箱开着时不抢按键 */
function onKey(event: KeyboardEvent): void {
  if (!images.value.length || lightboxActive.value != null || props.ctx.editing.value) return;
  const target = event.target as HTMLElement | null;
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
  if (event.key === 'ArrowLeft') step(-1);
  else if (event.key === 'ArrowRight') step(1);
}

onMounted(() => {
  syncViewport();
  window.addEventListener('resize', syncViewport);
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport);
  window.removeEventListener('keydown', onKey);
});

/* ── Lightbox / 点卡 ─────────────────────────────────────────────────── */

const lightboxActive = ref<number | null>(null);
const lightboxImages = computed<LightboxImage[]>(() =>
  images.value.map(row => ({ src: row.url, name: row.name }))
);

/** 点卡：点激活的那张放大看，点两侧的就切过去 */
function onCardClick(index: number): void {
  if (index !== flowIndex.value) {
    goTo(index);
    return;
  }
  lightboxActive.value = index;
}

/* ── 删除（与文件积木同判据：owned + item:delete + 非预览模式） ──────────── */

const canDelete = computed(
  () =>
    Boolean(props.ctx.item.value?.permissions?.owned) &&
    props.ctx.hasPermission(VAULT_PERMISSION.ITEM_DELETE) &&
    !props.ctx.previewMode.value
);

/** 空态文案据此区分「待上传」 */
const canUpload = computed(
  () =>
    Boolean(props.ctx.item.value?.permissions?.owned) &&
    props.ctx.hasPermission(VAULT_PERMISSION.ITEM_WRITE) &&
    !props.ctx.previewMode.value
);

const removingKey = computed(() => props.ctx.removingKey.value ?? '');

/** 删除某张图（确认弹窗在 ctx.removeFile 内） */
async function onDelete(image: GalleryImage): Promise<void> {
  if (!canDelete.value || removingKey.value) return;
  await props.ctx.removeFile(image.key);
}
</script>

<template>
  <section class="gb">
    <!-- 空态占位：没有图片时显示虚线框 + 提示 -->
    <div v-if="!images.length" class="gb__empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M21 16l-5-5-8 8" />
      </svg>
      <span>{{ canUpload ? '暂无图片，待上传' : '暂无图片' }}</span>
    </div>

    <template v-else>
      <!-- 封面流舞台：3D 卡绝对定位，必须有确定高度；overflow 裁掉卡外倒影 -->
      <div class="gb__stage-wrap">
        <div
          class="gb__stage"
          @wheel="onFlowWheel"
          @touchstart.passive="onTouchStart"
          @touchend.passive="onTouchEnd"
        >
          <button v-if="images.length > 1" class="gb__nav gb__nav--prev" type="button" aria-label="上一张" @click="step(-1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>

          <div class="gb__flow">
            <div
              v-for="entry in cfCards"
              :key="entry.image.key"
              class="gb__slide"
              :class="{ 'is-active': entry.active, 'is-hidden': entry.hidden }"
              :style="entry.style"
              @click="onCardClick(entry.index)"
            >
              <div class="gb__face">
                <img
                  :src="entry.image.url"
                  :alt="entry.image.name"
                  loading="lazy"
                  draggable="false"
                />
                <!-- 两侧卡的暗角：距离感靠明度补一层 -->
                <span class="gb__dimmer" aria-hidden="true"></span>
              </div>

              <!-- 激活卡浮层：页码 / 下载 / 放大 / 删除 -->
              <div v-if="entry.active" class="gb__tools" @click.stop>
                <span v-if="images.length > 1" class="gb__pill mono-num">{{ flowIndex + 1 }} / {{ images.length }}</span>
                <span class="gb__acts">
                  <a
                    class="gb__pill gb__pill--icon"
                    :href="entry.image.url"
                    :download="entry.image.name"
                    :aria-label="`下载 ${entry.image.name}`"
                    :title="`下载 ${entry.image.name}`"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
                    </svg>
                  </a>
                  <button
                    class="gb__pill gb__pill--icon"
                    type="button"
                    :aria-label="`放大预览 ${entry.image.name}`"
                    :title="`放大预览 ${entry.image.name}`"
                    @click="lightboxActive = entry.index"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M21 21l-4.3-4.3M11 8v6M8 11h6" />
                    </svg>
                  </button>
                  <button
                    v-if="canDelete"
                    class="gb__pill gb__pill--icon gb__pill--danger"
                    type="button"
                    :disabled="removingKey === entry.image.key"
                    :aria-label="`删除 ${entry.image.name}`"
                    :title="`删除 ${entry.image.name}`"
                    @click="onDelete(entry.image)"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                    </svg>
                  </button>
                </span>
              </div>
            </div>
          </div>

          <button v-if="images.length > 1" class="gb__nav gb__nav--next" type="button" aria-label="下一张" @click="step(1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        <!-- 缩略图带：快速跳转 -->
        <div v-if="images.length > 1" class="gb__thumbs">
          <button
            v-for="(image, index) in images"
            :key="image.key"
            class="gb__thumb"
            :class="{ 'is-on': index === flowIndex }"
            type="button"
            :aria-label="`跳到 ${image.name || index + 1}`"
            @click="goTo(index)"
          >
            <img :src="image.url" :alt="image.name" loading="lazy" draggable="false" />
          </button>
        </div>
      </div>
    </template>

    <ImageLightbox :images="lightboxImages" v-model:active="lightboxActive" />
  </section>
</template>

<style scoped>
/* 颜色走主题令牌 --mauth-*；间距为 8 的倍数。 */
.gb {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.gb__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 132px;
  border-radius: var(--mauth-radius-sm, 9px);
  border: 1px dashed var(--mauth-border);
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: var(--fs-sm, 12.5px);
}

.gb__empty svg {
  width: 28px;
  height: 28px;
}

/* ── 封面流舞台 ──────────────────────────────────────────────────────── */
.gb__stage-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

/* 🔴 舞台必须有确定高度：3D 卡是绝对定位的，撑不开父级。
   🔴 倒影画在卡片外，舞台 overflow 裁切，别让倒影压到下面缩略图带。 */
.gb__stage {
  position: relative;
  width: 100%;
  height: clamp(210px, 34vw, 420px);
  padding: 8px;
  border-radius: var(--mauth-radius-sm, 9px);
  border: 1px solid var(--mauth-border);
  background: var(--mauth-surface-2);
  overflow: hidden;
  perspective: 1200px;
  touch-action: pan-y;
}

.gb__flow {
  position: absolute;
  inset: 8px;
  transform-style: preserve-3d;
}

.gb__slide {
  position: absolute;
  top: 50%;
  left: 50%;
  /* 宽高比 16:10：一张公式管宽（与 JS cardSize 同源：30vw / 170 / 400） */
  width: clamp(170px, 30vw, 400px);
  height: auto;
  aspect-ratio: 16 / 10;
  border-radius: 12px;
  cursor: pointer;
  transform-style: preserve-3d;
  transition:
    transform 0.55s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.55s ease,
    filter 0.55s ease;
  will-change: transform, opacity;
  /* iTunes 式倒影：一层渐变压在卡片下方，深浅主题通用 */
  -webkit-box-reflect: below 10px
    linear-gradient(to bottom, rgba(0, 0, 0, 0) 58%, rgba(0, 0, 0, 0.18) 82%, rgba(0, 0, 0, 0.45) 100%);
}

.gb__slide.is-active {
  cursor: zoom-in;
}

.gb__slide.is-hidden {
  opacity: 0;
  pointer-events: none;
}

.gb__face {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--mauth-border);
  background: var(--mauth-surface);
  box-shadow: 0 18px 40px -14px var(--mauth-shadow-color, rgba(0, 0, 0, 0.3));
}

.gb__face::after {
  /* 斜向高光 */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(135deg, color-mix(in srgb, var(--mauth-text) 10%, transparent) 0%, transparent 48%);
}

/* 激活卡：主色光晕把它从两侧「抬」出来 */
.gb__slide.is-active .gb__face {
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  box-shadow:
    0 24px 48px -12px var(--mauth-shadow-color, rgba(0, 0, 0, 0.35)),
    0 0 28px color-mix(in srgb, var(--mauth-primary) 32%, transparent);
}

.gb__face img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}

.gb__dimmer {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--mauth-text) 42%, transparent);
  opacity: 0;
  transition: opacity 0.55s ease;
  pointer-events: none;
}

.gb__slide:not(.is-active) .gb__dimmer {
  opacity: 1;
}

/* ── 工具胶囊（反色实底：文字/图标边缘清晰） ─────────────────────────── */
.gb__tools {
  position: absolute;
  right: 8px;
  bottom: 8px;
  left: 8px;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.gb__acts {
  display: flex;
  gap: 6px;
  margin-left: auto;
}

.gb__pill {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-text) 78%, transparent);
  color: var(--mauth-surface);
  font-size: var(--fs-xs, 11px);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 2px 8px color-mix(in srgb, #000 20%, transparent);
  transition: background-color 0.15s ease;
}

a.gb__pill:hover,
button.gb__pill:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mauth-text) 92%, transparent);
}

.gb__pill--icon {
  width: 26px;
  padding: 0;
  justify-content: center;
}

.gb__pill svg {
  width: 14px;
  height: 14px;
  display: block;
}

.gb__pill--danger:hover:not(:disabled) {
  background: var(--mauth-danger);
}

.gb__pill--danger:disabled {
  opacity: 0.5;
  cursor: default;
}

/* ── 导航箭头 ────────────────────────────────────────────────────────── */
.gb__nav {
  position: absolute;
  top: 50%;
  z-index: 200;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-text) 78%, transparent);
  color: var(--mauth-surface);
  cursor: pointer;
  transform: translateY(-50%);
  box-shadow: 0 2px 8px color-mix(in srgb, #000 20%, transparent);
  transition: background-color 0.15s ease;
}

.gb__nav:hover {
  background: color-mix(in srgb, var(--mauth-text) 92%, transparent);
}

.gb__nav--prev {
  left: 12px;
}

.gb__nav--next {
  right: 12px;
}

.gb__nav svg {
  width: 16px;
  height: 16px;
}

/* ── 缩略图带 ────────────────────────────────────────────────────────── */
.gb__thumbs {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 2px;
}

.gb__thumb {
  flex: 0 0 auto;
  width: 56px;
  height: 40px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: 6px;
  background: var(--mauth-surface-2);
  cursor: pointer;
  opacity: 0.72;
  transition:
    border-color 0.15s ease,
    opacity 0.15s ease;
}

.gb__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.gb__thumb:hover {
  opacity: 1;
}

.gb__thumb.is-on {
  border-color: var(--mauth-primary);
  box-shadow: 0 0 0 1px var(--mauth-primary);
  opacity: 1;
}

@media (max-width: 820px) {
  /* 窄屏只收舞台，不写第二套卡片尺寸 —— 两套公式会在断点处跳变 */
  .gb__stage {
    height: clamp(190px, 52vw, 280px);
    padding: 6px;
  }

  .gb__flow {
    inset: 6px;
  }

  .gb__nav {
    width: 28px;
    height: 28px;
  }
}
</style>
