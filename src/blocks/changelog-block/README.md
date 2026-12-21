# changelog-block · 更新日志

版本更新记录时间线：版本号、日期、变更类型徽标与多条变更说明。

## 数据契约

`entries`：`array(object)`，最多 60 项：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `version` | string | 版本号（≤40） |
| `date` | string | 日期文本（≤40，如 `2026-12-21`） |
| `type` | string | 类型：`feat / fix / perf / refactor / docs / breaking` |
| `changes` | text | 变更说明，每行一条（≤4000；展示时自动去掉行首 `-` / `1.`） |
| `note` | string | 备注（≤300） |

## 展示

- 左侧时间线圆点 + 连接线，按 `entries` 顺序展示（建议从新到旧）；
- 类型徽标：新增（绿）/ 修复（蓝）/ 性能（主色）/ 重构 / 文档（neutral）/ 破坏性变更（红）；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 编辑。
