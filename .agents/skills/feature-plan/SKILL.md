---
name: feature-plan
description: >-
  Turn a feature request into an ordered, atomic, commit-sized implementation plan
  for the GaztaindiGrill monorepo, saved to .claude/plans/<slug>.md on a new feature
  branch. Use when the user runs /feature-plan or asks to plan a feature before
  writing code.
---

# Feature Plan

Read `.claude/commands/feature-plan.md` first and follow every step, domain-reading table, task requirement, branch rule, and output format in it verbatim.

## Antigravity Tool Mapping

- Treat `$ARGUMENTS` in `.claude/commands/feature-plan.md` as whatever the user asked to build alongside `/feature-plan` (if empty or vague, ask for specifics before planning).
- **Do not create a `RequestFeedback` plan artifact** (the Antigravity equivalent of Claude's Plan Mode widget). Write the plan file directly to `.claude/plans/<slug>.md` using `write_file` and print the full plan as normal chat markdown so the user can edit the file or reply with changes.
- Use `read_file` for reading docs and source files, and `run_command` (PowerShell) for `git log --oneline -15`, `git status --porcelain`, and creating/switching to the feature branch (`git switch -c <branch>` or `git switch <branch>`).
- For any task touching MQTT topics, payloads, error codes, or JSON fields, keep the final verification task referencing the `mqtt-contract-auditor` subagent.
- Never start implementing any task. End the reply with the exact `**Next step:**` line specified in `.claude/commands/feature-plan.md`.
