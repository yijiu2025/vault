/**
 * 模板管理页展示辅助（纯函数）
 *
 * 来源徽标、JSON 解析、积木分组标签与排序。
 * 不依赖组件实例；组件通过 import 使用。
 *
 * @author yijiu2025
 * @since 2026-12-12
 */
import { createLogger } from 'wb-logkit';

const log = createLogger('vault:template-display-utils');

/** 解析 JSON 对象；录入中语法未闭合时返回 fallback，不打断编辑 */
export function parseJsonObject(raw: string, fallback: Record<string, unknown>): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : fallback;
  } catch (err) {
    log.warn('JSON 解析失败（录入中），保留草稿', { err });
    return fallback;
  }
}

/** 积木来源徽标：内置（种子同步）/ 自定义（管理员新建） */
export function blockSourceBadge(block: { source?: string }): string {
  return block.source === 'builtin' ? '内置' : '自定义';
}

/**
 * 积木分组选项（内置积木统一归到 5 类 + 其他）
 *
 * `other` 放最后兜底；自定义积木若沿用旧分组 id（visual / code / model3d）仍可回退展示。
 */
export const GROUP_OPTIONS = [
  { value: 'content', label: '内容基础' },
  { value: 'media', label: '媒体与文件' },
  { value: 'layout', label: '版式与视觉' },
  { value: 'doc', label: '文档与说明' },
  { value: 'dev', label: '开发与规范' },
  { value: 'video', label: '视频创作' },
  { value: 'other', label: '其他' }
];

/** 旧分组 id 的中文标签（兼容已有自定义积木，不参与新选项排序） */
const LEGACY_GROUP_LABELS: Record<string, string> = {
  visual: '视觉',
  code: '代码',
  model3d: '3D'
};

/**
 * 分组 id → 展示标签
 *
 * @param groupId 分组 id（空 = other）
 * @returns 中文标签；未知分组原样返回
 */
export function blockGroupLabel(groupId: string | null | undefined): string {
  const g = String(groupId || '').trim() || 'other';
  const hit = GROUP_OPTIONS.find(option => option.value === g);
  if (hit) return hit.label;
  return LEGACY_GROUP_LABELS[g] || g;
}

/**
 * 分组排序权重（GROUP_OPTIONS 顺序；未知分组排最后）
 *
 * @param groupId 分组 id
 * @returns 排序值（越小越前）
 */
export function blockGroupOrder(groupId: string | null | undefined): number {
  const g = String(groupId || '').trim() || 'other';
  const index = GROUP_OPTIONS.findIndex(option => option.value === g);
  return index >= 0 ? index : GROUP_OPTIONS.length + 1;
}
