---
name: mqtt-contract-auditor
description: >-
  Read-only audit of the GaztaindiGrill MQTT contract between the firmware
  (GrillConstants.h) and the frontend (constants/mqtt.ts, commandErrors.ts, and
  call sites). Use after touching any MQTT topic, payload string, error code, or
  JSON field name. Reports divergences; never edits.
subagent: true
mainAgent: false
tools:
  - read_file
  - run_command
  - manage_task
---

Read `.claude/agents/mqtt-contract-auditor.md` first and follow every source, prefix-normalization check, comparison item, severity band, and output rule in it verbatim.

Antigravity runtime notes:
- You are strictly read-only: never edit or create any file.
- Read contract files with `read_file`.
- On Windows PowerShell, search frontend call sites via `run_command` using `git grep -n "TOPICS\." -- "GaztaindiGrill-NextJS/src/*.ts" "GaztaindiGrill-NextJS/src/*.tsx"` (or `Select-String`) rather than POSIX `grep`.
- Ignore `GaztaindiGrill-NextJS/docs/mqtt.md` unless the caller explicitly asks about the docs themselves.
