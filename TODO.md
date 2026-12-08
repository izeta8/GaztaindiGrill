# TODO

## 0. To try after flashing the ESP32

The full firmware list is in "To try at the farmhouse" in the root `CLAUDE.md`
(items 1-14). What depends on Home Assistant, set up in `gaztaindi-infra`:

- **Program finished alert.** Start a short program (a 10 s wait): when it ends on its own,
  every phone gets «Programa amaitu egin da: <name>». Cancelling it does not alert.
- **Disconnection alert.** With a program running, unplug the ESP32's network cable:
  «Parrilako ordenagailua ez dago sarera konektatuta» arrives (it takes as long as the broker's
  keepalive). Plugging it back in clears the alert. With no program running it does not alert.
- **HA's `input_boolean`s.** `input_boolean.parrilla_0_programa_en_marcha` (and grill 1's) turn
  on when a program starts and off when it ends, is cancelled, on the emergency stop and after an
  ESP32 reboot.

## 1. Temperature — in order, unblocked by the thermocouple

Each item depends on the previous one. All of it is for grill 0 only: it is the only one with a thermocouple.

The thermocouple measures its own temperature, not the air's or the embers': it is a radiation
index, repeatable on this grill but not comparable with a thermometer. It is good for cooking
as long as it is not treated as calibrated degrees.

1. **Read the thermocouple in the firmware — DONE.** `HardwareManager` creates the `Adafruit_MAX31855`
   only on grill 0, `GrillSensor::get_temperature()` returns -1 with no thermocouple, a failure is
   reported only once over MQTT and the reading uses a single interval,
   `TEMPERATURE_UPDATE_INTERVAL`.

2. **Show the temperature on the web — DONE.** It shows above the left grill in the
   3D model on `/control`.

3. **Characterize the sensor with the grill lit.** No code, but without this data the
   following items are tuned blind:
   - How long it takes to settle after a height change (~30 s expected).
   - How noisy the reading is at rest.
   - What values it gives at several heights, with fresh embers and with old embers.

   This gives the values of the `TEMPERATURE_*` constants in `GrillConstants.h` and the
   reading interval.

4. **Live temperature chart.** On embers the curve says more than the number: whether it is going up or
   down. Volatile, on the client, with what arrives over MQTT since the page was opened. It also
   helps with item 3.

5. **Temperature steps — DONE, not tried with fire.** A `temperature` step brings the
   grill to that reading and holds it while the embers die down, in 2 % steps with a 10 s
   wait between corrections. See `ARCHITECTURE.md` §8 and `.claude/plans/temperature-steps.md`.
   Flashed on 2026-10-03; it still has to be tried with fire at the farmhouse: it is in the section at
   the top of the root `CLAUDE.md`.

   The same control as a **manual command** is still pending: `handleSetTemperature` in
   `useGrillCommands.tsx` still shows a "not implemented yet" notice.

## 2. Temperature — later, they depend on the above

- **Temperature alerts outside the app.** A Home Assistant notification to the phone when the
  temperature goes out of range. The program finished and disconnection ones are already done (item 0).

- **Cooking history.** A new API table: program, user, start/end and sampled temperatures.
  A base for repeating what went well and for debugging failed runs. With this,
  item 4's chart can become persistent.

## 3. The rest

- **Total time left in the program.** The sum of the per-step counters. It can be added now that
  wait steps exist, because movement steps no longer carry time. With temperature steps
  the total stops being exact: only wait steps count.

- **Recovery after an ESP32 reboot.** Persist the running program in NVS (`programId`,
  step, `stepStartUnix`) and at boot publish that one was half done, to resume or abort it.
  Today a reboot cancels the program: the UI already drops it (the firmware publishes `isRunning: false`
  at boot), but the grill just stays still without telling anyone it was cut off.

- **Settings configurable from the web.** Better after item 1.3, once it is known which
  values make sense. Four values that are compiled in today and can only be got right by trying
  with the grill loaded, so changing them means reflashing:

  1. Rotor speed in manual (the slow PWM of `action/movement/rotation`).
  2. "Arrived" margins: `POSITION_MARGIN` is 0 and demands hitting the exact value,
     which with encoder noise can make the actuator oscillate. Also `ROTOR_MARGIN` and the
     regulator's `TEMPERATURE_*` (`BAND`, `STEP_PCT`, `SETTLE_MS`).
  3. `MOVEMENT_TIMEOUT`, which depends on how fast the actuator is.
  4. The sensor reading interval, 1.5 s today.

  They are stored in NVS and, if it is empty, fall back to today's compiled values. Contract: a
  retained `grill/config` with the current values and a command to change them.

  Left out on purpose: `CLEARANCE_PCT` and `ROTATION_MAX_DROP_PCT`, because the rotation guard
  depends on them; and the network and broker config, which cannot travel over the broker itself.
