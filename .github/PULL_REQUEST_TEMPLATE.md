<!-- 若使用 AI 辅助撰写 PR 描述，请直接让 AI 使用仓库内的 `pr` skill（`.agents/skills/pr/SKILL.md`）生成。 -->

## Summary

<!-- 跳过寒暄，保持文字简短，使用 GLOSSARY.md 中的规范术语。用最小直观视图说明本次改动：架构/交互图（Mermaid）、diff 片段、调用树、组件树、文件树或伪代码。 -->
<!-- 关联 Issue：Closes # -->

## Evidence

<!-- 给出改动有效的具体前后对比证据：UI 改动优先附 Before/After 截图；逻辑改动附测试/命令输出（如 `npm run check`、`npm run build:cf`、`npm run test:e2e:fresh`）。 -->

- **Before:** <!-- 改动前的截图、控制台输出或失败用例 -->
  **After:** <!-- 改动后的截图、控制台输出或通过用例 -->

## Merge Danger

**Door:** <!-- one-way 或 two-way（说明是否易于回滚；涉及 D1 迁移、不可逆数据结构或线上破坏性变更时为 one-way） -->

<!-- 可选：补充回滚方式或前置条件 -->

**Blast Radius:** <!-- 单个词概括影响面，如：isolated / tools / shell / stats-api / ci -->

<!-- 可选：说明潜在影响范围（如布局偏移、移动端适配、边缘缓存、本地存储兼容、隐私边界与 coverage 标注等） -->

## Checklist

- [ ] 工具输入与文件严格在浏览器本地处理，未写入服务端请求、日志或 URL 查询参数
- [ ] 如涉及工具或术语，已对照 [`GLOSSARY.md`](../GLOSSARY.md) 与 [`CODING_STANDARDS.md`](../CODING_STANDARDS.md) 并如实标注 `ToolDefinition.coverage`
- [ ] 已运行 `npm run check` 通过
