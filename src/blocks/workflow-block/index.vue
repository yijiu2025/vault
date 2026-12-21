<script setup lang="ts">
/**
 * 生产流程积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('workflow-block')`，把 stages[] 渲染为带编号、工具徽标、
 * 产出与要点的流水线卡片；不请求接口。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'workflow-block';

interface Stage {
  no: string;
  name: string;
  tool: string;
  description: string;
  output: string;
  hint: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const subtitle = computed(() => String(other.value.subtitle ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

const stages = computed<Stage[]>(() => {
  const raw = Array.isArray(other.value.stages) ? other.value.stages : [];
  return raw
    .map((entry, index) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        no: String(obj.no ?? '').trim() || String(index + 1).padStart(2, '0'),
        name: String(obj.name ?? '').trim(),
        tool: String(obj.tool ?? '').trim(),
        description: String(obj.description ?? '').trim(),
        output: String(obj.output ?? '').trim(),
        hint: String(obj.hint ?? '').trim()
      };
    })
    .filter(stage => stage.name || stage.description || stage.tool);
});

const hasContent = computed(() => Boolean(title.value || subtitle.value || stages.value.length || note.value));
</script>

<template>
  <section class="wf" aria-label="生产流程">
    <template v-if="hasContent">
      <header v-if="title || subtitle" class="wf__head">
        <h3 v-if="title" class="wf__title">{{ title }}</h3>
        <p v-if="subtitle" class="wf__sub">{{ subtitle }}</p>
      </header>

      <ol v-if="stages.length" class="wf__stages">
        <li v-for="(stage, index) in stages" :key="index" class="wf__stage">
          <div class="wf__rail" aria-hidden="true">
            <span class="wf__no">{{ stage.no }}</span>
            <span v-if="index < stages.length - 1" class="wf__line"></span>
          </div>
          <div class="wf__card">
            <header class="wf__cardhead">
              <strong class="wf__name">{{ stage.name || `阶段 ${index + 1}` }}</strong>
              <span v-if="stage.tool" class="wf__tool">{{ stage.tool }}</span>
            </header>
            <p v-if="stage.description" class="wf__desc">{{ stage.description }}</p>
            <p v-if="stage.output" class="wf__output"><span>产出</span>{{ stage.output }}</p>
            <p v-if="stage.hint" class="wf__hint">{{ stage.hint }}</p>
          </div>
        </li>
      </ol>

      <p v-if="note" class="wf__note">{{ note }}</p>
    </template>

    <div v-else class="wf__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.wf {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.wf__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wf__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.wf__sub {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.6;
}

.wf__stages {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.wf__stage {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.wf__rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: none;
  width: 34px;
}

.wf__no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 42%, var(--mauth-border));
  border-radius: 50%;
  background: var(--mauth-surface);
  color: var(--mauth-primary);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.wf__line {
  flex: 1 1 auto;
  width: 1px;
  min-height: 18px;
  margin: 4px 0;
  background: var(--mauth-border);
}

.wf__card {
  flex: 1 1 auto;
  min-width: 0;
  margin-bottom: 10px;
  padding: 11px 13px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.wf__stage:last-child .wf__card {
  margin-bottom: 0;
}

.wf__cardhead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  margin-bottom: 6px;
}

.wf__name {
  font-size: 13px;
  font-weight: 650;
}

.wf__tool {
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mauth-primary) 10%, transparent);
  color: var(--mauth-primary);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}

.wf__desc {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.wf__output {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 8px 0 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.55;
}

.wf__output span {
  flex: none;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 600;
}

.wf__hint {
  margin: 8px 0 0;
  padding-left: 9px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.wf__note {
  margin: 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.wf__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .wf {
    padding: 12px;
  }
}
</style>
