<script setup lang="ts">
/**
 * 图集展示积木 · 纯展示组件
 *
 * 图片来自 role=gallery-image 的文件（按服务端 index 顺序）；卡片信息来自
 * `other.items`（与图片按顺序一一对应）：title / desc / tags / url。
 *   · tags 用 / 或逗号分隔，支持多个标签；顶部按标签生成分类筛选，一张卡片可出现在多个分类；
 *   · url 支持站内 /item/<publicId> 与 http/https 外链（其它协议不渲染）；
 *   · 未填写 items / title / subtitle 时退化为纯图片网格（兼容旧条目）；
 *   · 点击图片进入公共 ImageLightbox 放大预览；删除判据同文件积木。
 *
 * 与 media-block 的 media-image 使用不同专属 role，互不相通：
 * 需要同时展示截图与 HTML / 视频时，截图放本积木、演示放 media-block。
 *
 * @author yijiu2025
 * @since 2026-12-22（v2：分类标签 / 卡片信息 / 链接）
 */
import { computed, ref, watch } from 'vue';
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
const BLOCK_CODE = 'gallery-block';

interface GalleryImage {
  key: string;
  name: string;
  url: string;
}

interface CardMeta {
  title: string;
  desc: string;
  tags: string[];
  rawUrl: string;
  link: { href: string; external: boolean } | null;
}

interface GalleryCard {
  key: string;
  image: GalleryImage | null;
  imageIndex: number | null;
  title: string;
  desc: string;
  tags: string[];
  rawUrl: string;
  link: CardMeta['link'];
  initial: string;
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

/** 本积木字段值（block_values.other） */
const other = computed<Record<string, unknown>>(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const heading = computed(() => String(other.value.title ?? '').trim());
const subtitle = computed(() => String(other.value.subtitle ?? '').trim());

/** 标签拆分：支持 / ／ , ， 、 换行；去掉前导 # 并去重 */
function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map(tag => String(tag ?? '').replace(/^#+/, '').trim()).filter(Boolean))].slice(0, 8);
  }
  const text = String(raw ?? '');
  return [
    ...new Set(
      text
        .split(/[\/／,，、\n]+/)
        .map(tag => tag.replace(/^#+/, '').trim())
        .filter(Boolean)
    )
  ].slice(0, 8);
}

/** 链接归一：只允许站内路径（非 //）与 http/https 外链，其它协议一律不渲染 */
function parseLink(raw: unknown): { href: string; external: boolean } | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//') && !/[\s\\]/.test(value)) {
    return { href: value, external: false };
  }
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return { href: url.href, external: true };
    }
  } catch {
    /* 非法 URL 不渲染链接 */
  }
  return null;
}

/** 卡片信息（与图片按 index 对齐） */
const metaItems = computed<CardMeta[]>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  return raw.map(entry => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    return {
      title: String(obj.title ?? '').trim(),
      desc: String(obj.desc ?? '').trim(),
      tags: parseTags(obj.tags),
      rawUrl: String(obj.url ?? '').trim(),
      link: parseLink(obj.url)
    };
  });
});

/** 是否启用卡片信息模式（标题 / 说明 / 任一非空 items） */
const hasMeta = computed(
  () =>
    Boolean(heading.value || subtitle.value) ||
    metaItems.value.some(item => item.title || item.desc || item.tags.length || item.link)
);

/** 卡片列表：图片与卡片信息按 index 对齐；有 items 但没图时用占位封面 */
const cards = computed<GalleryCard[]>(() => {
  const total = Math.max(images.value.length, metaItems.value.length);
  return Array.from({ length: total }, (_, index) => {
    const image = images.value[index] ?? null;
    const meta = metaItems.value[index] ?? { title: '', desc: '', tags: [], rawUrl: '', link: null };
    return {
      key: image ? image.key : `card#${index}`,
      image,
      imageIndex: image ? index : null,
      title: meta.title,
      desc: meta.desc,
      tags: meta.tags,
      rawUrl: meta.rawUrl,
      link: meta.link,
      initial: (meta.title || '图').trim().slice(0, 1).toUpperCase()
    };
  });
});

/** 分类标签（按首次出现顺序；含每个标签下的卡片数） */
const allTags = computed<Array<{ name: string; count: number }>>(() => {
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const card of cards.value) {
    for (const tag of card.tags) {
      if (!counts.has(tag)) order.push(tag);
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return order.map(name => ({ name, count: counts.get(name) ?? 0 }));
});

const activeTag = ref('');

watch(allTags, tags => {
  if (activeTag.value && !tags.some(tag => tag.name === activeTag.value)) activeTag.value = '';
});

/** 当前分类下可见的卡片（多标签卡片会出现在每个所属分类） */
const visibleCards = computed(() =>
  activeTag.value ? cards.value.filter(card => card.tags.includes(activeTag.value)) : cards.value
);

/** 放大预览 */
const lightboxActive = ref<number | null>(null);
const lightboxImages = computed<LightboxImage[]>(() =>
  images.value.map(row => ({ src: row.url, name: row.name }))
);

function openCard(card: GalleryCard): void {
  if (card.imageIndex == null) return;
  lightboxActive.value = card.imageIndex;
}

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
async function onDelete(image: GalleryImage): Promise<void> {
  if (!canDelete.value || removingKey.value) return;
  await props.ctx.removeFile(image.key);
}
</script>

<template>
  <section class="gb">
    <!-- 空态占位：没有图片也没有卡片信息时显示虚线框 + 提示 -->
    <div v-if="!cards.length" class="gb__empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="M21 16l-5-5-8 8" />
      </svg>
      <span>{{ canUpload ? '暂无图片，待上传' : '暂无图片' }}</span>
    </div>

    <template v-else>
      <header v-if="hasMeta && (heading || subtitle || allTags.length)" class="gb__head">
        <div v-if="heading || subtitle" class="gb__heading">
          <h3 v-if="heading" class="gb__heading-title">{{ heading }}</h3>
          <p v-if="subtitle" class="gb__heading-sub">{{ subtitle }}</p>
        </div>
        <div v-if="allTags.length" class="gb__filters" role="tablist" aria-label="图集分类">
          <button
            class="gb__filter"
            :class="{ 'is-on': !activeTag }"
            type="button"
            role="tab"
            :aria-selected="!activeTag"
            @click="activeTag = ''"
          >
            全部
            <span class="gb__filter-n">{{ cards.length }}</span>
          </button>
          <button
            v-for="tag in allTags"
            :key="tag.name"
            class="gb__filter"
            :class="{ 'is-on': activeTag === tag.name }"
            type="button"
            role="tab"
            :aria-selected="activeTag === tag.name"
            @click="activeTag = activeTag === tag.name ? '' : tag.name"
          >
            {{ tag.name }}
            <span class="gb__filter-n">{{ tag.count }}</span>
          </button>
        </div>
      </header>

      <div class="gb__grid" :class="{ 'gb__grid--plain': !hasMeta }">
        <article v-for="card in visibleCards" :key="card.key" class="gb__item" :class="{ 'gb__item--text': hasMeta && !card.image }">
          <div class="gb__cover">
            <button
              v-if="card.image"
              class="gb__cover-btn"
              type="button"
              :aria-label="`放大预览 ${card.image.name}`"
              :title="card.image.name"
              @click="openCard(card)"
            >
              <img :src="card.image.url" :alt="card.image.name" loading="lazy" draggable="false" />
            </button>
            <div v-else class="gb__placeholder" aria-hidden="true">
              <span>{{ card.initial }}</span>
            </div>

            <div v-if="canDelete && card.image" class="gb__tools" @click.stop>
              <button
                class="gb__pill"
                type="button"
                :disabled="removingKey === card.image.key"
                :aria-label="`删除 ${card.image.name}`"
                :title="`删除 ${card.image.name}`"
                @click="onDelete(card.image)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                </svg>
              </button>
            </div>
          </div>

          <div v-if="hasMeta && (card.title || card.desc || card.tags.length || card.link)" class="gb__body">
            <h4 v-if="card.title" class="gb__title">{{ card.title }}</h4>
            <p v-if="card.desc" class="gb__desc">{{ card.desc }}</p>
            <div v-if="card.tags.length" class="gb__tags">
              <button
                v-for="tag in card.tags"
                :key="tag"
                class="gb__tag"
                :class="{ 'is-on': activeTag === tag }"
                type="button"
                @click="activeTag = activeTag === tag ? '' : tag"
              >
                #{{ tag }}
              </button>
            </div>
            <a
              v-if="card.link"
              class="gb__link"
              :href="card.link.href"
              :target="card.link.external ? '_blank' : undefined"
              :rel="card.link.external ? 'noopener noreferrer' : undefined"
              :title="card.rawUrl"
            >
              打开链接
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M7 17L17 7M9 7h8v8" />
              </svg>
            </a>
          </div>
        </article>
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

/* ── 标题 + 分类筛选 ─────────────────────────────────────────────────── */
.gb__head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.gb__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gb__heading-title {
  margin: 0;
  font-size: var(--fs-lg, 17px);
  font-weight: 700;
  line-height: 1.35;
  color: var(--mauth-text);
}

.gb__heading-sub {
  margin: 0;
  font-size: var(--fs-sm, 12.5px);
  line-height: 1.6;
  color: var(--mauth-text-mid);
}

.gb__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gb__filter {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.gb__filter:hover {
  color: var(--mauth-text);
  border-color: color-mix(in srgb, var(--mauth-primary) 34%, var(--mauth-border));
}

.gb__filter.is-on {
  border-color: var(--mauth-primary);
  background: color-mix(in srgb, var(--mauth-primary) 13%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

.gb__filter-n {
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

/* ── 网格与卡片 ──────────────────────────────────────────────────────── */
.gb__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 280px));
  justify-content: start;
  gap: 12px;
  min-width: 0;
}

/* 无卡片信息的旧条目：沿用大图居中网格 */
.gb__grid--plain {
  grid-template-columns: repeat(auto-fit, minmax(220px, 380px));
  justify-content: center;
}

.gb__item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: var(--mauth-surface);
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.18s ease;
}

.gb__item:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  box-shadow: 0 12px 28px -14px var(--mauth-shadow-color, rgba(0, 0, 0, 0.35));
  transform: translateY(-1px);
}

.gb__cover {
  position: relative;
  min-width: 0;
  background: var(--mauth-surface-2);
}

.gb__cover-btn {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
}

.gb__cover-btn img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  object-position: top center;
  pointer-events: none;
  user-select: none;
}

.gb__item--text .gb__cover {
  background: color-mix(in srgb, var(--mauth-primary) 12%, var(--mauth-surface-2));
}

.gb__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 16 / 10;
  background:
    radial-gradient(60% 70% at 18% 12%, color-mix(in srgb, var(--mauth-primary) 34%, transparent), transparent 70%),
    radial-gradient(55% 65% at 86% 88%, color-mix(in srgb, var(--mauth-primary-2, var(--mauth-primary)) 24%, transparent), transparent 70%),
    var(--mauth-surface-2);
  color: color-mix(in srgb, var(--mauth-primary) 72%, var(--mauth-text));
  font-size: 30px;
  font-weight: 700;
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

.gb__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 12px;
  min-width: 0;
}

.gb__title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.45;
  color: var(--mauth-text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.gb__desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--mauth-text-mid);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.gb__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.gb__tag {
  padding: 2px 7px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 10.5px;
  line-height: 1.5;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    background-color 0.15s;
}

.gb__tag:hover,
.gb__tag.is-on {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
}

.gb__link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  margin-top: 2px;
  color: var(--mauth-primary);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  text-decoration: none;
}

.gb__link:hover {
  text-decoration: underline;
}

.gb__link svg {
  width: 13px;
  height: 13px;
  display: block;
}
</style>
