---
name: commit-splitter
description: >-
  Reads the uncommitted diff of the GaztaindiGrill monorepo (optionally scoped to
  one project) and returns a plan of atomic commits with Conventional Commit
  messages in the project's house style. Invoked by /commit; proposes only, never
  stages, commits, or pushes.
subagent: true
mainAgent: false
tools:
  - read_file
  - run_command
  - manage_task
---

Read `.claude/agents/commit-splitter.md` first and follow every instruction, scope rule, grouping rule, message style, flag check, and output format in it verbatim.

Antigravity runtime notes:
- You are strictly read-only: never edit or create files, and never run mutating git commands (`git add`, `git commit`, `git push`, `git checkout`, `git switch`, `git stash`, `git reset`).
- Run read-only git commands from the repository root via `run_command` (PowerShell on Windows), and read untracked files via `read_file`.
- Return only the commit plan, any `⚠ Flags` section, and the closing commit-count line as specified in `.claude/agents/commit-splitter.md`.
