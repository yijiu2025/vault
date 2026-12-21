# 积木 `scorecard-block`

多维度评审打分卡：按维度展示得分、满分、权重、进度条与评语，并给出结论和总评。

## 数据契约

- `title` / `verdict` / `summary`：标题、结论、总评与下一步
- `items[]`：`dimension`（维度）、`score`（得分）、`fullScore`（满分）、`weight`（权重）、`comment`（评语）

## 展示

- 自适应评分卡网格；分数可带单位（自动取数字计算进度条）
- 结论胶囊 + 总评引用条
- 无内容时显示「此内容为空」
