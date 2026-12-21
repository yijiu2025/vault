/**
 * Markdown 文档积木 · 多文档数据结构与归一（纯函数）
 *
 * 新版契约：`other.documents = [{ title, content }]`，支持多篇文档切换与 .md 导入。
 * 兼容读取旧数据：旧版 `other.content` 单文档自动归一为 `[{ title: '文档 1', content }]`。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */

/** 单篇 Markdown 文档 */
export interface MarkdownDoc {
  /** 文档名（默认取上传文件名） */
  title: string;
  /** Markdown 原文 */
  content: string;
}

/** 文档数量上限（与 manifest fieldSchema maxItems 保持一致） */
const MAX_DOCS = 20;
/** 文档名长度上限 */
const MAX_TITLE = 120;
/** 单篇文档正文上限（与后端 MARKDOWN_HARD_MAX 保持一致） */
const MAX_CONTENT = 20000;

/**
 * 归一积木 other → 文档列表
 *
 * @param other 积木 other 对象
 * @returns 归一后的文档数组（可能为空）
 */
function normalizeDocuments(other: Record<string, unknown> | null | undefined): MarkdownDoc[] {
  const raw = other?.documents;
  let docs: MarkdownDoc[] = [];
  if (Array.isArray(raw)) {
    docs = raw.map(entry => {
      const obj = entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : {};
      return {
        title: String(obj.title ?? '').slice(0, MAX_TITLE),
        content: typeof obj.content === 'string' ? obj.content : ''
      };
    });
  } else if (typeof other?.content === 'string' && other.content.trim()) {
    // 兼容旧单文档数据
    docs = [{ title: '文档 1', content: other.content }];
  }
  return docs.slice(0, MAX_DOCS);
}

/**
 * 文档展示名（空标题回落到「文档 N」）
 *
 * @param doc 文档
 * @param index 下标（0 基）
 * @returns 展示标题
 */
function docDisplayTitle(doc: MarkdownDoc | null | undefined, index: number): string {
  const title = String(doc?.title ?? '').trim();
  return title || `文档 ${index + 1}`;
}

/**
 * 是否空白文档（标题与正文均为空）
 *
 * @param doc 文档
 * @returns true = 空白
 */
function isBlankDocument(doc: MarkdownDoc | null | undefined): boolean {
  return !String(doc?.title ?? '').trim() && !String(doc?.content ?? '').trim();
}

/**
 * 生成下载用的安全文件名（去掉路径分隔符 / 系统保留字符）
 *
 * @param name 原始标题
 * @returns 安全文件名（不含 .md 后缀）
 */
function safeDownloadName(name: string): string {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120)
    .trim();
  return cleaned || 'Markdown 文档';
}

/**
 * 把当前文档内容下载为 `.md` 文件（浏览器端 Blob，不请求后端）
 *
 * @param doc 文档
 * @param index 下标（用于空标题兜底）
 * @returns 无
 */
function downloadMarkdownDoc(doc: MarkdownDoc | null | undefined, index = 0): void {
  if (!doc || typeof document === 'undefined') return;
  const filename = `${safeDownloadName(docDisplayTitle(doc, index))}.md`;
  const blob = new Blob([doc.content ?? ''], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 给新导入文档生成不重复标题
 *
 * @param base 基础标题（通常为文件名去扩展名）
 * @param existing 已有文档
 * @returns 不重复的标题
 */
function uniqueDocTitle(base: string, existing: MarkdownDoc[]): string {
  const root = (base.trim() || '未命名文档').slice(0, MAX_TITLE);
  const names = new Set(existing.map(item => item.title.trim()));
  if (!names.has(root)) return root;
  let index = 2;
  while (index < 1000) {
    const suffix = ` (${index})`;
    const candidate = `${root.slice(0, MAX_TITLE - suffix.length)}${suffix}`;
    if (!names.has(candidate)) return candidate;
    index += 1;
  }
  return root;
}

export {
  MAX_DOCS,
  MAX_TITLE,
  MAX_CONTENT,
  normalizeDocuments,
  docDisplayTitle,
  isBlankDocument,
  safeDownloadName,
  downloadMarkdownDoc,
  uniqueDocTitle
};
