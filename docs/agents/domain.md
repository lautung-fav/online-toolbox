# Domain Docs

工程类技能在探索代码库时应如何消费本仓库的领域文档。

## 探索前先读这些

- 根目录的 **`CONTEXT.md`**：本仓库唯一的受控领域术语表。
- **`docs/adr/`**：阅读与即将工作的领域相关的架构决策记录（ADR）。

## 文件结构

```
/
├── CONTEXT.md         ← 本仓库领域术语表
└── docs/adr/
    ├── 0001-next-app-router-ssr.md
    ├── 0002-cloudflare-worker-popular-tools.md
    ├── 0003-cloudflare-workers-migration.md
    ├── 0004-merge-stats-into-main-worker.md
    └── 0005-cloudflare-pages-migration.md
```

## 使用 glossary 的词汇

当输出中命名领域概念（UI 文案、issue 标题、重构提案、假设、测试名）时，使用根目录 `CONTEXT.md` 定义的术语，不要漂移到 `CONTEXT.md` 明确规避的同义词。

如果需要的概念还不在 glossary 里，这是一个信号：要么你在发明项目不用的语言（请重新考虑），要么存在真实缺口（记下来交给 `/domain-modeling`）。

## 标记 ADR 冲突

如果输出与既有 ADR 矛盾，明确指出而不是默默覆盖：

> _与 ADR-0005（Cloudflare Pages 静态导出）矛盾，但值得重开，因为……_
