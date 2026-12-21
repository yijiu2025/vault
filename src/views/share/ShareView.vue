<script setup lang="ts">
/**
 * 匿名只读分享页（`/share/:token`）
 *
 * 不经过 AppShell、不需要登录；仅凭 URL 中的分享 token 读取公开条目并渲染积木。
 * 模块级路由 `/api/vault-share/v1` 只提供读能力；页面隐藏所有编辑 / 上传 / 删除入口。
 * 顶部提供复制 Markdown、下载 .md / .json（图片默认内嵌 base64），方便转给其他 AI。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { exportSharedItem, fetchSharedItem } from '@/api/share';
import type { VaultExportResult, VaultItem, VaultShare } from '@/api/types';
import { getBlockComponent } from '@/blocks';
import { blockOther } from '@/utils/item-blocks';
import { copyText, formatBytes, formatDateTime } from '@/utils/format';
import type { ItemViewContext } from '@/theme/views/item';

const route = useRoute();
const token = computed(() => String(route.params.token ?? '').trim());

const item = ref<VaultItem | null>(null);
const share = ref<{ tokenPrefix: string; label: string; expiresAt: string | null; createdAt: string | null } | null>(
  null
);
const loading = ref(true);
const error = ref('');

const copiedMd = ref(false);
const exporting = ref('');
const exportError = ref('');

/** 积木异步组件缓存（code → component） */
const componentCache = new Map<string, ReturnType<typeof defineAsyncComponent>>();

function componentOf(code: string) {
  if (componentCache.has(code)) return componentCache.get(code) ?? null;
  const loader = getBlockComponent(code);
  if (!loader) return null;
  const comp = defineAsyncComponent(loader as () => Promise<never>);
  componentCache.set(code, comp);
  return comp;
}

/** 只读条目上下文：隐藏所有写入口，文件 URL 已由后端重写为分享路由 */
const shareCtx = {
  item,
  loading,
  error,
  hasPermission: () => false,
  previewMode: ref(false),
  togglePreviewMode: () => undefined,
  kindName: computed(() => ''),
  visibilityOptions: computed(() => []),
  collectionCrumbs: computed(() => []),
  filesSummary: computed(() => ''),
  apiPayloadJson: computed(() => ''),
  apiItemUrl: computed(() => ''),
  publishing: ref(false),
  publishError: ref(''),
  publish: async () => undefined,
  unpublish: async () => undefined,
  removeItem: async () => undefined,
  reload: () => undefined,
  back: () => undefined,
  goLibrary: () => undefined,
  goCollections: () => undefined,
  canManageCollections: computed(() => false),
  goCollection: () => undefined,
  uploadPromptText: computed(() => ''),
  ingestCopied: ref(false),
  copyIngestGuide: async () => undefined,
  aiPromptLoading: ref(false),
  openShare: () => undefined,
  editing: ref(false),
  draft: { title: '', summary: '', tags: '', collectionId: null, visibility: 'public' },
  saving: ref(false),
  editError: ref(''),
  collectionOptions: computed(() => []),
  startEdit: () => undefined,
  cancelEdit: () => undefined,
  saveEdit: async () => undefined,
  removingKey: ref(''),
  removeFile: async () => undefined,
  uploading: ref(false),
  uploadProgress: ref(0),
  uploadError: ref(''),
  replaceCover: async () => undefined,
  replacingCover: ref(false),
  coverSource: computed(() => ({ html: '', url: '', position: '' })),
  clearCover: async () => undefined,
  extraBlocks: computed(() => []),
  extraBlockOrder: () => 0,
  loadBlockComponent: (code: string) => getBlockComponent(code),
  blockConfig: (code: string) => blockOther(item.value?.blocks, code),
  blockGroups: computed(() => []),
  blockEditCtx: {} as ItemViewContext['blockEditCtx'],
  metaFields: computed(() => []),
  metaFieldValues: ref({}),
  updateMetaField: () => undefined
} as unknown as ItemViewContext;

/** 可渲染积木（跳过无展示组件的积木） */
const renderBlocks = computed(() => {
  const blocks = item.value?.blocks ?? [];
  return blocks
    .map(block => ({ block, component: componentOf(block.code) }))
    .filter((entry): entry is { block: VaultItem['blocks'][number]; component: NonNullable<ReturnType<typeof componentOf>> } =>
      Boolean(entry.component)
    );
});

/** 页面是否已有内容头（避免重复大标题） */
const hasContentHead = computed(() => (item.value?.blocks ?? []).some(block => block.code === 'content-head'));

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const detail = await fetchSharedItem(token.value);
    item.value = detail.item;
    share.value = detail.share;
    document.title = `${detail.item.title || '分享内容'} · 藏宝阁`;
  } catch (err) {
    item.value = null;
    error.value = err instanceof Error ? err.message : '分享内容不存在或已失效';
  } finally {
    loading.value = false;
  }
}

async function copyMarkdown(): Promise<void> {
  if (exporting.value) return;
  exporting.value = 'copy';
  exportError.value = '';
  try {
    const result = await exportSharedItem(token.value, 'md', true);
    const ok = await copyText(result.content);
    if (!ok) {
      exportError.value = '复制失败（浏览器拒绝了剪贴板写入）';
      return;
    }
    copiedMd.value = true;
    setTimeout(() => {
      copiedMd.value = false;
    }, 1800);
  } catch (err) {
    exportError.value = err instanceof Error ? err.message : '生成 Markdown 失败';
  } finally {
    exporting.value = '';
  }
}

async function downloadExport(format: 'md' | 'json'): Promise<void> {
  if (exporting.value) return;
  exporting.value = format;
  exportError.value = '';
  try {
    const result: VaultExportResult = await exportSharedItem(token.value, format, true);
    const blob = new Blob([result.content], { type: result.mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename || `share.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (err) {
    exportError.value = err instanceof Error ? err.message : '导出失败';
  } finally {
    exporting.value = '';
  }
}

function shareSummary(s: VaultShare | { expiresAt: string | null; label: string } | null): string {
  if (!s) return '';
  const parts: string[] = [];
  if (s.label) parts.push(s.label);
  if (s.expiresAt) parts.push(`有效至 ${formatDateTime(s.expiresAt)}`);
  else parts.push('长期有效');
  return parts.join(' · ');
}

onMounted(() => {
  if (!token.value) {
    loading.value = false;
    error.value = '分享链接不存在或已失效';
    return;
  }
  void load();
});
</script>

<template>
  <div class="sharepage">
    <header class="sharebar">
      <div class="sharebar__brand">
        <span class="sharebar__badge">藏宝阁</span>
        <span class="sharebar__label">只读分享</span>
        <span v-if="share" class="sharebar__meta">{{ shareSummary(share) }}</span>
      </div>
      <div v-if="item" class="sharebar__actions">
        <button type="button" class="sbtn" :disabled="Boolean(exporting)" @click="copyMarkdown">
          {{ copiedMd ? '已复制' : '复制 Markdown' }}
        </button>
        <button type="button" class="sbtn" :disabled="Boolean(exporting)" @click="downloadExport('md')">
          {{ exporting === 'md' ? '生成中…' : '下载 .md' }}
        </button>
        <button type="button" class="sbtn" :disabled="Boolean(exporting)" @click="downloadExport('json')">
          {{ exporting === 'json' ? '生成中…' : '下载 .json' }}
        </button>
      </div>
    </header>

    <p v-if="exportError" class="sharealert" role="alert">{{ exportError }}</p>

    <main class="sharemain">
      <div v-if="loading" class="sharestate">正在读取分享内容…</div>
      <div v-else-if="!item" class="sharestate sharestate--error">
        <strong>无法打开这个分享</strong>
        <p>{{ error || '分享链接不存在或已失效' }}</p>
      </div>
      <template v-else>
        <header v-if="!hasContentHead" class="sharehead">
          <h1>{{ item.title }}</h1>
          <p v-if="item.summary">{{ item.summary }}</p>
        </header>
        <section v-for="(entry, index) in renderBlocks" :key="`${entry.block.code}-${index}`" class="panel shareblock">
          <component :is="entry.component" :ctx="shareCtx" />
        </section>
        <footer class="sharefoot">
          由藏宝阁只读分享 · 内容仅供查看，不可编辑
          <template v-if="item.files.length"> · {{ item.files.length }} 个文件 · {{ formatBytes(item.totalBytes) }}</template>
        </footer>
      </template>
    </main>
  </div>
</template>

<style scoped>
.sharepage {
  --mauth-bg: #f4f5f9;
  --mauth-surface: #ffffff;
  --mauth-surface-2: #f1f3f8;
  --mauth-surface-3: #e7eaf2;
  --mauth-text: #111827;
  --mauth-text-mid: #4b5563;
  --mauth-text-faint: #6b7280;
  --mauth-border: #e5e7eb;
  --mauth-border-strong: #d1d5db;
  --mauth-primary: #6366f1;
  --mauth-primary-fg: #ffffff;
  --mauth-primary-2: #875cf5;
  --mauth-ok: #16a34a;
  --mauth-danger: #dc2626;
  --mauth-radius: 14px;
  --mauth-radius-sm: 9px;
  --mauth-shadow-color: rgba(15, 23, 42, 0.16);
  --mauth-input-bg: #ffffff;

  min-height: 100dvh;
  background: var(--mauth-bg);
  color: var(--mauth-text);
}

.sharebar {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--mauth-border);
  background: color-mix(in srgb, var(--mauth-surface) 88%, transparent);
  backdrop-filter: blur(10px);
}

.sharebar__brand {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 9px;
  min-width: 0;
}

.sharebar__badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-size: 11.5px;
  font-weight: 700;
}

.sharebar__label {
  font-size: 13px;
  font-weight: 650;
}

.sharebar__meta {
  color: var(--mauth-text-faint);
  font-size: 11.5px;
}

.sharebar__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sbtn {
  min-height: 30px;
  padding: 5px 11px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
  color: var(--mauth-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.sbtn:hover:not(:disabled) {
  border-color: var(--mauth-border-strong);
  background: var(--mauth-surface-2);
}

.sbtn:disabled {
  opacity: 0.55;
  cursor: default;
}

.sharealert {
  max-width: 960px;
  margin: 14px auto 0;
  padding: 9px 13px;
  border: 1px solid color-mix(in srgb, var(--mauth-danger) 35%, var(--mauth-border));
  border-radius: 9px;
  background: color-mix(in srgb, var(--mauth-danger) 7%, transparent);
  color: var(--mauth-danger);
  font-size: 12.5px;
}

.sharemain {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 18px 16px 48px;
}

.sharehead {
  padding: 4px 2px 2px;
}

.sharehead h1 {
  margin: 0;
  font-size: 22px;
  line-height: 1.35;
}

.sharehead p {
  margin: 6px 0 0;
  color: var(--mauth-text-mid);
  font-size: 13px;
  line-height: 1.65;
}

.shareblock {
  overflow: hidden;
  background: var(--mauth-surface);
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius);
  box-shadow:
    0 1px 2px rgba(15, 23, 42, 0.05),
    0 16px 36px -30px rgba(15, 23, 42, 0.25);
}

.sharestate {
  padding: 56px 20px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius);
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font-size: 13px;
  text-align: center;
}

.sharestate--error strong {
  display: block;
  margin-bottom: 6px;
  color: var(--mauth-text);
  font-size: 15px;
}

.sharestate--error p {
  margin: 0;
  color: var(--mauth-text-faint);
}

.sharefoot {
  padding: 10px 4px 0;
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .sharebar {
    padding: 8px 12px;
  }

  .sharemain {
    padding: 12px 10px 32px;
    gap: 10px;
  }
}
</style>
