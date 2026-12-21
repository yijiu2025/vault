# 积木 `skill-catalog`

AI 编程 Skill 清单：按榜单顺序展示编号、Skill 名称、方向、简介、亮点标签、热度、来源仓库与安装命令，支持搜索与一键复制安装命令。

## 数据契约

- `title` / `subtitle` / `note`：标题、副标题、补充说明
- `items[]`：`no`（序号）、`name`（Skill 名称 / slug）、`category`（方向）、`description`（简介）、`highlights[]`（亮点数组）、`heat`（热度）、`source`（owner/repo）、`sourceUrl`（http/https）、`install`（安装命令）、`note`（备注）

## 适用场景

- 游戏开发 Skill、AI 工具 Skill 榜单合集
- 需要同时展示「名称 / 简介 / 亮点 / 来源 / 安装命令」的技能清单

## 展示

- 顶部：标题 + 副标题 + 搜索框
- 卡片：编号 + 名称 + 方向 + 热度；简介；亮点胶囊；来源仓库（可打开链接）；安装命令（一键复制）
- 无内容时显示「此内容为空」；搜索无结果显示「没有匹配的 Skill」
- 只读 `ctx`，不请求接口；外链仅允许 http/https
