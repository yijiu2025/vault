<script setup lang="ts">
/**
 * 相关链接积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('links-block').links[]`（title / url / description / tag）；
 * 只放行 http(s) 外链，新窗口 noopener noreferrer；支持复制链接；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'links-block';

interface LinkItem {
  title: string;
  url: string;
  description: string;
  tag: string;
  host: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

/** 仅允许 http(s) 外链（拒绝 javascript: / data: / 协议相对等） */
function safeExternalUrl(raw: string): string {
  const url = String(raw || '').trim();
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return '';
  return url;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

const links = computed<LinkItem[]>(() => {
  const raw = Array.isArray(other.value.links) ? other.value.links : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const url = safeExternalUrl(String(obj.url ?? ''));
      return {
        title: String(obj.title ?? '').trim(),
        url,
        description: String(obj.description ?? '').trim(),
        tag: String(obj.tag ?? '').trim(),
        host: hostOf(url)
      };
    })
    .filter(link => link.title || link.url);
});

const copiedIndex = ref(-1);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyLink(url: string, index: number): Promise<void> {
  if (!url) return;
  const ok = await copyText(url);
  if (!ok) return;
  copiedIndex.value = index;
  if (copiedTimer) clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedIndex.value = -1;
  }, 1600);
}

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer);
});
</script>

<template>
  <section class="lk" aria-label="相关链接">
    <div v-if="links.length" class="lk__grid">
      <article v-for="(link, index) in links" :key="index" class="lk__card">
        <div class="lk__head">
          <span class="lk__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.9 5.03" />
              <path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07l1.22-1.22" />
            </svg>
          </span>
          <div class="lk__title-wrap">
            <a
              v-if="link.url"
              class="lk__title"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              :title="link.url"
            >
              {{ link.title || link.host || link.url }}
            </a>
            <span v-else class="lk__title lk__title--plain">{{ link.title || '未命名链接' }}</span>
            <span v-if="link.host" class="lk__host">{{ link.host }}</span>
          </div>
          <span v-if="link.tag" class="lk__tag">{{ link.tag }}</span>
        </div>
        <p v-if="link.description" class="lk__desc">{{ link.description }}</p>
        <div class="lk__foot">
          <span v-if="!link.url" class="lk__invalid">链接地址无效（仅支持 http/https）</span>
          <span v-else class="lk__spacer"></span>
          <button
            v-if="link.url"
            type="button"
            class="lk__copy"
            :class="{ 'is-copied': copiedIndex === index }"
            @click="copyLink(link.url, index)"
          >
            {{ copiedIndex === index ? '已复制' : '复制链接' }}
          </button>
        </div>
      </article>
    </div>

    <div v-else class="lk__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.lk {
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.lk__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

.lk__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
  transition:
    border-color 0.15s,
    background-color 0.15s;
}

.lk__card:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 40%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 3%, var(--mauth-surface));
}

.lk__head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.lk__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--mauth-primary) 11%, transparent);
  color: var(--mauth-primary);
}

.lk__icon svg {
  width: 15px;
  height: 15px;
}

.lk__title-wrap {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  gap: 2px;
}

.lk__title {
  overflow: hidden;
  color: var(--mauth-text);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk__title:hover {
  color: var(--mauth-primary);
  text-decoration: underline;
}

.lk__title--plain {
  color: var(--mauth-text-mid);
}

.lk__host {
  overflow: hidden;
  color: var(--mauth-text-faint);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk__tag {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  white-space: nowrap;
}

.lk__desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.lk__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
}

.lk__spacer {
  flex: 1;
}

.lk__invalid {
  color: var(--mauth-danger, #d03050);
  font-size: 10.5px;
}

.lk__copy {
  flex: none;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 6px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
}

.lk__copy:hover {
  border-color: var(--mauth-primary);
  color: var(--mauth-primary);
}

.lk__copy.is-copied {
  border-color: transparent;
  background: var(--mauth-ok, #16a34a);
  color: #fff;
}

.lk__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .lk {
    padding: 12px;
  }

  .lk__grid {
    grid-template-columns: 1fr;
  }
}
</style>
