# media-block · 媒体展示积木

展示图片 / 动图 / 视频 / HTML 片段的展示积木。**严格三选一**：编辑时先选模式（图片 / 视频 / HTML）再上传，一个积木实例只能放一种媒体类型；需要同时展示截图与 HTML / 视频演示时，截图请改用独立的 `gallery-block`（`role=gallery-image`）。上传前先暂存，点保存才落库。

## 文件

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 契约：三个文件槽（images / videos / html）+ 样例数据 |
| `index.vue` | 展示组件：图片（封面流 / 网格）、视频播放器、沙箱 iframe |
| `edit.vue` | 编辑组件：按类型分槽选择 / 拖放文件 |
| `preview.ts` / `preview.vue` | dev 预览桩（根目录 `preview-media-block.html` 入口） |

## 数据契约

- **三选一（强制）**：同一积木实例只能存在 `media-image` / `media-video` / `media-html` 其中一种 role；前端编辑器在某个模式已有文件时锁定其它模式（先移除当前文件才能切换），展示端也只渲染一种媒体类型（兼容历史混合数据时按服务端顺序取第一个媒体类型），服务端 `file.service.upload` 在已有其它媒体 role 时直接 400 拒绝混传；
- 只收本积木槽位的**专属 role**（`media-image` / `media-video` / `media-html`）：通用 role（API 误传的 image/video/html）、文件积木 role=attachment、封面 role=cover、图集积木 role=gallery-image 都不进本积木——role 用专属值防止误传撞车；
- `images`：`role=media-image`，`image/*`，多选 → 详情按 `index` 排序；
- `videos`：`role=media-video`，`video/*`，多选 → 内嵌 `<video controls>`；
- `html`：`role=media-html`，`text/html`，多选 → 沙箱 `<iframe sandbox="allow-scripts">`。

槽位固定 role（`allowCustomRoles=false`），上传时类型即选择，用户无需填 role。

## 展示规则

图片区 = 旧版 preview 区同构的「舞台 + 流」模型：

- **版式**：模板积木位 `config.flow` 可配 `coverflow`（默认）/ `grid` / `row` / `stack`；
  未配时 图片 ≥ 3 张封面流、< 3 张网格（`cf__flow--*` 类名照旧版）。
- **舞台**：边框 + surface-2 底的容器，高度 `clamp(200px, 32vw, 400px)`（窄屏
  `clamp(190px, 30vw, 260px)`），`perspective: 1200px` + `overflow: hidden` 裁掉卡外倒影。
- **卡片**：宽 `clamp(170px, 30vw, 400px)` + 4:3 面板 + `object-fit: contain`（不裁图）；
  iTunes 倒影（`-webkit-box-reflect`，stack 版式关闭）、卡面斜向高光、激活卡主色光晕、
  非激活卡暗角（dimmer）。
- **3D 布局**（coverflow/stack）：布局常量同旧版 useCoverFlow（rotateY 52° / spacing 115 /
  centerOffset 65 / zDepth 150，随卡片比例连续缩放；`min(400, max(170, vw×0.3))` 单条公式
  不在断点分叉）；取邻**环形**归一，导航**越界取模循环**。
- **交互**：箭头 / 键盘左右 / 滚轮（220ms 节流，只绑舞台）/ 触摸滑动（35px 阈值）；
  键盘在输入焦点位于表单控件、编辑弹窗打开或灯箱开着时不抢按键；点击激活卡进
  `ImageLightbox` 灯箱、点两侧卡切过去（旧版 onCoverClick 语义）。
- **无图下信息行、无小节标题**：图片/视频/HTML 三区都不显示文件名行（文件名在 aria-label 与删除确认里可见）。
- **空态占位**：三个槽位都无文件时渲染虚线框 + 图标 + 「暂无文件，待上传」（访客/预览视角显示「暂无文件」），不留空积木。
- **缩略图带**：多图时图下 56×40 缩略图行（选中态主色描边）快速跳转；不放「＋」上传
  （上传走编辑弹窗分槽）。
- **删除**：缩略图/工具胶囊右上角删除钮，判据同文件积木（`owned` + `vault:item:delete`
  + 非预览）；3D 版式仅激活卡可删，平铺版式（grid/row）每张可见卡都有。
- 视频 / HTML 区（旧版无对应物）：**舞台卡**样式——surface-2 底 + 边框圆角，16:9 媒体区
  （视频 `object-fit: contain` 黑底 + 原生 controls；HTML 沙箱 iframe），右上角同款删除胶囊，
  无图下信息行、无小节标题（与图片区一致）；卡片宽度 `clamp(280px, 46vw, 720px)` 随屏宽
  连续缩放，单条居中、多条并排（窄屏 ≤820px 撑满整行）；无 url 时渲染图标 + 文字占位
  （绝不拼 `?inline=1` 相对路径，有 url 才走 `?inline=1` + `sandbox="allow-scripts"`）。
- 预览上下文（`buildBlockPreviewContext`）用 `sampleValues.files` 假数据驱动真实渲染：
  假图为内联 SVG data URL；HTML 样例为内联 data URL 页；视频样例用内置 2 秒小视频
  `src/assets/sample-video.mp4`（ffmpeg testsrc2 生成，21KB）。多槽位积木在积木预览
  弹窗里按槽位三选一（图片 / 视频 / HTML）分别只渲染所选槽位。

## 依赖的公共组件

- `@/components/ImageLightbox.vue`：图片放大预览浮层（teleport、Esc 关闭、左右循环切换；Markdown 正文图片同样复用）。
