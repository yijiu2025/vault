# code-block · 代码片段

多文件代码片段展示积木：文件标签切换、语言高亮、行号、复制与说明。与 `media-block` 组成「预览 + 源码」。

## 数据契约

`files`：`array(object)`，最多 12 项：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 文件名（≤80） |
| `language` | string | 语言标识（如 js / ts / html / css / json / bash / python / sql / vue） |
| `code` | text | 源码（≤8000 字） |
| `note` | string | 说明（≤200，进全文索引） |

## 展示

- 多文件标签切换；
- 语言标签 + 文件名 + 复制按钮；
- 复用 `markdown-block/markdown.ts` 的 `highlightCodeParts()` 做安全 tokenizer 高亮；支持行号、横向滚动；
- 空内容显示「此内容为空」；
- 无 `edit.vue`，编辑走公用 `MetaFieldsForm` 对象列表。

## 注意

`language` 未知时只做安全转义不着色；代码内容始终 `escapeHtml`，不会输出原始 HTML。
