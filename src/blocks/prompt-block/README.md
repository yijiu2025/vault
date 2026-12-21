# prompt-block · 提示词积木

展示作者填写的 AI 提示词，支持查看 / 复制 / 折叠；`PromptBox.vue` 同时被新建页的模板级 AI 提示词面板复用。

## 文件

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 契约：`items` 数组字段（标题 / 内容 / 说明）+ 样例 |
| `index.vue` | 展示组件：读取 `ctx.blockConfig('prompt-block')`，无有效条目显示「此内容为空」占位 |
| `PromptBox.vue` | 提示词盒子（查看 / 复制 / 编辑三态 + 折叠，样式只走 `--mauth-*` 令牌） |
| `README.md` | 本文件 |

## 数据契约

`items`：`array(object)`，`maxItems: 20`，`searchable: false`；每项 `{ title, prompt, hint }`，`prompt` 为空则过滤。
兼容 v1 老数据：`title / prompt / hint` 平铺在 `other` 顶层时归一为一项。
没有任何有效 prompt 时展示虚线空态「此内容为空」+ 补充提示词说明（不再整块消失）。

## 接入

1. 前端构建会自动同步种子；重启后端后 `seed-sync` 把积木写入 `vault_blocks`；
2. 在「模板管理 → 模板 → 编辑 → 积木编排」加入 `prompt-block`，保存后即可在条目中填写 / 展示。
