# links-block · 相关链接

相关资源 / 参考文档 / 素材来源卡片：标题、host、说明、标签，外链新窗口与复制链接。

## 数据契约

`links`：`array(object)`，最多 60 项：

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `title` | string | 链接标题（≤120） |
| `url` | string | 仅 `http://` / `https://` 外链（≤500） |
| `description` | text | 说明（≤1000） |
| `tag` | string | 分类标签（≤40） |

## 安全与展示

- 前端 `safeExternalUrl` 仅放行 `http(s)://`，其它协议（`javascript:` / `data:` / 协议相对等）不生成可点击链接，并提示地址无效；
- 外链 `target="_blank" rel="noopener noreferrer"`；
- 复制链接走 `copyText`，成功反馈「已复制」；
- 空内容显示「此内容为空」；无 `edit.vue`，走 `MetaFieldsForm` 编辑。

## 搜索

`links` 及 `title / description` 列声明可搜索，进入全文索引。
