Type: grilling
Status: resolved
Blocked by: 06

## Question

MVP 采用哪一种 SSR 页面框架？

当前原型是 Vite + React，新的目标要求首页、分类页和工具详情页首屏由服务端输出 HTML，并部署到 Vercel；工具执行仍需要浏览器端状态和本地 API。需要决定是否迁移到支持 SSR 的 React 框架，以及保留多少现有原型结构。

React 本身提供 `react-dom/server` 的 `renderToReadableStream` / `renderToPipeableStream`，并通过 `hydrateRoot` 在客户端接管 HTML；因此不应把 Next.js 当作 SSR 的唯一方案。当前需要比较两条路线：

- React 原生 SSR + Vite：保留现有 React/Vite 原型，自己维护 SSR 入口、路由、Vercel 运行时适配、缓存和错误边界；依赖少，但平台工程工作更多。
- Next.js App Router：迁移到 Vercel 原生集成的 React 框架，获得文件路由、Server/Client Components、元数据和缓存约定；工程约定更完整，但迁移成本更高。

React 原生 SSR 对当前 15 个工具的 MVP 是可行方案；选择应依据“保留现有原型和低依赖”与“减少 SSR 平台工程”之间的取舍，而不是依据 React 是否支持 SSR。

## Comments

- 2026-08-09 — 用户指出 React 具备原生 SSR 方案。已核对 React 官方 `react-dom/server` 文档，更新本票以同时评估 React 原生 SSR 与 Next.js，不再把 Next.js 视为唯一方案。

## Answer

采用 Next.js App Router 作为 MVP 的 SSR 框架：

- 迁移现有 `prototype/` 的 Vite + React 原型，保留已确认的视觉参考、工具目录和可复用 UI/CSS 资产。
- 首页、分类页、搜索结果的可抓取内容、工具详情页说明和 SEO 元数据使用 Server Components/Metadata API。
- 工具输入、文件选择、计算、复制、下载、主题切换和收藏等浏览器交互使用 Client Components；用户原始内容不进入 SSR 数据流。
- 工具目录继续维护在 `src/data/tools.ts`，不使用 Server Actions、业务 API、数据库或 CMS。
- 部署目标为 Vercel 的 Next.js 集成；后续实现阶段再确定静态预渲染、缓存和必要的按请求 SSR 细节。
