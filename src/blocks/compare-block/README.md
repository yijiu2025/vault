# compare-block · 方案对比

2–3 列方案对比表 + 结论建议，适合实现方案选型、控件对比、优缺点分析。

## 数据契约

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `columns` | `array(object)` ≤3 | 每列 `{ title, note }`；缺省按 2 列显示 |
| `rows` | `array(object)` ≤50 | 每行 `{ label, cell1, cell2, cell3 }`；第 N 列对应 `cellN` |
| `summary` | text ≤2000 | 结论 / 建议（可空） |

- 第三列有内容时自动显示第三列；否则按 columns 声明 2 列；
- 表格外层支持横向滚动，窄屏可滑动；表头带方案补充说明；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 对象列表编辑。

## 搜索

`rows` 及 `label / cell1 / cell2 / cell3` 列声明可搜索，进入全文索引。
