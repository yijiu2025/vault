<script setup lang="ts">
/**
 * 图集展示积木 · 编辑组件（新建页 / 条目编辑页共用）
 *
 * 单槽位上传：选择 / 拖放图片 → 自动识别 → 暂存，保存时统一上传。
 * role 由 manifest.fileSlots 固定为 gallery-image，用户无需填写。
 *
 * @author yijiu2025
 * @since 2026-12-22（v3：纯图片上传）
 */
import { computed, ref } from 'vue';
import type { BlockEditContext, BlockEditSlot, BlockGroup } from '@/theme/views/block-edit';

const props = defineProps<{
  /** 新建 / 编辑页共用的积木编辑上下文（槽位文件状态 + 选择动作） */
  ctx: BlockEditContext;
  /** 当前积木分组（按模板编排产生，含本积木的槽位） */
  group: BlockGroup;
}>();

/** 每个槽位各自的隐藏 file input */
const slotInputs = ref<Record<string, HTMLInputElement | null>>({});

function setSlotInput(key: string, el: unknown): void {
  slotInputs.value[key] = el instanceof HTMLInputElement ? el : null;
}

function triggerSlot(key: string): void {
  slotInputs.value[key]?.click();
}

/** 槽位当前 role 的错误文案（空串 = 可继续选择） */
function slotRoleError(slot: BlockEditSlot): string {
  return props.ctx.roleError(slot.role);
}

/** 按槽位的单 / 多文件设置，把选中的文件交给 ctx */
function acceptFiles(slot: BlockEditSlot, files: File[]): void {
  if (slotRoleError(slot)) return;
  const list = slot.multiple ? files : files.slice(0, 1);
  if (!list.length) return;
  void props.ctx.pickFiles(slot.key, list);
}

function onSlotChange(slot: BlockEditSlot, event: Event): void {
  const input = event.target as HTMLInputElement;
  acceptFiles(slot, Array.from(input.files ?? []));
  input.value = '';
}

function onSlotDrop(slot: BlockEditSlot, event: DragEvent): void {
  acceptFiles(slot, Array.from(event.dataTransfer?.files ?? []));
}

/** 文件行状态文案 */
function statusText(status: BlockEditSlot['files'][number]['status']): string {
  if (status === 'ready') return '待上传';
  if (status === 'uploading') return '上传中';
  if (status === 'done') return '已上传';
  if (status === 'error') return '失败';
  return '';
}

/** 槽位选择按钮文案 */
function pickLabel(slot: BlockEditSlot): string {
  if (!slot.files.length) return '选择图片';
  return slot.multiple ? '继续添加' : '重新选择';
}

const hasFiles = computed(() => props.group.slots.some(slot => slot.files.length > 0));
</script>

<template>
  <div class="ge">
    <div
      v-for="slot in group.slots"
      :key="slot.key"
      class="ge__slot"
      :class="{ 'ge__slot--ready': slot.files.length > 0, 'ge__slot--error': Boolean(slotRoleError(slot)) }"
      @dragover.prevent
      @drop.prevent="onSlotDrop(slot, $event)"
    >
      <div class="ge__slot-head">
        <span class="ge__slot-label">{{ slot.label }}</span>
        <span class="ge__slot-opt">选填</span>
        <span class="ge__slot-hint">{{ slot.multiple ? '可一次多选' : '单文件' }} · 仅图片格式</span>
      </div>

      <div class="ge__drop">
        <button class="btn" type="button" :disabled="ctx.busy.value" @click="triggerSlot(slot.key)">
          {{ pickLabel(slot) }}
        </button>
        <span v-if="!slot.files.length" class="ge__drop-tip">拖图片到这里，或点左侧按钮选择</span>
        <span v-else class="ge__drop-tip">已选 {{ slot.files.length }} 张，类型自动识别</span>
      </div>

      <div v-if="slot.files.length" class="ge__rows">
        <div v-for="row in slot.files" :key="row.key" class="ge__row">
          <img
            v-if="row.url && (row.typeText.includes('图片') || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(row.name))"
            class="ge__row-thumb"
            :src="row.url"
            alt=""
          />
          <div class="ge__row-main">
            <span class="ge__row-name" :title="row.name">{{ row.name }}</span>
            <span class="ge__row-meta">
              <span class="ge__chip ge__chip--type">{{ row.typeText }}</span>
              <span class="ge__chip ge__chip--size">{{ row.sizeText }}</span>
              <span v-if="row.role" class="ge__chip ge__chip--role">{{ row.role }}</span>
            </span>
          </div>
          <div class="ge__row-side">
            <span class="ge__status" :class="`ge__status--${row.status}`">{{ statusText(row.status) }}</span>
            <button
              class="ge__row-x"
              type="button"
              :disabled="ctx.busy.value"
              :aria-label="`移除 ${row.name}`"
              @click="ctx.removeFile(slot.key, row.key)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div v-if="row.status === 'uploading' || row.status === 'error'" class="ge__bar">
            <div class="bar">
              <div
                class="bar__fill"
                :class="{ 'bar__fill--error': row.status === 'error' }"
                :style="{ width: row.status === 'error' ? '100%' : `${Math.max(2, row.progress)}%` }"
              ></div>
            </div>
            <span class="ge__bar-text">{{ row.status === 'error' ? '失败' : `${row.progress}%` }}</span>
          </div>
          <p v-if="row.error" class="ge__err">{{ row.error }}</p>
        </div>
      </div>

      <input
        :ref="el => setSlotInput(slot.key, el)"
        class="ge__input"
        type="file"
        :accept="slot.accept || 'image/*'"
        :multiple="slot.multiple"
        @change="onSlotChange(slot, $event)"
      />
    </div>

    <p v-if="!hasFiles" class="ge__empty-tip">
      图集积木只展示截图 / 图片（role=gallery-image），与媒体展示积木互不相通：需要同时展示截图和 HTML / 视频时，演示放媒体展示，截图放这里。选择后暂存，点保存才上传。
    </p>
  </div>
</template>

<style scoped>
.ge {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.ge__slot {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: var(--mauth-surface-2);
  transition:
    border-color 0.15s,
    background 0.15s;
}

.ge__slot--ready {
  border-color: color-mix(in srgb, var(--mauth-primary) 40%, var(--mauth-border));
}

.ge__slot--error {
  border-color: var(--mauth-danger);
}

.ge__slot-head {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.ge__slot-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--mauth-text);
}

.ge__slot-opt {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mauth-surface);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.5;
}

.ge__slot-hint {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--mauth-text-faint);
}

.ge__drop {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ge__drop-tip {
  font-size: 12px;
  color: var(--mauth-text-faint);
}

.ge__rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ge__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 8px 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
}

.ge__row-thumb {
  flex: none;
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--mauth-border);
}

.ge__row-main {
  flex: 1 1 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  line-height: 20px;
}

.ge__row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  line-height: 20px;
  color: var(--mauth-text);
}

.ge__row-meta {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 10.5px;
  line-height: 1.6;
}

.ge__chip {
  display: inline-block;
  max-width: 132px;
  padding: 1px 7px;
  border: 1px solid var(--mauth-border);
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: inherit;
  line-height: inherit;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ge__chip--role {
  border-color: color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
}

.ge__chip--type {
  border-color: color-mix(in srgb, var(--mauth-accent) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-accent) 12%, transparent);
  color: var(--mauth-accent);
}

.ge__chip--size {
  border-color: color-mix(in srgb, var(--mauth-ok, #16a34a) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 12%, transparent);
  color: var(--mauth-ok, #16a34a);
}

.ge__row-side {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
  align-self: center;
  height: 20px;
  margin-left: auto;
}

.ge__status {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
}

.ge__status--done {
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 14%, transparent);
  color: var(--mauth-ok, #16a34a);
}

.ge__status--error {
  background: color-mix(in srgb, var(--mauth-danger) 14%, transparent);
  color: var(--mauth-danger);
}

.ge__row-x {
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mauth-danger) 12%, transparent);
  color: var(--mauth-danger);
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.ge__row-x svg {
  width: 11px;
  height: 11px;
  display: block;
  pointer-events: none;
}

.ge__row-x:hover:not(:disabled) {
  background: var(--mauth-danger);
  color: #fff;
}

.ge__row-x:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ge__bar {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--mauth-text-faint);
}

.ge__bar .bar {
  flex: 1 1 auto;
}

.ge__bar-text {
  flex: none;
  font-variant-numeric: tabular-nums;
}

.ge__err {
  margin: 0;
  flex: 1 0 100%;
  font-size: 11.5px;
  color: var(--mauth-danger);
}

.ge__empty-tip {
  margin: 0;
  font-size: 11.5px;
  color: var(--mauth-text-faint);
}

.ge__input {
  display: none;
}
</style>
