# motion-block · 动效参数

动效参数卡片：时长 / 延迟 / 缓动曲线 SVG 预览、可重播的参数演示、可复制 CSS 片段与降级说明。适合动画效果科普与微交互规范。

## 数据契约

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 动效名称（≤80） |
| `duration` | string | 时长，仅接受 `数字 + ms/s`（≤20，如 `360ms`） |
| `delay` | string | 延迟，同上（≤20） |
| `easing` | string | `cubic-bezier(x1,y1,x2,y2)`（x1/x2 需在 0–1）或 `linear/ease/ease-in/ease-out/ease-in-out` |
| `trigger` | string | 触发方式（≤120） |
| `transform` | string | 变化属性描述（≤200） |
| `reducedMotion` | text | `prefers-reduced-motion` 降级说明（≤1000） |
| `note` | text | 补充说明（≤2000） |

## 展示与安全

- 参数预览使用校验后的 `duration / delay / easing` 驱动 CSS 过渡（不拼任意属性），可点击「重播」；
- 缓动曲线用 SVG 绘制 `cubic-bezier` 曲线；非法缓动回退 `ease` 并标注；
- 生成 CSS 参考片段可一键复制；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 编辑。
