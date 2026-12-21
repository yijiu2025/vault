<script setup lang="ts">
/**
 * AI 剧组积木 · 纯展示组件
 *
 * 读取 `ctx.blockConfig('crew-block')`，把 roles[] 渲染为分工卡片；
 * 不请求接口、不判身份。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { computed } from 'vue';
import type { ItemViewContext } from '@/theme/views/item';

const BLOCK_CODE = 'crew-block';

interface CrewRole {
  role: string;
  agent: string;
  responsibility: string;
  strength: string;
  tip: string;
}

const props = defineProps<{
  ctx: ItemViewContext;
  config?: Record<string, unknown>;
}>();

const other = computed(() => props.ctx.blockConfig(BLOCK_CODE) ?? {});
const title = computed(() => String(other.value.title ?? '').trim());
const intro = computed(() => String(other.value.intro ?? '').trim());
const note = computed(() => String(other.value.note ?? '').trim());

const roles = computed<CrewRole[]>(() => {
  const raw = Array.isArray(other.value.roles) ? other.value.roles : [];
  return raw
    .map(entry => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      return {
        role: String(obj.role ?? '').trim(),
        agent: String(obj.agent ?? '').trim(),
        responsibility: String(obj.responsibility ?? '').trim(),
        strength: String(obj.strength ?? '').trim(),
        tip: String(obj.tip ?? '').trim()
      };
    })
    .filter(role => role.role || role.agent || role.responsibility);
});

const hasContent = computed(() => Boolean(title.value || intro.value || roles.value.length || note.value));
</script>

<template>
  <section class="crew" aria-label="AI 剧组">
    <template v-if="hasContent">
      <header v-if="title || intro" class="crew__head">
        <h3 v-if="title" class="crew__title">{{ title }}</h3>
        <p v-if="intro" class="crew__intro">{{ intro }}</p>
      </header>

      <div v-if="roles.length" class="crew__grid">
        <article v-for="(member, index) in roles" :key="index" class="crew__card">
          <header class="crew__cardhead">
            <span class="crew__avatar" aria-hidden="true">{{ (member.role || member.agent || '?').slice(0, 1) }}</span>
            <div class="crew__ident">
              <strong class="crew__role">{{ member.role || '未命名角色' }}</strong>
              <span v-if="member.agent" class="crew__agent">{{ member.agent }}</span>
            </div>
          </header>
          <p v-if="member.responsibility" class="crew__resp">{{ member.responsibility }}</p>
          <p v-if="member.strength" class="crew__strength"><span>强项</span>{{ member.strength }}</p>
          <p v-if="member.tip" class="crew__tip">{{ member.tip }}</p>
        </article>
      </div>

      <p v-if="note" class="crew__note">{{ note }}</p>
    </template>

    <div v-else class="crew__empty">此内容为空</div>
  </section>
</template>

<style scoped>
.crew {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 16px;
  color: var(--mauth-text);
}

.crew__head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.crew__title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.crew__intro {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.crew__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}

.crew__card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--mauth-border);
  border-radius: 10px;
  background: var(--mauth-surface);
}

.crew__cardhead {
  display: flex;
  align-items: center;
  gap: 9px;
}

.crew__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--mauth-primary) 13%, var(--mauth-surface-2));
  color: var(--mauth-primary);
  font-size: 13px;
  font-weight: 700;
}

.crew__ident {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.crew__role {
  font-size: 13px;
  font-weight: 650;
  line-height: 1.25;
}

.crew__agent {
  color: var(--mauth-primary);
  font-size: 11px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.crew__resp {
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 12.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.crew__strength {
  display: flex;
  align-items: baseline;
  gap: 7px;
  margin: 0;
  color: var(--mauth-text-mid);
  font-size: 11.5px;
  line-height: 1.5;
}

.crew__strength span {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-faint);
  font-size: 10.5px;
  font-weight: 600;
}

.crew__tip {
  margin: 0;
  padding-left: 9px;
  border-left: 2px solid color-mix(in srgb, var(--mauth-primary) 45%, var(--mauth-border));
  color: var(--mauth-text-faint);
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.crew__note {
  margin: 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--mauth-surface-2);
  color: var(--mauth-text-mid);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.crew__empty {
  padding: 22px 12px;
  border: 1px dashed var(--mauth-border);
  border-radius: var(--mauth-radius-sm, 9px);
  color: var(--mauth-text-faint);
  font-size: 12.5px;
  text-align: center;
}

@media (max-width: 640px) {
  .crew {
    padding: 12px;
  }

  .crew__grid {
    grid-template-columns: 1fr;
  }
}
</style>
