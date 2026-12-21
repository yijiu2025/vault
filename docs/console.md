# 藏宝阁控制台（`web.console`）规范

> 规范依据：根仓 [docs/standards/app-console-integration.md](../../docs/standards/app-console-integration.md) §10。
> 一句话：**藏宝阁的管理页是应用自带控制台，由平台「应用管理 → 藏宝阁 → 藏宝阁管理」自动加载；
> 不往 admin 的菜单、路由、权限域或 API 命名空间里加任何东西。**

## 1. 入口与权限

- 后端 `src/app/vault/config.js` 的 `web.console` 声明：

  ```js
  console: {
    enabled: true,
    mode: 'embed',
    prefix: '/vault-console',
    dir: 'vault/console',
    requireAuth: true,
    label: '藏宝阁管理',
    sections: [{ id: 'review', label: '内容审核', path: '/review' }]
  }
  ```

- 平台 `AppDetail` 按 `console.reachable` 自动展示入口；点击后 `AppConsole.vue` 先
  `POST /api/admin/v1/apps/vault/console/session` 换签 `sid_vault`，再加载同源 iframe
  `/vault-console/`。
- 权限码属于 vault 自己的命名空间：`vault:item:review`（`VAULT_PERMISSIONS.ITEM.REVIEW`，
  已挂到 `vault_admin` policy）。控制台页先调 `/api/vault/v1/permissions` 检查；无权限显示提示。
- 不新增 admin 菜单 / admin 权限码 / admin API 接口；审核接口全部在 `/api/vault/v1/review/*`。

## 2. 目录与构建

```
vault/
├── console/                  控制台前端源码（独立 Vite root）
│   ├── index.html
│   ├── main.ts
│   ├── App.vue               内容审核工作台（业务内容，不自绘平台壳）
│   ├── ReviewValue.vue       积木字段通用只读渲染
│   └── api.ts                /api/vault/v1/review/* 客户端
├── vite.console.config.ts    独立构建配置（outDir: dist/console）
└── package.json              build = typecheck && vite build && vite build --config vite.console.config.ts
```

- 产物：`dist/console/` → `scripts/build-web.mjs` 复制到 `webapps/vault/console/`；
  平台按 `web.console.prefix`（`/vault-console`）挂载。应用包（`scripts/vault-pack.mjs`）
  整目录收集 `webapps/vault/`，因此 `web/vault/console/*` 自动随包分发。
- 开发时平台 dev server 已代理 `^/[A-Za-z0-9_-]+-console/`，`/vault-console/` 自动落到后端。
  需要单独调试控制台时可 `vite --config vite.console.config.ts`（端口 5179，`/api` 代理到后端）。

## 3. 控制台前端契约

- **只画业务内容**：平台提供顶栏、返回、应用名、二级导航、刷新、全屏、新窗口；控制台内
  不出现侧栏、品牌 logo、用户菜单、退出、主题切换。
- **主题令牌**：iframe 独立文档不继承父页 CSS 变量，`App.vue` 挂载时从同源父页
  `getComputedStyle` 复制 `--mauth-*` 令牌，并监听父页主题变化；同时保留浅色兜底。
- **高度**：审核工作台固定 `100vh`，列表与详情各自内部滚动，不上报增长高度
  （避免把 iframe 撑到 4000px 让外层后台整页滚动）；不报高度时平台按视口兜底。
- **会话/请求**：不 import 主应用 `api/http.ts`（401 会整页跳 `/vault/login`）。`console/api.ts`
  用同源 `fetch` + `credentials: 'include'` + `x-device-id`（`getStableDeviceId()`），
  401 只提示「请返回应用管理重新进入控制台」。
- **交互**：iframe sandbox 不含 `allow-modals`，禁止 `window.confirm/alert`；
  通过/重审使用页内确认条，驳回必填意见。
- **外链**：在藏宝阁打开条目用 `window.open('/vault/item/<publicId>', '_blank', 'noopener,noreferrer')`。

## 4. 审核接口（`src/api/vault/v1/review.js`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/vault/v1/review/items` | 列表（status=pending/approved/rejected/all） |
| GET | `/api/vault/v1/review/items/:publicId` | 详情（积木 + 文件预览 URL） |
| GET | `/api/vault/v1/review/items/:publicId/export` | 导出 Markdown / JSON |
| GET | `/api/vault/v1/review/items/:publicId/files/:role` | 文件预览（nosniff / HTML inline CSP） |
| POST | `/api/vault/v1/review/items/:publicId/approve` | 通过并公开（visibility=public） |
| POST | `/api/vault/v1/review/items/:publicId/reject` | 驳回（必填 note，保持 admin_only） |
| POST | `/api/vault/v1/review/items/:publicId/reopen` | 重新待审（visibility=admin_only） |

所有路由 `requirePermission: vault:item:review`，写操作写审计（`VAULT_REVIEW_*`，`appId=vault`）。

## 5. 禁止事项

- ❌ 给 `scaffold/` 加藏宝阁页面 / 路由、给 `sys_menu` 加审核菜单、给 `ADMIN_PERMISSIONS` 加码。
- ❌ 在 `src/api/admin/v1/` 下写藏宝阁审核接口。
- ❌ 控制台里自绘平台外壳或使用 `window.confirm/alert`。
- ❌ 通过 `console:height` 上报长页面内容高度。
