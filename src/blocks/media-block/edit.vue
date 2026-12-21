<script setup lang="ts">
/**
 * 媒体展示积木 · 编辑组件（新建页 / 条目编辑页共用）
 *
 * 按类型分槽上传（图片 / 视频 / HTML），槽位由 manifest.fileSlots 声明，
 * 类型即选择 —— 图片槽只收 image/*，视频槽只收 video/*，HTML 槽只收 text/html。
 * 交互与文件积木同构：选文件 → 自动识别 → 暂存，保存时统一上传。
 *
 * @author yijiu2025
 * @since 2026-12-19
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

/** 按槽位的单/多文件设置，把选中的文件交给 ctx */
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
  if (!slot.files.length) return '选择文件';
  return slot.multiple ? '继续添加' : '重新选择';
}

/* ── 先选模式再上传：顶部模式选择器（图片 / 视频 / HTML） ─────────────── */

/** 模式顺序与展示名（与 manifest.fileSlots 声明一一对应） */
const MODES = [
  { slot: 'images', label: '图片', icon: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M8.5 9a1.5 1.5 0 1 1 0-.01' },
  { slot: 'videos', label: '视频', icon: 'M4 5h16v14H4zM10 9l6 3-6 3z' },
  { slot: 'html', label: 'HTML', icon: 'M8 6l-5 6 5 6M16 6l5 6-5 6' }
] as const;

/** 用户点击选择的模式（槽位 key）；实际生效模式见 effectiveMode */
const pickedMode = ref<string>(
  MODES.find(mode => props.group.slots.find(s => s.key === mode.slot)?.files.length)?.slot ?? MODES[0].slot
);

/** 槽位已选文件数（模式按钮角标用） */
function slotCount(slotKey: string): number {
  return props.group.slots.find(slot => slot.key === slotKey)?.files.length ?? 0;
}

const hasFiles = computed(() => props.group.slots.some(slot => slot.files.length > 0));

/** 已有文件的模式（三选一的唯一占用槽）；无文件时为空 */
const occupiedMode = computed(() => MODES.find(mode => slotCount(mode.slot) > 0)?.slot ?? '');

/** 当前生效模式：一旦某个槽有文件就锁定它，避免隐藏的第二个槽被继续追加文件 */
const effectiveMode = computed(() => occupiedMode.value || pickedMode.value);

/** 选择模式：只有当前没有任何文件时才允许切换（三选一：先移除当前模式文件再换） */
function selectMode(slotKey: string): void {
  if (hasFiles.value && slotKey !== effectiveMode.value) return;
  pickedMode.value = slotKey;
}

/** 当前激活槽位（找不到时回落到第一个槽，保证永远有上传区） */
const activeSlot = computed<BlockEditSlot | undefined>(() => {
  const found = props.group.slots.find(slot => slot.key === effectiveMode.value);
  return found ?? props.group.slots[0];
});
</script>

<template>
  <div class="med">
    <!-- 第一步：选择模式（图片 / 视频 / HTML），选中才展开对应上传区 -->
    <div class="med__modes" role="tablist" aria-label="选择上传模式">
      <button
        v-for="mode in MODES"
        :key="mode.slot"
        class="med__mode"
        :class="{ 'is-active': effectiveMode === mode.slot }"
        type="button"
        role="tab"
        :aria-selected="effectiveMode === mode.slot"
        :disabled="hasFiles && effectiveMode !== mode.slot"
        :title="hasFiles && effectiveMode !== mode.slot ? '一次只能展示一种媒体类型，请先移除当前模式的文件' : undefined"
        @click="selectMode(mode.slot)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path :d="mode.icon" />
        </svg>
        <span>{{ mode.label }}</span>
        <span v-if="slotCount(mode.slot)" class="med__mode-badge">{{ slotCount(mode.slot) }}</span>
      </button>
    </div>

    <p v-if="hasFiles" class="med__lock-tip">
      已选择「{{ MODES.find(mode => mode.slot === effectiveMode)?.label }}」模式：媒体展示积木一次只能展示一种媒体类型，如需更换请先移除当前文件。
    </p>

    <!-- 第二步：当前模式的上传区 -->
    <div
      v-for="slot in activeSlot ? [activeSlot] : []"
      :key="slot.key"
      class="med__slot"
      :class="{ 'med__slot--ready': slot.files.length > 0, 'med__slot--error': Boolean(slotRoleError(slot)) }"
      @dragover.prevent
      @drop.prevent="onSlotDrop(slot, $event)"
    >
      <div class="med__slot-head">
        <span class="med__slot-label">{{ slot.label }}</span>
        <span class="med__slot-opt">选填</span>
        <span class="med__slot-hint">{{ slot.multiple ? '可一次多选' : '单文件' }}</span>
      </div>

      <div class="med__drop">
        <button class="btn" type="button" :disabled="ctx.busy.value" @click="triggerSlot(slot.key)">
          {{ pickLabel(slot) }}
        </button>
        <span v-if="!slot.files.length" class="med__drop-tip">拖文件到这里，或点左侧按钮选择</span>
        <span v-else class="med__drop-tip">已选 {{ slot.files.length }} 个，类型自动识别</span>
      </div>

      <div v-if="slot.files.length" class="med__rows">
        <div v-for="row in slot.files" :key="row.key" class="med__row">
          <!-- 图片行回显缩略图（typeText 是「PNG 图片」这类文案，按「图片」判断；扩展名兜底） -->
          <img
            v-if="row.url && (row.typeText.includes('图片') || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(row.name))"
            class="med__row-thumb"
            :src="row.url"
            alt=""
          />
          <div class="med__row-main">
            <span class="med__row-name" :title="row.name">{{ row.name }}</span>
            <span class="med__row-meta">
              <span class="med__chip med__chip--type">{{ row.typeText }}</span>
              <span class="med__chip med__chip--size">{{ row.sizeText }}</span>
              <span v-if="row.role" class="med__chip med__chip--role">{{ row.role }}</span>
            </span>
          </div>
          <div class="med__row-side">
            <span class="med__status" :class="`med__status--${row.status}`">{{ statusText(row.status) }}</span>
            <button
              class="med__row-x"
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
          <div v-if="row.status === 'uploading' || row.status === 'error'" class="med__bar">
            <div class="bar">
              <div
                class="bar__fill"
                :class="{ 'bar__fill--error': row.status === 'error' }"
                :style="{ width: row.status === 'error' ? '100%' : `${Math.max(2, row.progress)}%` }"
              ></div>
            </div>
            <span class="med__bar-text">{{ row.status === 'error' ? '失败' : `${row.progress}%` }}</span>
          </div>
          <p v-if="row.error" class="med__err">{{ row.error }}</p>
        </div>
      </div>

      <input
        :ref="el => setSlotInput(slot.key, el)"
        class="med__input"
        type="file"
        :accept="slot.accept || '*/*'"
        :multiple="slot.multiple"
        @change="onSlotChange(slot, $event)"
      />
    </div>

    <p v-if="!hasFiles" class="med__empty-tip">
      三选一：先选模式（图片 / 视频 / HTML），再上传内容；一个积木只能放一种媒体类型。图片可多选，≥3 张展示时自动走封面流；HTML 片段会以沙箱 iframe 演示。选择后暂存，点保存才上传。
    </p>
  </div>
</template>

<style scoped>
/* ── 模式选择器：分段控件风格 ──────────────────────────────────────── */
.med__modes {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface-2);
  align-self: flex-start;
}

.med__mode {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.med__mode:hover {
  color: var(--mauth-text);
}

.med__mode.is-active {
  background: color-mix(in srgb, var(--mauth-primary) 14%, transparent);
  color: var(--mauth-primary);
  font-weight: 600;
}

.med__mode:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.med__mode svg {
  width: 15px;
  height: 15px;
}

.med__mode-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--mauth-primary);
  color: #fff;
  font-size: 10px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
</style>

<style scoped>
/* 与文件积木编辑区同一套观感：颜色走 --mauth-* 令牌，间距 8 的倍数 */
.med {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.med__slot {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: var(--mauth-surface-2);
  transition:
    border-color 0.15s,
    background-color 0.15s;
}

.med__slot--ready {
  border-color: color-mix(in srgb, var(--mauth-primary) 40%, var(--mauth-border));
}

.med__slot--error {
  border-color: var(--mauth-danger);
}

.med__slot-head {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.med__slot-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--mauth-text);
}

.med__slot-opt {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mauth-surface);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  line-height: 1.5;
}

.med__slot-hint {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--mauth-text-faint);
}

.med__drop {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.med__drop-tip {
  font-size: 12px;
  color: var(--mauth-text-faint);
}

.med__rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.med__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 8px 10px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface);
}

.med__row-thumb {
  flex: none;
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--mauth-border);
}

.med__row-main {
  flex: 1 1 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  line-height: 20px;
}

.med__row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  line-height: 20px;
  color: var(--mauth-text);
}

.med__row-meta {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 10.5px;
  line-height: 1.6;
}

.med__chip {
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

.med__chip--role {
  border-color: color-mix(in srgb, var(--mauth-primary) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-primary) 12%, transparent);
  color: var(--mauth-primary);
}

.med__chip--type {
  border-color: color-mix(in srgb, var(--mauth-accent) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-accent) 12%, transparent);
  color: var(--mauth-accent);
}

.med__chip--size {
  border-color: color-mix(in srgb, var(--mauth-ok, #16a34a) 35%, var(--mauth-border));
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 12%, transparent);
  color: var(--mauth-ok, #16a34a);
}

.med__row-side {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
  align-self: center;
  height: 20px;
  margin-left: auto;
}

.med__status {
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

.med__status--done {
  background: color-mix(in srgb, var(--mauth-ok, #16a34a) 14%, transparent);
  color: var(--mauth-ok, #16a34a);
}

.med__status--error {
  background: color-mix(in srgb, var(--mauth-danger) 14%, transparent);
  color: var(--mauth-danger);
}

.med__row-x {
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

.med__row-x svg {
  width: 11px;
  height: 11px;
  display: block;
  pointer-events: none;
}

.med__row-x:hover:not(:disabled) {
  background: var(--mauth-danger);
  color: #fff;
}

.med__row-x:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.med__bar {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--mauth-text-faint);
}

.med__bar .bar {
  flex: 1 1 auto;
}

.med__bar-text {
  flex: none;
  font-variant-numeric: tabular-nums;
}

.med__err {
  margin: 0;
  flex: 1 0 100%;
  font-size: 11.5px;
  color: var(--mauth-danger);
}

.med__empty-tip {
  margin: 0;
  font-size: 11.5px;
  color: var(--mauth-text-faint);
}

.med__lock-tip {
  margin: 0;
  font-size: 11.5px;
  color: var(--mauth-text-mid);
}

.med__input {
  display: none;
}

@media (max-width: 820px) {
  .med__slot-hint {
    margin-left: 0;
    flex-basis: 100%;
  }
}
</style>
