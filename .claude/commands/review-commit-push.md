---
description: 审查当前产物（两个子智能体并行）→ 本地 git 提交 → 推送到远程 GitHub
---

# review-commit-push

严格按以下流程执行，不跳过任何一步。

## 第 1 步：并行审查

审查对象为「当前所有未提交产物」：`git status`、`git diff`、`git diff --cached` 以及未跟踪的新文件。

在**同一个响应中并行**发起两个子智能体（两次 Agent 调用同时发出，不要串行等待）：

- `ai-review-agent`（AI-Review-Agent）—— 独立 AI 视角「帮我审查一遍」：正确性 / Bug / 安全 / 规范 / 完整性。
- `my-review-agent`（My-Review-Agent）—— 作者自查视角「我自己审查一遍」：需求符合度 / 遗漏 / 关联文件同步 / 自洽性 / 验证。

等两个子智能体都返回后，汇总两者的结论。

## 第 2 步：审查结论处理

- 任一子智能体返回 FAIL（存在阻断性问题）→ 向我报告全部发现（问题 / 位置 / 严重程度 / 修复建议），等我修复后从第 1 步重新开始；**不要进入提交**。
- 两个子智能体均 PASS（无阻断性问题）→ 进入第 3 步。

## 第 3 步：本地提交

1. 向我询问 commit 消息（**消息由我指定**，不得自行拟定）。
2. 用我给出的消息执行：
   - `git add -A`
   - `git commit -m "<我指定的消息>"`
3. 报告提交结果与 commit hash。

## 第 4 步：推送到远程 GitHub

1. 执行 `git push github <当前分支>`（`<当前分支>` 以 `git branch --show-current` 为准，通常为 `master`；远程 `github` 指向 GitHub，`origin` 是 Gitee，勿误推）。
2. 报告 push 结果。

## 完成后汇报

以清单形式汇报：两个子智能体的审查结论 → 提交的 commit hash → push 结果。
