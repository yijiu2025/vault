/**
 * 藏宝阁控制台 API 客户端
 *
 * 控制台由平台 AppConsole 在换签 `sid_vault` 后嵌入同源 iframe，因此请求直接走
 * `/api/vault/v1/*`（credentials: include 自动带 Cookie）。不使用主应用 `api/http.ts`：
 * 那套 401 会整页跳 `/vault/login`，在控制台 iframe 里会把登录页嵌进后台。
 *
 * 写请求带 `x-device-id`（与平台管理后台同源共享 `cf_device_id`），避免风控把控制台
 * 当新设备拦截。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { getStableDeviceId } from 'stable-deviceid';

const BASE = '/api/vault/v1';

/** 审核列表行 */
export interface VaultReviewRow {
  publicId: string;
  title: string;
  summary: string;
  tags: string[];
  visibility: string;
  reviewStatus: string;
  reviewNote: string;
  reviewedBy: number | null;
  reviewedAt: string | null;
  creatorId: number | null;
  creatorName: string;
  templateId: number | null;
  templateName: string;
  templateCode: string;
  collectionId: number | null;
  collectionName: string;
  fileCount: number;
  totalBytes: number;
  createdAt: string | null;
  updatedAt: string | null;
}

/** 审核列表响应 */
export interface VaultReviewListResult {
  rows: VaultReviewRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: { pending: number; rejected: number; approved: number; all: number };
}

/** 审核详情里的条目 */
export interface VaultReviewItem {
  publicId: string;
  title: string;
  summary: string;
  tags: string[];
  visibility: string;
  templateId: number | null;
  templateCode?: string;
  collectionId: number | null;
  collection?: { id: number; name: string; depth: number } | null;
  coverType?: string;
  fileCount: number;
  totalBytes: number;
  createdAt?: string;
  updatedAt?: string;
  blocks: Array<{ code: string; name: string; other: Record<string, unknown>; files: unknown[] }>;
  files: Array<{
    role: string;
    index: number;
    name: string;
    mime: string;
    size: number;
    width?: number | null;
    height?: number | null;
    url: string;
    updatedAt?: string;
  }>;
}

/** 审核详情响应 */
export interface VaultReviewDetail {
  item: VaultReviewItem;
  template: { id: number; code: string; name: string; category: string } | null;
  collection: { id: number; name: string; parentId: number | null } | null;
  creator: { id: number; username: string; email: string } | null;
  reviewer: { id: number; username: string; email: string } | null;
  review: {
    status: string;
    note: string;
    reviewedBy: number | null;
    reviewedByName: string;
    reviewedAt: string | null;
  };
}

/** 审核导出结果 */
export interface VaultReviewExportResult {
  format: 'md' | 'json';
  filename: string;
  mime: string;
  content: string;
  size: number;
  embedImages: boolean;
}

/** 当前会话在藏宝阁的权限快照 */
export interface VaultPermissionSnapshot {
  roles: string[];
  permissions: string[];
}

/**
 * 统一请求（解包 `{ code, message, data }`）
 * @param path 相对 `/api/vault/v1` 的路径
 * @param options 请求选项
 * @returns data
 */
async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  try {
    headers['x-device-id'] = getStableDeviceId();
  } catch {
    // 无设备 ID 时由服务端兜底生成
  }
  const init: RequestInit = {
    method: options.method || 'GET',
    credentials: 'include',
    headers
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new Error('无法连接藏宝阁服务，请稍后重试');
  }
  let payload: { code?: number; message?: string; data?: unknown } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('藏宝阁会话已失效，请返回应用管理重新进入控制台');
    }
    throw new Error(payload?.message || `请求失败（HTTP ${response.status}）`);
  }
  return (payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload) as T;
}

/** 当前会话的藏宝阁权限快照 */
export function fetchVaultPermissions(): Promise<VaultPermissionSnapshot> {
  return request<VaultPermissionSnapshot>('/permissions');
}

/** 审核列表 */
export function listVaultReview(params: {
  status?: 'pending' | 'approved' | 'rejected' | 'all';
  page?: number;
  pageSize?: number;
}): Promise<VaultReviewListResult> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<VaultReviewListResult>(`/review/items${suffix}`);
}

/** 审核详情 */
export function getVaultReviewDetail(publicId: string): Promise<VaultReviewDetail> {
  return request<VaultReviewDetail>(`/review/items/${encodeURIComponent(publicId)}`);
}

/** 审核导出（Markdown / JSON） */
export function exportVaultReview(
  publicId: string,
  format: 'md' | 'json' = 'md',
  embedImages = true
): Promise<VaultReviewExportResult> {
  const query = new URLSearchParams({ format, embedImages: embedImages ? '1' : '0' });
  return request<VaultReviewExportResult>(`/review/items/${encodeURIComponent(publicId)}/export?${query.toString()}`);
}

/** 通过并公开 */
export function approveVaultReview(publicId: string, note = ''): Promise<unknown> {
  return request(`/review/items/${encodeURIComponent(publicId)}/approve`, { method: 'POST', body: { note } });
}

/** 驳回（必须填写意见） */
export function rejectVaultReview(publicId: string, note: string): Promise<unknown> {
  return request(`/review/items/${encodeURIComponent(publicId)}/reject`, { method: 'POST', body: { note } });
}

/** 重新待审（撤回公开 / 复审） */
export function reopenVaultReview(publicId: string): Promise<unknown> {
  return request(`/review/items/${encodeURIComponent(publicId)}/reopen`, { method: 'POST', body: {} });
}
