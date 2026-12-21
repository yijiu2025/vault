<script setup lang="ts">
/**
 * 图集展示积木 · 纯展示组件
 *
 * 只展示 role=gallery-image 的图片（按服务端 index 顺序）：
 *   · 响应式网格排布（auto-fill），点击图片进入公共 ImageLightbox 放大预览；
 *   · 删除判据同文件积木（owned + vault:item:delete + 非预览模式）；
 *   · 无图片时显示虚线空态占位，不留空白积木。
 *
 * 与 media-block 的 media-image 使用不同专属 role，互不相通：
 * 需要同时展示截图与 HTML / 视频时，截图放本积木、演示放 media-block。
 *
 * @author yijiu2025
 * @since 2026-12-22
 */
import { computed, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { VAULT_PERMISSION } from '@/utils/permission';
import ImageLightbox from '@/components/ImageLightbox.vue';
import type { LightboxImage } from '@/components/ImageLightbox.vue';

const props = defineProps<{
  /** 条目上下文（详情页 / 预览上下文统一注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config（预留；图集积木不读配置） */
  config?: Record<string, unknown>;
}>();

/** 本积木专属 role（与 manifest.fileSlots 声明一致，防误传撞车） */
const GALLERY_ROLE = 'gallery-image';

interface GalleryRow {
  key: string;
  name: string;
  url: string;
}

/** 图集文件（顺序即服务端顺序） */
const images = computed<GalleryRow[]>(() => {
  const raw = (props.ctx.item.value?.files ?? []) as unknown as Array<Record<string, unknown>>;
  return raw
    .filter(f => String(f.role || '') === GALLERY_ROLE)
    .map((f, i) => ({
      key: `${GALLERY_ROLE}#${Number.isFinite(Number(f.index)) ? Number(f.index) : i}`,
      name: String(f.name || '未命名'),
      url: String(f.url || '')
    }));
});

/** 放大预览 */
const lightboxActive = ref<number | null>(null);
const lightboxImages = computed<LightboxImage[]>(() =>
  images.value.map(row => ({ src: row.url, name: row.name }))
);

/** 删除判据（与文件积木 / 媒体展示积木一致） */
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
async function onDelete(row: GalleryRow): Promise<void> {
  if (!canDelete.value || removingKey.value) return;
  await props.ctx.removeFile(row.key);
}
</script>

<template>
  <section class="gb">
    <!-- 空态占位：没有截图时显示虚线框 + 提示 -->
    <div v-if="!images.length" class="gb__empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M21 16l-5-5-8 8" />
      </svg>
      <span>{{ canUpload ? '暂无图片，待上传' : '暂无图片' }}</span>
    </div>

    <div v-else class="gb__grid">
      <figure v-for="(row, i) in images" :key="row.key" class="gb__item">
        <button
          class="gb__card"
          type="button"
          :aria-label="`放大预览 ${row.name}`"
          :title="row.name"
          @click="lightboxActive = i"
        >
          <img :src="row.url" :alt="row.name" loading="lazy" draggable="false" />
        </button>

        <div v-if="canDelete" class="gb__tools" @click.stop>
          <button
            class="gb__pill"
            type="button"
            :disabled="removingKey === row.key"
            :aria-label="`删除 ${row.name}`"
            :title="`删除 ${row.name}`"
            @click="onDelete(row)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
            </svg>
          </button>
        </div>
      </figure>
    </div>

    <ImageLightbox :images="lightboxImages" v-model:active="lightboxActive" />
  </section>
</template>

<style scoped>
/* 颜色走主题令牌 --mauth-*；间距为 8 的倍数。 */
.gb {
  display: flex;
  flex-direction: column;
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

.gb__grid {
  display: grid;
  /* auto-fit + 固定上限：单图居中约 380px，不会缩成小方块；多图自动换行并整体居中 */
  grid-template-columns: repeat(auto-fit, minmax(220px, 380px));
  justify-content: center;
  gap: 12px;
  min-width: 0;
}

.gb__item {
  position: relative;
  margin: 0;
  min-width: 0;
}

.gb__card {
  display: block;
  width: 100%;
  padding: 0;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: var(--mauth-surface-2);
  overflow: hidden;
  cursor: zoom-in;
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}

.gb__card:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  box-shadow: 0 12px 28px -14px var(--mauth-shadow-color, rgba(0, 0, 0, 0.35));
  transform: translateY(-1px);
}

.gb__card img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  object-position: top center;
  pointer-events: none;
  user-select: none;
}

.gb__tools {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
}

.gb__pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-text) 78%, transparent);
  color: var(--mauth-surface);
  cursor: pointer;
  box-shadow: 0 2px 8px color-mix(in srgb, #000 20%, transparent);
  transition: background-color 0.15s ease;
}

.gb__pill svg {
  width: 14px;
  height: 14px;
  display: block;
}

.gb__pill:hover:not(:disabled) {
  background: var(--mauth-danger);
}

.gb__pill:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
