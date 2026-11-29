# 在线工具箱

中文、无需登录、优先浏览器本地处理的在线工具箱。生产应用是仓库根目录的 Next.js App Router 应用。

## 目录覆盖

目录快照按 `https://www.toolbox365.cn/` 在 2026-08-09 的公开导航整理，本地在其 10 个分类外新增“电子工程”分类。目录规模与分类分布以 [`src/lib/tool-registry.test.ts`](./src/lib/tool-registry.test.ts) 的断言为准：

| 分类 | 数量 |
| --- | ---: |
| 导航资源 | 6 |
| PDF 工具 | 14 |
| 图片 | 27 |
| 音频/视频 | 12 |
| 文本与开发 | 69 |
| 中文语言 | 8 |
| 生活与杂务 | 46 |
| 财务与计算 | 34 |
| CSS 生成器 | 6 |
| 电子工程 | 17 |
| 益智游戏 | 3 |

所有入口都具备稳定路由、搜索、分类导航、元数据和隐私说明。工具定义集中在 [`src/data/tools.ts`](./src/data/tools.ts)，`coverage` 明确标识当前能力：

- `full`：专用浏览器工作区已接入。
- `partial`：基础流程已接入，但复杂格式、浏览器能力或导出方式仍有限制。
- `catalog-only`：目录和隐私边界已就绪，页面会明确提示执行器尚未完成，不会伪造结果。

当前 `coverage` 分布以 [`src/lib/tool-registry.test.ts`](./src/lib/tool-registry.test.ts) 的断言为准；因此“目录全覆盖”不等于“复杂算法已经全部完成”，剩余执行器会按批次继续补齐。

## 隐私边界

工具输入和文件默认只在当前浏览器内处理；原始输入不会写入 URL、服务端请求或日志。浏览器不支持、文件格式不兼容或尚未完成的能力会在页面中明确说明。项目不添加登录、数据库、CMS、业务 API、带用户输入的分析载荷或静默上传兜底。唯一的显式例外是「热门工具」聚合统计（[ADR 0002](./docs/adr/0002-cloudflare-worker-popular-tools.md)）：只上报"哪个工具页被访问"的匿名事件（工具 slug + 时间戳），不含任何输入内容、设备或个人信息。

## 热门工具

首页浏览视图按全站匿名使用量（最近 30 天）排序：访问某个工具页计一次使用事件，使用越多的工具排得越靠前。事件由同源接口 `/api/stats/events` 写入 D1 并由首页直连 D1 聚合；未初始化或无数据时回退目录顺序。术语见 [`CONTEXT.md`](./CONTEXT.md)。

## 本地开发

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。常用检查：

```bash
npm run typecheck
npm run lint
npm test -- --run
npm run build
```

## 部署

应用通过 [OpenNext for Cloudflare](https://opennext.js.org/cloudflare) 部署到单一 Cloudflare Worker（`npm run deploy`，要求 Next >= 16.4.5；首页热门排行的 1 小时 ISR 刷新依赖 KV 增量缓存 + Durable Object 队列，热门统计复用同一 Worker 内的 Route Handlers、D1、THROTTLE KV 与 `worker.mjs` 定时清理任务）。D1 表结构见 [`db/schema.sql`](./db/schema.sql)。`NEXT_PUBLIC_SITE_URL` 在构建期内联，改动后需重新构建部署。详见 [`docs/adr/0003-cloudflare-workers-migration.md`](./docs/adr/0003-cloudflare-workers-migration.md) 与 [`docs/adr/0004-merge-stats-into-main-worker.md`](./docs/adr/0004-merge-stats-into-main-worker.md)。

工程规范和隐私边界见 [`AGENTS.md`](./AGENTS.md)，产品术语见 [`CONTEXT.md`](./CONTEXT.md)。
