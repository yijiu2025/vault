<script setup lang="ts">
/**
 * 媒体展示积木 · 纯展示组件（图片区对齐旧版预览区观感）
 *
 * 数据 = ctx.item.value.files（服务端排好序）按 mime 分三类：
 *   · 图片（image/*）→ 统一「舞台 + 流」模型：版式由模板积木位 config.flow 配置
 *     （coverflow 默认 / grid / row / stack），iTunes 倒影卡、暗角、光晕、
 *     工具胶囊、缩略图带全部对齐旧版 preview 区；点击进公共 Lightbox；
 *   · 视频（video/*）    → 内嵌播放器（controls，不自动播）；
 *   · HTML（text/html）  → 沙箱 iframe（sandbox，无 allow-same-origin）。
 *
 * 只读 ctx 渲染，不请求接口、不拼地址；预览上下文用假数据驱动真实渲染。
 *
 * @author yijiu2025
 * @since 2026-12-19
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { VAULT_PERMISSION } from '@/utils/permission';
import ImageLightbox from '@/components/ImageLightbox.vue';
import type { LightboxImage } from '@/components/ImageLightbox.vue';

const props = defineProps<{
  /** 条目上下文（详情页 / 预览上下文统一注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config：flow 选 coverflow（默认）/ grid / row / stack */
  config?: Record<string, unknown>;
}>();

type MediaKind = 'image' | 'video' | 'html';

/** 版式闭集（与旧版 preview__flow--* 一致） */
type FlowMode = 'coverflow' | 'grid' | 'row' | 'stack';

interface MediaRow {
  key: string;
  kind: MediaKind;
  name: string;
  url: string;
  /** iframe 沙箱演示专用地址（HTML 带 ?inline=1，其余与 url 相同） */
  embedUrl: string;
}

/** 按 mime 归类 */
function kindOf(mime: string): MediaKind {
  const m = String(mime || '').toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('text/html')) return 'html';
  return 'image';
}

/** HTML 沙箱 iframe 专用地址：后端对 text/html 默认 attachment，只有 ?inline=1 才内联渲染 */
function embedUrlOf(row: { kind: MediaKind; url: string }): string {
  if (row.kind !== 'html') return row.url;
  // data: URL 本身即内联内容，不拼 ?inline=1（拼了会被 HTML 解析器当正文渲染出来）；
  // 空 url 也不拼（否则相对地址解析回当前页，套娃加载整个应用）
  if (!row.url || /^data:/i.test(row.url)) return row.url;
  return row.url + (row.url.includes('?') ? '&' : '?') + 'inline=1';
}

/** 全部媒体文件（顺序即服务端顺序） */
/**
 * 本积木自己槽位的 role 闭集（专属值 media-*，与 manifest.fileSlots 声明一致）：
 * 只收这三个专属 role 的文件 —— 通用 role=image/video/html（API 误传）、文件积木 role=attachment、封面等
 * 上传的图片不进本积木的预览区。
 */
const SLOT_ROLES = new Set(['media-image', 'media-video', 'media-html']);

/** 本积木槽位内的媒体文件（按 role 归口，顺序即服务端顺序） */
const media = computed<MediaRow[]>(() => {
  const raw = (props.ctx.item.value?.files ?? []) as unknown as Array<Record<string, unknown>>;
  return raw
    .filter(f => SLOT_ROLES.has(String(f.role || '')))
    .map((f, i) => {
      const mime = String(f.mime || '');
      const name = String(f.name || '未命名');
      const base = {
        key: `${String(f.role || '')}#${Number.isFinite(Number(f.index)) ? Number(f.index) : i}`,
        kind: kindOf(mime),
        name,
        url: String(f.url || '')
      };
      return { ...base, embedUrl: embedUrlOf(base) };
    });
});

const images = computed(() => media.value.filter(row => row.kind === 'image'));
const videos = computed(() => media.value.filter(row => row.kind === 'video'));
const htmls = computed(() => media.value.filter(row => row.kind === 'html'));

/**
 * 严格三选一：一个积木实例只展示一种媒体类型（图片 / 视频 / HTML）。
 * 服务端已禁止混传 media-* 角色；这里仍做一次确定性收敛，兼容历史混合数据
 * （按服务端返回顺序取第一个媒体类型，绝不把多类内容同时渲染出来）。
 */
const activeKind = computed<MediaKind | null>(() => media.value[0]?.kind ?? null);

/* ── 舞台 + 流（旧版 preview 区同构：四版式、倒影卡、胶囊、缩略图带） ────── */

/** 版式：模板积木位 config.flow 可配；默认 coverflow（图片 < 3 张时回落网格，大图不至于空转） */
const flowMode = computed<FlowMode>(() => {
  const configured = String(props.config?.flow || '').toLowerCase();
  if (configured === 'grid' || configured === 'row' || configured === 'stack') return configured;
  return images.value.length >= 3 ? 'coverflow' : 'grid';
});
const isFlatMode = computed(() => flowMode.value === 'grid' || flowMode.value === 'row');

/** grid / row 的版式类名（coverflow 无修饰类、stack 类名照旧版） */
const flowClass = computed(() => `cf__flow--${flowMode.value}`);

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

/** 封面流 3D 布局常量（与旧版 useCoverFlow 同源） */
const CF = { baseCard: 290, rotateY: 52, spacing: 115, centerOffset: 65, zDepth: 150 } as const;

/** 视口宽：卡片尺寸与间距都随它重算 */
const viewportW = ref(typeof window === 'undefined' ? 1280 : window.innerWidth);

function syncViewport(): void {
  viewportW.value = window.innerWidth;
}

/**
 * 卡片宽的 JS 读数（CSS 侧 `--cf-card` 用同一条 clamp 公式，两处同源）：
 * `min(400, max(170, 视口宽×0.3))` —— 单条连续公式全范围生效，不在断点分叉。
 */
const cardSize = computed(() => Math.round(Math.min(400, Math.max(170, viewportW.value * 0.3))));

/** 布局比例：间距/偏移/景深随卡片同比缩放（旧版 useCoverFlow 同思路） */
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
 * 每张卡的完整样式（版式分派；对照旧版 useCoverFlow#cfCards）
 *
 * 卡片绝对定位在舞台中心（top/left 50%），transform 里带 translate(-50%,-50%) 归位：
 *   · coverflow：激活卡向前突出，两侧按环形 offset 阶梯后推旋转；
 *   · stack：横向偏移小、以 Z 后退 + 缩放为主，像一摞照片抽出来一张；
 *   · grid / row：静态版式，transform 留空由 CSS 网格/横排接管。
 */
const cfCards = computed(() => {
  const mode = flowMode.value;
  const ratio = cfRatio.value;
  return images.value.map((row, index) => {
    const offset = isFlatMode.value ? index - flowIndex.value : offsetFor(index);
    const abs = Math.abs(offset);
    const active = index === flowIndex.value;
    let style: Record<string, string>;

    if (isFlatMode.value) {
      style = { zIndex: '1' };
    } else if (abs > (mode === 'stack' ? 4 : 5)) {
      // 远端卡留 DOM 接 transition，只隐掉
      style = { opacity: '0', pointerEvents: 'none' };
    } else if (mode === 'stack') {
      const sign = Math.sign(offset);
      const tx = sign * Math.min(abs, 3) * 14 * ratio;
      const ty = Math.min(abs, 3) * 6 * ratio;
      const tz = -abs * 28 * ratio;
      const scale = offset === 0 ? 1 : Math.max(0.72, 0.92 - abs * 0.06);
      style = {
        transform: `translate(-50%, -50%) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) translateZ(${tz.toFixed(1)}px) scale(${scale})`,
        zIndex: String(100 - abs)
      };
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
    return { row, index, active, hidden: !isFlatMode.value && abs > (mode === 'stack' ? 4 : 5), style };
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

/** 滚轮切换：横/竖向取大者，阈值 12 + 220ms 节流（与旧版一致）；编辑 / 灯箱期间不抢 */
let wheelLock = false;
function onFlowWheel(event: WheelEvent): void {
  if (activeKind.value !== 'image' || lightboxActive.value != null || props.ctx.editing.value) return;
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

/** 键盘切换：全局监听，但输入焦点在表单控件、编辑弹窗打开或灯箱开着时不抢按键（旧版同款守卫） */
function onKey(event: KeyboardEvent): void {
  if (activeKind.value !== 'image' || !images.value.length || lightboxActive.value != null || props.ctx.editing.value) return;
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

/** 点卡：点激活的那张放大看，点两侧的就切过去（旧版 onCoverClick 同语义） */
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

/** 可上传（创作者本人 + item:write + 非预览模式）—— 空态文案据此区分「待上传」 */
const canUpload = computed(
  () =>
    Boolean(props.ctx.item.value?.permissions?.owned) &&
    props.ctx.hasPermission(VAULT_PERMISSION.ITEM_WRITE) &&
    !props.ctx.previewMode.value
);
const removingKey = computed(() => props.ctx.removingKey.value ?? '');

/** 删除任意媒体文件（封面流 / 网格 / 视频 / HTML 共用；确认弹窗在 ctx.removeFile 内） */
async function onDeleteRow(row: MediaRow): Promise<void> {
  if (!canDelete.value || removingKey.value) return;
  await props.ctx.removeFile(row.key);
}
</script>

<template>
  <section class="mb">
    <!-- 空态占位：三个槽位都没文件时显示「暂无文件，待上传」，不让积木变成一片空白 -->
    <div v-if="!media.length" class="mb__empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M21 16l-5-5-8 8" />
      </svg>
      <span>{{ canUpload ? '暂无文件，待上传' : '暂无文件' }}</span>
    </div>

    <!-- 图片区：舞台 + 流（旧版 preview 区同构，无小节标题一体化）；严格三选一，仅激活图片模式时渲染 -->
    <div v-if="activeKind === 'image'" class="mb__section">
      <div class="cf">
        <!-- 🔴 舞台必须有确定高度：3D 卡是绝对定位的，撑不开父级；overflow 裁掉卡外倒影 -->
        <div
          class="cf__stage"
          @wheel="onFlowWheel"
          @touchstart.passive="onTouchStart"
          @touchend.passive="onTouchEnd"
        >
          <button v-if="images.length > 1" class="cf__nav cf__nav--prev" type="button" aria-label="上一张" @click="step(-1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>

          <div class="cf__flow" :class="flowClass">
            <div
              v-for="card in cfCards"
              :key="card.row.key"
              class="cf__slide"
              :class="{ 'is-active': card.active, 'is-hidden': card.hidden }"
              :style="card.style"
              @click="onCardClick(card.index)"
            >
              <div class="cf__face">
                <img :src="card.row.url" :alt="card.row.name" loading="lazy" draggable="false" />
                <!-- 两侧卡的暗角：距离感靠明度补一层，比单纯缩小更有纵深 -->
                <span class="cf__dimmer" aria-hidden="true"></span>
              </div>

              <!-- 动作浮层：压在主图之上第二层；@click.stop 防点下载顺手开灯箱 -->
              <div v-if="card.active" class="cf__tools" @click.stop>
                <span v-if="images.length > 1" class="cf__pill mono-num">{{ flowIndex + 1 }} / {{ images.length }}</span>
                <span class="cf__acts">
                  <a
                    class="cf__pill cf__pill--icon"
                    :href="card.row.url"
                    :download="card.row.name"
                    :aria-label="`下载 ${card.row.name}`"
                    :title="`下载 ${card.row.name}`"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
                    </svg>
                  </a>
                  <button
                    class="cf__pill cf__pill--icon"
                    type="button"
                    :aria-label="`放大预览 ${card.row.name}`"
                    :title="`放大预览 ${card.row.name}`"
                    @click="lightboxActive = card.index"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M21 21l-4.3-4.3M11 8v6M8 11h6" />
                    </svg>
                  </button>
                </span>
              </div>

              <!-- 删除：右上角浮层；平铺版式每张可见卡都有，3D 版式仅激活卡 -->
              <div v-if="canDelete && (card.active || isFlatMode)" class="cf__tools cf__tools--corner" @click.stop>
                <button
                  class="cf__pill cf__pill--danger"
                  type="button"
                  :disabled="removingKey === card.row.key"
                  :aria-label="`删除 ${card.row.name}`"
                  :title="`删除 ${card.row.name}`"
                  @click="onDeleteRow(card.row)"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <button v-if="images.length > 1" class="cf__nav cf__nav--next" type="button" aria-label="下一张" @click="step(1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        <!-- 缩略图带：多图快速跳转（上传走编辑弹窗，这里不放「＋」） -->
        <div v-if="images.length > 1" class="cf__thumbs">
          <button
            v-for="(row, i) in images"
            :key="row.key"
            class="cf__thumb"
            :class="{ 'is-on': i === flowIndex }"
            type="button"
            :aria-label="`跳到 ${row.name}`"
            @click="goTo(i)"
          >
            <img :src="row.url" :alt="row.name" loading="lazy" draggable="false" />
          </button>
        </div>
      </div>
    </div>

    <!-- 视频区：舞台卡（16:9 播放器 + 右上删除 + 居中文件名）；严格三选一 -->
    <div v-if="activeKind === 'video'" class="mb__section">
      <div class="mb__videos">
        <figure v-for="row in videos" :key="row.key" class="mb__video">
          <div class="mb__stage">
            <video v-if="row.url" :src="row.url" controls preload="metadata" :aria-label="row.name"></video>
            <div v-else class="mb__stage-empty" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M10 8.5l5 3.5-5 3.5z" fill="currentColor" stroke="none" />
              </svg>
              <span>视频预览</span>
            </div>
            <div v-if="canDelete" class="cf__tools cf__tools--corner" @click.stop>
              <button
                class="cf__pill cf__pill--danger"
                type="button"
                :disabled="removingKey === row.key"
                :aria-label="`删除 ${row.name}`"
                :title="`删除 ${row.name}`"
                @click="onDeleteRow(row)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          </div>
        </figure>
      </div>
    </div>

    <!-- HTML 区：舞台卡（16:9 沙箱 iframe + 右上删除 + 居中文件名）；严格三选一 -->
    <div v-if="activeKind === 'html'" class="mb__section">
      <div class="mb__frames">
        <figure v-for="row in htmls" :key="row.key" class="mb__frame">
          <div class="mb__stage mb__stage--frame">
            <!-- 无 url 渲染占位，不拼 ?inline=1 相对路径 —— 那会套娃加载当前页 -->
            <iframe
              v-if="row.url"
              :src="row.embedUrl"
              sandbox="allow-scripts"
              :title="row.name"
              loading="lazy"
            ></iframe>
            <div v-else class="mb__stage-empty" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <path d="M8 6l-5 6 5 6M16 6l5 6-5 6" />
              </svg>
              <span>HTML 演示</span>
            </div>
            <div v-if="canDelete" class="cf__tools cf__tools--corner" @click.stop>
              <button
                class="cf__pill cf__pill--danger"
                type="button"
                :disabled="removingKey === row.key"
                :aria-label="`删除 ${row.name}`"
                :title="`删除 ${row.name}`"
                @click="onDeleteRow(row)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          </div>
        </figure>
      </div>
    </div>

    <ImageLightbox :images="lightboxImages" v-model:active="lightboxActive" />
  </section>
</template>

<style scoped>
/* 颜色一律走主题令牌 --mauth-*；间距全 8 的倍数。观感对齐旧版 preview 区。 */
.mb {
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}

.mb__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

/* 空态占位：虚线框 + 图标 + 提示（与旧版 preview__empty 同一套语言） */
.mb__empty {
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

.mb__empty svg {
  width: 28px;
  height: 28px;
}

/* ── 舞台 + 流（旧版 preview__stage / preview__flow 同构） ─────────── */

.cf {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

/* 🔴 舞台必须有确定高度：3D 卡是绝对定位的，撑不开父级。
   🔴 倒影画在卡片外，舞台 overflow 裁切，别让倒影压到下面缩略图带。 */
.cf__stage {
  position: relative;
  width: 100%;
  height: clamp(200px, 32vw, 400px);
  padding: 8px;
  border-radius: var(--mauth-radius-sm, 9px);
  border: 1px solid var(--mauth-border);
  background: var(--mauth-surface-2);
  overflow: hidden;
  perspective: 1200px;
  touch-action: pan-y;
}

.cf__flow {
  position: absolute;
  inset: 8px;
  transform-style: preserve-3d;
}

/* ── 四版式（旧版 preview__flow--* 照搬） ──────────────────────────── */

/* 网格平铺：静态铺开 */
.cf__flow--grid {
  position: static;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  transform-style: flat;
}

.cf__flow--grid .cf__slide {
  position: static;
  width: 100%;
  height: auto;
}

.cf__flow--grid .cf__dimmer {
  display: none;
}

/* 横向滑动 */
.cf__flow--row {
  position: static;
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 8px 4px 14px;
  transform-style: flat;
}

.cf__flow--row .cf__slide {
  position: static;
  flex: 0 0 clamp(170px, 26vw, 320px);
  width: auto;
  height: auto;
}

.cf__flow--row .cf__dimmer {
  display: none;
}

/* 层叠轮播：倒影只给 coverflow，叠卡时会穿层压到下一张 */
.cf__flow--stack .cf__slide {
  -webkit-box-reflect: unset;
}

/* ── 单张卡（旧版 preview__slide / preview__cardface 同构） ────────── */

.cf__slide {
  position: absolute;
  top: 50%;
  left: 50%;
  /* 宽高比锁 4:3：一张公式管宽（与 JS cardSize 同源：30vw / 170 / 400），
     高自动跟着走；图靠 object-fit:contain 完整落在这块面里，不再裁切 */
  width: clamp(170px, 30vw, 400px);
  height: auto;
  aspect-ratio: 4 / 3;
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

.cf__slide.is-active {
  cursor: zoom-in;
}

.cf__slide.is-hidden {
  opacity: 0;
  pointer-events: none;
}

.cf__face {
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

.cf__face::after {
  /* 斜向高光 */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(135deg, color-mix(in srgb, var(--mauth-text) 10%, transparent) 0%, transparent 48%);
}

/* 激活卡：主色光晕把它从两侧「抬」出来 */
.cf__slide.is-active .cf__face {
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  box-shadow:
    0 24px 48px -12px var(--mauth-shadow-color, rgba(0, 0, 0, 0.35)),
    0 0 28px color-mix(in srgb, var(--mauth-primary) 32%, transparent);
}

.cf__face img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}

.cf__dimmer {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--mauth-text) 42%, transparent);
  opacity: 0;
  transition: opacity 0.55s ease;
  pointer-events: none;
}

.cf__slide:not(.is-active) .cf__dimmer {
  opacity: 1;
}

/* ── 工具胶囊（反色实底：去掉 backdrop-filter 毛玻璃，文字/图标边缘才清晰） ── */

.cf__tools {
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

.cf__acts {
  display: flex;
  gap: 6px;
  margin-left: auto;
}

.cf__tools--corner {
  top: 8px;
  bottom: auto;
  left: auto;
  justify-content: flex-end;
}

.cf__pill {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  /* 实底高对比（旧版毛玻璃半透底压图会糊，弃用）：正文色 78% 压底 + 面板色字 */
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

a.cf__pill:hover,
button.cf__pill:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mauth-text) 92%, transparent);
}

.cf__pill--icon {
  width: 26px;
  padding: 0;
  justify-content: center;
}

.cf__pill svg {
  width: 14px;
  height: 14px;
  display: block;
}

/* 平时反色、hover 才翻红 */
.cf__pill--danger:hover:not(:disabled) {
  background: var(--mauth-danger);
}

.cf__pill--danger:disabled {
  opacity: 0.5;
  cursor: default;
}

/* ── 导航箭头（反色胶囊，跟图上下载/删除同一套语言） ───────────────── */

.cf__nav {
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
  /* 与工具胶囊同一套实底反色（去毛玻璃，边缘清晰） */
  background: color-mix(in srgb, var(--mauth-text) 78%, transparent);
  color: var(--mauth-surface);
  cursor: pointer;
  transform: translateY(-50%);
  box-shadow: 0 2px 8px color-mix(in srgb, #000 20%, transparent);
  transition: background-color 0.15s ease;
}

.cf__nav:hover {
  background: color-mix(in srgb, var(--mauth-text) 92%, transparent);
}

.cf__nav--prev {
  left: 12px;
}

.cf__nav--next {
  right: 12px;
}

.cf__nav svg {
  width: 16px;
  height: 16px;
}

/* ── 图下信息行 + 缩略图带（旧版 preview__cap / preview__thumbs） ──── */

.cf__thumbs {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 2px;
}

.cf__thumb {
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

.cf__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cf__thumb:hover {
  opacity: 1;
}

.cf__thumb.is-on {
  border-color: var(--mauth-primary);
  box-shadow: 0 0 0 1px var(--mauth-primary);
  opacity: 1;
}

/* ── 视频 / HTML：舞台卡（与图片舞台同一套语言：surface-2 底 + 边框 + 圆角） ── */

/* 弹性居中：单条居中限宽，多条自动并排（不再让单条孤零零落在左列） */
.mb__videos,
.mb__frames {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.mb__video,
.mb__frame {
  /* 尺寸随屏幕宽度连续缩放（与图片舞台同思路的 vw 公式）：单条居中、两条并排 */
  flex: 0 1 clamp(280px, 46vw, 720px);
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

/* HTML 演示多按整页（100vh）设计，比视频卡更宽更高：避免被压扁 */
.mb__frame {
  flex: 0 1 clamp(320px, 64vw, 1040px);
}

/* 舞台卡：右上角删除钮以它为定位锚点，overflow 裁圆角 */
.mb__stage {
  position: relative;
  border-radius: var(--mauth-radius-sm, 9px);
  border: 1px solid var(--mauth-border);
  background: var(--mauth-surface-2);
  overflow: hidden;
}

.mb__stage video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: contain;
  background: #000;
}

.mb__stage--frame iframe {
  display: block;
  width: 100%;
  /* 16:10 比视频的 16:9 更高，配更宽的卡（1040）→ 1040×650，接近整页原比例 */
  aspect-ratio: 16 / 10;
  min-height: 320px;
  border: 0;
  background: var(--mauth-surface);
}

/* 无源占位（无 url 时的兜底）：图标 + 一行字 */
.mb__stage-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  aspect-ratio: 16 / 9;
  color: var(--mauth-text-faint);
  font-size: var(--fs-xs, 11px);
}

.mb__stage-empty svg {
  width: 28px;
  height: 28px;
}

@media (max-width: 820px) {
  /* 窄屏单列撑满整行 */
  .mb__video,
  .mb__frame {
    flex-basis: 100%;
  }

  /* 只收舞台，不写第二套卡片尺寸 —— 两套公式会在断点处跳变（旧版同训） */
  .cf__stage {
    height: clamp(190px, 30vw, 260px);
    padding: 6px;
  }

  .cf__flow {
    inset: 6px;
  }

  .cf__nav {
    width: 28px;
    height: 28px;
  }
}
</style>
