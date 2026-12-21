<script setup lang="ts">
/**
 * GitHub 项目卡积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('github-project')`：展示项目一句话介绍、描述、功能亮点、
 * GitHub / 官网 / 下载地址（可复制 / 打开）与版本、平台、语言、协议、Star 徽章。
 * 不请求接口、不判身份；外链仅允许 http/https。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'github-project';

interface Feature {
  title: string;
  desc: string;
}

interface LinkItem {
  key: string;
  label: string;
  value: string;
  url: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const text = (key: string): string => String(other.value[key] ?? '').trim();

const tagline = computed(() => text('tagline'));
const description = computed(() => text('description'));
const note = computed(() => text('note'));
const repo = computed(() => text('repo'));

/** 只允许 http/https，避免 javascript: 等协议落进 href */
function safeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

const badges = computed(() => {
  const list: Array<{ label: string; value: string }> = [];
  const push = (label: string, value: string) => {
    if (value) list.push({ label, value });
  };
  push('版本', text('version'));
  push('平台', text('platform'));
  push('语言', text('language'));
  push('协议', text('license'));
  push('Star', text('stars'));
  return list;
});

const links = computed<LinkItem[]>(() => {
  const list: LinkItem[] = [];
  const add = (key: string, label: string, raw: string) => {
    const url = safeUrl(raw);
    if (url) list.push({ key, label, value: raw.trim(), url });
  };
  add('repo', 'GitHub 仓库', text('repoUrl'));
  add('homepage', '官网 / 演示', text('homepageUrl'));
  add('download', '下载地址', text('downloadUrl'));
  return list;
});

const features = computed<Feature[]>(() => {
  const raw = Array.isArray(other.value.features) ? other.value.features : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        title: String(obj.title ?? '').trim(),
        desc: String(obj.desc ?? '').trim()
      };
    })
    .filter(item => item.title || item.desc);
});

const hasContent = computed(
  () =>
    Boolean(
      tagline.value ||
        description.value ||
        note.value ||
        repo.value ||
        badges.value.length ||
        links.value.length ||
        features.value.length
    )
);

const copiedKey = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyLink(item: LinkItem): Promise<void> {
  const ok = await copyText(item.url);
  if (!ok) return;
  copiedKey.value = item.key;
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
  <section class="gp" aria-label="GitHub 项目卡">
    <template v-if="hasContent">
      <header class="gp__head">
        <div class="gp__titlewrap">
          <span class="gp__mark" aria-hidden="true">GH</span>
          <div class="gp__titles">
            <h3 v-if="repo" class="gp__repo">{{ repo }}</h3>
            <p v-if="tagline" class="gp__tagline">{{ tagline }}</p>
          </div>
        </div>
        <div v-if="badges.length" class="gp__badges">
          <span v-for="badge in badges" :key="badge.label" class="gp__badge">
            <i>{{ badge.label }}</i>{{ badge.value }}
          </span>
        </div>
      </header>

      <p v-if="description" class="gp__desc">{{ description }}</p>

      <div v-if="links.length" class="gp__links">
        <div v-for="item in links" :key="item.key" class="gp__link">
          <span class="gp__link-label">{{ item.label }}</span>
          <a class="gp__url" :href="item.url" target="_blank" rel="noopener noreferrer" :title="item.value">
            {{ item.value }}
          </a>
          <div class="gp__link-actions">
            <button
              type="button"
              class="gp__btn"
              :class="{ 'is-copied': copiedKey === item.key }"
              :title="`复制 ${item.label} 地址`"
              @click="copyLink(item)"
            >
              {{ copiedKey === item.key ? '已复制' : '复制' }}
            </button>
            <a class="gp__btn gp__btn--open" :href="item.url" target="_blank" rel="noopener noreferrer">打开 ↗</a>
          </div>
        </div>
      </div>

      <div v-if="features.length" class="gp__features">
        <h4 class="gp__subtitle">功能亮点 <span>{{ features.length }}</span></h4>
        <div class="gp__grid">
          <article v-for="(feature, index) in features" :key="index" class="gp__feature">
            <span class="gp__no">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="gp__feature-body">
              <strong v-if="feature.title" class="gp__feature-title">{{ feature.title }}</strong>
              <p v-if="feature.desc" class="gp__feature-desc">{{ feature.desc }}</p>
            </div>
          </article>
        </div>
      </div>

      <p v-if="note" class="gp__note">{{ note }}</p>
    </template>

    <div v-else class="gp__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.gp {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.gp__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.gp__titlewrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.gp__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #18181b;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.gp__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.gp__repo {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.35;
  word-break: break-word;
}

.gp__tagline {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.55;
}

.gp__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.gp__badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  white-space: nowrap;
}

.gp__badge i {
  color: var(--mauth-text-faint);
  font-style: normal;
  font-size: 9.5px;
}

.gp__desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.gp__links {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gp__link {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 7px 9px;
  border: 1px solid var(--mauth-border);
  border-radius: 9px;
  background: var(--mauth-surface);
}

.gp__link-label {
  flex: none;
  min-width: 74px;
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 650;
}

.gp__url {
  flex: 1 1 180px;
  min-width: 0;
  color: var(--mauth-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gp__url:hover {
  text-decoration: underline;
}

.gp__link-actions {
  display: flex;
  gap: 5px;
  flex: none;
}

.gp__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 7px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font: inherit;
  font-size: 10.5px;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
}

.gp__btn:hover {
  border-color: var(--mauth-border-strong);
  color: var(--mauth-text);
}

.gp__btn.is-copied {
  border-color: color-mix(in srgb, var(--mauth-primary) 50%, var(--mauth-border));
  color: var(--mauth-primary);
}

.gp__subtitle {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 7px;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  font-weight: 700;
}

.gp__subtitle span {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10px;
}

.gp__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 8px;
}

.gp__feature {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.gp__no {
  flex: none;
  color: var(--mauth-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.6;
}

.gp__feature-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.gp__feature-title {
  font-size: 12px;
  font-weight: 650;
  line-height: 1.4;
}

.gp__feature-desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.gp__note {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11px;
  line-height: 1.6;
}

.gp__empty {
  margin: 0;
  padding: 24px 12px;
  border: 1px dashed var(--mauth-border-strong);
  border-radius: 10px;
  text-align: center;
  color: var(--mauth-text-mid);
  font-size: 12px;
}

@media (max-width: 560px) {
  .gp__grid {
    grid-template-columns: 1fr;
  }
}
</style>
