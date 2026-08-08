# Ticket 2: ToolDefinition、ToolRegistry 与目录路由

Part of #1

## Goal

让首页、分类页、搜索页、推荐、相关工具、路由和 SEO 全部消费同一份类型化目录。

## Blocked by

- #2

## Scope

- ToolDefinition 字段和 ToolRegistry 查询契约。
- 首页、5 个分类页、搜索结果和 15 个工具详情入口。
- 分类数量、关键词搜索、空状态和未知工具处理。

## Acceptance

- 目录严格包含 15 个工具，五类各 3 个。
- 搜索匹配名称、简介、分类和关键词。
- 每个工具有稳定 URL、metadata、canonical、sitemap 条目。
- 目录契约测试和页面构建通过。
