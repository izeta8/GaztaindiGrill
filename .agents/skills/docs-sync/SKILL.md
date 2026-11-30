---
name: docs-sync
description: >-
  After a feature is implemented, diff the branch's changes against its base,
  update affected GaztaindiGrill docs against the real diff, and stage the doc
  changes with docs: commit commands without committing. Use when the user runs
  /docs-sync or asks to sync documentation before committing.
---

# Docs Sync

Read `.claude/commands/docs-sync.md` first and follow every step, path-to-doc mapping, diagram check, staging rule, and guardrail in it verbatim.

## Antigravity Tool Mapping

- Treat `$ARGUMENTS` in `.claude/commands/docs-sync.md` as the optional base ref (defaults to `origin/main`, falling back to `main`).
- Use `run_command` (PowerShell) for the `git` diff/status/log commands and for staging exact paths (`git add -- <exact paths>`).
- Use `read_file` and `edit_file` to verify against the real diff and update docs in their existing language and structure.
- Print proposed commit commands in `powershell` fences chained with `; if ($?) { ... }`. Never run `git commit` or `git push`.
- End the reply with the exact `**Next step:**` line from `.claude/commands/docs-sync.md`.
