/**
 * 响应式结构图 · 数据解析（纯函数）
 *
 * 输入 layout-structure 积木的 other：
 *   · breakpoints[]：各宽度断点 { id,label,minWidth,maxWidth,simWidth,columns,areas,note }
 *     areas 是 ASCII 网格（每行一个 grid-template-areas 行，空格 / | 分列，`.` 或 `-` 留空）
 *   · regions[]：区域说明 { id,label,kind,note }，id 与 areas 中的名字对应
 * 输出可直接渲染的断点模型（安全 CSS grid-template-areas + 区域单元格）。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */

/** 区域视觉角色 */
type RegionKind = 'hero' | 'aside' | 'bar' | 'card' | 'aux';

/** 区域展示模型 */
interface LayoutRegionView {
  id: string;
  label: string;
  kind: RegionKind;
  note: string;
}

/** 断点内的一个渲染格子 */
interface LayoutAreaCell extends LayoutRegionView {
  /** CSS grid-area 使用的安全标识 */
  cssId: string;
}

/** 单个断点模型 */
interface LayoutBreakpointView {
  id: string;
  label: string;
  minWidth: number;
  maxWidth: number | null;
  simWidth: number;
  columns: number;
  rows: number;
  /** CSS grid-template-areas 值（每行带引号） */
  gridAreas: string;
  /** 本断点参与布局的区域（先序去重） */
  cells: LayoutAreaCell[];
  note: string;
  /** 人类可读宽度区间（如 1024–∞px / 640–1023px） */
  rangeText: string;
  /** 窄屏（手机）竖向预览 */
  narrow: boolean;
}

/** 结构图整体模型 */
interface LayoutModel {
  title: string;
  ratioCss: string;
  breakpoints: LayoutBreakpointView[];
  regions: LayoutRegionView[];
  useCase: string;
  tech: string[];
  hasData: boolean;
}

const KIND_SET = new Set<RegionKind>(['hero', 'aside', 'bar', 'card', 'aux']);

const KIND_LABEL: Record<RegionKind, string> = {
  hero: '主区',
  aside: '侧栏',
  bar: '通栏',
  card: '卡片',
  aux: '辅助'
};

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function num(value: unknown, fallback: number | null): number | null {
  if (value === null || value === undefined) return fallback;
  const raw = String(value).replace(/px$/i, '').trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
}

function asRecordList(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  return raw.map(item => (item && typeof item === 'object' && !Array.isArray(item) ? (item as Record<string, unknown>) : {}));
}

/** 解析画布比例（`16:9` → `16 / 9`） */
function ratioToCss(raw: string): string {
  const parts = raw.split(/[:/]/).map(part => Number(part.trim()));
  if (parts.length === 2 && parts.every(Number.isFinite) && parts[0] > 0 && parts[1] > 0) {
    return `${parts[0]} / ${parts[1]}`;
  }
  return '16 / 10';
}

/** 归一区域 kind */
function normalizeKind(raw: string): RegionKind {
  const key = raw.trim().toLowerCase();
  if (KIND_SET.has(key as RegionKind)) return key as RegionKind;
  if (key === 'main' || key === 'primary' || key === 'content') return 'hero';
  if (key === 'sidebar' || key === 'side') return 'aside';
  if (key === 'top' || key === 'bottom' || key === 'footer' || key === 'header' || key === 'nav') return 'bar';
  return 'card';
}

/**
 * 解析 ASCII 布局网格
 *
 * @param raw areas 文本
 * @returns 原始 token 矩阵（`.` 表示空位）
 */
function parseAreaMatrix(raw: string): string[][] {
  const lines = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
  const matrix: string[][] = [];
  for (const line of lines) {
    let cleaned = line;
    if (
      cleaned.length >= 2 &&
      ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'")))
    ) {
      cleaned = cleaned.slice(1, -1).trim();
    }
    const tokens = cleaned
      .split(/[\s|]+/)
      .map(token => token.trim())
      .filter(Boolean)
      .map(token => (token === '.' || token === '-' ? '.' : token));
    if (tokens.length) matrix.push(tokens);
  }
  return matrix;
}

/**
 * token → CSS 安全标识（保留字母数字下划线短横线；非法字符映射为稳定编号）
 *
 * @param raw 原始 token
 * @param map 复用映射表
 * @returns CSS 安全 id
 */
function safeIdent(raw: string, map: Map<string, string>): string {
  const key = raw.toLowerCase();
  const existing = map.get(key);
  if (existing) return existing;
  let id = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(raw) ? raw : '';
  if (!id) {
    const base = raw.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'area';
    id = /^[A-Za-z_]/.test(base) ? base : `area-${base}`;
  }
  const ids = new Set(map.values());
  let unique = id;
  let suffix = 2;
  while (ids.has(unique)) {
    unique = `${id}-${suffix}`;
    suffix += 1;
  }
  map.set(key, unique);
  return unique;
}

/**
 * 归一断点数据 + 区域说明为渲染模型
 *
 * @param other 积木 other
 * @returns LayoutModel
 */
function buildLayoutModel(other: Record<string, unknown> | null | undefined): LayoutModel {
  const raw = other ?? {};
  const regionMap = new Map<string, LayoutRegionView>();
  const regions: LayoutRegionView[] = [];
  for (const entry of asRecordList(raw.regions)) {
    const id = text(entry.id);
    if (!id) continue;
    const key = id.toLowerCase();
    if (regionMap.has(key)) continue;
    const view: LayoutRegionView = {
      id,
      label: text(entry.label) || id,
      kind: normalizeKind(text(entry.kind)),
      note: text(entry.note)
    };
    regionMap.set(key, view);
    regions.push(view);
  }

  const breakpoints: LayoutBreakpointView[] = [];
  const rawBreakpoints = asRecordList(raw.breakpoints);
  rawBreakpoints.forEach((entry, index) => {
    const matrixRaw = parseAreaMatrix(text(entry.areas));
    if (!matrixRaw.length) return;
    const identMap = new Map<string, string>();
    const cellIds: string[] = [];
    const rawByCell = new Map<string, string>();

    // 1. token → 安全 id
    const safeMatrix = matrixRaw.map(row =>
      row.map(token => {
        if (token === '.') return '.';
        const cssId = safeIdent(token, identMap);
        rawByCell.set(cssId, token);
        if (!cellIds.includes(cssId)) cellIds.push(cssId);
        return cssId;
      })
    );

    // 2. 统一列数（声明 columns 优先，否则取最长行）
    const declaredCols = num(entry.columns, null);
    const maxCols = Math.max(...safeMatrix.map(row => row.length));
    const columns = Math.max(1, declaredCols || maxCols);
    const normalized = safeMatrix.map(row => {
      const next = row.slice(0, columns);
      while (next.length < columns) next.push('.');
      return next;
    });

    // 3. 区域元数据
    const cells: LayoutAreaCell[] = cellIds.map(cssId => {
      const rawId = rawByCell.get(cssId) || cssId;
      const region = regionMap.get(rawId.toLowerCase());
      return {
        id: rawId,
        cssId,
        label: region?.label || rawId,
        kind: region?.kind || 'card',
        note: region?.note || ''
      };
    });

    const minWidth = num(entry.minWidth, 0) ?? 0;
    const maxWidth = num(entry.maxWidth, null);
    const simWidth = num(entry.simWidth, minWidth || 1024) || 1024;
    const label = text(entry.label) || text(entry.id) || `断点 ${index + 1}`;
    const id = text(entry.id) || `bp-${index + 1}`;
    const note = text(entry.note);
    const rangeText =
      maxWidth != null
        ? minWidth > 0
          ? `${minWidth}–${maxWidth}px`
          : `≤ ${maxWidth}px`
        : minWidth > 0
          ? `≥ ${minWidth}px`
          : '全宽度';

    breakpoints.push({
      id,
      label,
      minWidth,
      maxWidth,
      simWidth,
      columns,
      rows: normalized.length,
      gridAreas: normalized.map(row => `"${row.join(' ')}"`).join(' '),
      cells,
      note,
      rangeText,
      narrow: simWidth <= 520
    });
  });

  // 展示顺序：宽屏 → 窄屏（minWidth 大在前）；相同 minWidth 保持原始顺序
  const ordered = breakpoints
    .map((bp, index) => ({ bp, index }))
    .sort((a, b) => b.bp.minWidth - a.bp.minWidth || a.index - b.index)
    .map(item => item.bp);

  const title = text(raw.title);
  const useCase = text(raw.useCase);
  const tech = (Array.isArray(raw.tech) ? raw.tech : []).map(text).filter(Boolean);

  return {
    title,
    ratioCss: ratioToCss(text(raw.ratio) || '16:10'),
    breakpoints: ordered,
    regions,
    useCase,
    tech,
    hasData: ordered.length > 0
  };
}

/**
 * 按预览宽度匹配生效断点
 *
 * 规则：取 `minWidth <= width` 的最大 minWidth；若该断点声明了 maxWidth 且 width 超出，
 * 继续向上找下一个满足的；没有任何匹配时回落到第一个（最窄）断点。
 *
 * @param list 断点列表（任意顺序）
 * @param width 当前预览宽度 px
 * @returns 命中的断点；列表为空返回 null
 */
function pickBreakpoint(list: LayoutBreakpointView[], width: number): LayoutBreakpointView | null {
  if (!list.length) return null;
  const ascending = list.slice().sort((a, b) => a.minWidth - b.minWidth);
  const candidates = ascending.filter(bp => bp.minWidth <= width);
  if (candidates.length) {
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const bp = candidates[i];
      if (bp.maxWidth == null || width <= bp.maxWidth) return bp;
    }
    return candidates[candidates.length - 1];
  }
  // 低于所有断点：取 maxWidth 覆盖的断点，否则取最窄断点
  return ascending.find(bp => bp.maxWidth == null || width <= bp.maxWidth) ?? ascending[0];
}

export {
  KIND_LABEL,
  buildLayoutModel,
  pickBreakpoint,
  ratioToCss,
  normalizeKind,
  parseAreaMatrix
};
export type { LayoutModel, LayoutBreakpointView, LayoutAreaCell, LayoutRegionView, RegionKind };
