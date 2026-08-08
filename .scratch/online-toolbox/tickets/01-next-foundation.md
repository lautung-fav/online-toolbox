# Ticket 1: Next.js App Router SSR 基线与首个工具闭环

Part of #1

## Goal

建立可部署的 Next.js App Router 基线，并让一个工具从 SSR 页面进入浏览器本地执行再返回结果。

## Scope

- 保持根目录 AGENTS.md 约束。
- 保证 layout、metadata、动态工具路由、not-found 和生产构建成立。
- 以 JSON 格式化作为首个端到端工具闭环。
- 保证 Server Component 与 Client Component 边界清晰，输入不进入服务端请求。

## Acceptance

- `/tools/json-formatter` 返回包含标题、简介、分类和隐私说明的初始 HTML。
- JSON 正常输入、无效输入、复制和下载均可用。
- `npm run typecheck`、`npm run lint`、`npm test`、`npm run build` 通过。

## Verification

记录浏览器桌面首屏、错误输入、成功结果和无 API 上传请求的证据。
