# 藏宝阁（Vault）

> AI 读得懂的个人资源库 —— 独立前端（Vue 3 + Vite + skinsuite 主题内核）

藏宝阁是一个「AI 读得懂」的资源库：条目不只给人看，还带结构化的「积木」数据契约（字段、文件槽位、AI 提示词），让 AI 能直接理解每个资源的用途、场景与组成。

## 特性

- **积木化内容**：条目内容由积木（block）编排，每块积木自带数据契约（fieldSchema / fileSlots / specPrompt），前端组件包自动发现注册；
- **主题版式**：基于 [skinsuite](https://github.com/yijiu2025/theme) 主题内核，standard（桌面）/ mobile（移动）双版式，令牌化配色浅深自适应；
- **封面系统**：预设动效 / 上传图片（裁剪定位）/ 图片 URL / 自包含 HTML 代码四种封面，sandbox iframe 渲染；
- **人机挑战页**：独立入口 `challenge.html`（与主应用隔离构建，避免会话握手互卡）。

## 仓库结构

```
├── src/                    应用源码（pages / theme / blocks / stores / api）
│   └── blocks/<code>/      积木组件包（manifest.json + index.vue [+ edit.vue]）
├── console/                应用控制台（web.console，管理后台「应用管理」自动加载）
├── packages/               仓内依赖包
│   ├── theme-core/         skinsuite 主题内核（git submodule → yijiu2025/theme）
│   ├── log/                wb-logkit 统一日志库
│   ├── shared-device/      stable-deviceid 设备身份库
│   └── challenge-client/   人机挑战页共享逻辑
├── scripts/
│   ├── vault-block.mjs     积木脚手架与种子同步 CLI
│   └── lib/vault-block/    CLI 核心逻辑
├── seed/
│   └── blocks.seed.json    内置积木契约快照（由 CLI 生成，勿手改）
├── docs/                   架构 / 契约 / 设计文档
└── 新积木开发指南.md        积木开发全链路指南
```

## 快速开始

```bash
# 1. 拉取 submodule（theme-core）
git submodule update --init --recursive

# 2. 安装依赖
npm install

# 3. 开发（端口 5178，代理后端 http://127.0.0.1:3000）
npm run dev

# 4. 构建（prebuild 自动同步积木种子 → typecheck → vite build）
npm run build
```

后端地址经 `.env.development` / `VITE_API_TARGET` 配置；构建产物在 `dist/`（相对路径资源，可挂任意前缀，生产挂 `/vault/`）。

## 积木开发

```bash
npm run blocks:new <code>              # 脚手架新建积木组件包
npm run blocks:sync                    # manifest → seed/blocks.seed.json
npm run blocks:sync -- --check         # CI 校验种子一致性
```

积木 = 前端组件包（manifest + index.vue + 可选 edit.vue）+ 数据契约。完整链路（种子同步 → 自动安装 → 模板编排 → 条目填写 → 详情渲染）见 [新积木开发指南.md](./新积木开发指南.md)。

## 文档

- [架构说明](./docs/architecture.md)
- [API 契约](./docs/api-contract.md)
- [应用介绍](./docs/app-intro.md)
- [需求说明](./docs/requirements.md)
- [应用控制台（web.console）规范](./docs/console.md)

## 相关仓库

- [theme](https://github.com/yijiu2025/theme) —— skinsuite 主题内核（submodule）
- [log](https://github.com/yijiu2025/log) —— wb-logkit 日志库（仓内副本，npm 同名包）
- [CoreFlow](https://github.com/yijiu2025/CoreFlow) —— 配套后端与部署（vault 前端构建产物部署在后端 `webapps/vault/`）

## License

[GPL-3.0](./LICENSE)
