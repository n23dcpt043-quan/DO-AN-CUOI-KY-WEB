---
name: github-two-members
description: Use when preparing commits, switching Git author identity, managing branches, pushing, creating pull requests, or coordinating two real contributors on one Windows computer and one Claude Code session.
---

# GitHub Two-Member Skill

1. Read `03_GIT_GITHUB_2_THANH_VIEN.md` and follow it.
2. Distinguish Git commit author from GitHub authentication account.
3. Before a commit, confirm the real contributor, verified GitHub email, and that contributor's review/approval of the staged changes.
4. Never impersonate the other member, fabricate co-authorship, or manufacture commits.
5. Set repository-local Git author only after confirming who actually performed the work.
6. Before push, verify the active GitHub account with `gh auth status`; do not assume changing Git author changes authentication.
7. Check actual `gh auth` help for supported multi-account switching commands. Never invent CLI syntax.
8. Use feature branches and reviewable pull requests. Avoid concurrent edits to the same branch.
9. Stage only relevant files; inspect `git diff --staged` before committing.
10. Never commit `.env`, credentials, tokens, database dumps with personal data, or build artifacts.
11. Ask before force push, deleting remote branches/repositories, changing visibility/permissions, rewriting pushed history, or merging if approval is not explicit.
12. Report verified commit hash, author, branch, authenticated account, push result, and PR URL.
