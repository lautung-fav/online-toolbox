# 在线工具箱 MVP 路线图

## Destination

得到一份可以直接交给实现阶段的在线工具箱 MVP 规格：首批工具目录、信息架构、工具运行与隐私边界、内容维护方式、外部设计稿接入要求，以及部署边界都已作出决定。

## Notes

- 领域：中文、无需登录、优先浏览器本地处理的在线工具箱。
- 已确认的产品边界：首版包含首页、分类页、工具详情页、搜索和主题切换；首批覆盖文本、图片、开发、PDF、生活计算五类；目标先落地约 10–20 个真实工具。
- 视觉方向由外部设计师提供。本路线图只定义设计交付作为工程输入的要求，不重新设计视觉风格。
- 后续实现应遵循 `wayfinder`、`domain-modeling` 和前端构建规范；路线图完成前不直接扩展成全量工具平台。
- 部署边界已修正：页面采用 Vercel 托管的服务端渲染以支持 SEO；不自建业务 API 或数据库，工具执行仍在浏览器本地完成。Vercel 的 SSR 运行时属于平台能力，不改变工具数据不上传的约束。
- 参考站点：
  - https://www.udtool.com/toolbox/study-tool/
  - https://www.toolbox365.cn/

## Decisions so far

- [首批 MVP 工具清单与优先级](./issues/01-catalog-and-priority.md) — 五类各 3 个，共 15 个独立工具页，优先本地处理。
- [MVP 信息架构与主路径](./issues/02-information-architecture.md) — 首页/分类/搜索进入工具详情，工作流与教程暂不进入主导航。
- [本地处理与隐私契约](./issues/03-local-processing-contract.md) — 首批工具不上传原始内容，能力限制与失败状态显式呈现，不做静默服务端兜底。
- [静态内容与发布方式](./issues/04-content-and-publishing.md) — 工具目录维护在类型化静态数据中，由页面框架生成页面与 SEO 元数据。
- [原型目录作为设计交付](./issues/05-design-handoff.md) — `prototype/` 目录、原型约束和 QA 截图就是当前视觉与工程输入，不等待额外 Figma 文件。
- [Vercel SSR 部署边界](./issues/06-runtime-and-deployment.md) — 页面采用 Vercel 托管 SSR，工具仍在浏览器本地执行，不引入业务 API、数据库或 CMS。
- [SSR 框架选择](./issues/07-ssr-framework.md) — 采用 Next.js App Router，Server Components 负责可抓取页面，Client Components 负责本地工具交互。

## Not yet specified

<!-- The decision map is clear. Detailed implementation choices belong in the spec phase. -->

## Out of scope

- 像参考站点一样一次性收录数百或上千个工具。
- MVP 内的账号体系、跨设备同步收藏和复杂后台权限。
- 没有明确隐私边界的文件上传型服务。
- 参考站点的像素级复制。
