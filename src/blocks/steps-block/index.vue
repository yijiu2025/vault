<script setup lang="ts">
/**
 * 步骤说明积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('steps-block').steps[]`（title / description / command / note），
 * 渲染为编号步骤条；命令块支持一键复制；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';
import { copyText } from '@/utils/format';

const BLOCK_CODE = 'steps-block';

interface Step {
  title: string;
  description: string;
  command: string;
  note: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});

const steps = computed<Step[]>(() => {
  const raw = Array.isArray(other.value.steps) ? other.value.steps : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        title: String(obj.title ?? '').trim(),
        description: String(obj.description ?? '').trim(),
        command: String(obj.command ?? '').trim(),
        note: String(obj.note ?? '').trim()
      };
    })
    .filter(step => step.title || step.description || step.command);
});

const copiedIndex = ref(-1);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyCommand(command: string, index: number): Promise<void> {
  const ok = await copyText(command);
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
  <section class="st" aria-label="步骤说明">
    <ol v-if="steps.length" class="st__list">
      <li v-for="(step, index) in steps" :key="index" class="st__item">
        <span class="st__no" aria-hidden="true">{{ index + 1 }}</span>
        <div class="st__main">
          <h3 v-if="step.title" class="st__title">{{ step.title }}</h3>
          <p v-if="step.description" class="st__desc">{{ step.description }}</p>
          <div v-if="step.command" class="st__cmd">
            <pre class="st__cmdtext"><code>{{ step.command }}</code></pre>
            <button
              type="button"
              class="st__copy"
              :class="{ 'is-copied': copiedIndex === index }"
              :aria-label="`复制第 ${index + 1} 步命令`"
              @click="copyCommand(step.command, index)"
            >
              {{ copiedIndex === index ? '已复制' : '复制' }}
            </button>
          </div>
          <p v-if="step.note" class="st__note">{{ step.note }}</p>
        </div>
      </li>
    </ol>

    <div v-else class="st__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.st {
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.st__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.st__item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 18px;
}

.st__item:last-child {
  padding-bottom: 0;
}

.st__item::before {
  content: '';
  position: absolute;
  top: 26px;
  bottom: 2px;
  left: 12px;
  width: 1px;
  background: var(--mauth-border);
}

.st__item:last-child::before {
  display: none;
}

.st__no {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 25px;
  height: 25px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 38%, var(--mauth-border));
  border-radius: 50%;
  background: var(--mauth-surface);
  color: var(--mauth-primary);
  font-size: 11.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.st__main {
  flex: 1 1 auto;
  min-width: 0;
  padding-top: 1px;
}

.st__title {
  margin: 0 0 4px;
  color: var(--mauth-text);
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.5;
}

.st__desc {
  margin: 0 0 8px;
  color: var(--mauth-text-mid);
  font-size: 13px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.st__cmd {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 6px;
  padding: 8px 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  background: #15171c;
  color: #e6e8ee;
}

.st__cmdtext {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  overflow-x: auto;
  font-family: var(--font-mono, ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre;
}

.st__copy {
  flex: none;
  height: 22px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 5px;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.st__copy:hover {
  border-color: rgba(255, 255, 255, 0.4);
  color: #fff;
}

.st__copy.is-copied {
  border-color: transparent;
  background: var(--mauth-primary, #6366f1);
  color: #fff;
}

.st__note {
  margin: 0;
  padding: 5px 8px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-warn, #d97706) 55%, var(--mauth-border));
  border-radius: 0 5px 5px 0;
  background: color-mix(in srgb, var(--mauth-warn, #d97706) 7%, transparent);
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  line-height: 1.55;
}

.st__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .st {
    padding: 12px;
  }
}
</style>
