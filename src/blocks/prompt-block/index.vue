<script setup lang="ts">
/**
 * 提示词积木 · 纯展示组件
 *
 * 展示作者填写的提示词，复用同目录 PromptBox 提供 查看 / 复制；
 * 数据全部来自 `ctx.blockConfig`，组件不请求接口。
 *
 * 统一数据形态：items 数组 [{title, prompt, hint}]，一条也是一项。
 * v1 老数据（title/prompt/hint 平铺字段）读取时归一成 items 一项，兼容不区分。
 *
 * items 里没有可用条目时展示「此内容为空」占位（不再是整块消失，避免用户以为积木没生效）。
 * 外框由宿主 `section.panel.extrablock` 提供，本组件不带外框（flat，D5）。
 *
 * @author yijiu2025
 * @since 2026-12-19
 */
import { computed } from 'vue';
import PromptBox from './PromptBox.vue';
import type { ItemViewContext } from '@/theme/views/item';

const props = defineProps<{
  /** 条目上下文（详情页注入） */
  ctx: ItemViewContext;
  /** 模板槽位 config（本积木不读配置） */
  config?: Record<string, unknown>;
}>();

const BLOCK_CODE = 'prompt-block';

const other = computed(() => (props.ctx.blockConfig(BLOCK_CODE) ?? {}) as Record<string, unknown>);

/** 统一 items：数组取数组；v1 平铺字段（title/prompt/hint）归一成一项 */
const items = computed<Array<{ title: string; prompt: string; hint: string }>>(() => {
  const raw = Array.isArray(other.value.items) ? other.value.items : [];
  const list = raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        title: String(obj.title ?? '').trim(),
        prompt: String(obj.prompt ?? '').trim(),
        hint: String(obj.hint ?? '').trim()
      };
    })
    .filter(entry => entry.prompt);
  if (list.length) return list;
  // v1 兼容：老数据把单条提示词平铺在 title/prompt/hint 三个字段上
  const legacy = String(other.value.prompt ?? '').trim();
  if (!legacy) return [];
  return [
    {
      title: String(other.value.title ?? '').trim() || '提示词',
      prompt: legacy,
      hint: String(other.value.hint ?? '').trim()
    }
  ];
});
</script>

<template>
  <section v-if="items.length" class="pblock">
    <div v-for="(entry, i) in items" :key="`${entry.title}-${i}`" class="pblock__item">
      <p v-if="entry.hint" class="pblock__hint">{{ entry.hint }}</p>
      <PromptBox :text="entry.prompt" :title="entry.title || '提示词'" :editable="false" :collapsible="false" flat />
    </div>
  </section>

  <!-- 无有效提示词时展示空态占位（空内容不消失，避免以为积木没生效） -->
  <section v-else class="pblock pblock--empty" role="status" aria-label="提示词内容为空">
    <div class="pblock__empty">
      <svg
        class="pblock__empty-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
      <p class="pblock__empty-title">此内容为空</p>
      <p class="pblock__empty-hint">暂未填写提示词，可在「编辑资料」中补充提示词内容。</p>
    </div>
  </section>
</template>

<style scoped>
.pblock {
  padding: 16px;
  color: var(--mauth-text);
  font-size: 14px;
  line-height: 1.5;
}

/* 条目之间的分组靠留白（D5：不加框、不加线） */
.pblock__item + .pblock__item {
  margin-top: 24px;
}

.pblock__hint {
  margin: 0 0 8px;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.6;
}

/* 空态：虚线框 + 图标 + 说明，风格对齐 media-block 空态占位 */
.pblock__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 26px 16px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: color-mix(in srgb, var(--mauth-surface-2) 55%, transparent);
  text-align: center;
}

.pblock__empty-icon {
  width: 28px;
  height: 28px;
  color: var(--mauth-text-faint);
  opacity: 0.8;
}

.pblock__empty-title {
  margin: 2px 0 0;
  color: var(--mauth-text-mid);
  font-size: 13px;
  font-weight: 600;
}

.pblock__empty-hint {
  margin: 0;
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  line-height: 1.6;
}

@media (max-width: 640px) {
  .pblock__empty {
    padding: 20px 12px;
  }
}
</style>
