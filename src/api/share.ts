/**
 * 藏宝阁匿名只读分享接口（公开，无需登录）
 *
 * 全部走 `/api/vault-share/v1`，授权能力仅来自 URL 里的高熵 token。
 * 用于 `/share/:token` 公开只读页面；不会触发登录跳转（401 拦截不适用于 404/过期响应）。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { get } from './http';
import type { VaultExportResult, VaultItem } from './types';

const BASE = '/api/vault-share/v1';

/** 分享页面需要的只读详情 */
export interface SharedItemDetail {
  item: VaultItem;
  share: {
    tokenPrefix: string;
    label: string;
    expiresAt: string | null;
    createdAt: string | null;
  };
}

/**
 * 按分享 token 读取只读详情
 * @param token 分享 token
 * @returns 详情
 */
export async function fetchSharedItem(token: string): Promise<SharedItemDetail> {
  const raw = await get<{ item?: VaultItem; share?: SharedItemDetail['share'] }>(
    `${BASE}/shares/${encodeURIComponent(token)}`
  );
  const item = (raw?.item ?? null) as VaultItem | null;
  if (!item) throw new Error('分享内容不存在或已失效');
  return {
    item: {
      ...item,
      files: Array.isArray(item.files) ? item.files : [],
      blocks: Array.isArray(item.blocks) ? item.blocks : [],
      tags: Array.isArray(item.tags) ? item.tags : []
    },
    share: raw?.share || { tokenPrefix: '', label: '', expiresAt: null, createdAt: null }
  };
}

/**
 * 按分享 token 导出 Markdown / JSON
 * @param token 分享 token
 * @param format 格式
 * @param embedImages 是否内嵌图片
 * @returns 导出结果
 */
export async function exportSharedItem(
  token: string,
  format: 'md' | 'json' = 'md',
  embedImages = true
): Promise<VaultExportResult> {
  return get<VaultExportResult>(`${BASE}/shares/${encodeURIComponent(token)}/export`, {
    format,
    embedImages: embedImages ? '1' : '0'
  });
}
