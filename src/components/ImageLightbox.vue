<script setup lang="ts">
/**
 * 公共 · 图片放大预览（Lightbox，观感对齐旧版 lbox）
 *
 * 全屏浮层：点击遮罩 / Esc / 底部胶囊「关闭」均可关闭，左右方向键与箭头按钮
 * 切换（循环）；底部一条胶囊放「文件名 + 下载 + 关闭」。
 * 自身 teleport 到 body，脱离主题作用域 —— 遮罩取正文色压暗（不用纯黑），
 * 不依赖 --mauth-* 令牌之外的主题刻度，浅色 / 深色主题下观感一致。
 *
 * 用法：
 *   <ImageLightbox :images="imgs" v-model:active="active" />
 *   images: { src, name? }[]；active 为 null 时关闭。
 *
 * 使用方：media-block 图片区、MarkdownView 正文图片。
 *
 * @author yijiu2025
 * @since 2026-12-19
 */
import { computed, onBeforeUnmount, onMounted, watch } from 'vue';

/** 一张可预览的图 */
export interface LightboxImage {
  src: string;
  name?: string;
}

const props = defineProps<{
  /** 可切换的图片清单（打开期间循环切换） */
  images: LightboxImage[];
  /** 当前下标；null = 关闭 */
  active: number | null;
}>();

const emit = defineEmits<{ (e: 'update:active', value: number | null): void }>();

/** 当前展示的图（下标越界视为关闭） */
const current = computed<LightboxImage | null>(() =>
  props.active == null ? null : props.images[props.active] ?? null
);

function close(): void {
  emit('update:active', null);
}

/** 循环切换 */
function step(dir: number): void {
  if (props.active == null || props.images.length < 2) return;
  const total = props.images.length;
  emit('update:active', (props.active + dir + total) % total);
}

function onKey(event: KeyboardEvent): void {
  if (props.active == null) return;
  if (event.key === 'Escape') close();
  else if (event.key === 'ArrowLeft') step(-1);
  else if (event.key === 'ArrowRight') step(1);
}

/** 打开期间锁页面滚动 */
function lockScroll(lock: boolean): void {
  document.body.style.overflow = lock ? 'hidden' : '';
}

watch(
  () => props.active,
  (value, before) => {
    if ((value == null) !== (before == null)) lockScroll(value != null);
  }
);

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  lockScroll(false);
});
</script>

<template>
  <Teleport to="body">
    <div v-if="current" class="lb" role="dialog" aria-modal="true" :aria-label="current.name || '图片预览'" @click.self="close">
      <button
        v-if="images.length > 1"
        class="lb__nav lb__nav--prev"
        type="button"
        aria-label="上一张"
        @click="step(-1)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>

      <figure class="lb__stage">
        <img :key="current.src" :src="current.src" :alt="current.name || ''" draggable="false" />
      </figure>

      <!-- 底部一条胶囊：文件名 + 下载 + 关闭（旧版 lbox__bar 同款） -->
      <div class="lb__bar">
        <span v-if="current.name" class="lb__name mono-num" :title="current.name">{{ current.name }}</span>
        <span v-if="images.length > 1" class="lb__count mono-num">{{ (active ?? 0) + 1 }} / {{ images.length }}</span>
        <a
          v-if="current.name"
          class="lb__btn"
          :href="current.src"
          :download="current.name"
          :aria-label="`下载 ${current.name}`"
          title="下载原图"
          @click.stop
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
          </svg>
          下载
        </a>
        <button class="lb__btn" type="button" aria-label="关闭预览" @click="close">关闭</button>
      </div>

      <button
        v-if="images.length > 1"
        class="lb__nav lb__nav--next"
        type="button"
        aria-label="下一张"
        @click="step(1)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
/*
 * 旧版 lbox 观感：遮罩取正文色压暗（不用纯黑）+ 轻模糊；底部一条胶囊放
 * 文件名 / 下载 / 关闭；teleport 到 body 后不继承页面字号刻度，这里用固定 px。
 */
.lb {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, #17181c 72%, transparent);
  backdrop-filter: blur(3px);
  animation: lb-in 0.16s ease-out;
}

@keyframes lb-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.lb__stage {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lb__stage img {
  display: block;
  max-width: 92vw;
  max-height: 82vh;
  object-fit: contain;
  border-radius: 9px;
  user-select: none;
}

/* 底部一条：文件名 + 页码 + 下载 + 关闭 */
.lb__bar {
  position: absolute;
  left: 50%;
  bottom: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(92vw, 720px);
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(20, 21, 25, 0.92);
  color: #fff;
  font-size: 12px;
  transform: translateX(-50%);
}

.lb__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(255, 255, 255, 0.72);
  font-variant-numeric: tabular-nums;
}

.lb__count {
  flex: none;
  color: rgba(255, 255, 255, 0.45);
  font-variant-numeric: tabular-nums;
}

.mono-num {
  font-family: ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace;
}

.lb__btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  text-decoration: none;
  transition: background-color 0.15s;
}

.lb__btn:hover {
  background: rgba(255, 255, 255, 0.18);
}

.lb__btn svg {
  width: 13px;
  height: 13px;
}

.lb__nav {
  position: absolute;
  top: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(20, 21, 25, 0.92);
  color: #fff;
  cursor: pointer;
  transform: translateY(-50%);
  transition:
    border-color 0.15s,
    color 0.15s;
}

.lb__nav:hover {
  border-color: var(--mauth-primary, #6366f1);
  color: var(--mauth-primary, #6366f1);
}

.lb__nav--prev {
  left: 16px;
}

.lb__nav--next {
  right: 16px;
}

.lb__nav svg {
  width: 18px;
  height: 18px;
}
</style>
