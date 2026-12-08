# Running-program state (in memory)

The goal is to have the **full details of the running program** (name, steps, current step) to draw them in the UI, even when the user opens the app halfway through a cook.

## How it works today: no cache, a retained message

The solution is not a cache with invalidation, nor a details request to the ESP32, nor an API query. It is a single property of the MQTT protocol:

> The ESP32 publishes the **whole** program on `grill/{id}/status/program/current` **with the `retain` flag**.

The broker keeps the last retained message of that topic and hands it automatically to any client as soon as it subscribes. A new client gets the whole program without asking for anything.

```mermaid
sequenceDiagram
    participant E as ESP32
    participant B as Broker
    participant C as New client

    E->>B: grill/0/status/program/current (retain=true)<br/>{ isRunning, name, programId, currentStepIndex, steps[] }
    C->>B: subscribe grill/+/status/program/current
    B-->>C: delivers the retained message
    Note over C: Full UI, zero extra requests
```

## Implementation

`src/contexts/RunningProgramsContext.tsx` is the whole mechanism:

- A single wildcard subscription, `grill/+/status/program/current`, covers both grills.
- The state is `RunningPrograms`: `{ 0: RunningProgram | null, 1: RunningProgram | null }`.
- `parseGrillIndex(topic)` takes the index from the topic to know which grill the message belongs to.
- If `{ "isRunning": false }` arrives, that grill's entry is set to `null` — and if it was already `null` the previous state is returned as is, to avoid a useless re-render.
- If `isRunning` is `true`, the payload **is stored whole**: it is exactly what the UI needs.

Consumers: `isProgramRunning(programId)` (is this program running, and on which grill?) and `isAnyProgramRunning()`.

### Why the subscription order matters

`useMqtt.subscribe()` registers the local handler **before** calling `client.subscribe()`. This is deliberate: the retained message arrives right after the subscription is acknowledged, and with the opposite order the one message that makes all this work would be lost.

## Payload contents

Published by `ProgramManager::publish_program_status()` in the firmware:

```json
{
  "isRunning": true,
  "name": "Txuleta",
  "programId": 123,
  "currentStepIndex": 1,
  "referenceType": "absolute",
  "steps": [
    { "position": 40 },
    { "time": 300 },
    { "action": "flip" },
    { "position": 20, "stepStartUnix": 1755781200 }
  ]
}
```

- A step's fields with no value are **omitted**, not sent as `null`.
- `hold` appears **only while a `temperature` step holds a temperature**, and it outlives that step: regulation goes on through the wait steps that follow. It is `{ "temperature": 180, "band": 5, "status": "..." }`, with `status` one of `reaching` (looking for it), `holding` (inside the band), `fire_too_weak` (grill at its lowest height and still below), `fire_too_strong` (at 100 % and still above), `not_reached` (the step ran out of time and the program moved on) or `sensor_failed` (no thermocouple reading; the grill does not move). It is republished when the status changes, never on every correction. The client shows it as a fixed line in the execution panel, with no toasts.
- `positionAnchor` appears **only in `relative` programs**: it is the height (0-100) the firmware adds its steps to, the one the grill had when the program started. The client uses it to simulate the steps left and warn about those that will not do what they say; without it the client would have to assume the anchor is the current height, which mid-run it no longer is.
- `stepStartUnix` (UTC start timestamp) appears **only on the current step**. It is what lets the remaining time be computed correctly even if the client has just connected: without it the client would have to assume the step started when the message arrived.
  The client uses it only on **wait steps**: the current step's row shows the time left as "m:ss", subtracting from the step's `time` what has elapsed by the tablet's clock (`useSecondsSince`). If the value is below `1000000000`, the ESP32 has not synced NTP yet and it is seconds since boot, so nothing is shown.

## Cleanup

- When the program ends or is cancelled, the firmware publishes `{ "isRunning": false }` (also retained) and the context sets the entry to `null`.
- The retained message survives an ESP32 reboot. So that no ghost program is left, the firmware rewrites it at boot, when it reconnects to the broker and when it rejects a `cancel` or `skip_step` with `no_program_running`.
- The state lives in the browser's RAM: reloading the page clears it, and the subscription refills it on its own with the retained message.
- There is nothing to invalidate. If a program is **edited** in the API while it runs, the change does not affect the run in progress: the ESP32 runs the copy it received over MQTT and holds in RAM, which is precisely the version being cooked.
- The other way round too: editing a step from `/control` with `action/program/edit_step` changes only that copy in RAM, and the ESP32 republishes the retained message with the new step. The program saved in the API never hears of it.

## Historical note

Earlier versions documented a *cache miss* flow with the topics `get_running_program_details` / `running_program_details_response`. **That no longer exists**, neither in the firmware nor in the client. The firmware does keep `grill/{id}/action/request/program_status`, which forces the state to be republished, but the client does not use it: with the retained message it has no need to.
