# props-table · 属性规格表

组件 / 接口的结构化规格表：属性、事件、插槽、CSS 变量、方法。按 `group` 分组、支持搜索和点击复制名称。

## 数据契约

`rows`：`array(object)`，最多 100 项：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `group` | string | 分组：`props` / `events` / `slots` / `cssVar` / `method` 等 |
| `name` | string | 属性 / 事件 / 插槽名（≤80，可点击复制） |
| `type` | string | 类型（≤80） |
| `default` | string | 默认值（≤120） |
| `required` | string | 「是 / 否」文本（避免对象列表里布尔编辑歧义） |
| `description` | text | 说明（≤800） |

## 展示

- 分组标签过滤（带计数）+ 关键字搜索；
- 表格列：名称 / 类型 / 默认值 / 必填 / 说明；移动端横向滚动；
- 名称可点击复制，`is-copied` 反馈；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 对象列表编辑。

## 搜索

`rows` 与列 `name / description` 声明可搜索，后端 `flattenSearchText` 会展开对象数组列进入全文索引。
