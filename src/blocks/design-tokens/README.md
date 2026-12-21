# design-tokens · 设计令牌

颜色 / 字体 / 间距 / 圆角 / 阴影可视化展示，点击令牌可复制值。适合主题、表单样式、组件库规范类资源。

## 数据契约

| 字段 | 类型 | 列 |
| --- | --- | --- |
| `colors` | `array(object)` ≤40 | `name / value / role / note`（色值支持 `#hex`、`rgb()`、`hsl()`） |
| `typography` | `array(object)` ≤20 | `name / size / weight / lineHeight / note` |
| `spacing` | `array(object)` ≤20 | `name / value / note` |
| `radii` | `array(object)` ≤20 | `name / value` |
| `shadows` | `array(object)` ≤20 | `name / value`（CSS `box-shadow` 字符串） |

## 安全与展示

- 色块 / 阴影 / 圆角 / 字号预览前用 `CSS.supports()` 校验，并拒绝 `url()`、`expression()`、`javascript:`；
- 非法 CSS 值只显示文字，不会注入样式；
- 各组为空时自动隐藏；全空显示「此内容为空」；
- 无 `edit.vue`，走 `MetaFieldsForm` 对象列表编辑。

## 搜索

`colors`、`typography` 及列 `name` 声明可搜索，进入全文索引。
