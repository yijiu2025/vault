<script setup lang="ts">
/**
 * 分镜脚本积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('storyboard-block')`，把 shots[] 渲染为逐镜分镜卡；
 * 不请求接口、不判身份。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'storyboard-block';

interface Shot {
  no: string;
  time: string;
  scene: string;
  visual: string;
  narration: string;
  onscreen: string;
  note: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const duration = computed(() => String(other.value.duration ?? '').trim());
const ratio = computed(() => String(other.value.ratio ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

const shots = computed<Shot[]>(() => {
  const raw = Array.isArray(other.value.shots) ? other.value.shots : [];
  return raw
    .map((entry, index) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        no: String(obj.no ?? '').trim() || String(index + 1).padStart(2, '0'),
        time: String(obj.time ?? '').trim(),
        scene: String(obj.scene ?? '').trim(),
        visual: String(obj.visual ?? '').trim(),
        narration: String(obj.narration ?? '').trim(),
        onscreen: String(obj.onscreen ?? '').trim(),
        note: String(obj.note ?? '').trim()
      };
    })
    .filter(shot => shot.scene || shot.visual || shot.narration || shot.onscreen);
});

const hasContent = computed(() => Boolean(title.value || shots.value.length || note.value));
</script>

<template>
  <section class="sb" aria-label="分镜脚本">
    <template v-if="hasContent">
      <header v-if="title || duration || ratio" class="sb__head">
        <div class="sb__heading">
          <h3 v-if="title" class="sb__title">{{ title }}</h3>
          <div v-if="duration || ratio" class="sb__meta">
            <span v-if="duration">{{ duration }}</span>
            <span v-if="ratio">{{ ratio }}</span>
          </div>
        </div>
      </header>

      <ol v-if="shots.length" class="sb__shots">
        <li v-for="(shot, index) in shots" :key="index" class="sb__shot">
          <div class="sb__frame" aria-hidden="true">
            <span class="sb__no">{{ shot.no }}</span>
            <span class="sb__frame-ratio">{{ ratio || '16:9' }}</span>
          </div>
          <div class="sb__body">
            <header class="sb__shothead">
              <strong class="sb__scene">{{ shot.scene || `镜头 ${index + 1}` }}</strong>
              <span v-if="shot.time" class="sb__time">{{ shot.time }}</span>
            </header>
            <dl class="sb__rows">
              <div v-if="shot.visual" class="sb__row">
                <dt>画面</dt>
                <dd>{{ shot.visual }}</dd>
              </div>
              <div v-if="shot.narration" class="sb__row">
                <dt>旁白</dt>
                <dd>{{ shot.narration }}</dd>
              </div>
              <div v-if="shot.onscreen" class="sb__row">
                <dt>字幕</dt>
                <dd class="sb__onscreen">{{ shot.onscreen }}</dd>
              </div>
            </dl>
            <p v-if="shot.note" class="sb__note">{{ shot.note }}</p>
          </div>
        </li>
      </ol>

      <p v-if="note" class="sb__footer">{{ note }}</p>
    </template>

    <div v-else class="sb__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.sb {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.sb__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 10px;
}

.sb__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.sb__meta {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.sb__meta span {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.sb__shots {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.sb__shot {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 11px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.sb__frame {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  flex: none;
  width: 84px;
  aspect-ratio: 16 / 10;
  padding: 7px 6px;
  border: 1px solid color-mix(in srgb, var(--mauth-primary) 32%, var(--mauth-border));
  border-radius: 8px;
  background: color-mix(in srgb, var(--mauth-primary) 7%, var(--mauth-surface-2));
}

.sb__no {
  align-self: flex-start;
  color: var(--mauth-primary);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.sb__frame-ratio {
  align-self: flex-end;
  color: var(--mauth-text-faint);
  font-size: 9.5px;
}

.sb__body {
  flex: 1 1 auto;
  min-width: 0;
}

.sb__shothead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  margin-bottom: 6px;
}

.sb__scene {
  font-size: 13px;
  font-weight: 650;
}

.sb__time {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sb__rows {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0;
}

.sb__row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 8px;
  align-items: baseline;
}

.sb__row dt {
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 600;
}

.sb__row dd {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.sb__onscreen {
  color: var(--mauth-text) !important;
  font-weight: 600;
}

.sb__note {
  margin: 7px 0 0;
  padding-left: 9px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.sb__footer {
  margin: 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.sb__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .sb {
    padding: 12px;
  }

  .sb__shot {
    flex-direction: column;
  }

  .sb__frame {
    width: 100%;
    aspect-ratio: 16 / 6;
    flex-direction: row;
  }

  .sb__frame-ratio {
    align-self: auto;
  }
}
</style>
