# Issue tracker: GitHub

本仓库的 issue 与 spec 以 GitHub issue 形式记录在 **`lautung/online-toolbox`**，所有操作使用 `gh` CLI。

> 注意：在仓库根目录内 `gh` 可自动推断仓库；在其他目录或脚本中操作时，统一显式带 `-R lautung/online-toolbox` 是最稳妥的写法。

## Conventions（常用操作）

- **创建 issue**：`gh issue create -R lautung/online-toolbox --title "..." --body "..."`。多行 body 用 heredoc。
- **读取 issue**：`gh issue view <number> -R lautung/online-toolbox --json number,title,body,labels,comments`。
- **列出 issue**：`gh issue list -R lautung/online-toolbox --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`，按需加 `--label` / `--state` 过滤。
- **挂为子 issue**：`gh issue create -R lautung/online-toolbox --parent <parent> ...`，或创建后 `gh issue edit <parent> -R lautung/online-toolbox --add-sub-issue <child>`（gh 2.94+）。旧版 gh：`gh api --method POST repos/lautung/online-toolbox/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`（数据库 id，见下方 **Blocking**）。不支持子 issue 时，在子 issue body 顶部写 `Part of #<parent>`。
- **Blocking**：使用 GitHub **原生 issue dependencies**（UI 可见的规范表示）。加边：`gh issue create -R lautung/online-toolbox --blocked-by <n>,<n> ...` 或 `gh issue edit <child> -R lautung/online-toolbox --add-blocked-by <blocker>`（gh 2.94+）。旧版 gh：`gh api --method POST repos/lautung/online-toolbox/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`，其中 `<blocker-db-id>` 是阻塞者的数字 **database id**（`gh api repos/lautung/online-toolbox/issues/<n> --jq .id`，不是 `#编号` 或 `node_id`）。不可用时，退化为在子 issue body 顶部写 `Blocked by: #<n>, #<n>`。所有阻塞者关闭即视为解锁。
- **统计未关闭阻塞者**：`gh api repos/lautung/online-toolbox/issues/<n> --jq .issue_dependencies_summary.blocked_by`（仅统计未关闭的阻塞者；0 表示可启动）。`gh issue view <n> -R lautung/online-toolbox --json blockedBy` 会包含已关闭阻塞者，需过滤：`--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`。
- **评论**：`gh issue comment <number> -R lautung/online-toolbox --body "..."`
- **加/移除标签**：`gh issue edit <number> -R lautung/online-toolbox --add-label "..."` / `--remove-label "..."`
- **关闭**：先用 `gh issue comment <number> -R lautung/online-toolbox --body "..."` 发表说明，再 `gh issue close <number> -R lautung/online-toolbox`。对已关闭的 issue 执行 `gh issue close --comment` 会静默丢弃评论且仍返回 0。

只向用户自己的仓库提交 issue（`lautung/online-toolbox`），切勿提交到 `mattpocock/skills`。若在 fork 中工作，会话第一次执行 `gh issue create` 前先用 `gh repo view --json nameWithOwner` 确认目标仓库。

## Pull requests as a triage surface

**PRs as a request surface: no.** _（若把外部 PR 视为功能请求来源，改为 `yes`；`/triage` 会读取此开关。）_

设为 `yes` 时，PR 与 issue 走同一套标签和状态，使用 `gh pr` 对应命令（同样带 `-R lautung/online-toolbox`）：

- **读取 PR**：先 `gh pr view <number> -R lautung/online-toolbox`，再 `gh pr view <number> -R lautung/online-toolbox --comments`（非 TTY 下 `--comments` 只打印评论而不含正文），diff 用 `gh pr diff <number> -R lautung/online-toolbox`。
- **列出待 triage 的外部 PR**：`gh api --paginate 'repos/lautung/online-toolbox/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`。
- **评论 / 打标签 / 关闭**：`gh pr comment`、`gh pr edit --add-label` / `--remove-label`、`gh pr close`。

GitHub 的 issue 与 PR 共用一个编号空间，裸 `#42` 可能是 issue 也可能是 PR：先 `gh pr view 42`，失败再 `gh issue view 42`。

## When a skill says "publish to the issue tracker"

在 `lautung/online-toolbox` 创建 GitHub issue。

## When a skill says "fetch the relevant ticket"

按上方「读取 issue」的方式读取。

## Wayfinding operations（供 `/wayfinder` 使用）

**map** 是一个带子 issue 作为工单的单一 issue。

- **Map**：打 `wayfinder:map` 标签的单一 issue，body 持有 Notes / Decisions-so-far / Fog。`gh issue create -R lautung/online-toolbox --label wayfinder:map`。
- **子工单**：以 GitHub sub-issue 形式挂到 map 上（见「挂为子 issue」）。不支持子 issue 时，把子工单加进 map body 的任务列表，并在子工单 body 顶部写 `Part of #<map>`。标签：`wayfinder:<type>`（`research`/`prototype`/`grilling`/`task`）。认领后指派给当次开发。
- **Blocking**：见上方 Conventions 中的 **Blocking**。
- **Frontier query**：列出 map 的未关闭子工单，去掉有未关闭阻塞者（见 **统计未关闭阻塞者**，或 `Blocked by` 行中有未关闭 issue）或已有 assignee 的；按 map 顺序取第一个。
- **Claim**：`gh issue edit <n> -R lautung/online-toolbox --add-assignee @me`，本次会话的第一次写入。
- **Resolve**：`gh issue comment <n> -R lautung/online-toolbox --body "<answer>"`，然后 `gh issue close <n> -R lautung/online-toolbox`，再把上下文指针（gist + 链接）追加到 map 的 Decisions-so-far。
