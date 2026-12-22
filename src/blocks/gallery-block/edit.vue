<script setup lang="ts">
/**
 * 图集展示积木 · 编辑组件（新建页 / 条目编辑页共用）
 *
 * 单槽位上传：选择 / 拖放图片 → 自动识别 → 暂存，保存时统一上传。
 * role 由 manifest.fileSlots 固定为 gallery-image，用户无需填写。
 * 同时提供可选卡片信息编辑（标题 / 说明 / items：标题、描述、标签、链接），
 * 写回 `other.title` / `other.subtitle` / `other.items`，与图片按顺序对应。
 *
 * @author yijiu2025
 * @since 2026-12-22（v2：卡片信息 / 多标签 / 链接）
 */
import { computed, ref, watch } from 'vue';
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

/* ── 卡片信息（fieldSchema: title / subtitle / items） ───────────────── */

interface MetaRow {
  title: string;
  desc: string;
  tags: string;
  url: string;
}

const MAX_CARDS = 50;
const emptyRow = (): MetaRow => ({ title: '', desc: '', tags: '', url: '' });

/** 字段值集合（兼容父级传纯对象或 Ref） */
const fieldValues = computed<Record<string, unknown>>(() => {
  const raw = props.ctx.fieldValues as unknown;
  if (raw && typeof raw === 'object' && 'value' in raw) {
    const inner = (raw as { value?: unknown }).value;
    return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : {};
  }
  return (raw as Record<string, unknown> | undefined) ?? {};
});

const headingValue = computed(() => String(fieldValues.value.title ?? ''));
const subtitleValue = computed(() => String(fieldValues.value.subtitle ?? ''));

/** 槽位内全部图片行（用于卡片缩略图 / 对齐数量） */
const galleryFiles = computed(() => props.group.slots.flatMap(slot => slot.files));

function normalizeRows(raw: unknown): MetaRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(entry => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    return {
      title: String(obj.title ?? ''),
      desc: String(obj.desc ?? ''),
      tags: String(obj.tags ?? ''),
      url: String(obj.url ?? '')
    };
  });
}

function trimmedRows(list: MetaRow[]): MetaRow[] {
  const next = list.map(row => ({
    title: row.title.trim(),
    desc: row.desc.trim(),
    tags: row.tags.trim(),
    url: row.url.trim()
  }));
  while (next.length) {
    const last = next[next.length - 1];
    if (last.title || last.desc || last.tags || last.url) break;
    next.pop();
  }
  return next;
}

const rows = ref<MetaRow[]>([]);

watch(
  fieldValues,
  () => {
    const incoming = normalizeRows(fieldValues.value.items);
    if (JSON.stringify(incoming) === JSON.stringify(trimmedRows(rows.value))) return;
    rows.value = incoming;
  },
  { immediate: true, deep: true }
);

/** 展示行：至少与图片数量一致，保证每个图片位都有对应卡片信息可填 */
const displayRows = computed<MetaRow[]>(() => {
  const total = Math.max(rows.value.length, galleryFiles.value.length);
  return Array.from({ length: total }, (_, i) => rows.value[i] ?? emptyRow());
});

/** 写回 items（保留中间空行以维持与图片的 index 对齐） */
function emitRows(): void {
  const next = trimmedRows(rows.value);
  props.ctx.updateField?.('items', next.length ? next : []);
}

function ensureRow(index: number): MetaRow {
  while (rows.value.length <= index) rows.value.push(emptyRow());
  return rows.value[index];
}

function onHeadingInput(event: Event): void {
  props.ctx.updateField?.('title', (event.target as HTMLInputElement).value.slice(0, 80));
}

function onSubtitleInput(event: Event): void {
  props.ctx.updateField?.('subtitle', (event.target as HTMLInputElement).value.slice(0, 160));
}

function onRowInput(index: number, key: keyof MetaRow, event: Event): void {
  const target = event.target as HTMLInputElement | HTMLTextAreaElement;
  const row = ensureRow(index);
  row[key] = target.value;
  emitRows();
}

function addRow(): void {
  if (displayRows.value.length >= MAX_CARDS) return;
  if (rows.value.length < displayRows.value.length) {
    while (rows.value.length < displayRows.value.length) rows.value.push(emptyRow());
  }
  rows.value.push(emptyRow());
}

function removeRow(index: number): void {
  if (index < galleryFiles.value.length) {
    const row = ensureRow(index);
    row.title = '';
    row.desc = '';
    row.tags = '';
    row.url = '';
  } else if (index < rows.value.length) {
    rows.value.splice(index, 1);
  }
  emitRows();
}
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

    <!-- 可选卡片信息：标题 / 说明 / 每张图的标题、描述、标签、链接 -->
    <div class="ge__meta">
      <div class="ge__slot-head">
        <span class="ge__slot-label">卡片信息</span>
        <span class="ge__slot-opt">选填</span>
        <span class="ge__slot-hint">按顺序对应上方图片 · 支持多标签与链接</span>
      </div>

      <div class="ge__fields">
        <label class="ge__field">
          <span>图集标题</span>
          <input
            class="input"
            type="text"
            maxlength="80"
            placeholder="可选；留空不显示"
            :value="headingValue"
            :disabled="ctx.busy.value"
            @input="onHeadingInput"
          />
        </label>
        <label class="ge__field">
          <span>图集说明</span>
          <input
            class="input"
            type="text"
            maxlength="160"
            placeholder="可选；标题下方的一句话"
            :value="subtitleValue"
            :disabled="ctx.busy.value"
            @input="onSubtitleInput"
          />
        </label>
      </div>

      <div v-if="displayRows.length" class="ge__cards">
        <div v-for="(row, index) in displayRows" :key="index" class="ge__card-row">
          <div class="ge__card-side">
            <img v-if="galleryFiles[index]?.url" class="ge__row-thumb" :src="galleryFiles[index].url" alt="" />
            <span v-else class="ge__card-no">{{ index + 1 }}</span>
          </div>
          <div class="ge__card-main">
            <div class="ge__card-grid">
              <label class="ge__field">
                <span>标题</span>
                <input
                  class="input"
                  type="text"
                  maxlength="80"
                  placeholder="卡片标题（可选）"
                  :value="row.title"
                  :disabled="ctx.busy.value"
                  @input="onRowInput(index, 'title', $event)"
                />
              </label>
              <label class="ge__field">
                <span>标签</span>
                <input
                  class="input"
                  type="text"
                  maxlength="120"
                  placeholder="GitHub / Skills / 游戏"
                  :value="row.tags"
                  :disabled="ctx.busy.value"
                  @input="onRowInput(index, 'tags', $event)"
                />
              </label>
              <label class="ge__field ge__field--wide">
                <span>链接</span>
                <input
                  class="input"
                  type="text"
                  maxlength="500"
                  placeholder="站内 /item/xxx，站外 https://..."
                  :value="row.url"
                  :disabled="ctx.busy.value"
                  @input="onRowInput(index, 'url', $event)"
                />
              </label>
              <label class="ge__field ge__field--wide">
                <span>描述</span>
                <textarea
                  class="input ge__textarea"
                  rows="2"
                  maxlength="300"
                  placeholder="卡片说明（可选）"
                  :value="row.desc"
                  :disabled="ctx.busy.value"
                  @input="onRowInput(index, 'desc', $event)"
                ></textarea>
              </label>
            </div>
          </div>
          <button
            class="ge__card-x"
            type="button"
            :disabled="ctx.busy.value"
            :title="index < galleryFiles.length ? '清空这张卡片信息（不删除图片）' : '移除这张卡片信息'"
            :aria-label="index < galleryFiles.length ? `清空第 ${index + 1} 张卡片信息` : `移除第 ${index + 1} 张卡片信息`"
            @click="removeRow(index)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div class="ge__meta-foot">
        <button
          class="btn btn--ghost"
          type="button"
          :disabled="ctx.busy.value || displayRows.length >= MAX_CARDS"
          @click="addRow"
        >
          + 添加卡片信息
        </button>
        <span class="ge__empty-tip">
          不填卡片信息时保持纯图片网格；填了标题 / 标签 / 链接后会按标签生成分类筛选，一张卡片可用 / 或逗号写多个标签。
        </span>
      </div>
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
    background-color 0.15s;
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

/* ── 卡片信息编辑 ────────────────────────────────────────────────────── */
.ge__meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  background: var(--mauth-surface);
}

.ge__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.ge__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 11px;
  color: var(--mauth-text-faint);
}

.ge__field .input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.ge__textarea {
  resize: vertical;
  min-height: 48px;
  font: inherit;
  line-height: 1.5;
}

.ge__cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ge__card-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--mauth-border);
  border-radius: 8px;
  background: var(--mauth-surface-2);
}

.ge__card-side {
  flex: none;
  width: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ge__card-no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--mauth-surface);
  border: 1px solid var(--mauth-border);
  color: var(--mauth-text-mid);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ge__card-main {
  flex: 1 1 auto;
  min-width: 0;
}

.ge__card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 8px;
}

.ge__field--wide {
  grid-column: 1 / -1;
}

.ge__card-x {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 2px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mauth-danger) 12%, transparent);
  color: var(--mauth-danger);
  cursor: pointer;
}

.ge__card-x svg {
  width: 11px;
  height: 11px;
  display: block;
  pointer-events: none;
}

.ge__card-x:hover:not(:disabled) {
  background: var(--mauth-danger);
  color: #fff;
}

.ge__card-x:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ge__meta-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ge__meta-foot .ge__empty-tip {
  flex: 1 1 240px;
}

@media (max-width: 640px) {
  .ge__fields,
  .ge__card-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
