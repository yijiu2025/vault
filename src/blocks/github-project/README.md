# 积木 `github-project`

GitHub 开源项目档案卡：展示项目的一句话介绍、描述、功能亮点，以及 GitHub / 官网 / 下载地址；版本、平台、语言、协议、Star 数作为徽章展示。地址可一键复制或在新窗口打开。

## 数据契约

- `tagline` / `description` / `note`：一句话介绍、项目描述、补充说明
- `features[]`：功能亮点，每项 `title`（功能名）+ `desc`（说明）
- `repo` / `repoUrl` / `homepageUrl` / `downloadUrl`：仓库名与地址（只接受 http/https 外链）
- `version` / `platform` / `language` / `license` / `stars`：顶部徽章

## 适用场景

- GitHub 项目收藏 / 开源工具推荐
- 个人作品集项目卡
- 需要同时展示「功能、地址、描述」的开源项目条目

## 展示

- 顶部：仓库名 + 一句话介绍 + 徽章（版本 / 平台 / 语言 / 协议 / Star）
- 地址区：GitHub 仓库 / 官网 / 下载地址，支持复制与打开
- 功能亮点网格：编号 + 标题 + 说明
- 无内容时显示「此内容为空」；只读 `ctx`，不请求接口
