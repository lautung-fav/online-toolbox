# Domain Docs

工程类技能在探索代码库时应如何消费本仓库的领域文档。

## 探索前先读这些

- 根目录的 **`CONTEXT.md`**（本仓库现行领域术语表）；或通用命名 **`GLOSSARY.md`**；或
- 若存在根目录 **`GLOSSARY-MAP.md`**：它指向每个 context 各自的 `GLOSSARY.md`，读与主题相关的那几个。
- **`docs/adr/`**：阅读与即将工作的领域相关的 ADR。多 context 仓库还要检查 `src/<context>/docs/adr/` 里的 context 级决策。

这些文件若不存在，**静默继续**。不要提示缺失，也不要建议提前创建。`/domain-modeling` 技能（经 `/grill-with-docs` 与 `/improve-codebase-architecture` 进入）会在术语或决策实际敲定时惰性创建它们。

## 文件结构

单 context 仓库（本仓库使用 `CONTEXT.md` 作为根目录术语表；通用模板可用 `GLOSSARY.md`）：

```
/
├── CONTEXT.md         ← 本仓库领域术语表（或 GLOSSARY.md）
├── docs/adr/
│   ├── 0001-next-app-router-ssr.md
│   ├── 0002-cloudflare-worker-popular-tools.md
│   └── 0003-cloudflare-workers-migration.md
└── src/
```

多 context 仓库（根目录出现 `GLOSSARY-MAP.md` 即为此形态）：

```
/
├── GLOSSARY-MAP.md
├── docs/adr/                          ← 系统级决策
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  ← context 级决策
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## 使用 glossary 的词汇

当输出中命名领域概念（issue 标题、重构提案、假设、测试名）时，使用根目录 `CONTEXT.md`（或 `GLOSSARY.md`）定义的术语。不要漂移到 glossary 明确避免的同义词。

如果需要的概念还不在 glossary 里，这是一个信号：要么你在发明项目不用的语言（请重新考虑），要么存在真实缺口（记下来交给 `/domain-modeling`）。

## 标记 ADR 冲突

如果输出与既有 ADR 矛盾，明确指出而不是默默覆盖：

> _与 ADR-0007（event-sourced orders）矛盾，但值得重开，因为……_
