# markdown-block · Markdown 文档

安全渲染 Markdown 文档的内置积木，支持**多文档切换、.md 上传 / 拖拽导入、全屏编辑、分栏预览、目录、代码高亮**。集合说明（`docMd`）也复用本目录的 `MarkdownView` / `MarkdownEditor`。

## 数据契约

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `documents` | `array(object)` | 多篇文档 `[{ title, content }]`；必填，最多 20 篇；每篇 `title` ≤120 字、`content` ≤20000 字；`searchable: true` 进全文索引（去 Markdown 语法噪声） |
| `toc` | `boolean` | 是否显示目录（自动提取 h2–h4 标题，少于 2 个标题不显示） |

- 列声明 `fields` 带 `type / maxLength / searchable`，后端 `field-schema.js` 会按列校验类型与长度；
- 兼容读取旧单文档数据：`other.content` 自动归一为 `[{ title: '文档 1', content }]`；
- `fileSlots` 声明 `docs / role=markdown-doc`（`text/*` 与 JSON 文本、`.md/.markdown`、多文件）：编辑时上传 / 拖拽的 `.md` **正文**写入 `documents` 供在线渲染与编辑，**原文件**同步暂存到该槽位，保存条目时落库 `vault_files`，因此会在**文件积木**中列出并提供下载；编辑器另提供「下载 .md」按当前正文导出最新内容。

## 文件

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 契约：`documents / toc` 字段、样例文档、`specPrompt` |
| `index.vue` | 展示：多文档标签切换 + 空文档过滤 + `MarkdownView` 渲染 |
| `edit.vue` | 编辑：多文档标签 / 新建 / 二次确认删除 / 改名 / 上传与拖拽 `.md` / 目录开关 |
| `documents.ts` | 多文档类型与归一工具（纯函数） |
| `MarkdownView.vue` | 安全渲染、目录、锚点复制、代码交互（行号 / 换行 / 折叠 / 复制）、图片 Lightbox、表格横向滚动 |
| `MarkdownEditor.vue` | 通用编辑器：工具栏、快捷键、编辑 / 分栏 / 预览、全屏、拖拽调高、字数 / 行数 / 阅读时长、超限截断提示 |
| `markdown.ts` | 零依赖安全渲染器 + 轻量语法高亮 + 引用式链接 + 缩进代码块 |
| `../../scripts/test-markdown.mjs` | 渲染器回归测试（`npm run test:markdown`） |

## 渲染与高亮

- 标题 h1–h6（ATX / Setext），锚点 id 唯一，悬停出现 `#` 复制锚点链接；
- 段落软换行 `<br>`、粗体 / 斜体 / 粗斜体 / 删除线 / 行内代码 / 反斜杠转义；
- 围栏代码块与 4 空格缩进代码块；已知语言轻量高亮（js/ts、json、html/xml/vue、css、bash、python、sql、yaml、c/c++/java/go/rust/php 等），未知语言只转义；
- 代码块支持行号 / 自动换行 / 长代码折叠 / 复制（`navigator.clipboard` + `execCommand` 降级）；
- 引用（可嵌套块级内容）、表格（对齐 / 转义竖线 / 横向滚动）、有序 / 无序 / 嵌套 / 任务列表；
- 行内链接与图片（可带 title）、引用式链接 `[text][id]`、尖括号与裸 `http(s)` 自动链接；
- 点击正文图片打开全站 `@/components/ImageLightbox.vue`（左右切换、下载、Esc 关闭）。

## 安全边界

- 所有文本先 `escapeHtml`；原始 HTML 只作为文本显示；高亮 token 文本同样 escape；
- URL 仅放行 `http(s):` / `mailto:` / 无协议相对路径 / `#锚点`，拒绝 `javascript:`、`data:`、控制字符、反斜杠；
- 代码内容不参与行内解析；标题锚点只保留中英文、数字、空白与连字符；外链 `noopener noreferrer`，图片 `noopener` 无关但 `referrerpolicy="no-referrer"` + `loading="lazy"`。

## 全屏编辑

`MarkdownEditor` 进入全屏时以固定浮层铺满视口（`z-index: 3400`，图片 Lightbox 为 4000 在其上），
自动锁 body 滚动，桌面端默认切到「分栏」；`Esc` 捕获阶段拦截并退出全屏，不会关闭外层编辑弹窗。

## 集合说明复用

- `CollectionPreviewDialog.vue`：`<MarkdownView :source="row.docMd" show-toc />`；
- `CollectionFormDialog.vue` / `CollectionCreateDialog.vue` / `LibraryEditCollectionDialog.vue`：
  `<MarkdownEditor v-model="docMd" :max-length="400000" ... />`。

## 测试

```bash
cd vault
npm run test:markdown     # markdown.ts 安全 / 语法 / 性能回归（node --test）
npm run typecheck
```
