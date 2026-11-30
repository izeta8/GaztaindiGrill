---
name: feature-implement
description: >-
  Implement one task at a time from an approved feature plan in .claude/plans/,
  verifying, staging only that task's files, and proposing its commit command
  without committing. Use when the user runs /feature-implement or asks to
  implement the next task of a plan.
---

# Feature Implement

Read `.claude/commands/feature-implement.md` first and follow every step, verification gate, staging rule, output section, and guardrail in it verbatim.

## Antigravity Tool Mapping

- Treat `$ARGUMENTS` in `.claude/commands/feature-implement.md` as the task number or single well-scoped task description provided with `/feature-implement` (if empty, take the next unfinished task from the active plan or the newest file in `.claude/plans/`).
- Use `read_file`, `edit_file`, `write_file`, and `run_command` (PowerShell) for implementation, verification (`pio run`, `npm run lint`, `npm run typecheck` / `npm run build`), branch checks, and staging.
- Remember the NextJS dev-server guardrail from `GaztaindiGrill-NextJS/CLAUDE.md`: do not run `npm run build` while `npm run dev` is running; use `npm run typecheck` instead when the dev server is active.
- If the task touched any MQTT topic, payload string, error code, or JSON field name, invoke the `mqtt-contract-auditor` subagent via `invoke_subagent` (`TypeName: "mqtt-contract-auditor"`), end the turn with no other tool calls so its report arrives, and surface its findings before staging.
- Stage exact paths only (`git add -- <exact paths>`). Never run `git commit`, `git push`, `git checkout`, or `git stash`.
- Print the runnable commit command in a `powershell` fence using `; if ($?) { ... }`, update the plan file to mark the task done, end with the exact `**Next step:**` line from `.claude/commands/feature-implement.md`, and stop.
