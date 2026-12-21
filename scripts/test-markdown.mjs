/**
 * Markdown 渲染器回归测试（node --test）
 *
 * 直接加载 `src/blocks/markdown-block/markdown.ts`（Node 24 原生 TS 类型剥离），
 * 覆盖安全边界、GFM 语法、代码高亮交互标记与性能。
 *
 * 运行：npm run test:markdown（vault 目录）
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, renderMarkdownDocument } from '../src/blocks/markdown-block/markdown.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('标题：ATX / Setext / 重复锚点 / 目录元数据 / 复制锚点按钮', () => {
  const { html, headings } = renderMarkdownDocument(
    ['# 标题', '## 小节 **加粗**', '', 'Setext', '===', '', '## 小节 **加粗**'].join('\n')
  );
  assert.match(html, /<h1 id="md-标题">/);
  assert.match(html, /data-md-action="copy-anchor" data-anchor="md-小节-加粗"/);
  assert.ok(headings.some(item => item.level === 1 && item.text === '标题'));
  assert.ok(headings.some(item => item.level === 2 && item.text === '小节 加粗' && item.id === 'md-小节-加粗'));
  assert.ok(headings.some(item => item.id === 'md-小节-加粗-2'), '重复标题应生成唯一锚点');
  assert.match(html, /<h1 id="md-setext">Setext<button/);
});

test('代码块：语言高亮 / 行号 / 换行 / 折叠 / 复制按钮 / 内容转义', () => {
  const multi = Array.from({ length: 21 }, (_v, i) => `const v${i} = ${i};`).join('\n');
  const html = renderMarkdown(`\`\`\`js\n${multi}\n\`\`\``);
  assert.match(html, /class="md-code is-collapsed"/);
  assert.match(html, /data-md-action="collapse"/);
  assert.match(html, /data-md-action="lines"/);
  assert.match(html, /data-md-action="wrap"/);
  assert.match(html, /data-md-action="copy"/);
  assert.match(html, /class="md-code__gutter"/);
  assert.match(html, /md-tok-kw/);
  assert.match(html, /md-tok-number/);
  assert.match(html, /<span class="md-tok-kw">const<\/span>/);
  assert.match(html, /21<\/pre>/);

  const xss = renderMarkdown('```html\n<script>alert(1)</script>\n<div class="box">ok</div>\n```');
  assert.ok(!xss.includes('<script>'));
  assert.match(xss, /&lt;.*script.*&gt;alert\(1\)/);
  assert.match(xss, /md-tok-tag/);
  assert.match(xss, /md-tok-attr/);
  assert.match(xss, /md-tok-string/);
});

test('列表：嵌套 / 任务列表 / 有序起始值', () => {
  const html = renderMarkdown(
    ['- 一级', '  - 二级 A', '  - [x] 完成', '  - [ ] 未完成', '- 一级 B', '', '3. 三', '4. 四'].join('\n')
  );
  assert.match(html, /<ul><li>一级<ul>/);
  assert.match(html, /<li>二级 A<\/li>/);
  assert.match(html, /<li class="md-task"><input type="checkbox" disabled checked>完成<\/li>/);
  assert.match(html, /<li class="md-task"><input type="checkbox" disabled>未完成<\/li>/);
  assert.match(html, /<ol start="3"><li>三<\/li><li>四<\/li><\/ol>/);
});

test('表格：对齐 / 转义竖线 / 横向滚动容器 / 单元格行内解析', () => {
  const html = renderMarkdown(
    ['| 名称 | 居中 | 右对齐 |', '| :--- | :---: | ---: |', '| a \\| b | **粗体** | 1 |'].join('\n')
  );
  assert.match(html, /<div class="md-table"><table>/);
  assert.match(html, /<th style="text-align:left">名称<\/th>/);
  assert.match(html, /<th style="text-align:center">居中<\/th>/);
  assert.match(html, /<th style="text-align:right">右对齐<\/th>/);
  assert.match(html, /<td style="text-align:left">a \| b<\/td>/);
  assert.match(html, /<strong>粗体<\/strong>/);
});

test('引用 / 删除线 / 缩进代码块 / 引用式链接 / 自动链接', () => {
  const html = renderMarkdown(
    [
      '> 引用 **内容**',
      '> > 嵌套引用',
      '',
      '~~删除~~ 与 `code`',
      '',
      '    indented code <b>raw</b>',
      '',
      '[引用链接][docs]',
      '',
      '[docs]: https://example.com/docs "文档"',
      '',
      '<https://vuejs.org> https://example.org/a_b?x=1&y=2.'
    ].join('\n')
  );
  assert.match(html, /<blockquote><p>引用 <strong>内容<\/strong><\/p>/);
  assert.match(html, /<blockquote><p>嵌套引用<\/p><\/blockquote>/);
  assert.match(html, /<del>删除<\/del>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<pre><code>indented code &lt;b&gt;raw&lt;\/b&gt;<\/code><\/pre>/);
  assert.match(html, /<a href="https:\/\/example.com\/docs" title="文档" target="_blank" rel="noopener noreferrer">引用链接<\/a>/);
  assert.match(html, /href="https:\/\/vuejs.org"/);
  assert.match(html, /href="https:\/\/example.org\/a_b\?x=1&amp;y=2"/);
  assert.ok(!html.includes('[docs]:'), '链接定义行不应原样出现在正文');
});

test('安全边界：原始 HTML 转义 / 危险协议拒绝 / 无事件属性注入', () => {
  const payloads = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[x](javascript:alert(1))',
    '[x](vbscript:msgbox(1))',
    '[x](data:text/html,<script>alert(1)</script>)',
    '![x](data:text/html,<script>alert(1)</script>)',
    '![x](https://ok.com/a.png" onerror="alert(1))',
    '<javascript:alert(1)>',
    '`<img src=x onerror=alert(1)>`'
  ];
  for (const input of payloads) {
    const html = renderMarkdown(input);
    assert.ok(!/<script/i.test(html), `不应生成 script 标签: ${input}`);
    assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), `不应生成事件属性: ${input}`);
    assert.ok(!/href="javascript:/i.test(html), `不应生成 javascript: 链接: ${input}`);
    assert.ok(!/href="data:/i.test(html), `不应生成 data: 链接: ${input}`);
    assert.ok(!/src="data:/i.test(html), `不应生成 data: 图片: ${input}`);
  }
  const escaped = renderMarkdown('<script>alert(1)</script> <img src=x onerror=alert(1)>');
  assert.match(escaped, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(escaped, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('模板 manifest 里的 sampleValues 可完整渲染', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/blocks/markdown-block/manifest.json'), 'utf8'));
  const sample = manifest.dataContract.sampleValues;
  assert.ok(Array.isArray(sample.documents) && sample.documents.length >= 2);
  for (const doc of sample.documents) {
    const { html } = renderMarkdownDocument(doc.content);
    assert.ok(html.length > 50, `文档 ${doc.title} 应能渲染`);
    assert.ok(!/<script/i.test(html));
  }
});

test('性能：20000 字混合文档渲染耗时在阈值内', () => {
  const block = Array.from(
    { length: 40 },
    (_v, i) => `## 标题 ${i}\n\n- **粗体** 与 *斜体* 和 \`code ${i}\`\n- [链接](https://example.com/${i})\n\n${'正文内容 '.repeat(40)}`
  ).join('\n\n');
  const input = block.slice(0, 20000);
  const start = performance.now();
  const html = renderMarkdown(input);
  const cost = performance.now() - start;
  assert.ok(html.length > 1000);
  assert.ok(cost < 800, `20k 文档渲染耗时 ${cost.toFixed(1)}ms 超过 800ms`);
});
