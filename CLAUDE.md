# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## To try in real life

**The ESP32 was flashed on 2026-10-03 and again on 2026-12-06, but the new work has not been tried on the grill.**
If item 10 does not behave as described, the 2026-12-06 flash may predate `e43ce0f`: flash again.
What to try, with `mosquitto_sub -v -t 'grill/#'` watching:

1. **Temperature steps in programs** (the latest, see `.claude/plans/temperature-steps.md`):
   a program `[{temperature: T}, {time: 600}]` with T above the current reading lowers the
   grill in 2 % steps, waits 10 s between corrections and ends the step on entering T±5;
   during the wait it keeps correcting. On the right grill, the same program is rejected with
   `no_sensor`. The web shows the line "T ±5°C mantentzen" in the program panel on `/control` (it slides in when the program starts).
2. **Tune the regulator if it oscillates:** the figures are constants in `GrillConstants.h`
   (`TEMPERATURE_*`). Tuning order: raise `TEMPERATURE_SETTLE_MS`, lower
   `TEMPERATURE_STEP_PCT`, and only at the end widen `TEMPERATURE_BAND`.
3. **Turning the short way** (`a450bd7`): from 0°, asking for 200° must go through 359, 358, 357...
4. **`set_pose` and the safety floor** (`213dba8`, `d92f514`): with the rack at 90°,
   `set_position 0` stops at 60 %; `set_pose {40, 90}` from 20 % goes up, turns and ends at 60.
5. **Stopping a `set_pose` by hand:** start it from the modal, stop it with the controls' middle
   button halfway through the turn, then send another `set_rotation`. It used to give `rotor_busy` forever.
6. **Turning towards flat does not go up:** with the rack at 20° and at 16 %, `set_rotation 0` turns without
   changing the height; from 0° to 90° from 20 % it still goes up to 60 %, and from 20° to 60° it goes up to 52 %.
7. **Editing a running step**: with a program in a wait, change it from
   the pencil on the wait in the program panel on `/control`: the wait starts again with what you enter (entering 10 s
   leaves "Itxaronaldia: 10s" and the countdown at 10) and the program saved in the API does not change. Edit a future step and check it runs with the new value.
8. **Proportional tilt floor** (`3df86a7`): with the rack at 0 %, asking for 4° only goes up
   to 5 % (14 % before); at 90° it is still 60 %.
9. **Cancelling the dual matching** (`1a8f739`): ask for dual with the grills at different
   heights, press "Ezeztatu": they stop where they are, it goes back to single and the window closes on
   every phone.
10. **Meeting halfway** (`e43ce0f`): from 100 % and 20 %, on asking for dual the upper one goes down and
    the lower one goes up at the same time and they meet at 60 %. With the left one tilted, never
    below its floor.
11. **Programs with turns on the right grill** (branch `feat/no-rotor-program-guard`, not flashed yet):
    sending `grill/1/action/program/execute` a program with a `rotation` or `flip` step must
    reply `no_rotor` on `status/result` without moving anything (with temperature, `no_sensor`).
12. **`edit_step` with rules in the firmware**: editing from `/control` a wait under way and a future
    step still works as in item 7. A manual `edit_step` to a step already done, to
    an action or changing the type replies `step_not_editable` and the step does not change.
13. **Cancelling a program halfway through a turn** (`5563c84`): with a turn step or a `flip` under way,
    cancelling the program also stops the rotor. It used to keep turning until the emergency stop.
14. **Who-did-what events** (branch `feat/global-events`): with `mosquitto_sub -v -t 'grill/event'`,
    start, skip a step, edit, cancel and change mode from one phone with one user, and see on
    another phone with another user the toast with the name; it does not show on the first. A program that ends
    on its own publishes `program_completed`; the emergency stop, `emergency_stop` and `program_cancelled`.
15. **The program panel on a phone** (`feat/program-slide-panel`, web only): starting a program slides the panel
    in over the pads; a sideways swipe, the bar under the pads and "Kontrola" switch between them, and the step
    list still scrolls up and down. Holding a rotation pad and dragging sideways must not change view.
16. **AS5600 tilt sensor on GPIO 34** (branch `feat/as5600-rotor-encoder`, not flashed yet). Wire
    OUT→GPIO 34, VCC→3V3, GND→GND. Then, watching `grill/0/status/sensor/rotation`:
    - **Calibrate:** flash with `ROTOR_ZERO_DEG = 0` and `ROTOR_DIRECTION = 1` (`GrillConfig.h`). Turn
      with the clockwise pad: if the angle goes down, set `ROTOR_DIRECTION = -1`. Put the rack flat,
      write the angle shown into `ROTOR_ZERO_DEG` and flash again: flat must read 0 after a reboot too.
    - **Turns:** `set_rotation 90`, `180`, `0` stop within 3°; from 10°, asking for 350 goes through 0.
    - **Blind arc:** turn slowly by hand through the sensor's 0° (flat, if `ROTOR_ZERO_DEG` stayed near
      0) and note how many degrees the reading stays still. Decide then whether it is worth fixing
      (TODO.md). If a flip stops halfway with "the tilt stayed at ... while turning", raise
      `ROTOR_STUCK_MS`.
    - **Faults:** pull the OUT wire: within half a second the log says "readings are noise",
      `set_rotation` replies `encoder_not_answering` and `set_position 0` stops at 60 %. Plug it back
      and it turns again.

The `/control` pads with the real movement (`af73a6d`) are already tried.

Once everything is tried, delete this section.

## What this repository is

**GaztaindiGrill** is a monorepo: a remotely-controlled grill (ESP32) driven over MQTT from a Next.js app that also serves the REST API persisting cooking programs. It holds every part of the ecosystem in one git history — firmware and web app. Each project below has its own CLAUDE.md with project-specific commands.

## Layout

| Path | Role | Stack |
|---|---|---|
| `GaztaindiGrill-ESP32/` | Firmware running on the ESP32 that physically drives the grill (vertical position, rotation/tilt, temperature, cooking programs). | C++ / Arduino framework / PlatformIO |
| `GaztaindiGrill-NextJS/` | Web app: the pages that control the grill in real time and manage programs, plus the REST API under `src/app/api/` (CRUD for programs, categories and users on MariaDB). | Next.js 15 / React 19 / TypeScript / Drizzle |
| `hardware/` | 3D-printed parts, one folder per assembly (`as5600-encoder/`: the rotation encoder of grill 0), each with its `.blend`, final `.3mf` and a README holding its state. | Blender / Elegoo Centauri Carbon 2 |

The FastAPI service `GaztaindiGrill-API/` and its Home Assistant add-on were removed once the web stopped being a static export: the API only existed apart because the HA Apache add-on could serve nothing but static files.

### Deploying the web

The web runs as a Docker container on a Proxmox LXC in the home lab (CT 103, port 3000), and people open it through Home Assistant: the "Ingress" integration (HACS) proxies it at `/api/ingress/parrilla/` with HA's login, from the LAN and from outside alike. MariaDB and Mosquitto stay as Home Assistant add-ons, reached over the LAN. `GaztaindiGrill-NextJS/docs/deploy.md`
is the whole runbook (LXC, Docker install, first deploy, updates, troubleshooting).

- `next.config.ts` sets `output: 'standalone'`; the multi-stage `Dockerfile` copies only `server.js`, the traced `node_modules` and the static files. `compose.yml` starts it with `restart: unless-stopped`, its variables from `/etc/gaztaindigrill-web.env`, and the healthcheck hits `/api/ingress/parrilla/api/health`.
- **`basePath` is `/api/ingress/parrilla`** (`src/constants/basePath.ts`), because the ingress proxy forwards that path unchanged. Next adds it to links and its own files; `fetch()` and files loaded by URL (model, HDRI, font) go through `withBasePath()`. In dev the app is at `http://localhost:3000/api/ingress/parrilla/`.
- **Every setting is read by the server at runtime**, from `/etc/gaztaindigrill-web.env` on the server (`.env.local` in dev): `DB_*` for MariaDB and `MQTT_*` for the broker. None is `NEXT_PUBLIC_*`, so the image holds no host or credential and a change needs a restart, never a rebuild. The root layout calls `connection()` so pages render per request instead of freezing the build's environment.
- Deployment: a merge to `main` runs lint, typecheck and build on GitHub (`.github/workflows/web.yml`), then a self-hosted runner on CT 103 runs `docker compose up -d --build --wait`. The image is built on the CT and tagged with the commit SHA; no GHCR. Variables live in `/etc/gaztaindigrill-web.env`. See `docs/deploy.md`.
- Home Assistant's IP has come from DHCP and changed more than once; `DB_HOST` and `MQTT_HOST` break when it does, so give it a fixed one.

`GaztaindiGrill-NextJS/homeassistant/ingress.yaml` is the HA configuration that serves the web and the broker's WebSocket through HA (pasted into `configuration.yaml` by hand). With `MQTT_HOST` empty, the page reaches the broker on its own origin at `MQTT_PATH` (`/api/ingress/parrilla/mqtt`), so MQTT also goes through HA. That path is not the app: `compose.yml` puts nginx (`nginx.conf`) in front of the web on port 3000, which sends it to the broker's WebSocket listener. It has to share the web's single ingress entry, because a second entry needs its own cookie and the browser never gets it.

## System architecture (cross-project)

```mermaid
flowchart TB
    WEB["<b>Web Client</b><br/>GaztaindiGrill-NextJS<br/>(runs in the browser)"]
    API["<b>Next.js server</b><br/>Docker on the home lab<br/>pages + /api routes"]
    DB[("MariaDB<br/>programs / categories / users")]
    BROKER{{"<b>MQTT Broker</b><br/>Mosquitto"}}
    ESP["<b>Firmware</b><br/>GaztaindiGrill-ESP32<br/>grill/0 + grill/1"]

    WEB -->|"HTTP: pages, and CRUD on /api<br/>programs + categories + users"| API
    API -->|"SQL through Drizzle<br/>mysql2 pool"| DB
    API -.->|"MQTT_* settings in the page"| WEB

    WEB -->|"MQTT over WebSocket (ws/wss)<br/>grill/{id}/action/...<br/>payload { value, requestId }"| BROKER
    BROKER -->|"commands"| ESP
    ESP -->|"MQTT over TCP<br/>grill/{id}/status/... (retained)<br/>grill/{id}/status/result (not retained)<br/>grill/connection (LWT), grill/time"| BROKER
    BROKER -->|"telemetry, command results,<br/>program + mode state"| WEB
```

- **HTTP** to `/api` is used *only* for CRUD on programs, categories and users, called from the browser on the page's own origin. The server is not in the real-time control loop.
- **MQTT** is used for *everything else*: manual movement/rotation commands, program execution, sensor telemetry, mode switching, and connection status (LWT). This happens directly between the browser and the ESP32 — the Next.js server does not relay these messages and holds no MQTT connection. It only tells the browser where the broker is: `MQTT_HOST` and the rest, read from its environment (`src/server/mqttConfig.ts`). An empty `MQTT_HOST` falls back to the host the page was served from.

## Source of truth for the MQTT contract

**`GaztaindiGrill-ESP32/lib/Grill/GrillConstants.h`** is the authoritative definition of every MQTT topic, payload string, error code and protocol constant. When implementing or debugging anything MQTT-related:

1. Check `GrillConstants.h` first.
2. Cross-check against `GaztaindiGrill-NextJS/src/constants/mqtt.ts` (the frontend's mirror of the topics and payloads) and `GaztaindiGrill-NextJS/src/constants/commandErrors.ts` (the frontend's mapping of the firmware's `ERROR_*` codes to Basque display text).
3. `GaztaindiGrill-NextJS/docs/mqtt.md` is the prose version of the same contract — full topic tables, the request/response envelope, retained-vs-not semantics and the main flows. It was rewritten against the code, so it is accurate, but it is still a *copy*: on any disagreement, `GrillConstants.h` wins.

The contract is duplicated between C++ and TypeScript with nothing enforcing agreement — use the `mqtt-contract-auditor` agent (see below) rather than eyeballing it.

### Topic prefix convention (differs per side — easy to get wrong)

- **Firmware** stores global topics *with* the `grill/` prefix baked in (`TOPIC_LWT = "grill/connection"`) but per-grill topics *without* any prefix (`TOPIC_CMD_PROG_EXECUTE = "action/program/execute"`), prepending `grill/{id}/` at publish time.
- **Frontend** stores *every* topic bare (`LWT: 'connection'`, `EXECUTE: 'action/program/execute'`) and interpolates the prefix at each call site, as a template literal. There is **no central topic-building helper**; the prefix is retyped at ~15 call sites, so a wrong prefix is a per-call-site bug, not a constants bug.

So identical-looking constants in the two files are not directly comparable — compare the *resulting full topic*.

Structure: global topics are flat (`grill/connection`, `grill/restart`, `grill/time`, ...); per-grill topics are namespaced `grill/{id}/...` where `{id}` is `0` or `1` (`NUM_GRILLS = 2`), split into `action/...` (client → ESP32 commands) and `status/...` (ESP32 → client telemetry).

### Request/response envelope

Commands are no longer fire-and-forget. Every command the client sends is wrapped as `{ "value": <payload>, "requestId": "<uuid>", "user": "<name>" }`, and the ESP32 answers on `grill/{id}/status/result` (QoS 1, **not retained** — it is a reply, not state) with `{ requestId, command, ok, error? }`. Errors are machine codes owned by the firmware (`invalid_json`, `no_steps`, `no_rotor`, `rotation_out_of_range`, `rotation_unsafe`, `rotor_busy`, `mode_change_denied`, `no_program_running`, `encoder_not_answering`); the display wording lives in the client so rewording never requires reflashing. The sentinel `requestId` `"EVERYONE"` means the answer is broadcast to every connected client rather than correlated to one request.

`user` is optional and only feeds **`grill/event`** (not retained): once the firmware applies an order it publishes `{ type, user?, grill?, program?, step?, mode? }` there. The web shows other people's events as toasts (`GrillEventToasts`), and Home Assistant alerts phones from `program_completed`. The types and when each fires are in `docs/mqtt.md` (flow 6).

## Per-project documentation

Each project's own docs are more detailed than this overview — read them before making changes in that project:

- `GaztaindiGrill-ESP32/ARCHITECTURE.md` — class structure (Grill, ProgramManager, MovementManager, GrillMQTT, HardwareManager...), the multi-user state-sync flow, and LWT-based disconnect handling. `GaztaindiGrill-ESP32/TODO.md` carries known bugs with detailed reasoning — read it before touching encoder or program-execution code.
- `GaztaindiGrill-NextJS/docs/mqtt.md` — the full MQTT contract in prose: topic tables, the `{ value, requestId }` envelope, error codes and the main flows. `docs/cache.md` — how a client that connects mid-cooking gets the whole running program (short version: the retained `status/program/current` topic, not a cache). `docs/api.md` — the REST contract and how the `/api` routes are layered. `docs/database.md` — the MariaDB schema. `docs/deploy.md` — the home lab runbook.
- `hardware/AGENTS.md` — rules for the 3D-printed parts, shared by every AI tool. `hardware/README.md` — printer, ASA profile, measured tolerances, support-free design rules, slicing. `hardware/<assembly>/README.md` — that assembly's parts, printing state, what is left and its change log.

## Conventions worth knowing

- **One branch covers a whole feature.** Before the monorepo this meant creating and remembering to merge the same branch name in three separate repos by hand; now it's just a branch, same as any other project.
- **Two languages: the web UI is Basque, everything else is English.** Every text visible in the web UI is **Basque** (page copy, buttons, toasts, modals, API messages, `commandErrors.ts` wording) — never Spanish or English. Everything else is **English**, in every project: code comments, identifiers, log strings, commit messages, the docs (`docs/`, `ARCHITECTURE.md`, `TODO.md`, `hardware/` READMEs) and the agent instruction files. Docs quote UI text as it appears, in Basque. Plenty of Spanish comments predate this rule — translate them when you are already editing that code, don't sweep the repo for them.
- **New code copies the file it lands in.** Before writing anything, read what is already around it and match it: comment density, naming, spacing and brace style, how errors are returned, how things are named in Basque or English. The surrounding file wins over any habit brought in from outside — a change should be hard to spot as new.
- **Comments are short and plain.** One line unless the code truly needs two. Write simple English that any developer on the team can scan at a glance — no idioms, no build-up, no restating the line below. Give the fact or the constraint and stop. If it takes a paragraph, it belongs in the plan file or the commit body, not above the code.
- **Do not comment what the code already says.** A comment earns its place only when it carries something the code cannot: a constraint, a hardware quirk, a reason a tempting alternative was rejected. Obvious code gets none — if the neighbouring lines are bare, the new lines are bare too. Never narrate a change ("added to fix X", "now also handles Y"); that is what the commit message is for.
- **Commits follow Conventional Commits** in English, lowercase after the prefix, describing the behaviour change rather than the file touched: `feat: let programs run their positions relative to the starting point`, `fix: replace curl with a Python OTA uploader in platformio.ini`, `docs: update TODO.md`. Prefixes in use: `feat`, `fix`, `docs`, `refactor`, `chore` (repo-maintenance work rather than product behaviour).
- **A commit can span projects when the change genuinely does** — e.g. a new MQTT error code touching both `GaztaindiGrill-ESP32/lib/Grill/GrillConstants.h` and `GaztaindiGrill-NextJS/src/constants/commandErrors.ts` is one behaviour change and reads better as one commit now that it's possible. Still prefer one concern per commit; don't bundle unrelated work across projects just because the repo allows it.
- **Program steps schema** is shared between firmware and web. A step does **one** thing: `action`, `temperature`, `position`, `rotation` or `time` — and `time` alone means a *wait step*, not a delay tacked onto a movement. Movement steps carry no time and advance as soon as they arrive. Units: time in seconds, temperature in °C, position 0-100 (a signed offset in relative programs), rotation 0-359 (the firmware ignores 360 and above; the step form stores 356 and above as 0). The program also carries `referenceType` (`absolute` | `relative`). The firmware resolves the type in that order (`ProgramManager::start_current_step()`) and skips a step that has none of them. The API stores the step array as `steps_json` (a JSON column, which MariaDB keeps as `LONGTEXT`); the frontend treats it as serialized JSON too — don't assume it's structured/typed at the DB level.
- **The firmware's movement rules are copied in the web client.** `GaztaindiGrill-NextJS/scripts/fake-grill.mjs` follows them too. `GaztaindiGrill-NextJS/src/utils/rotation.ts` mirrors `MovementManager`'s safety floor and turn rules, and `src/utils/programSimulation.ts` mirrors how `ProgramManager` runs each step, for the position modal, the program simulator and the step modal's 3D preview. Nothing checks they agree: change `MovementManager` or `ProgramManager` and update those three files in the same commit.
- **API request bodies use camelCase** (`stepsJson`, `userId`, `categoryId`) while **API responses and the DB schema use snake_case** (`steps_json`, `user_id`, `category_id`). It is what the old FastAPI service sent, and the `/api` routes kept it so the pages did not change (`GaztaindiGrill-NextJS/docs/api.md`) — don't "fix" it in one layer without checking the other.
- **No automated test suites exist in any of these projects.** NextJS `package.json` has no test script; `GaztaindiGrill-ESP32/test/` holds nothing but the PlatformIO placeholder README. Verification is manual: flash to hardware and watch serial/MQTT traffic, exercise the UI in a browser, hit the API directly. Do not claim a change is "tested" — say how it was verified.
- None of these projects use Cursor or Copilot rule files (`.cursorrules`, `.github/copilot-instructions.md`) — this CLAUDE.md set is the AI-assistance documentation layer for the ecosystem.

## Tooling (`.claude/`)

### The feature workflow

The normal path for anything bigger than a one-liner is four commands, in order. Each ends by naming the next, so there's never a guess about what to run.

| Step | Command | What it does |
|---|---|---|
| 1 | `/feature-plan <what you want>` | Reads the affected projects and docs, then writes a numbered plan of atomic, independently-committable tasks to `.claude/plans/<slug>.md`, then creates and switches to the feature branch it names. Plans only — never writes code. Edit the file directly to correct the plan. |
| 2 | `/feature-implement [n]` | Implements **one** task, verifies it (`pio run` / `npm run lint` — there are no test suites), stages exactly that task's files and proposes its commit message as a runnable command. Stages; never commits. Repeat per task. |
| 3 | `/docs-sync` | Diffs the branch, maps changed paths to the docs that describe them, updates those docs against the real diff, stages them with `docs:` messages. |
| 4 | `/commit` | Lands everything. |

Steps 2 and 3 deliberately stop after each unit of work instead of batching: the point is that reviewing a staged diff stays cheap.

### Everything else

| What | Use it for |
|---|---|
| `/commit [firmware\|next\|all]` | Groups the diff into atomic commits, proposes Conventional Commit messages, commits what you approve. The scope filters by path prefix within this one repo; defaults to everything. Usable standalone, without the workflow above. |
| `mqtt-contract-auditor` agent | Read-only diff of the MQTT contract between `GrillConstants.h` and the frontend's `constants/mqtt.ts` + `commandErrors.ts` + call sites. Run it after touching any topic, payload or error code. |
| `commit-splitter` agent | Reads a diff and returns a commit plan. Invoked by `/commit`; rarely useful standalone. |

## Working agreements

- **Never commit without being asked.** Staging and committing happen when the user runs `/commit` or says so explicitly — not as the tail end of a task.
- **Uncommitted work never blocks new work.** If the user changes direction with a dirty tree, follow them. Don't insist on committing, stashing, or "cleaning up" first, and don't refuse to start something new. Just keep track of what's pending.
- **Hardware changes are written down in the same turn.** The user switches between AI tools, and the READMEs in `hardware/` are the hand-off. Any relevant change to a part (geometry, slicing, a print that worked, failed or broke, a new tolerance) updates its `hardware/<assembly>/README.md` — state and a dated "Change log" entry — and, for lessons valid for every part, `hardware/README.md`. Details in `hardware/AGENTS.md`.
- **Features get their own branch, switched to by the agent.** `/feature-plan` creates `<type>/<slug>` from the current branch (normally `develop`) and switches to it, and `/feature-implement` makes sure it is still on it; a feature never lands on `develop` or `main` directly. Any other branch change is the user's call.
- **A branch merged into `develop` gets deleted.** Once a feature or fix branch is merged, delete it locally (`git branch -d`, never `-D`) and on `origin` if it was pushed (`git push origin --delete <branch>`), after checking `origin/develop` contains it. Only branches `git branch --merged develop` lists; never `develop` or `main`.
- **Shell commands you hand the user must be PowerShell 5.1**, unless they run on the home lab's Linux LXC (bash). PowerShell is what the Windows machine runs. `&&` is a parser error there — chain with `; if ($?) { ... }`, and tag the fence `powershell`. Same for `head`/`tail`/`which`/`touch`, which don't exist as such.

## Handing off between chats

The user opens a new chat for each task and moves between AI tools, so anything only in the chat is lost. **Write down what matters in the repo as you go**, in the file of that work:

- a feature or any other unfinished work: `.claude/plans/<slug>.md`;
- a 3D-printed part: `hardware/<assembly>/README.md`;
- things to try on the real grill: "To try in real life" at the top of this file.

What matters: the next step, the user's decisions and why, and what was tried and dropped and why. Not what git history already says.
