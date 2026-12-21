# faq-block · 常见问题

问答手风琴：问题搜索 + 答案 Markdown 渲染（复用 `markdown-block/MarkdownView.vue`）。

## 数据契约

`items`：`array(object)`，最多 60 项：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `question` | string | 问题（≤200） |
| `answer` | markdown | 答案（≤20000，支持 Markdown 安全渲染） |

## 展示

- 第一条默认展开；点击问题行切换折叠；
- 顶部问题搜索（匹配问题与答案文本），搜索时自动全部展开；
- 每个问题带 `id="faq-item-N"` 锚点，答案区 `aria-controls` 关联；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 编辑。

## 搜索

`items` 及 `question / answer` 列声明可搜索，进入全文索引（Markdown 答案会去语法噪声）。
