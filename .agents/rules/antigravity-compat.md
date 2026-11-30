---
trigger: always_on
description: Bridges GaztaindiGrill's Claude Code setup (.claude/ and CLAUDE.md) to Antigravity (.agents/) without duplicating instructions.
---

# Antigravity Compatibility Bridge

The repository's canonical AI instructions live in `CLAUDE.md`, `GaztaindiGrill-ESP32/CLAUDE.md`, `GaztaindiGrill-NextJS/CLAUDE.md`, and `.claude/`. Antigravity reuses them directly so both tools stay in sync:

- **Rules**: Root `CLAUDE.md` is inlined via `.agents/rules/root-claude.md`; project `CLAUDE.md` files activate automatically via glob rules when working in `GaztaindiGrill-ESP32/` or `GaztaindiGrill-NextJS/`.
- **Slash commands**: `/feature-plan`, `/feature-implement`, `/docs-sync`, and `/commit` live as workspace skills in `.agents/skills/` and read their canonical specs from `.claude/commands/`.
- **Subagents**: `commit-splitter` and `mqtt-contract-auditor` are registered in `.agents/agents/` and read their canonical specs from `.claude/agents/`. Delegate to them with `invoke_subagent` using their exact `TypeName`, then end your turn without further tool calls so their reply arrives before continuing.
- **Shared plans**: Keep reading and writing feature plans in `.claude/plans/<slug>.md` so a feature planned in Claude Code can be implemented in Antigravity and vice versa.
- **Plan presentation**: Whenever `.claude/commands/feature-plan.md` says not to use Plan Mode (`EnterPlanMode`/`ExitPlanMode`), in Antigravity do not create a `RequestFeedback` plan artifact — write `.claude/plans/<slug>.md` and print the plan as normal chat markdown so the user can edit inline or directly in the file.
- **Dev server launch configs (`.claude/launch.json`)**:
  - `nextjs-dev`: run `npm --prefix GaztaindiGrill-NextJS run dev` via `run_command` (`IsDaemon: true`).
  - `nextjs-dev-fake-grill`: run `$env:MQTT_HOST = 'localhost'; npm --prefix GaztaindiGrill-NextJS run dev` via `run_command` (`IsDaemon: true`).
  - App URL in dev: `http://localhost:3000/api/ingress/parrilla/`. Never run `npm run build` while `npm run dev` is up; use `npm run typecheck` instead.
- **Maintaining parity**: If a new command or agent is added under `.claude/`, add the matching thin wrapper under `.agents/skills/` or `.agents/agents/` without modifying Claude's files unless asked.
