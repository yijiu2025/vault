<script setup lang="ts">
/**
 * 库浏览 · 编辑集合弹窗（名字 + Markdown 说明）
 *
 * 从 `standard/library/index.vue` 拆出。结果卡 `overflow` 会裁弹窗，所以整块
 * Teleport 到 body；滚动锁与 Esc 由 `useLibraryOverlays` 统一持有，这里只管
 * 草稿校验与提交（`ctx.updateCollection` 成功由外层关弹窗）。
 *
 * [!] 只提交 `name` / `docMd`，不要带 cover —— 免得把「设置封面」弹窗已存的
 *    封面顺手覆盖成空。说明用 MarkdownEditor 编辑（预览 / 分栏 / 全屏），后端按字符串原样保存。
 *
 * @author yijiu2025
 * @since 2026-12-17
 */
import { ref, watch } from 'vue';
import BlockIcon from '@/components/BlockIcon.vue';
import MarkdownEditor from '@/blocks/markdown-block/MarkdownEditor.vue';
import type { LibraryViewContext } from '@/theme/views/library';
import { onMaskClick, onMaskPointerDown } from '@/utils/mask-click';
import type { EditCollectionTarget } from '../useLibraryOverlays';

/* ── 1. Props & Context ──────────────────────────────────────────────── */

const props = defineProps<{
  /** 目标集合快照（非空才会渲染，父级 v-if 控制） */
  target: EditCollectionTarget;
  /** 库浏览版式上下文（保存动作 + error 文案） */
  ctx: LibraryViewContext;
}>();

const emit = defineEmits<{
  /** 取消 / 关闭 */
  (e: 'close'): void;
  /** 保存成功 */
  (e: 'saved'): void;
}>();

/* ── 2. 本地草稿 ─────────────────────────────────────────────────────── */

/** 集合名草稿 */
const name = ref('');
/** 说明草稿（Markdown 原文，后端按字符串原样保存） */
const docMd = ref('');
const saving = ref(false);
const localError = ref('');

/**
 * 用目标快照回填草稿（目标变化时重置）
 *
 * @param target 目标集合快照（空 = 不清，父级会卸载本组件）
 * @returns 无
 */
function resetDraft(target: EditCollectionTarget | null): void {
  if (!target) return;
  name.value = target.name;
  docMd.value = target.docMd;
  localError.value = '';
  saving.value = false;
}

watch(() => props.target, resetDraft, { immediate: true });

/* ── 3. 动作 ─────────────────────────────────────────────────────────── */

/** 取消 / 蒙层点击关闭（蒙层点击必须传函数，不能直接写表达式） */
function close(): void {
  if (saving.value) return;
  emit('close');
}

/**
 * 保存：只提交名字 + 说明，容器负责重拉目录
 *
 * @returns 无（异步失败写进本组件的提示）
 */
async function save(): Promise<void> {
  if (saving.value) return;
  const trimmed = name.value.trim();
  if (!trimmed) {
    localError.value = '集合名不能为空';
    return;
  }
  saving.value = true;
  localError.value = '';
  try {
    const ok = await props.ctx.updateCollection(props.target.id, { name: trimmed, docMd: docMd.value });
    if (ok) emit('saved');
    else localError.value = props.ctx.error.value || '保存失败，请重试';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="lib__editmask" @pointerdown="onMaskPointerDown" @click="onMaskClick($event, close)">
      <div class="lib__editmodal" role="dialog" aria-modal="true" aria-label="编辑集合">
        <div class="lib__editmodal-head">
          <strong>编辑集合</strong>
          <button class="lib__editmodal-close" type="button" aria-label="关闭" title="关闭" @click="close">
            <BlockIcon name="x" />
          </button>
        </div>
        <div class="lib__editmodal-body">
          <label class="lib__editlabel" for="lib-edit-name">集合名</label>
          <input id="lib-edit-name" v-model="name" class="input" maxlength="100" placeholder="集合名" />
          <span class="lib__editlabel">集合说明（Markdown）</span>
          <MarkdownEditor
            v-model="docMd"
            :max-length="400000"
            :initial-height="240"
            show-toc
            placeholder="# 集合说明&#10;&#10;支持 Markdown 语法，可切换编辑 / 分栏预览 / 全屏编辑…"
          />
          <p class="lib__edithint">支持 Markdown 语法（预览 / 分栏 / 全屏编辑）；上限 400KB。</p>
          <p v-if="localError" class="lib__editerror">{{ localError }}</p>
        </div>
        <div class="lib__editmodal-foot">
          <button class="btn btn--ghost" type="button" @click="close">取消</button>
          <button class="btn btn--primary" type="button" :disabled="saving || !name.trim()" @click="save">
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped src="../styles/dialog-base.css"></style>
