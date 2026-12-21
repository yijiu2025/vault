# layout-structure · 结构图（响应式版式）

描述一套**随屏幕宽度动态排布**的响应式版式：每个宽度断点用 ASCII Grid Areas 声明布局，展示端用 CSS Grid 真实渲染，并支持宽度滑杆 / 断点切换 / 区域联动说明。不收文件，数据全部在结构化字段里。

## 数据契约（version 2）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `title` | string ≤80 | 标题 |
| `ratio` | string ≤16 | 画布宽高比（如 `16:10`）；手机断点自动改为 `3 / 4` 竖向预览 |
| `breakpoints` | `array(object)` ≤8，必填 | 每个断点一项（见下）；`searchable` |
| `regions` | `array(object)` ≤40 | 区域说明 `{ id, label, kind, note }`；`kind` 取 `hero / aside / bar / card / aux` |
| `tech` | `array(string)` ≤12 | 技术栈 |
| `useCase` | string ≤300 | 适用场景 |

`breakpoints[]` 列：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | 标识（如 `desktop` / `tablet` / `mobile`） |
| `label` | string | 断点名称 |
| `minWidth` / `maxWidth` | string | 生效宽度区间（px 数字；`maxWidth` 留空 = 向上无上限） |
| `simWidth` | string | 点击标签 / 滑杆时用的模拟视口宽度（≤520 视为手机，竖向画布） |
| `columns` | string | 列数；留空按 `areas` 最长行推断 |
| `areas` | text | ASCII 网格：每行一层，空格 / `\|` 分列，`.` 留空；名称用英文字母/下划线/短横线 |
| `note` | text | 该宽度下的排布说明 |

`areas` 示例：

```
桌面端（3 列）           平板（2 列）        手机（1 列）
top top top             top top             top
main main side          main main           main
main main side          side side           side
bottom bottom bottom    bottom bottom       bottom
```

## 展示与交互

- **默认跟随积木容器宽度**：ResizeObserver 观测根容器宽度写入滑杆，自动切到对应断点；「适应容器」可恢复跟随；
- **宽度滑杆（320px → ≥1440px）** 实时切换生效断点，展示框宽度同步变化（`min(100%, 预览宽度)`），直观看到布局如何重排；
- **断点标签 / 断点规则列表**：点击跳转对应模拟宽度；
- **CSS Grid 真实渲染**：解析 `areas` 为 `grid-template-areas`，区域格按 `kind` 着色（hero 主区 / aside 侧栏 / bar 通栏 / card 卡片 / aux 辅助）；
- **区域 hover 联动**：格子 ↔ 下方图例高亮；侧栏列出全部断点说明与区域列表；
- **响应式 UI**：容器查询 ≥820px 两栏（预览 + 断点规则），窄容器单列；窄格自动隐藏次要标签；
- 空内容显示「此内容为空」；无 `edit.vue`，编辑走 `MetaFieldsForm` 对象列表。

## 文件

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 契约：`breakpoints / regions / ratio / tech / useCase` 字段与样例 |
| `layout.ts` | 纯函数：解析断点 / ASCII 网格 / 区域元数据、按预览宽度匹配断点 |
| `index.vue` | 展示：宽度滑杆、断点切换、CSS Grid 舞台、图例联动 |
| `preview.ts` / `preview.vue` | dev 预览桩（根目录 `preview-layout-structure.html` 入口） |
| `README.md` | 本文件 |

## 安全

- `areas` token 会经白名单正则转为安全 CSS 标识（非法字符映射为稳定编号），不会进入任意样式位置；
- `grid-template-areas / rows / columns / aspect-ratio` 均由解析后的安全值生成；无 `v-html`。
