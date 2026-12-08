# Firmware architecture - GaztaindiGrill

This document describes the software architecture of the GaztaindiGrill ESP32 microcontroller. It is meant as a maintenance guide and a reference for future changes.

## 1. Class structure and separation of responsibilities

The firmware follows an object-oriented design to separate responsibilities and make it easier to maintain. The main classes are:

-   **`GaztaindiGrill.cpp` (main file):**
    -   The application's entry point (`setup()` and `loop()`).
    -   Handles the primary connections (network and MQTT).
    -   Acts as the **main dispatcher**: in `loop()` it calls the updates of the main systems, and in the MQTT `callback` it routes messages to the matching `Grill`.

-   **`GrillSystem`:**
    -   Container class that manages the set of all grills (`Grill`). Here it creates and keeps the 2 `Grill` instances.

-   **`Grill`:**
    -   Represents a single grill. It acts as a **Facade** that simplifies talking to the subsystems.
    -   Receives the MQTT commands (e.g. `action/program/execute`) and delegates them to the right manager (e.g. `ProgramManager`).

-   **`ProgramManager`:**
    -   **The brain of program execution.** Holds the state machine (`ProgramState`, `StepState`) that drives a program step by step.
    -   Reads the program JSON and turns it into a sequence of actions. Each step is **one thing only**, and `start_current_step()` decides which in this order: `action`, `temperature`, `position`, `rotation`, `time` (wait). A step with none of those fields is skipped.
    -   Keeps the current program's state **in RAM** (it does not survive reboots in the current version).

-   **`MovementManager`:**
    -   Responsible for all physical movement: linear actuator (position) and rotation motor (tilt).
    -   Hosts the **rotation headroom guard** described in §6.
    -   Every motor start or stop goes through its six basic functions (`go_up_raw()`, `go_down_raw()`, `stop_lineal_actuator_raw()`, `rotate_clockwise()`, `rotate_counter_clockwise()`, `stop_rotor()`), which record what each motor is doing. `publish_movement_state()`, on every loop pass, publishes it retained on `status/movement/vertical` and `status/movement/rotation` only when it has changed, so the web's control pads reflect the real motor even when a program, the dual matching or another user moved it.

-   **`GrillMQTT`:**
    -   A wrapper that simplifies talking to the MQTT broker. It centralizes the logic to publish and subscribe to topics, parse them, etc.
    -   `parse_topic()` is what prepends the prefix: `grill/{id}/<action>` for a given grill, or `grill/<action>` when the index is `-1` (system instance).
    -   It also implements the request/response protocol described in §2.

-   **`DualModeCoordinator`:**
    -   Coordinates both grills when the system is in `dual` mode (as opposed to `single`), including the joint recalibration that publishes `grill/reset_status`.

-   **`HardwareManager`, `GrillSensor`, `StatusLed`:**
    -   Low-level classes that abstract direct interaction with the hardware (sensors, motors, LEDs).

## 2. Command protocol: request / response

Commands are not fire-and-forget. Everything that arrives on an `action/...` topic comes wrapped as `{ "value": <payload>, "requestId": "<uuid>" }`, and the ESP32 replies on `grill/{id}/status/result` (QoS 1, **no retain**) with `{ requestId, command, ok, error? }`.

The flow inside the firmware:

1.  The dispatcher (`GaztaindiGrill.cpp`) calls `GrillMQTT::parse_request()`, which unwraps the envelope **only once**. If the payload is not JSON (a bare `mosquitto_pub`, an old client), it is still usable: it is treated as a plain `value` and given the sentinel `requestId` `EVERYONE`.
2.  The `GrillRequest` is passed **by reference** to the handler. It is a per-request value and not state inside `GrillMQTT` on purpose: `client.loop()` can deliver several messages in the same iteration, and a "current id" class member would end up replying to the wrong client.
3.  **Success is whatever did not fail.** Handlers only write their rejections (`reply_error()`); on return, the dispatcher calls `reply_ok_if_unanswered()`, which replies `ok` if nobody answered.
4.  `defer()` marks the request as answered without answering: it is for results decided in a later `loop()` iteration (the mode change), which will reply with `reply_to()`.
5.  A request with id `EVERYONE` gets **no** automatic ok: it means nobody is waiting. This is what stops the ESP32 from answering itself when, at boot, it reads back its own retained topics (`current_mode`, `reset_status`).

The error codes (`ERROR_*` in `GrillConstants.h`) are machine codes, never UI text: the text lives in the client, so rewording a message does not mean reflashing the grill.

### Events: who did what

The envelope can also carry `user`, the name of whoever sent the order; `parse_request()` keeps it in `GrillRequest.user`. When an order is really applied, the firmware says so on `grill/event` (no retain) with `GrillMQTT::publish_event()`:

- `ProgramManager`: `program_started` at the end of `execute_program()`, `program_cancelled` in `cancel_program()` (the `cancel`, an `execute` on top of another program and the emergency stop all go through it), `program_completed` when `update_program()` runs out of steps, `step_skipped` and `step_edited`.
- `GrillSystem`: `emergency_stop`, and `mode_changed` in `set_system_mode()` when the change came from `request_mode_change`. `ModeManager` keeps the user next to the `requestId`, because the change is decided in another `loop()` iteration.

The full table is in `GaztaindiGrill-NextJS/docs/mqtt.md` (flow 6). The web shows these events as toasts and Home Assistant sends phone alerts from them.

## 3. State sync flow (multi-user)

This is the key flow that makes sure any client that connects can see the current state of a running program.

**Problem:** A new client (User B) connects and needs to know which program the grill is running, started by User A. It cannot ask the API, because the API could hold a newer version of the program than the one being cooked right now. The source of truth is the ESP32's RAM.

**Solution: a single retained topic.**

`ProgramManager::publish_program_status()` publishes the state on `grill/{id}/status/program/current` **with the `retain` flag**, and that message holds the **whole** program, not just the progress:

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

The broker keeps the last retained message and hands it automatically to any client as soon as it subscribes. **No details request is needed**: the new client has the full information the moment it connects.

Details that matter:

-   A step's empty fields are **omitted** from the JSON instead of being sent as `null`.
-   `stepStartUnix` is injected **only on the current step**: it is the UTC timestamp when that step started, and it is what lets a newly connected client compute the remaining time correctly instead of assuming the step started when it arrived.
-   `positionAnchor` is added **only in `relative` programs**: it is the `positionAnchor` that `execute_program()` took from the encoder, the height the steps are added to. The client needs it to simulate the steps left from where the grill is.
-   When nothing is running the payload is `{ "isRunning": false }`, also retained, which clears the state on every client.
-   The retained message survives an ESP32 reboot, so the firmware **rewrites** it at three moments besides each advance: at boot (`GrillSystem::initialize_system()`, before waiting for the reset), on every broker reconnection (`connect_to_mqtt()`) and when it rejects a `cancel` or `skip_step` with `no_program_running`. After a reboot that publishes `false`; after a network drop with no reboot, the real program still in RAM.
-   `action/program/edit_step` (`{ index, step }`) rewrites a step of the copy in RAM and republishes the retained message: changes are for that run only, they never go back to the API. `ProgramManager::edit_step()` checks there is a program and that `index` is inside the array, and rejects with `step_not_editable` a step already done, a running one that is not a wait, an action or a change of type (`step_kind()`, in `start_current_step()`'s order). Keeping the type is what stops an edit from putting on grill 1 a turn or a temperature that `missing_hardware()` would have rejected at execution. A wait under way starts again with the new time (`stepDurationStart` and `stepStartUnix` are reset), so what the user enters counts from that moment; a movement or temperature step already started carries on as it began.
-   There is `grill/{id}/action/request/program_status`, which forces a republication. The web client **does not use it**; it stays as a manual debugging tool.

> Earlier versions of this document described a request/response scheme with `get_running_program_details` and `running_program_details_response`. **That scheme no longer exists**, and neither do its topics.

## 4. Handling disconnections (system robustness)

To avoid "ghost states" on the clients (the UI showing a running program while the ESP32 is off), MQTT's **Last Will and Testament (LWT)** mechanism is used.

-   **On connect:** The ESP32 registers with the broker a "last will" on the **global** topic `grill/connection` (`TOPIC_LWT`): if it disconnects unexpectedly, the broker will publish `offline` there. It is a single topic for the whole system, not one per grill — both grills live on the same microcontroller, so they go down together.
-   **On disconnect:** The broker carries out the "will" and notifies every client.
-   **On the client:** The web app is subscribed to `grill/connection`. If it gets `offline`, it marks the grill as disconnected; if a command is sent in that state, it warns instead of failing silently. The LWT does **not** clear the running program: `RunningProgramsContext` does not look at `grill/connection`, so the panel stays visible (with the buttons disabled) until the ESP32 comes back and rewrites `status/program/current` (§3).
-   **Recalibration:** besides the LWT, `grill/reset_status` (retained) switches between `resetting` and `ready`. While it is `resetting` the firmware rejects any grill command with the error code `resetting`. When switching to dual, `DualModeCoordinator` moves both grills at once to the middle height (rounded up, and never below the left grill's tilt floor): the upper one goes down and the lower one goes up. Each stops when it arrives or overshoots; if inertia leaves them apart, the lower one goes up until they match. If an encoder does not answer, both stop and nothing goes down blind. The mode change does get through: asking for `single` halfway through `DualModeCoordinator`'s matching stops both actuators where they are, and the coordinator publishes `ready` when it sees it is no longer in dual, because otherwise the retained state would stay at `resetting`. `resetting` is published only once, when the matching starts.

## 5. Note on state persistence (future improvements)

**IMPORTANT:** The current firmware **does NOT save the execution state if the ESP32 reboots or loses power.**

-   **Effect:** a power cut **cancels** the program. At boot, the firmware publishes `{ "isRunning": false }` on both grills so no client keeps showing the lost program (§3).

-   **Design decision:** The logic that saved to the internal flash memory was removed to simplify the code and avoid wearing the chip out early with constant writes.

-   **Future (ideal) solution:** To resume precisely to the second, the right solution is to add a **FRAM (ferroelectric RAM)** chip to the circuit.
    -   FRAM allows constant, fast writes with no wear and is non-volatile.
    -   The future architecture would save the program JSON to flash once, and update the progress (`current_step`, `elapsed_seconds`) in FRAM every second.

## 6. Rotation headroom guard

The rack is 30 cm deep and turns on its central axis, so tilting it 90° lowers its edge by 15 cm. The linear actuator's full travel is also 30 cm, and at position 0 % the rack already reaches the embers: those 15 cm are **half the travel**.

With no guard, asking for a turn with the grill down puts the rack into the embers.

**What it does.** Before a turn with a target, `MovementManager` stores the current position, goes up to the height that particular turn needs, turns, and goes back to where it was.

```
IDLE ──(turn requested, too low)──► LIFTING ──(up)──► ROTATING ──(rotor stopped)──► RETURNING ──► IDLE
  └──(already enough headroom)─────────────────────► ROTATING ──► ...
```

The guard advances on every `loop()` iteration from `GrillSystem::handle_rotor_operations()`, which now only runs for grill 0.

**How far it goes up.** `min_safe_position(θ) = (50 + CLEARANCE_PCT)·|sin θ|`, rounded up: the 3 cm margin under the edge grows with the tilt just like the drop does, so at 4° it asks for 5 % and at 90° for 60 %, without jumping all at once when it starts to tilt. With one exception: within `ROTOR_MARGIN` of horizontal (0° or 180°) it returns 0, because no edge hangs down and the grill can go all the way down.

The height required is not the target angle's but the one of the **worst point of the arc travelled**, computed by `min_safe_position_for_turn()`. A 180° flip crosses 90° even though it starts and ends flat, so it asks for the maximum (`SAFE_ROTATION_POSITION_PCT`, 60 %); a 10° turn crosses nothing and from 20 % does not go up. Only what the turn makes worse counts: if no point of the arc hangs lower than the rack does now, it does not go up at all. A turn towards flat (20° to 0°, 90° to 0°) never goes up, even if the grill is below the floor of the angle it starts from.

**What it covers and what not.** It covers the four paths that go through `go_to_rotor()`: `action/movement/set_rotation`, `action/movement/set_pose`, a program's rotation steps and the `flip` action (via `turn_around()`). It does **not** cover manual turns (`rotate_clockwise()` / `rotate_counter_clockwise()`): those are given by someone looking at the grill, and holding them back with an automatic lift got in the way more than it protected. Nor does it cap normal vertical movements.

**Height and tilt together (`set_pose`).** `go_to_rotor()` accepts a final height: instead of going back to where it was, the manoeuvre ends where the command asks. If that height is already above what the turn requires, it goes straight up to it and saves the trip back. The floor is set by `go_to()`, so a low target with the rack tilted stays at the safe height. The handler rejects earlier with `rotor_busy` if a program or a movement is under way: the manoeuvre measures against the tilt it starts from, and overriding it halfway would leave it measuring against another.

**Interaction with programs.** `has_any_active_target()` counts the guard's state as well as the three targets. Without that, between the lift and the turn there is an instant when `targetPosition` is already cleared and `targetDegrees` is not set yet, and `ProgramManager::check_target_reached()` would call the step done halfway through the manoeuvre. With it, a step's time starts counting when the whole manoeuvre has finished.

**Skipping a step does not wait for the guard.** `action/program/skip_step` reaches `ProgramManager::skip_current_step()`, which clears the three targets, calls `reset_rotation_guard()` and stops actuator and rotor where they are, in any phase: going up, turning or coming back. Skipping halfway through a turn leaves the rack tilted, and the next step starts from there.

**Floor in `go_to()`.** A rack left tilted —after a `rotation` step, or after skipping a step halfway through a turn— would still hang below its axis, so `go_to()` raises any target to the current angle's `min_safe_position()` and writes it in the log. It covers `set_position`, a program's position steps and the guard's own calls, which already ask for heights above the floor. Manual movements (`up`/`down`) are still uncapped: they are given by someone looking at the grill. On grill 1 it is not checked, because it has no rotor encoder.

**If it cannot be made safe**, the firmware replies `rotation_unsafe`: either the position encoder does not answer when the command arrives, or the lift did not arrive within `MOVEMENT_TIMEOUT`. Since in the second case the reply comes late, the handler calls `defer()` and answers later with `reply_to()`.

> **Operating assumption:** the rotor encoder is incremental and `DeviceEncoder::begin()` sets it to 0 at every boot, with no homing. The firmware assumes that **the rack is horizontal at power-on**. No code checks it, but fixing it no longer needs a reboot: see §7.

## 7. Re-zeroing the rotor

Since `begin()` sets the zero at boot, what the grill calls 0° is the tilt the rack had when it was switched on. If it was mounted crooked, all of §6 measures against a wrong zero.

`grill/{id}/action/movement/reset_rotation` (no `value`) declares the current tilt as zero. `Grill`'s handler rejects before touching anything:

-   **`no_rotor`** on grill 1, which has no rotor.
-   **`rotor_busy`** if a program is running or `has_any_active_target()` is true. The §6 guard works out how far to go up from the **reported** angle; moving the zero halfway through a manoeuvre would leave it measuring against a frame that no longer exists.

**Why it publishes the 0 itself.** `GrillSensor::reset_rotor_encoder()` sets `lastRotorEncoderValue` to 0 and publishes `"0"` retained on `status/sensor/rotation` by hand, instead of leaving it to `loop()`'s `update_rotor_encoder()`. It has to, because `get_rotor_encoder_value()` treats a reading of 0 as a bad sample and returns the last good value: that way the retained topic would keep the old angle forever.

## 8. Temperature steps

The thermocouple is mounted at the rack's height and goes up and down with it. It does not measure the embers but what reaches the meat, so the programs' temperatures are written on that scale: they are not comparable with an infrared gun aimed at the charcoal.

**What a `temperature` step does.** `ProgramManager` starts a step-wise regulation:

-   It decides on the average of the last `TEMPERATURE_AVERAGE_SAMPLES` readings from `GrillSensor`, not on the last one.
-   Inside `TEMPERATURE_BAND` it moves nothing. Below it, it lowers the grill by `TEMPERATURE_STEP_PCT` (closer to the embers); above it, it raises it.
-   After each correction it waits `TEMPERATURE_SETTLE_MS` for the thermocouple to react. The wait counts from when the actuator arrives, not from when it starts.

The step ends the first time the reading enters the band. If it does not within `TEMPERATURE_REACH_TIMEOUT_MS`, the program carries on anyway: it never hangs on a fire that does not get there.

**Holding, not reaching once.** The regulation outlives the step that started it and goes on through the following steps, which is what makes up for embers that are dying down. It is stopped by:

-   a `position` step, because it asks for an explicit height;
-   another `temperature` step, which replaces it;
-   skipping the temperature step itself (skipping a later step does not stop it);
-   the end or cancellation of the program, and the emergency stop, which now cancels the running program so nothing moves the grill again after stopping it.

A `rotation` or `flip` step does not stop it: while `has_any_active_target()` is true (the turn or the §6 guard's lift) the regulation does not correct, and it resumes when that ends.

**Limits.** It moves with `go_to()`, so with the rack tilted it never goes below the §6 safe floor. If more heat is needed and it is already at that floor, or less and it is already at 100 %, it does not move and records it as `fire_too_weak` or `fire_too_strong`. With no thermocouple or encoder reading it does not move (`sensor_failed`).

**Tuning.** Every figure is a constant in `GrillConstants.h`. With a narrow band and a sensor that takes about 30 s to settle, if the grill keeps correcting, the order of tuning is: raise `TEMPERATURE_SETTLE_MS`, lower `TEMPERATURE_STEP_PCT` and, last of all, widen `TEMPERATURE_BAND`.
