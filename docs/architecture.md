# 藏宝阁（vault）架构

> 需求见 `requirements.md`。本文是实现契约 —— 字段名、接口、判据以此为准。
>
> 形态：**可导入的独立应用包**。源码在仓库常规位置开发，`scripts/vault-pack.mjs`
> 收成 zip + 签名，走「应用管理 → 导入应用」落地。

## 0. 两个先决结论（读代码得出，不是选择）

### 0.1 `system.json` 写 `app_id: 'vault'`，前端换签拿**专属 `sid_vault`**

`08-api.js:97` 只在 `system.json` 声明 `app_id` 时登记 `registerApiBinding(prefix, appId)`；
登记之后 `resolveRequestApp()` 才认得出「这个请求属于谁」。它同时决定两件事：

1. **读哪个 sid cookie**（`auth/plugin.js:76-90` → `getSession({ appId })`）。
   `cookieScopedByApp: true`（`src/config/auth_config.js:41`）时登录只写 `sid_<appId>`，
   候选名是 `['sid_<appId>', 'sid']`。
2. **会话归属校验**（`guard.js:474` 的 `isSessionAppMismatch`，两边不等即 401）。

**核心结论：每个应用用自己的 cookie，不与后台共用。** 所以 vault 写 `app_id: 'vault'`，
浏览器里拿到的应当是 `sid_vault`，而不是 `sid_admin`。

```
不写 app_id     → requestAppId=null → 只读裸 `sid` → 登录写的是 `sid_admin` → 401
app_id='vault'  → requestAppId='vault'
                    ├─ 有 sid_vault（换签拿到的） → credentialAppId='vault' → 通过
                    └─ 只有 sid_admin             → credentialAppId='admin' → 401 SESSION_APP_MISMATCH
app_id='admin'  → requestAppId='admin' → 与 sid_admin 相等 → 通过
                  但 vault 与后台共用会话，一个 cookie 通行所有应用 ✗
```

**早先这里写的是「不写 app_id」**，理由是「共享系统不参与归属校验」——
该结论在 `cookieScopedByApp` 打开之后失效了：不登记绑定就只能读裸 `sid`，
而新登录不再写裸 `sid`。当时能用只是因为浏览器里还留着一份迁移期的旧 `sid`，
换新用户 / 清 cookie 后立刻 401。

#### `sid_vault` 从哪来 —— oauth21 独立登录

**已移除后台换签端点** `POST /api/admin/v1/apps/:appId/web/session`（`adminAppWebSession`）。
应用前端不再从 `sid_admin` 换签，各应用会话严格独立：

```
打开 /vault/（无 sid_vault）
  → 请求 /api/vault/... 返回 401
  → 前端跳本应用 /vault/login
  → iframe 打开 oauth21 /auth/mini-login?appName=vault
  → 登录/授权确认（oauth_client.skip_consent = false）→ session_token
  → POST /api/auth/v1/bind-session → Set-Cookie: sid_vault
```

不再有“收到 401 自动调后台换签”的路径：那会在每次 vault 会话过期时新建会话、
踢掉旧浏览器会话并重复写 `APP_CONSOLE_SESSION_GRANTED` 审计，同时绕过 oauth21
的授权确认流程。`POST /api/admin/v1/apps/:appId/console/session` 仍保留，只用于
后台显式点击「进入控制台」时给同源 iframe 签发目标应用会话。

**收益**：后台会话与 vault 会话物理隔离 —— vault 拿到 `sid_vault` 也读不到 `/api/admin/*`
（那里只看 `sid_admin`），后台登出/改密也不连带踢掉 vault；登录/授权链路只有一条。

`owner_app_id: 'vault'` 仍然要写：它只服务应用管理的「N 接口」统计
（`guard-config.js:622` 的分组键，`owner_app_id` 优先），与上面的会话判定互不影响。

#### API Token：应用作用域（`app_id`）+ 具体权限（`permissions`）

个人访问令牌带两个权限维度，认证时由 `api-token-auth.js` 装配：

- **`app_id`（应用作用域）**：只在已注册应用里取值（缺省 `admin`）。认证时按它加载权限命名空间；
  auth 插件在 Bearer 认证之前就解析 `request.state.requestAppId`，guard 校验
  `requestAppId === user.appId`（不匹配返回 403 `TOKEN_APP_SCOPE_MISMATCH`）。
  共享系统（`/api/user/*`、`/api/auth/*` 等，`requestAppId=null`）不做作用域比对，
  但会话管理 / 注销 / 第三方绑定 / 令牌管理这类账号敏感接口只允许交互式登录会话调用。
- **`permissions`（具体权限白名单）**：`null` = 继承账号在该应用下的权限；数组 = 与账号当前权限实时取交集
  （账号权限被撤 → 令牌同步缩权；不能授予账号没有或被 deny 的权限），并按生效权限过滤角色码，
  防止 `superadmin` / `*_admin` 角色码绕过收窄。
- `scopedCredential: true`：GLOBAL 角色的通配 `*` 收窄为 `${appId}:*`，不会变成跨应用万能钥匙。
- JWT 的 `appId` 来自 `aud`，同样参与归属校验。

所以 AI 用个人 Token 时需选择应用作用域 `vault`（并按需勾选 `vault:item:read` / `vault:item:write` 等权限）；
写仍受 `canWrite` / `creator_id` 约束。

### 0.2 不做 `vault_tokens` 表

`registerApiTokenAuthenticator` 是**单槽注册**（`bearer-auth.js:35`），
且已被 `app/user/init.js:29` 占用。vault 再注册一次会把个人 Token 通道整体顶掉。
**第二条 Bearer 通道在框架层就不存在**，所以「只读库令牌」改由
`visibility: 'public'` 表达 —— 语义是**跨用户可读（仍需登录）**，不是匿名可读（见 §5）。

## 1. 权限判据：可见性分层 + 权限码（两层）

`loadUserPermissions(userId, appId, { scopedCredential, permissionFilter })` 按
`iam_role.app_id IN (appId,'GLOBAL')` 过滤（`permission-loader.js`）。个人 Token 传入令牌作用域对应的
权限命名空间与 `permissionFilter`（见上节），`scopedCredential: true` 把 GLOBAL 的 `*` 收窄为 `${appId}:*`
—— 这是**数据面不挂读码**的理由，不是"不建权限码"的理由。

### 两层判据（§11 服务商运营库）

| 面 | 判据 | 原因 |
|---|---|---|
| 数据面读（条目/文件/搜索/索引） | **可见性 + 会员角色**：`canRead(visibility, roles)`（public/vip_only/admin_only 三档） | 读不能挂码，否则 AI / Token 通道整体 403 |
| 数据面写（条目 / 文件，含上传） | **权限码 + 创作者复核**：`canWrite` → `vault:item:write` 且 `creator_id === viewerId`（管理员放行） | 路由不挂码保 Token 通道，判据在 service 层复核 |
| 数据面删（条目 / 文件） | **权限码 + 创作者复核**：`canDelete` → `vault:item:delete` 且 `creator_id === viewerId`（管理员放行；无 `creator_id` 的资产仅管理员可删） | 写删分码；判据在 service 层 `loadDeletable` |
| 管理面（模板/积木/集合写、配置） | **权限码**：`vault:template:write` / `vault:collection:write` / `vault:admin:config` | 令牌按所属账号在该应用下的权限 + 令牌 `permissions` 白名单判定：账号有且令牌声明了对应权限码才可通过，否则 403 |

权限码按 notice 范式建在 `permission/index.js`（`createPermissionRegistry('vault', ...)`），
loader 自动加载、import 期自动注册，`GET /admin/iam/v1/actions/dictionary` 可取全量字典。
`permission/roles.js` 三档会员：`vault_member` / `vault_vip` 默认**只读**（`vault:item:read` +
`vault:template:read`）；`vault_admin` 持有全部权限码。写码（`vault:item:write` /
`vault:item:delete`）由管理员对「创作者」单独授权，不随档位发放。

不声明 `access` 闸门：分类树全局唯一一棵、所有登录用户共享只读，条目的读按可见性分层。

## 2. 数据模型（内容层 + 模板/积木层）

模型目录 `src/models/vault/`，模型名全局唯一：
`VaultItem` / `VaultFile` / `VaultCollection` / `VaultBlock` / `VaultBlockValue` /
`VaultTemplate` / `VaultTemplateBlock` / `VaultUserProfile` / `VaultCatalogSnapshot` / `VaultAccessDaily`。
全部 `underscored: true`、`timestamps: true`。

### 2.1 `vault_items`

| 列 | 类型 | 说明 |
| --- | --- | --- |
| id | BIGINT UNSIGNED PK | 自增 |
| public_id | STRING(16) unique | 对外标识，**12 位 base64url**（`randomBytes(9).toString('base64url')`，撞了重试）。不暴露数量；不要写成 ULID —— 长度对不上，文档示例照抄会 404 |
| template_id | BIGINT UNSIGNED | 绑定的模板（**类别唯一来源**） |
| creator_id | BIGINT UNSIGNED null | 创作者 user.id（写入判据按它复核；null = 平台直建） |
| owner_id | BIGINT UNSIGNED | 资产归属：平台超管 id（全库统一） |
| title | STRING(200) | |
| summary | TEXT | 一句话介绍，**AI 主要靠它判断要不要用** |
| collection_id | BIGINT UNSIGNED null | 所属集合 |
| tags | JSON | `string[]` |
| visibility | ENUM | `public` / `vip_only` / `admin_only`，默认 public |
| file_count / total_bytes / access_count | INTEGER / BIGINT | 冗余计数 |
| search_text | TEXT | `title+summary+tags` + 积木文本字段白名单扁平化，供 LIKE |
| deleted_at | DATETIME null | 软删时间（原 `status` 已删除，归档语义并入这里） |

**已删除列**：`kind` / `meta` / `slot_contents` / `status` —— 类别走 `template_id`，
积木数据在 `vault_block_values`，归档走 `deleted_at`。

### 2.2 `vault_files`

| 列 | 类型 | 说明 |
| --- | --- | --- |
| id | BIGINT UNSIGNED PK | |
| item_id | BIGINT UNSIGNED | |
| role | STRING(32) | **由积木 `file_slots.role` 声明**（无固定闭集，见 §3） |
| name | STRING(255) | 原文件名 |
| mime | STRING(128) | **服务端嗅探结果**，不信客户端 Content-Type |
| size | BIGINT | |
| sha256 | STRING(64) | 内容寻址 |
| storage_path | STRING(512) | 相对仓库根 |
| width / height | INTEGER null | 图片/视频才有 |

**索引 `(item_id, role, id)` 非唯一** —— **一个 role 可以有多张文件**，按 `id` 升序即展示顺序，
第一张是主图；取第 N 张用 `?i=N-1`（0 基）。

### 2.3 `vault_collections`

| 列 | 类型 | 说明 |
| --- | --- | --- |
| id | BIGINT UNSIGNED PK | |
| parent_id | BIGINT UNSIGNED null | 树 |
| name | STRING(100) | 同级唯一（service 层校验） |
| description | STRING(500) | |
| cover | MEDIUMTEXT | 封面（http(s) URL 或自包含 HTML 片段） |
| doc_md | MEDIUMTEXT | 集合 Markdown 文档 |
| depth | TINYINT | 由 service 从父节点推导，不接受前端直传；安全上限 32 层防成环 |
| sort_order | INTEGER | |
| item_count | INTEGER | 冗余：本集合直接包含的条目数 |

### 2.4 模板与积木层

- `vault_templates`：一行 = 一个类别。`code` / `category` / `name` / `description` / `tags` /
  `version` / `visibility`（三档，仅作新建条目默认值）/ `ai_prompt` / `enabled` / `sort_order`。
  **无 `source` / `seed_hash` 列**（模板纯 DB 驱动，无内置模板、无种子同步）。
- `vault_template_blocks`：模板 ↔ 积木绑定（`template_id` / `block_id` / `sort_order` / `enabled` / `config`）。
- `vault_blocks`：积木数据契约。`code` / `name` / `description` / `group_id` /
  `field_schema`（字段契约）/ `file_slots`（文件槽位与 role 声明）/ `spec_prompt` /
  `sample_values` / `version` / `protocol` / `enabled` / `sort_order` / `source` / `seed_hash`。
  **UI 字段不落库**（`ui/renderer/editor/display/code_html/display_html` 全不存）。
- `vault_block_values`：`item_id` / `template_block_id` / `other`（按 `field_schema` 校验）/ `files`（只存引用）。

## 3. 两套「枚举」：都不再是代码里的固定闭集

### 3.1 类别（模板）

**没有 `kind` 闭集**：类别 = 模板。`GET /api/vault/v1/templates` 列出当前可用模板，
每项 `code` 是唯一技术代码、`category` 是类别文字说明；模板绑定的积木决定要填哪些字段与槽位。
新增品类 = 通过 `POST /templates` 建一条模板（或导入 JSON），不需要发版。

### 3.2 role（由积木声明）

role 的定义权在积木的 `file_slots`（`role` + `label` + `mimes` 白名单）。
`GET /api/vault/v1/taxonomy` 从启用积木聚合出 `roles[]`（`key` / `label` / `group` / `allowedMime`），
与上传校验（`file.service → resolveRoleRule`）同源，杜绝枚举漂移。
`src/app/vault/utils/mime.js` 与 `taxonomy.service.js` 都不再持有固定 role 表。

> 注：`design-assets.md` 中关于 `kind` 分轴的分析属历史设计稿，当前实现以本文为准。

## 4. 存储

```
storage/vault/u/<ownerId>/<publicId>/<role>-<sha256 前 8 位>.<ext>
```

- 单文件 ≤ 100MB；MIME 白名单取该 role 槽位的 `mimes`
- **服务端嗅探魔数**，不信客户端 `Content-Type`
- 删除条目时整目录清理（先删行后删盘，删盘失败只记 warn）

> **不做 `public/` 静态副本。** 曾经设计过「public 条目额外在 `public/vault/` 落一份
> 只读副本供匿名读取」，实测**发不出来**：`web-apps.js` 的 `/:prefix/*` 把 `/vault/*`
> 整段占给 SPA 了，根静态 `/*` 优先级更低，副本文件永远 404。而且副本是第二份真相
> —— 删条目要清两处、改文件要同步两处。**public 只是可见性标记，文件一律走 API 流。**

## 5. 接口（`/api/vault/v1`，**全部** `requireLogin: true`）

> **刻意不做匿名读取。** `system.json` 的 `requireLogin: true` 会先于路由级闸门执行
> （`guard.js` 三级校验：系统 → 模块 → API），所以「系统级放行 + 路由级拦」做不到 ——
> 想开匿名只能把系统级改成 `false`，再给所有端点逐个补 `requireLogin: true`，
> 漏一个就是裸奔。外部 AI 持个人 Token 即可读，public 的语义是**跨用户可读**，不是**无需认证**。

### 读平面

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/templates` | 模板列表（分页 / `?rev=` 增量 / `?includeDisabled=1`） |
| GET | `/templates/:code` | 模板详情（含绑定积木契约） |
| GET | `/blocks` | 积木列表（数据契约） |
| GET | `/taxonomy` | role 契约（积木 `file_slots` 聚合）+ vars 契约 + 写入流程 + limits |
| GET | `/catalog` | 库概览：统计 + 模板计数 + 集合树（读预聚合快照） |
| GET | `/manifest` | 整库索引（每条 `publicId/templateId/title/summary/tags/roles`），AI 一次拉全量 |
| GET | `/search` | `q` `templateId` `collection` `tags` `visibility` `sort` `mine` `page` `pageSize` |
| GET | `/items/:publicId` | 详情（含 files 列表与 blocks 列表） |
| GET | `/items/:publicId/files/:role` | 流式下发（`?i=` 取第 N 张；需登录） |
| GET | `/ingest-guide` | 入库规范原文（`app/vault/docs/ingest-guide.js` 生成） |
| GET | `/me` | 当前账号（`uid/username/email/avatar/displayName/appId`） |
| GET | `/permissions` | 角色与权限码快照 + `entitlement` |
| GET | `/avatar` | 当前头像（vault 覆盖值优先） |

### 写平面

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/items` | **一次提交**：`templateCode` + `title` + `blocks:[{blockCode, other, files}]`（单事务） |
| PATCH | `/items/:publicId` | 改元数据 + 积木位局部更新 |
| POST | `/items/:publicId/files` | multipart，`role` 必填；**同 role 追加**（`?role=` 优先） |
| DELETE | `/items/:publicId/files/:role` | 删单个文件（`?i=` 指定第 N 张） |
| POST | `/items/:publicId/publish` | `visibility: public`（**只改列，不落副本**） |
| DELETE | `/items/:publicId` | 软删 + 清盘 |
| GET/POST/PATCH/DELETE | `/collections[/:id]` | 建树、改名、挪动、删（有子或有序条目时拒删） |
| GET/POST/PATCH/DELETE | `/templates[/:code]`、`/blocks[/:code]` | 管理面，需 `vault:template:write` / `vault_admin` |
| POST | `/access` | 轻量访问上报（只写内存缓冲，不影响业务） |
| GET/POST | `/devices`、`/devices/kick`、`/devices/kick-others` | 登录设备管理 |
| PUT | `/profile` | 应用内档案（昵称等） |

### 写入为什么是一次提交

`POST /items` 把 `vault_items` + 若干 `vault_block_values` 放在**同一个 DB 事务**里：
任一积木的 `other` 校验失败 → 整单回滚。文件走独立接口上传后再把引用放进 `blocks[].files`。
（旧版「先建元数据拿 publicId，再逐个传文件」的两阶段写入已废弃。）

## 6. 前端

独立 Vite 项目 `vault/`，端口 **5178** `strictPort`。

- 主题：`skinsuite`，参照 `oauth21/src/theme/` 结构
- 日志：`wb-logkit`
- 设备识别：`stable-deviceid`
- 登录：**直接用现有 `sid_admin` 会话**（§0.1）。401 时跳 `/auth/?redirect=<当前地址>`，
  不做 iframe 换签
- 开发：`/api` 代理到后端；生产：`web/vault/` 挂到 `/vault/`

## 7. 打包

`scripts/vault-pack.mjs`：

1. 按 `zip.js` 的同一套白名单收集文件（`app/` `models/` `migrations/` 只收 `.js/.json`，
   `web/` 放宽），**跳过 `.md` / `__tests__` 并打印跳过清单**
2. 生成 `manifest.json`（`builtin: false`、`version` 取自 `bundle.config.mjs`）
3. `createZip()` 出包 → 调 `app-bundle-sign.mjs` 签名
4. 输出到 `dist-bundles/vault-<version>.zip` + `sig.json`

容量硬限（`zip.js:21`）：**500 文件 / 解压后 50MB / 单文件 10MB**。
前端产物必须 minify 且手动分块，任何单个 asset 不得超 10MB。

## 8. 落地顺序

1. 模型 + 迁移
2. `utils/field-schema.js` `utils/mime.js` 校验
3. service + dao
4. 路由
5. 前端
6. 打包签名
7. 入库规范 `docs/ingest-guide.js`
