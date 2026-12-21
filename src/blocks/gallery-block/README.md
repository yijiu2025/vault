# gallery-block · 图集展示积木

展示条目内的截图 / 图片集：响应式网格排布，点击图片进入 `ImageLightbox` 放大预览。
与 `media-block` 分离，专门承接「需要同时展示截图与 HTML / 视频演示」的场景。

## 文件

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 契约：单文件槽 `images`（`role=gallery-image`）+ 样例数据 |
| `index.vue` | 展示组件：响应式图集网格 + 灯箱 + 删除（权限同文件积木） |
| `edit.vue` | 编辑组件：选择 / 拖放图片，暂存后随保存统一上传 |

## 数据契约

- 只收本积木专属 role：`gallery-image`（`image/*`，多选，按 `index` 排序）；
- 与 `media-block` 的 `media-image` 互不相通 —— 专属 role 防止误传撞车；
- 需要同时展示截图与 HTML / 视频时：HTML / 视频放 `media-block`（严格三选一），截图放本积木；
- 无结构化字段；图片全部来自 `ctx.item.value.files` 中 `role=gallery-image` 的行。

## 展示规则

- 网格：`repeat(auto-fill, minmax(180px, 1fr))`，缩略图 16:10 裁切、顶部对齐，悬停轻抬升；
- 点击卡片打开公共 `ImageLightbox`（Esc / 箭头循环切换 / 底部胶囊下载与关闭）；
- 空态：虚线框 + 图标 + 「暂无图片，待上传」（访客 / 预览视角显示「暂无图片」）；
- 删除：右上角反色胶囊，判据同文件积木（`owned` + `vault:item:delete` + 非预览模式），删除确认在 `ctx.removeFile` 内。
