<script setup lang="ts">
/**
 * layout-structure 结构图预览桩：喂一份与详情页同构的假 ctx
 * （blocks 直接吃 manifest 的 sampleValues —— 单一数据源，契约改了预览自动跟）
 */
import { ref } from 'vue';
import LayoutStructure from './index.vue';
import manifest from './manifest.json';
import type { ItemViewContext } from '@/theme/views/item';

type OtherRecord = Record<string, unknown>;

/** manifest.dataContract → other（sampleValues 键全部命中 fieldSchema，逐键直填） */
const contract = (manifest as { dataContract?: { sampleValues?: OtherRecord } }).dataContract ?? {};
const other: OtherRecord = { ...(contract.sampleValues ?? {}) };

const item = ref({
  publicId: 'PREVIEW000',
  title: '结构图积木预览',
  summary: '',
  tags: [],
  files: [],
  blocks: [{ code: 'layout-structure', name: '结构图', other, files: [] }],
  permissions: { owned: true }
});

// 结构图积木预览：只有 item.blocks 时组件内部会回落 blockOther 取本积木 other
const ctx = {
  item
} as unknown as ItemViewContext;

/** 预览宽度切换：一屏内看最宽（1440）/ 中 / 窄（390）各档（容器查询按积木可用宽度断档） */
const WIDTHS = [
  { label: '自适应', value: '100%' },
  { label: '1440', value: '1440px' },
  { label: '1080', value: '1080px' },
  { label: '760', value: '760px' },
  { label: '390', value: '390px' }
] as const;
const previewWidth = ref<string>('100%');
</script>

<template>
  <div class="preview-page">
    <div class="preview-toolbar">
      <span class="preview-toolbar__label">预览宽度</span>
      <button
        v-for="w in WIDTHS"
        :key="w.value"
        class="preview-toolbar__btn"
        :class="{ 'is-on': previewWidth === w.value }"
        type="button"
        @click="previewWidth = w.value"
      >
        {{ w.label }}
      </button>
    </div>
    <div class="preview-wrap" :style="{ maxWidth: previewWidth }">
      <!-- 模拟详情页 section.panel.extrablock 外壳（组件自己带内边距，panel 本身无 padding） -->
      <section class="preview-panel">
        <LayoutStructure :ctx="ctx" :config="{}" />
      </section>
    </div>
  </div>
</template>

<style>
body {
  margin: 0;
  padding: 0;
  background: #f6f7f9;
  font-family: 'SF Pro Text', 'PingFang SC', -apple-system, 'Microsoft YaHei', sans-serif;
}

/* --mauth-* 令牌桩（浅色）+ item 页刻度桩（规格区样式依赖 --fs-* 与 --card-pad 等） */
:root {
  --mauth-bg: #f6f7f9;
  --mauth-surface: #ffffff;
  --mauth-surface-2: #eef0f3;
  --mauth-border: #dde1e6;
  --mauth-border-strong: #c6ccd4;
  --mauth-text: #17181c;
  --mauth-text-mid: #5c6269;
  --mauth-text-faint: #8b929b;
  --mauth-primary: #4f46e5;
  --mauth-accent: #0ea5e9;
  --mauth-danger: #dc2626;
  --mauth-shadow-color: rgba(9, 12, 20, 0.14);
  --mauth-radius-sm: 9px;

  --font-mono: ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace;
  --fs-xs: 11px;
  --fs-sm: 12.5px;
  --fs-base: 14px;
  --fs-lg: 17px;
  --fs-xl: 22px;
  --card-pad: 18px;
}

/* 预览页骨架 + 宽度切换工具条 */
.preview-page {
  max-width: 1440px;
  margin: 0 auto;
  padding: 24px 24px 40px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.preview-toolbar__label {
  font-size: 11px;
  color: var(--mauth-text-faint);
  margin-right: 2px;
}

.preview-toolbar__btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--mauth-border);
  background: var(--mauth-surface);
  color: var(--mauth-text-mid);
  font-size: 11px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background-color 0.15s;
}

.preview-toolbar__btn:hover {
  border-color: color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  color: var(--mauth-text);
}

.preview-toolbar__btn.is-on {
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--mauth-primary) 55%, var(--mauth-border));
  color: var(--mauth-primary);
  font-weight: 600;
}

.preview-wrap {
  width: 100%;
  transition: max-width 0.2s ease;
}

/* 模拟详情页 .panel 外壳（surface 底 + 1px 边 + 圆角 + 阴影；无内边距——内边距由积木自带） */
.preview-panel {
  background: var(--mauth-surface);
  border: 1px solid var(--mauth-border);
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(9, 12, 20, 0.06), 0 8px 24px -18px rgba(9, 12, 20, 0.2);
}
</style>
