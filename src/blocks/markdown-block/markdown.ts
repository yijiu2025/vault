/**
 * Markdown 安全渲染器（零依赖，纯函数）
 *
 * 为什么自己写而不引 marked / markdown-it：vault 前端依赖是刻意收敛的闭集，
 * 加库要动 package.json / lock / CI 构建，内网拉包还有失败风险。
 *
 * [!] 安全边界（与项目「用户数据不拼 HTML」的约定一致）：
 *   1. 所有用户文本在拼进标签前一律 escapeHtml（& < > " '），原始 HTML 只作为文本显示；
 *   2. 标签只由本文件生成，用户输入永远进不了标签名 / 属性名位置；
 *   3. 链接 / 图片 URL 走 safeUrl 白名单：仅 http(s) / mailto / 相对路径 / 锚点，
 *      javascript: / data: / vbscript: 等带任意其他协议一律拒绝；
 *   4. 代码块 / 行内代码内容整块 escape，不再跑行内解析；
 *   5. 标题锚点 id 由本文件按 [\p{L}\p{N}-] 生成，重复标题自动加序号；
 *   6. 代码高亮只做 token 着色，每个 token 文本仍先 escapeHtml，输出仅含固定的 span 标签。
 *
 * 支持语法（GFM 子集）：
 *   标题 h1–h6（ATX + Setext，带锚点与复制按钮）/ 段落（软换行 <br>）/ 粗体 / 斜体 / 粗斜体 /
 *   删除线 / 行内代码 / fenced 代码块（``` 或 ~~~，语言高亮 + 行号 / 换行 / 折叠 / 复制）/
 *   4 空格缩进代码块 / 引用（可嵌套）/ 表格（对齐 + 转义竖线 + 横向滚动容器）/
 *   有序与无序列表 / 嵌套列表 / 任务列表（禁用 checkbox）/ 分割线 /
 *   行内链接与图片（含标题）、引用式链接 `[text][id]`、尖括号与裸 http(s) URL 自动链接 /
 *   反斜杠转义。
 *
 * @author yijiu2025
 * @since 2026-12-11
 */

/** 提取出的标题（供目录 / 锚点使用） */
export interface MarkdownHeading {
  level: number;
  text: string;
  id: string;
}

/** 渲染结果：HTML + 标题清单 */
export interface MarkdownRenderResult {
  html: string;
  headings: MarkdownHeading[];
}

interface MarkdownRef {
  url: string;
  title: string;
}

interface RenderState {
  /** 标题锚点去重计数：baseId → 已出现次数 */
  headingCounts: Map<string, number>;
  /** 文档内标题清单（先序） */
  headings: MarkdownHeading[];
  /** 引用式链接定义 `[id]: url "title"` */
  refs: Map<string, MarkdownRef>;
}

/* ── 基础转义与安全 URL ─────────────────────────────────────────────────── */

/** HTML 实体转义：任何拼进输出的原文都要先过这里 */
function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * URL 白名单
 *
 * 传入的是**已经 escape 过**的串（& → &amp; 等）。带协议的一律只放行
 * http(s) / mailto；其余无协议串按相对路径 / 锚点 / 协议相对 URL 放行。
 * 控制字符与反斜杠直接拒绝（避免浏览器归一化出危险协议）。
 *
 * @param url escape 后的 URL（已去首尾空白）
 * @returns 安全 URL；危险返回 null
 */
function safeUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : null;
  }
  return trimmed;
}

/** 是否外链（新窗口打开） */
function isExternalUrl(url: string): boolean {
  return /^(https?:\/\/|\/\/)/i.test(url);
}

/** 拼链接 HTML（href / title 均为 escape 后的安全值） */
function anchorHtml(url: string, labelHtml: string, title = ''): string {
  const titleAttr = title ? ` title="${title}"` : '';
  const target = isExternalUrl(url) ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${url}"${titleAttr}${target}>${labelHtml}</a>`;
}

/** 拼图片 HTML */
function imageHtml(url: string, alt: string, title = ''): string {
  const titleAttr = title ? ` title="${title}"` : '';
  return `<img src="${url}" alt="${alt}"${titleAttr} loading="lazy" referrerpolicy="no-referrer">`;
}

/** 去掉占位符（用于图片 alt 这类只收纯文本的属性） */
function stripTokens(text: string): string {
  return text.replace(/\u0000\d+\u0001/g, '');
}

/** 引用式链接 id 归一（大小写不敏感 + 折叠空白） */
function normalizeRefId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/* ── 代码高亮（轻量 token 着色，零依赖） ─────────────────────────────────── */

type LangFamily = 'js' | 'clike' | 'json' | 'html' | 'css' | 'bash' | 'python' | 'sql' | 'yaml';

interface HighlightState {
  blockComment: boolean;
}

interface HighlightConfig {
  lineComments: string[];
  blockStart?: string;
  blockEnd?: string;
  quotes: string[];
  keywords?: Set<string>;
  flags?: Set<string>;
  detectKey?: boolean;
  atRule?: boolean;
}

const JS_KEYWORDS = new Set([
  'abstract', 'any', 'as', 'async', 'await', 'boolean', 'break', 'case', 'catch', 'class', 'const',
  'constructor', 'continue', 'debugger', 'declare', 'default', 'delete', 'do', 'else', 'enum',
  'export', 'extends', 'false', 'finally', 'for', 'from', 'function', 'get', 'if', 'implements',
  'import', 'in', 'infer', 'instanceof', 'interface', 'is', 'keyof', 'let', 'namespace', 'never',
  'new', 'null', 'number', 'object', 'of', 'private', 'protected', 'public', 'readonly', 'return',
  'set', 'static', 'string', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof',
  'undefined', 'unknown', 'var', 'void', 'while', 'yield'
]);

const CLIKE_KEYWORDS = new Set([
  'auto', 'bool', 'break', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default', 'do',
  'double', 'else', 'enum', 'extern', 'false', 'final', 'float', 'fn', 'for', 'func', 'function',
  'go', 'if', 'impl', 'import', 'include', 'int', 'interface', 'let', 'long', 'match', 'mod',
  'mut', 'namespace', 'new', 'nil', 'null', 'package', 'private', 'protected', 'pub', 'public',
  'return', 'short', 'static', 'struct', 'switch', 'template', 'this', 'throw', 'true', 'try',
  'type', 'typedef', 'unsigned', 'use', 'using', 'var', 'virtual', 'void', 'while'
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif',
  'else', 'except', 'false', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
  'lambda', 'none', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'true', 'try', 'while',
  'with', 'yield'
]);

const BASH_KEYWORDS = new Set([
  'case', 'do', 'done', 'elif', 'else', 'esac', 'export', 'fi', 'for', 'function', 'if', 'in',
  'local', 'readonly', 'return', 'select', 'then', 'until', 'while'
]);

const SQL_KEYWORDS = new Set([
  'add', 'alter', 'and', 'as', 'asc', 'avg', 'between', 'by', 'case', 'count', 'create', 'delete',
  'desc', 'distinct', 'drop', 'else', 'end', 'from', 'group', 'having', 'in', 'index', 'inner',
  'insert', 'into', 'is', 'join', 'left', 'like', 'limit', 'not', 'null', 'offset', 'on', 'or',
  'order', 'outer', 'primary', 'right', 'select', 'set', 'sum', 'table', 'then', 'union',
  'unique', 'update', 'values', 'view', 'when', 'where'
]);

const YAML_FLAGS = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', '~']);

const HIGHLIGHT_CONFIGS: Record<Exclude<LangFamily, 'html'>, HighlightConfig> = {
  js: {
    lineComments: ['//'],
    blockStart: '/*',
    blockEnd: '*/',
    quotes: ["'", '"', '`'],
    keywords: JS_KEYWORDS
  },
  clike: {
    lineComments: ['//'],
    blockStart: '/*',
    blockEnd: '*/',
    quotes: ["'", '"'],
    keywords: CLIKE_KEYWORDS
  },
  json: {
    lineComments: [],
    quotes: ['"'],
    keywords: new Set(),
    flags: new Set(['true', 'false', 'null']),
    detectKey: true
  },
  css: {
    lineComments: ['//'],
    blockStart: '/*',
    blockEnd: '*/',
    quotes: ["'", '"'],
    keywords: new Set(),
    atRule: true
  },
  bash: {
    lineComments: ['#'],
    quotes: ["'", '"'],
    keywords: BASH_KEYWORDS
  },
  python: {
    lineComments: ['#'],
    quotes: ["'", '"'],
    keywords: PY_KEYWORDS
  },
  sql: {
    lineComments: ['--'],
    blockStart: '/*',
    blockEnd: '*/',
    quotes: ["'", '"'],
    keywords: SQL_KEYWORDS
  },
  yaml: {
    lineComments: ['#'],
    quotes: ["'", '"'],
    keywords: new Set(),
    flags: YAML_FLAGS,
    detectKey: true
  }
};

/** 语言标识归一为高亮族；未知语言返回 null（纯文本不猜） */
function langFamily(lang: string): LangFamily | null {
  const l = String(lang || '').toLowerCase();
  if (['js', 'javascript', 'jsx', 'ts', 'typescript', 'tsx', 'mjs', 'cjs'].includes(l)) return 'js';
  if (l === 'json' || l === 'jsonc') return 'json';
  if (['html', 'xml', 'svg', 'vue', 'svelte', 'hbs'].includes(l)) return 'html';
  if (['css', 'scss', 'less', 'styl'].includes(l)) return 'css';
  if (['bash', 'sh', 'shell', 'zsh', 'console'].includes(l)) return 'bash';
  if (l === 'py' || l === 'python') return 'python';
  if (['sql', 'mysql', 'postgresql', 'sqlite'].includes(l)) return 'sql';
  if (l === 'yaml' || l === 'yml') return 'yaml';
  if (
    ['java', 'c', 'cpp', 'c++', 'cs', 'csharp', 'go', 'golang', 'rust', 'rs', 'php', 'kotlin', 'kt', 'swift', 'objc', 'dart', 'scala'].includes(l)
  ) {
    return 'clike';
  }
  return null;
}

/** 生成一个高亮 token 的 span（文本始终 escape） */
function tokenSpan(cls: string, text: string): string {
  return `<span class="md-tok-${cls}">${escapeHtml(text)}</span>`;
}

/** HTML/XML 行内高亮（标签名 / 属性名 / 字符串 / 注释） */
function highlightHtmlLine(line: string, state: HighlightState): string {
  let out = '';
  let i = 0;
  while (i < line.length) {
    if (state.blockComment) {
      const end = line.indexOf('-->', i);
      if (end < 0) {
        out += tokenSpan('comment', line.slice(i));
        break;
      }
      out += tokenSpan('comment', line.slice(i, end + 3));
      i = end + 3;
      state.blockComment = false;
      continue;
    }
    if (line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      if (end < 0) {
        out += tokenSpan('comment', line.slice(i));
        state.blockComment = true;
        break;
      }
      out += tokenSpan('comment', line.slice(i, end + 3));
      i = end + 3;
      continue;
    }
    if (line[i] === '<') {
      if (line.startsWith('<!', i)) {
        const end = line.indexOf('>', i + 2);
        const endIdx = end < 0 ? line.length : end + 1;
        out += tokenSpan('kw', line.slice(i, endIdx));
        i = endIdx;
        continue;
      }
      let j = i + 1;
      if (line[j] === '/') j += 1;
      const tagMatch = line.slice(j).match(/^[A-Za-z][\w:-]*/);
      if (!tagMatch) {
        out += '&lt;';
        i += 1;
        continue;
      }
      out += escapeHtml(line.slice(i, j));
      out += tokenSpan('tag', tagMatch[0]);
      j += tagMatch[0].length;
      while (j < line.length) {
        const ch = line[j];
        if (ch === '>') {
          out += '&gt;';
          j += 1;
          break;
        }
        if (ch === '/' && line[j + 1] === '>') {
          out += '/&gt;';
          j += 2;
          break;
        }
        if (/\s/.test(ch)) {
          out += ch;
          j += 1;
          continue;
        }
        if (ch === '"' || ch === "'") {
          const quote = ch;
          let k = j + 1;
          while (k < line.length && line[k] !== quote) {
            if (line[k] === '\\') k += 1;
            k += 1;
          }
          if (k < line.length) k += 1;
          out += tokenSpan('string', line.slice(j, k));
          j = k;
          continue;
        }
        const attrMatch = line.slice(j).match(/^[A-Za-z_:@][\w:.-]*/);
        if (attrMatch) {
          out += tokenSpan('attr', attrMatch[0]);
          j += attrMatch[0].length;
          continue;
        }
        out += escapeHtml(ch);
        j += 1;
      }
      i = j;
      continue;
    }
    let next = line.indexOf('<', i);
    if (next < 0) next = line.length;
    out += escapeHtml(line.slice(i, next));
    i = next;
  }
  return out;
}

/** 通用语言行内扫描高亮（注释 / 字符串 / 数字 / 关键字 / 函数 / 属性） */
function highlightGenericLine(line: string, family: Exclude<LangFamily, 'html'>, state: HighlightState): string {
  const cfg = HIGHLIGHT_CONFIGS[family];
  let out = '';
  let i = 0;

  while (i < line.length) {
    if (state.blockComment && cfg.blockEnd) {
      const end = line.indexOf(cfg.blockEnd, i);
      if (end < 0) {
        out += tokenSpan('comment', line.slice(i));
        break;
      }
      out += tokenSpan('comment', line.slice(i, end + cfg.blockEnd.length));
      i = end + cfg.blockEnd.length;
      state.blockComment = false;
      continue;
    }

    if (cfg.blockStart && cfg.blockEnd && line.startsWith(cfg.blockStart, i)) {
      const end = line.indexOf(cfg.blockEnd, i + cfg.blockStart.length);
      if (end < 0) {
        out += tokenSpan('comment', line.slice(i));
        state.blockComment = true;
        break;
      }
      out += tokenSpan('comment', line.slice(i, end + cfg.blockEnd.length));
      i = end + cfg.blockEnd.length;
      continue;
    }

    const lineComment = cfg.lineComments.find(marker => line.startsWith(marker, i));
    if (lineComment) {
      out += tokenSpan('comment', line.slice(i));
      break;
    }

    const ch = line[i];

    // 字符串
    if (cfg.quotes.includes(ch)) {
      const start = i;
      i += 1;
      while (i < line.length) {
        if (line[i] === '\\') {
          i += 2;
          continue;
        }
        if (line[i] === ch) {
          i += 1;
          break;
        }
        i += 1;
      }
      const raw = line.slice(start, Math.min(i, line.length));
      let cls = 'string';
      if (cfg.detectKey) {
        let j = i;
        while (j < line.length && /\s/.test(line[j])) j += 1;
        if (line[j] === ':') cls = 'attr';
      }
      out += tokenSpan(cls, raw);
      continue;
    }

    // bash 变量 $VAR / ${VAR} / $1
    if (family === 'bash' && ch === '$') {
      const m = line.slice(i).match(/^\$(?:\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Za-z_][A-Za-z0-9_]*|\d+|[@#?*$!-])/);
      if (m) {
        out += tokenSpan('var', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // CSS at-rule / python 装饰器
    if (cfg.atRule && ch === '@') {
      const m = line.slice(i).match(/^@[\w-]+/);
      if (m) {
        out += tokenSpan('kw', m[0]);
        i += m[0].length;
        continue;
      }
    }
    if (family === 'python' && ch === '@') {
      const m = line.slice(i).match(/^@[A-Za-z_][\w.]*/);
      if (m) {
        out += tokenSpan('fn', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // 数字
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(line[i + 1] ?? ''))) {
      const m = line
        .slice(i)
        .match(/^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?:%|px|em|rem|vh|vw|vmin|vmax|s|ms|fr|deg)?)/);
      if (m) {
        out += tokenSpan('number', m[0]);
        i += m[0].length;
        continue;
      }
    }

    // 标识符 / 关键字 / 函数名 / 键名
    if (/[A-Za-z_$]/.test(ch)) {
      const m = line.slice(i).match(/^[A-Za-z_$][\w$]*/);
      if (m) {
        const word = m[0];
        const lower = word.toLowerCase();
        const after = line.slice(i + word.length);
        let cls = '';
        if (cfg.detectKey) {
          if (/^\s*:/.test(after)) cls = 'attr';
          else if (cfg.flags?.has(lower)) cls = 'kw';
        } else if (cfg.keywords?.has(lower)) {
          cls = 'kw';
        } else if (cfg.flags?.has(lower)) {
          cls = 'kw';
        } else if (/^\s*\(/.test(after)) {
          cls = 'fn';
        }
        out += cls ? tokenSpan(cls, word) : escapeHtml(word);
        i += word.length;
        continue;
      }
    }

    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

/** 代码高亮入口：返回安全 HTML 与行数（未知语言只做转义） */
function highlightCode(code: string, lang: string): { html: string; lineCount: number } {
  const lines = code.split('\n');
  const lineCount = lines.length;
  const family = langFamily(lang);
  if (!family) return { html: escapeHtml(code), lineCount };
  const state: HighlightState = { blockComment: false };
  const html = lines
    .map(line =>
      family === 'html' ? highlightHtmlLine(line, state) : highlightGenericLine(line, family, state)
    )
    .join('\n');
  return { html, lineCount };
}

/* ── 行内解析 ───────────────────────────────────────────────────────────── */

/**
 * 行内强调语法（占位符保护后的文本上执行）
 *
 * 先长后短：~~删除线~~ → ***粗斜体*** → **粗体** → *斜体*；
 * 下划线斜体要求两侧不是字母数字（避免把 snake_case 识别成斜体）。
 */
function renderEmphasis(text: string): string {
  let out = text;
  out = out.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
  out = out.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/___(?=\S)([\s\S]*?\S)___/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>');
  out = out.replace(/\*(?=\S)([^*\n]*?\S)\*/g, '<em>$1</em>');
  out = out.replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^_\n]*?\S)_(?=$|[^\p{L}\p{N}_])/gu, '$1<em>$2</em>');
  return out;
}

/**
 * 行内解析：输入原始文本 → escape → 按优先级抽出代码 / 自动链接 / 图片 / 链接
 * 到占位符 → 强调语法作用在纯文本上 → 递归还原占位符。
 *
 * 所有 HTML 都只来自本文件，文本节点全部 escape 过，因此结果可安全用于 v-html。
 */
function renderInline(raw: string, state?: RenderState): string {
  if (!raw) return '';
  const slots: string[] = [];
  const protect = (html: string): string => {
    slots.push(html);
    return `\u0000${slots.length - 1}\u0001`;
  };
  const resolveRef = (id: string): MarkdownRef | undefined => state?.refs.get(normalizeRefId(id));

  // 用户原文若含 NUL 会干扰占位符，先剔除；然后整体转义
  let s = escapeHtml(String(raw).replace(/\u0000/g, ''));

  // 1. 行内代码（反引号数量成对；内容已转义，不再跑行内解析）
  s = s.replace(/(`+)([\s\S]*?)\1(?!`)/g, (_match, _ticks: string, code: string) => {
    let text = code;
    if (text.length >= 2 && text.startsWith(' ') && text.endsWith(' ') && text.trim().length > 0) {
      text = text.slice(1, -1);
    }
    return protect(`<code>${text}</code>`);
  });

  // 2. 反斜杠转义（\* \_ \# 等 → 普通字符占位）
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!~|])/g, (_match, ch: string) => protect(ch));

  // 3. 尖括号自动链接 <https://...> / <mailto:...>
  s = s.replace(/&lt;((?:https?:\/\/|mailto:)[^\s<>]+?)&gt;/gi, (match, inner: string) => {
    const url = safeUrl(inner);
    if (!url) return match;
    return protect(anchorHtml(url, inner));
  });

  // 4. 行内图片与链接（URL 支持一层括号；可选 "title" / 'title'）
  const URL_P = '((?:[^()\\s]|\\([^()\\s]*\\))+)';
  const TITLE_P = '(?:\\s+(?:&quot;(.*?)&quot;|&#39;(.*?)&#39;))?';

  const imageRe = new RegExp(`!\\[([^\\]]*)\\]\\(\\s*${URL_P}${TITLE_P}\\s*\\)`, 'g');
  s = s.replace(imageRe, (match, alt: string, url: string, t1?: string, t2?: string) => {
    const safe = safeUrl(url);
    if (!safe) return stripTokens(alt);
    return protect(imageHtml(safe, stripTokens(alt), t1 ?? t2 ?? ''));
  });

  const linkRe = new RegExp(`\\[([^\\]]*)\\]\\(\\s*${URL_P}${TITLE_P}\\s*\\)`, 'g');
  s = s.replace(linkRe, (match, text: string, url: string, t1?: string, t2?: string) => {
    const safe = safeUrl(url);
    if (!safe) return renderEmphasis(text);
    return protect(anchorHtml(safe, renderEmphasis(text), t1 ?? t2 ?? ''));
  });

  // 5. 引用式图片与链接 ![alt][id] / [text][id] / [text][]
  if (state?.refs.size) {
    s = s.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g, (match, alt: string, id: string) => {
      const def = resolveRef(id || alt);
      if (!def) return match;
      return protect(imageHtml(def.url, stripTokens(alt), def.title));
    });
    s = s.replace(/\[([^\]]+)\]\[([^\]]*)\]/g, (match, text: string, id: string) => {
      const def = resolveRef(id || text);
      if (!def) return match;
      return protect(anchorHtml(def.url, renderEmphasis(text), def.title));
    });
  }

  // 6. 裸 http(s) URL 自动链接（已生成的链接 / 代码都在占位符里，不会被二次处理）
  s = s.replace(/(^|[\s(（【「])(https?:\/\/[^\s\u0000\u0001]+)/g, (match, lead: string, rawUrl: string) => {
    let url = rawUrl;
    let trail = '';
    while (url && /[.,;:!?，。；：！？)）\]】》"'”’]$/.test(url)) {
      trail = url.slice(-1) + trail;
      url = url.slice(0, -1);
    }
    if (!url) return match;
    const safe = safeUrl(url);
    if (!safe) return match;
    return `${lead}${protect(anchorHtml(safe, url))}${trail}`;
  });

  // 7. 强调语法只作用于剩余纯文本
  s = renderEmphasis(s);

  // 8. 还原占位符（链接文本里可能嵌代码占位符，循环到稳定）
  let out = s;
  for (let pass = 0; pass <= slots.length + 1; pass += 1) {
    const next = out.replace(/\u0000(\d+)\u0001/g, (_match, index: string) => slots[Number(index)] ?? '');
    if (next === out) break;
    out = next;
  }
  return out;
}

/* ── 标题与代码块 ───────────────────────────────────────────────────────── */

/** 去掉行内标记，取纯文本（TOC / 锚点 id 用） */
function plainInlineText(raw: string): string {
  return String(raw || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[*_~]/g, '')
    .replace(/\\([\\`*_{}\[\]()#+\-.!~|])/g, '$1')
    .trim();
}

/** 标题纯文本 → 锚点 ID（保留中英文数字，空白转连字符） */
function slugify(raw: string): string {
  const plain = plainInlineText(raw).toLowerCase();
  const slug = plain
    .replace(/[^\p{L}\p{N}\s-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

/** 生成全文唯一标题锚点 ID（重复标题追加 -2 / -3…） */
function headingId(raw: string, state: RenderState): string {
  const base = `md-${slugify(raw)}`;
  const used = state.headingCounts.get(base) ?? 0;
  state.headingCounts.set(base, used + 1);
  return used === 0 ? base : `${base}-${used + 1}`;
}

/** 标题 HTML（带锚点 id 与复制锚点按钮） */
function headingHtml(level: number, raw: string, state: RenderState): string {
  const id = headingId(raw, state);
  const text = plainInlineText(raw);
  state.headings.push({ level, text, id });
  return (
    `<h${level} id="${id}">${renderInline(raw, state)}` +
    `<button type="button" class="md-anchor" data-md-action="copy-anchor" data-anchor="${id}" title="复制锚点链接" aria-label="复制锚点链接">#</button>` +
    `</h${level}>`
  );
}

/** 代码块 HTML（语言标签 / 行号 / 换行 / 折叠 / 复制按钮；内容整块转义后着色） */
function codeBlockHtml(code: string, lang: string): string {
  const safeLang = lang ? escapeHtml(lang) : '';
  const langClass = safeLang ? ` class="language-${safeLang}"` : '';
  const label = safeLang || 'text';
  const { html: highlighted, lineCount } = highlightCode(code, lang);
  const gutter = lineCount > 1 ? Array.from({ length: lineCount }, (_v, idx) => idx + 1).join('\n') : '';
  const collapseBtn =
    lineCount > 18
      ? `<button type="button" class="md-code__btn" data-md-action="collapse" aria-label="展开或收起代码">展开</button>`
      : '';
  const lineBtn =
    lineCount > 1
      ? `<button type="button" class="md-code__btn" data-md-action="lines" aria-label="切换行号显示">行号</button>`
      : '';
  const blockClass = lineCount > 18 ? 'md-code is-collapsed' : 'md-code';
  return (
    `<div class="${blockClass}">` +
    `<div class="md-code__bar">` +
    `<span class="md-code__lang">${label}</span>` +
    `<span class="md-code__tools">` +
    `${collapseBtn}${lineBtn}` +
    `<button type="button" class="md-code__btn" data-md-action="wrap" aria-label="切换自动换行">换行</button>` +
    `<button type="button" class="md-code__copy" data-copy-code data-md-action="copy" aria-label="复制代码">复制</button>` +
    `</span>` +
    `</div>` +
    `<div class="md-code__body">` +
    `${lineCount > 1 ? `<pre class="md-code__gutter" aria-hidden="true">${gutter}</pre>` : ''}` +
    `<pre><code${langClass}>${highlighted}</code></pre>` +
    `</div>` +
    `</div>`
  );
}

/* ── 块级解析辅助 ───────────────────────────────────────────────────────── */

/** 行缩进宽度（tab 按 4 列对齐） */
function leadingIndent(line: string): number {
  const m = line.match(/^[ \t]*/);
  if (!m) return 0;
  let width = 0;
  for (const ch of m[0]) width += ch === '\t' ? 4 - (width % 4) : 1;
  return width;
}

interface ListMarker {
  indent: number;
  ordered: boolean;
  start: number;
  text: string;
}

/** 解析列表项首行标记（- / * / + 或 1. / 1)） */
function matchListMarker(line: string): ListMarker | null {
  const m = line.match(/^([ \t]*)([-+*]|\d{1,9}[.)])(?:[ \t]+(.*)|$)/);
  if (!m) return null;
  const token = m[2];
  const ordered = /\d/.test(token);
  return {
    indent: leadingIndent(m[1]),
    ordered,
    start: ordered ? Number.parseInt(token, 10) || 1 : 1,
    text: m[3] ?? ''
  };
}

/** 表格行切分：去掉首尾 |，支持 \| 转义（其它反斜杠原样保留给行内解析） */
function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  let escaped = false;
  for (const ch of s) {
    if (escaped) {
      cur += ch === '|' ? '|' : `\\${ch}`;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (escaped) cur += '\\';
  cells.push(cur.trim());
  return cells;
}

/** 是否表格分隔行（| --- | :---: |） */
function isTableDelimiter(line: string): boolean {
  if (!line.includes('|')) return false;
  const cells = splitTableRow(line);
  if (!cells.length) return false;
  return cells.every(cell => /^:?-+:?$/.test(cell.trim()));
}

/** 表格列对齐方式（空串 = 默认左对齐） */
function tableAlign(cell: string): string {
  const t = cell.trim();
  const left = t.startsWith(':');
  const right = t.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  if (left) return 'left';
  return '';
}

/** 对齐属性（值来自固定三选一，安全） */
function alignAttr(align: string): string {
  return align ? ` style="text-align:${align}"` : '';
}

/** 行是否是某个块级结构的起点（用于结束段落） */
function isBlockStart(lines: string[], i: number): boolean {
  const line = lines[i];
  if (/^ {0,3}(`{3,}|~{3,})/.test(line)) return true;
  if (/^(?: {4}|\t)/.test(line)) return true;
  if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line)) return true;
  if (/^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) return true;
  if (/^ {0,3}>/.test(line)) return true;
  if (matchListMarker(line)) return true;
  if (line.includes('|') && i + 1 < lines.length && isTableDelimiter(lines[i + 1])) return true;
  return false;
}

/** 解析列表（递归处理嵌套；任务列表渲染成禁用 checkbox） */
function parseList(lines: string[], start: number, state: RenderState): { html: string; next: number } {
  const first = matchListMarker(lines[start]);
  if (!first) return { html: '', next: start };
  const baseIndent = first.indent;
  const ordered = first.ordered;
  const items: Array<{ content: string; children: string[] }> = [];
  let startNum = first.start;
  let i = start;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // 空行：后面仍是本列表项（含嵌套）才继续，否则列表结束
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j += 1;
      if (j >= lines.length) break;
      const nextMarker = matchListMarker(lines[j]);
      const nextIndent = leadingIndent(lines[j]);
      if (nextMarker && nextMarker.indent >= baseIndent) {
        i = j;
        continue;
      }
      if (nextIndent > baseIndent && items.length) {
        i = j;
        continue;
      }
      break;
    }

    const marker = matchListMarker(line);
    const indent = leadingIndent(line);
    if (marker) {
      if (marker.indent < baseIndent) break;
      if (marker.indent === baseIndent) {
        if (marker.ordered !== ordered) break;
        if (!items.length) startNum = marker.start;
        items.push({ content: marker.text, children: [] });
        i += 1;
        continue;
      }
      // 缩进更深：嵌套子列表，挂到当前项下
      if (!items.length) break;
      const nested = parseList(lines, i, state);
      if (!nested.html) break;
      items[items.length - 1].children.push(nested.html);
      i = nested.next;
      continue;
    }

    // 非列表标记但缩进更深：当前项的续行
    if (indent > baseIndent && items.length) {
      const cur = items[items.length - 1];
      const text = line.trim();
      cur.content = cur.content ? `${cur.content}\n${text}` : text;
      i += 1;
      continue;
    }
    break;
  }

  if (!items.length) return { html: '', next: start };

  const itemsHtml = items
    .map(item => {
      const contentLines = item.content.split('\n');
      let task: '' | 'checked' | 'unchecked' = '';
      const taskMatch = (contentLines[0] ?? '').match(/^\[([ xX])\][ \t]+(.*)$/);
      if (taskMatch) {
        task = taskMatch[1].toLowerCase() === 'x' ? 'checked' : 'unchecked';
        contentLines[0] = taskMatch[2];
      }
      const inline = contentLines.map(line => renderInline(line, state)).join('<br>');
      if (!task) return `<li>${inline}${item.children.join('')}</li>`;
      const box = `<input type="checkbox" disabled${task === 'checked' ? ' checked' : ''}>`;
      return `<li class="md-task">${box}${inline}${item.children.join('')}</li>`;
    })
    .join('');

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
  return { html: `<${tag}${startAttr}>${itemsHtml}</${tag}>`, next: i };
}

/** 渲染块级结构（递归调用自身以支持引用嵌套） */
function renderBlocks(lines: string[], state: RenderState): string {
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 空行
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 围栏代码块（``` 或 ~~~，允许 0-3 空格缩进）
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      const marker = fence[1];
      const markerChar = marker[0];
      const info = fence[2].trim();
      const lang = (info.split(/\s+/)[0] || '')
        .replace(/[^a-zA-Z0-9_+#.-]/g, '')
        .slice(0, 32);
      const buf: string[] = [];
      i += 1;
      const closeRe = new RegExp(`^ {0,3}${markerChar === '`' ? '`' : '~'}{${marker.length},}[ \\t]*$`);
      while (i < lines.length && !closeRe.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // 跳过闭合围栏；未闭合则吃到文末
      out.push(codeBlockHtml(buf.join('\n'), lang));
      continue;
    }

    // 缩进代码块（4 空格或 tab；不接在列表里，列表由 parseList 先消费）
    if (/^(?: {4}|\t)/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length) {
        const cur = lines[i];
        if (/^(?: {4}|\t)/.test(cur)) {
          buf.push(cur.replace(/^(?: {4}|\t)/, ''));
          i += 1;
          continue;
        }
        if (!cur.trim()) {
          let j = i + 1;
          while (j < lines.length && !lines[j].trim()) j += 1;
          if (j < lines.length && /^(?: {4}|\t)/.test(lines[j])) {
            for (let k = i; k < j; k += 1) buf.push('');
            i = j;
            continue;
          }
        }
        break;
      }
      while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
      if (buf.length) {
        out.push(codeBlockHtml(buf.join('\n'), ''));
        continue;
      }
    }

    // Setext 标题（段落下行是 === / ---）
    if (
      !isBlockStart(lines, i) &&
      i + 1 < lines.length &&
      /^ {0,3}(=+|-+)[ \t]*$/.test(lines[i + 1])
    ) {
      const level = lines[i + 1].trim().startsWith('=') ? 1 : 2;
      out.push(headingHtml(level, line.trim(), state));
      i += 2;
      continue;
    }

    // ATX 标题（# 1-6；结尾 # 仅在前有空白时视作闭合）
    const atx = line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/);
    if (atx) {
      const level = atx[1].length;
      const raw = (atx[2] ?? '').trim().replace(/[ \t]+#+[ \t]*$/, '').trim();
      out.push(headingHtml(level, raw, state));
      i += 1;
      continue;
    }

    // 分割线
    if (/^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) {
      out.push('<hr>');
      i += 1;
      continue;
    }

    // 引用（收集连续 > 行后递归渲染，支持嵌套与块级内容）
    if (/^ {0,3}>/.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
        inner.push(lines[i].replace(/^ {0,3}> ?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${renderBlocks(inner, state)}</blockquote>`);
      continue;
    }

    // 表格（表头行 + 分隔行 + 数据行）
    if (line.includes('|') && i + 1 < lines.length && isTableDelimiter(lines[i + 1])) {
      const header = splitTableRow(line);
      const aligns = splitTableRow(lines[i + 1]).map(tableAlign);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const headHtml = header
        .map((cell, idx) => `<th${alignAttr(aligns[idx] ?? '')}>${renderInline(cell, state)}</th>`)
        .join('');
      const bodyHtml = rows
        .map(
          row =>
            `<tr>${header
              .map((_cell, idx) => `<td${alignAttr(aligns[idx] ?? '')}>${renderInline(row[idx] ?? '', state)}</td>`)
              .join('')}</tr>`
        )
        .join('');
      out.push(
        `<div class="md-table"><table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`
      );
      continue;
    }

    // 列表（无序 / 有序 / 嵌套 / 任务）
    if (matchListMarker(line)) {
      const list = parseList(lines, i, state);
      if (list.html) {
        out.push(list.html);
        i = list.next;
        continue;
      }
    }

    // 段落：连续普通行合并，软换行 <br>
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
      para.push(renderInline(lines[i].trim(), state));
      i += 1;
    }
    if (para.length) {
      out.push(`<p>${para.join('<br>')}</p>`);
    } else {
      // 防御：当前行命中某个块级特征但没被上面分支消费，按普通文本输出避免死循环
      out.push(`<p>${renderInline(line.trim(), state)}</p>`);
      i += 1;
    }
  }

  return out.join('\n');
}

/** 抽取引用式链接定义 `[id]: url "title"` 并从正文剔除定义行（跳过围栏代码块内） */
function extractReferences(lines: string[]): { lines: string[]; refs: Map<string, MarkdownRef> } {
  const refs = new Map<string, MarkdownRef>();
  const kept: string[] = [];
  let fenceChar = '';
  let fenceLen = 0;
  for (const line of lines) {
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      const char = fence[1][0];
      const len = fence[1].length;
      if (!fenceChar) {
        fenceChar = char;
        fenceLen = len;
      } else if (char === fenceChar && len >= fenceLen) {
        fenceChar = '';
        fenceLen = 0;
      }
      kept.push(line);
      continue;
    }
    if (!fenceChar) {
      const m = line.match(/^ {0,3}\[([^\]]+)\]:[ \t]*(\S+)(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?[ \t]*$/);
      if (m) {
        const key = normalizeRefId(m[1]);
        if (key && !refs.has(key)) {
          const url = safeUrl(escapeHtml(m[2]));
          if (url) refs.set(key, { url, title: escapeHtml(m[3] ?? m[4] ?? m[5] ?? '') });
        }
        continue;
      }
    }
    kept.push(line);
  }
  return { lines: kept, refs };
}

/**
 * 渲染 Markdown 文档：返回安全 HTML 与标题清单（目录 / 锚点用）
 *
 * @param md 原始 Markdown 文本
 * @returns HTML 与 headings；空文档返回空结果
 */
export function renderMarkdownDocument(md: string): MarkdownRenderResult {
  if (!md || !String(md).trim()) return { html: '', headings: [] };
  const rawLines = String(md).replace(/\r\n?/g, '\n').replace(/\u0000/g, '').split('\n');
  const { lines, refs } = extractReferences(rawLines);
  const state: RenderState = { headingCounts: new Map(), headings: [], refs };
  const html = renderBlocks(lines, state);
  return { html, headings: state.headings };
}

/**
 * 把 Markdown 渲染成安全 HTML 字符串（调用方用 v-html 渲染）
 *
 * @param md 原始 Markdown 文本
 * @returns HTML 字符串；空文档返回 ''
 */
export function renderMarkdown(md: string): string {
  return renderMarkdownDocument(md).html;
}

/**
 * 代码高亮辅助入口（供 code-block 等积木复用同一套安全 tokenizer）
 *
 * @param code 原始代码文本
 * @param lang 语言标识
 * @returns 安全 HTML 与行数
 */
export function highlightCodeParts(code: string, lang: string): { html: string; lineCount: number } {
  return highlightCode(String(code ?? ''), String(lang ?? ''));
}

export default renderMarkdown;
