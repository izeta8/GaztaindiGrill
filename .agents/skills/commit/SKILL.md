---
name: commit
description: >-
  Group uncommitted changes in GaztaindiGrill into atomic commits with house-style
  Conventional Commit messages via the commit-splitter subagent, then commit only
  what the user approves. Use only when the user explicitly runs /commit or asks
  to commit pending work.
---

# Commit

Read `.claude/commands/commit.md` first and follow Steps 0 through 5 verbatim.

## Antigravity Tool Mapping

- Treat `$ARGUMENTS` in `.claude/commands/commit.md` as the optional scope token (`firmware`, `next`, `all`, or a path) and any extra instructions passed with `/commit`.
- In **Step 2 (Plan)**, delegate to the `commit-splitter` subagent via `invoke_subagent` with `TypeName: "commit-splitter"`, passing the resolved scope, current branch, and any user instructions. End your turn with no further tool calls so Antigravity delivers the subagent's plan before you move to Step 3.
- In **Step 3 (Present)**, present the plan and any `⚠ Flags`, then **stop and wait for explicit user approval** before staging or committing anything.
- In **Step 4 (Execute)**, run `git add -- <exact paths>` and `git commit -m "<message>"` via `run_command` only for the commits the user approved. Never push, never amend unless asked, never use `--no-verify`, and never add `Co-Authored-By` trailers.
- End the final report with the exact `**Next step:**` line from `.claude/commands/commit.md`.
