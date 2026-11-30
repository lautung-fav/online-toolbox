# 贡献指南（Contributing）

感谢你对 **在线工具箱（Online Toolbox）** 感兴趣！无论是反馈 Bug、提出新工具建议，还是直接提交代码与文档改进，都非常欢迎。

## 开始之前

提交改动前，建议先阅读以下仓库文档，了解核心约束与术语：

- [`README.md`](./README.md)：项目概览、本地开发与 Cloudflare Pages 部署说明；
- [`AGENTS.md`](./AGENTS.md)：核心架构规则与工作流约束；
- [`CODING_STANDARDS.md`](./CODING_STANDARDS.md)：代码规范、共享复用组件与测试要求；
- [`GLOSSARY.md`](./GLOSSARY.md)：统一产品术语（如 `本地处理`、`coverage`、`热门工具` 等）。

### 必须遵守的产品与隐私边界

1. **浏览器本地执行**：所有工具的输入文本、文件与计算必须在浏览器本地内存、Web API 或 WASM 中完成，严禁将用户输入写入服务端请求、日志或 URL 查询参数。
2. **不引入账号与用户数据后端**：不添加登录体系、用户数据库、CMS 或包含用户输入的统计埋点；唯一允许的服务端持久化边界是「热门工具」匿名访问计数（仅 `{ slug, timestamp }`）。
3. **如实标注 `coverage`**：[`src/data/tools.ts`](./src/data/tools.ts) 中的 `ToolDefinition.coverage` 必须如实反映当前能力（`full` / `partial` / `catalog-only`），禁止伪造占位结果；目录与分类总数由 [`src/lib/tool-registry.test.ts`](./src/lib/tool-registry.test.ts) 校验。

## 本地开发环境

### 1. 准备代码与依赖

```bash
git clone https://github.com/lautung/online-toolbox.git
cd online-toolbox
npm install
npm run dev
```

启动后访问 <http://localhost:3000>。若在新的 Git worktree 中开发，可先执行 `npm run worktree:setup`。

### 2. 验证检查

提交 PR 前，请确保本地完整通过以下检查：

```bash
npm run check
```

`npm run check` 会依次执行 `typecheck`、`lint`、`lint:boundaries` 与 `test`。根据你的改动范围，可能还需要运行：

- 修改 `wrangler.jsonc` 时：`npm run cf-typecheck`
- 修改路由、Workers/Functions 入口或构建配置时：`npm run build:cf`
- 涉及页面交互、静态构建或端到端流程时：`npm run test:e2e:fresh`（或用 `npm run preview` 在本地启动带 D1 迁移的预览环境）
- 涉及 UI 改动时：请在桌面端与移动端视口下验证实际渲染效果。

## 提交流程

1. **先讨论再大改**：对于新工具接入或架构调整，建议先创建 Issue 说明背景与方案。
2. **从 `master` 拉取分支**：基于最新的 `master` 创建功能或修复分支，保持单次 PR 聚焦一个明确的改动。
3. **遵循代码格式化与提交规范**：仓库配置了 Husky + lint-staged（Prettier），提交时会自动格式化改动文件；Commit 信息建议使用约定式提交风格（如 `feat: ...`、`fix: ...`、`docs: ...`、`chore: ...`）。
4. **提交 Pull Request**：按 [PR 模板](./.github/PULL_REQUEST_TEMPLATE.md)填写改动说明、隐私边界检查及验证结果；若使用 AI 辅助撰写 PR 描述，请调用仓库内置的 `pr` skill（[`.agents/skills/pr/SKILL.md`](./.agents/skills/pr/SKILL.md)）。

## 行为准则

参与本项目协作即表示你同意遵守 [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)。
