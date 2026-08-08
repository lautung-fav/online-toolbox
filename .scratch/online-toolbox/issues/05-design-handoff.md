Type: task
Status: resolved

## Question

外部视觉设计如何作为工程输入交付？

需要确认设计方最终提供的来源和范围：至少应覆盖首页、分类页、搜索结果、工具详情、空状态/错误状态、移动端断点，以及可复用的色彩、字体、间距、圆角、阴影、图标和素材规范。还需要确定设计稿的链接或文件位置、资源导出方式和变更同步方式。

建议以一个可访问的设计源文件加一份 token/资源清单作为交付基线；未收到这些输入前，工程侧只整理信息架构和交互契约，不自行锁定视觉实现。

## Comments

- 2026-08-09 — 检查工作区发现 `prototype/qa-comparison.png` 和 `prototype/qa-implementation.png` 两张 QA 截图，但没有 Figma 链接、可编辑设计源、token 文件、素材包或移动端/错误状态稿。现有截图不作为完整设计交付，票保持 claimed。

## Answer

`prototype/` 目录本身就是当前设计与工程交付物，不要求额外的 Figma 文件：

- `prototype/AGENTS.md` 记录原型运行、视觉变更和 Sites 交付约束。
- `prototype/qa-comparison.png` 和 `prototype/qa-implementation.png` 作为当前视觉与 QA 参考。
- 后续实现以该目录中的原型约束和视觉参考为来源；如果未来设计方提供新的页面或素材，再以明确的新交付替换对应来源。
- 工程侧不再等待额外的设计文件，继续处理剩余的 SSR 部署边界。
