# Read the rotor tilt from an AS5600 analog output

**Branch:** `feat/as5600-rotor-encoder`

## Context

Grill 0's tilt is read today by an LS7366R quadrature counter (`DeviceEncoder`, SPI CS on GPIO 5,
2400 pulses/turn). It is incremental: `begin()` sets 0 at boot, the firmware assumes the rack is
flat at power-on (ARCHITECTURE.md §6), and `action/movement/reset_rotation` (§7) exists only to fix
that zero without a reboot.

It is replaced by an AS5600 magnetic encoder read through its **analog OUT on GPIO 34** (ADC1,
works with the network up). Hardware facts settled on 2026-12-16:

- The module (white AYWHP board, 0x36) could not be burned to PWM: OTP stayed at 0x0000 after two
  `BURN_SETTING` attempts. It runs on the factory default: OUT = 0..VDD, linear over 0..360°.
  No I2C on the grill (no spare pins).
- Wiring: 3 wires over 3–4 m of twisted Ethernet cable. VCC→3V3, GND→GND, OUT→GPIO 34. DIR tied
  to GND, SDA/SCL/GPO open, R4 removed. 10 µF + 100 nF near the module.
- Bench: OUT matched the I2C angle (1864 mV read vs ~1809 expected, ~6°). Bench sketch with
  circular averaging: `../as5600-analog-test/src/main.cpp` (outside the repo).

What changes in behaviour:

- **Absolute**: the angle is right from boot. The zero is a constant (`ROTOR_ZERO_OFFSET_DEG`) set
  once on the real grill, so `reset_rotation` goes away.
- **Wrap**: OUT jumps 3.2 V → 0 V at 359°→0°, so samples are averaged on the circle (sin/cos).
- **Blind arc**: the ESP32 ADC (11 dB) does not tell apart readings below ~0.1 V or above ~3.1 V,
  so about ±11° around the magnet's physical 0° reads clipped. Not handled for now (see Decided).

The rest of the firmware reads the tilt only through `GrillSensor::get_rotor_encoder_value()`, so
`MovementManager` and `ProgramManager` do not change for the swap itself. `DeviceEncoder` stays: the
two linear actuators still use it.

## Tasks

### 1. ✅ Drop the rotor re-zero command

- Firmware: the `TOPIC_CMD_RESET_ROTATION` handler in `Grill.cpp`, the constant, and the
  `reset_rotor_encoder()` chain (`Grill`, `GrillSensor`, `HardwareManager`).
- Web: the zero button in `ControlColumn.tsx`, `handleResetRotation` in `useGrillCommands.tsx`,
  `RESET_ROTATION` in `src/constants/mqtt.ts`, the case in `scripts/fake-grill.mjs`.
- `docs/mqtt.md`: the topic row and its mention in the `rotor_busy` row.
- Until task 2 lands the LS7366R still zeroes at boot, so this commit stands on its own.
- **Files:** `GaztaindiGrill-ESP32/lib/Grill/{Grill,GrillSensor,HardwareManager}.{h,cpp}`,
  `GrillConstants.h`, `GaztaindiGrill-NextJS/src/app/control/components/ControlColumn.tsx`,
  `src/app/control/hooks/useGrillCommands.tsx`, `src/constants/mqtt.ts`, `scripts/fake-grill.mjs`,
  `docs/mqtt.md`
- **Commit:** `feat: drop the rotor re-zero command`
- **Verification:** `pio run`; `npm run lint`; `mqtt-contract-auditor` agent.

### 2. ✅ Read grill 0's tilt from the AS5600 on GPIO 34

- New `lib/As5600Analog/As5600Analog.{h,cpp}` (project-owned, next to `DeviceEncoder/`):
  - `begin()`: `analogSetPinAttenuation(pin, ADC_11db)`.
  - `update()`, once per loop pass from `GrillSensor::update_rotor_encoder()`: a burst of
    `ROTOR_ADC_SAMPLES` `analogReadMilliVolts()` reads (~25 µs each, no `delay()`), circular mean
    (sin/cos), cached. `get_angle()` returns the cache, 0–359.
  - mV → degrees: `mv / ROTOR_MV_SPAN * 360`, times `ROTOR_DIRECTION`, plus
    `ROTOR_ZERO_OFFSET_DEG`, wrapped to 0–359.
- `GrillConfig.h`: `PIN_ROTOR_ANGLE = 34`, `ROTOR_MV_SPAN` (~3200, the module's VDD),
  `ROTOR_DIRECTION`, `ROTOR_ZERO_OFFSET_DEG`. Removed: `PIN_SPI_CS_ROTOR_ENC`,
  `PULSES_ENCODER_ROTOR`, `DATA_INTERVAL_ROTOR`. `GrillConstants.h`: `ROTOR_ADC_SAMPLES`.
- `HardwareManager`: `DeviceEncoder* rotorEncoder` → `As5600Analog* rotorEncoder`.
- `GrillSensor::get_rotor_encoder_value()` loses the LS7366R "a reading of 0 is a bad sample" hack.
- **Files:** `lib/As5600Analog/*` (new), `lib/Grill/GrillConfig.{h,cpp}`, `GrillConstants.h`,
  `HardwareManager.{h,cpp}`, `GrillSensor.{h,cpp}`
- **Commit:** `feat: read grill 0's tilt from an AS5600 analog output on GPIO 34`
- **Verification:** `pio run`. Real check on the grill (CLAUDE.md "To try in real life").

### 3. ✅ Stop on a target near 0° by circular distance

- `MovementManager::handle_rotor_stop()` uses `abs(current - target)`: target 0 reached at 358°
  gives 358 and the rotor runs past it. Use the short-way distance, as `go_to_rotor()` already does.
  The LS7366R's 0 hack used to hide part of this.
- Update `scripts/fake-grill.mjs` / `src/utils/programSimulation.ts` only if they copy this check.
- **Files:** `GaztaindiGrill-ESP32/lib/Grill/MovementManager.cpp` (+ mirrors if needed)
- **Commit:** `fix: stop the rotor on targets next to 0 degrees`
- **Verification:** `pio run` (+ `npm run lint` if a mirror changes).

### 4. ✅ Rotor sensor fault: refuse turns, stop a turn under way

- Sensor-level (in `As5600Analog`): the burst's spread (circular variance, `1 - R`) above
  `ROTOR_NOISE_MAX` for `ROTOR_FAULT_MS`. A cut OUT wire leaves GPIO 34 floating and noisy.
  Then `get_angle()` returns `ENCODER_ERROR` until readings are clean again.
- Movement-level (in `MovementManager`): rotor driven but the angle unchanged for
  `ROTOR_STUCK_MS` → stop the rotor and log it (catches lost VCC, which reads as a rail, and a jam).
  Long enough to cross the blind arc at full PWM.
- With the angle unknown:
  - `set_rotation` and `set_pose` reply `encoder_not_answering` (code already in `GrillConstants.h`
    and `commandErrors.ts`: no new contract).
  - A program's rotation/flip step does not start (logged; the program moves on, as today when
    `go_to_rotor()` refuses).
  - `go_to()` takes the worst-case floor (`SAFE_ROTATION_POSITION_PCT`) instead of the tilt's.
  - `update_rotor_encoder()` publishes nothing (the last good value stays retained).
- **Files:** `lib/As5600Analog/As5600Analog.{h,cpp}`, `lib/Grill/MovementManager.{h,cpp}`,
  `lib/Grill/Grill.cpp`, `lib/Grill/GrillSensor.cpp`, `lib/Grill/GrillConstants.h`,
  `GaztaindiGrill-NextJS/docs/mqtt.md` (where `encoder_not_answering` is listed)
- **Commit:** `feat: stop and refuse rotor turns while the tilt sensor is faulty`
- **Verification:** `pio run`; `mqtt-contract-auditor` agent.

### 5. ✅ Docs

- `/docs-sync`: `GaztaindiGrill-ESP32/ARCHITECTURE.md` (§6 operating assumption, §7 goes),
  `GaztaindiGrill-ESP32/CLAUDE.md` (project-owned libs list), `TODO.md` (blind arc: measure it on
  the grill and decide), `hardware/as5600-encoder/README.md` "What is left" (only that section: the
  file has uncommitted work), and in the root `CLAUDE.md` "To try in real life": calibrate
  `ROTOR_ZERO_OFFSET_DEG`/`ROTOR_DIRECTION`, check the rotation, measure the blind arc. Item 5 of
  that list (pressing the zero button) goes.

## State

All five tasks are committed. **Flashed on 2026-12-17** with the module on jumper wires: the angle
is published and follows the shaft smoothly (85 → 224 in ~5° steps). Not calibrated yet.
2026-12-19: on a test mount of the printed parts, `ROTOR_ZERO_DEG = 153` (the user's "current point
= 0", uncommitted) and flashed: it reads 1. Direction not checked yet; the zero is redone once the
rack is mounted flat for real.

2026-12-19 measurements (zero 153, manual pad turns logged over MQTT):
- **Blind arc confirmed:** the reading stalls at ~201 and jumps to ~223 (sensor 354 → 16), about 22°,
  every turn. With this zero it sits just past rack 180.
- **Non-linear:** stops on the user's hand marks read 0 → ~10, 90 → 96, 180 → 187, 270 → 258,
  0 → 16 (pad coasting adds a few degrees). Near 0/90/180 it is right; near 270 it reads ~20° low.
  The reading also moves ~38°/s over rack 230–360 vs ~21°/s over 0–90 at constant PWM. The error sits
  in the half where OUT is low (sensor 0–153, 0–1.4 V).
- Open: ADC or magnet? Measure OUT with a multimeter at rack 270: ~0.56 V means the ADC is wrong,
  ~0.38 V means the field (magnet off-centre or PCB tilted). Either way a piecewise-linear table
  from measured points (every 45°) in `As5600Analog` would correct it.
- Multimeter at rack 270 (before re-seating): OUT = 0.5 V. Expected ~0.56 V for a true 270, and the
  ADC reported ~0.38 V worth: mostly the ADC, partly the field.
- The user then re-seated the PCB much better and asked for the current point as 0:
  `ROTOR_ZERO_DEG = 88` (uncommitted), flashed, reads 0. With this zero the blind arc falls around
  rack 261–283, i.e. on 270. Next: repeat the 0/90/180/270 check; if 270 matters, turn the magnet
  ~90° on the shaft to move the arc and re-zero.
- 17:32–17:42 log, rack still at its real 0, motor never driven: the reading sat at ~244 (not 0, so
  the magnet or PCB moved against the shaft since the zero of 88) and swung 226 ↔ 262 non-stop at
  ~6 Hz, ~38 publishes/s. Before the re-seat it was steady. Looks like mains hum (50 Hz aliased by the
  loop rate) on OUT from a bad contact (dupont GND/DIR/VCC) or a loose magnet. The noise fault did not
  trip: each 16-sample burst lasts ~0.5 ms and agrees with itself.
  Firmware idea if wiring is fine: spread each burst over 20 ms (one mains cycle) so hum cancels.
- 2026-12-19, later: the user fitted the housing lid (shaft held firmer) and re-seated the PCB again.
  Still rack read 304 with zero 88 and stayed put (one publish in 8 s): the swing is gone. New zero:
  `ROTOR_ZERO_DEG = 32` (uncommitted), flashed, reads 0/359. Blind arc now around rack 317–339.
  At rest it flipped 0 ↔ 359 non-stop; `As5600Analog::update()` now keeps the shown angle until the
  reading moves more than 1° (uncommitted, flashed): one publish in 15 s at rest.
- `set_rotation 90` from 0 went 350, 280... the long way: the reading now drops with
  rotate_clockwise() (the re-seated PCB flipped it), so `ROTOR_DIRECTION = -1` (zero 32 unchanged).
  The user wants no stop margin: `ROTOR_MARGIN = 0` (firmware, rotation.ts, fake-grill.mjs) and
  `handle_rotor_stop()` turns back when the reading passes the target. Hunting risk is in TODO.md.
  All uncommitted, flashed.
- The rack was physically at 90 (it read 92 with direction 1), so the reading was right and the
  motor had flipped: `ROTOR_DIRECTION` back to 1 and IN3/IN4 swapped in `HardwareManager.cpp`.
  Re-zeroed on the user's flat: `ROTOR_ZERO_DEG = 30`, flashed, reads 0. Uncommitted.
- 2026-12-20: lid on, the user calls the housing done. Reading and turns work, but 90 stops at 91
  (coast at full duty). The last 10° now run at PWM 160 (`ROTOR_APPROACH_DEG`, `ROTOR_PWM_APPROACH`),
  flashed, not tried. Blind arc with zero 30: around rack 319–341.
- `set_rotation 330` hunted back and forth (the reading skips the arc). A turn now turns back only
  once (`rotorTurnedBack`); a second pass stops it, so a target in the arc ends at its edge. Flashed,
  not tried.
- 2026-12-20, tried: turns every 90° stop on the angle and take the short way; 330 stops a few
  degrees off. The user accepts the blind arc where it is (that tilt is rarely set). Left: flip,
  reboot and fault checks (root CLAUDE.md item 16), then commits, /docs-sync and the PR.
- 2026-12-20: flip, reboot and the rest tried and working. Docs updated, merged into develop. Done.
  Old next step, kept for history:
once the printed housing is mounted: calibrate `ROTOR_DIRECTION`, `ROTOR_ZERO_DEG` and
`ROTOR_MV_SPAN` (root `CLAUDE.md`, "To try in real life", item 16), then the rest of item 16.

Wiring found on the bench: the expansion shield's V column is 5 V (jumper), and the W5500 needs it at
5 V (removing the jumper took the grill offline). So the AS5600's VCC comes from the shield's 3V3 pin,
not from V; OUT and GND go to S and G of the GPIO 34 row. Task 4 deviates from the plan in one point: the noise check lives in
`GrillSensor` (the library only reports `get_spread()`), and the stuck check only watches turns with
a target, so manual turns are never stopped by it. GPIO 5 (the old rotor LS7366R's CS) is not
touched any more (user): if that chip stays on the board, its CS rests on the ESP32's default pull-up.

## Decided

- **The LS7366R rotor path is deleted** (user, 2026-12-16): no dead code; going back means
  checking out `develop`. With one implementation an encoder interface would be dead weight too,
  so `HardwareManager` holds the AS5600 class directly.
- **GPIO 34.** The LS7366R only used GPIO 5 as its SPI chip-select; A/B went into the counter chip,
  not the ESP32. GPIO 5 has no ADC. Free ADC1 pins (work with the network up, input-only): 34, 35,
  36, 39. OUT goes to 34; GPIO 5 is left free.
- **`reset_rotation` is removed** (user): it only existed because the incremental encoder lost its
  zero. With an absolute sensor the zero is a calibration constant; nothing is stored at runtime
  (no NVS).
- **Blind arc: no handling for now** (user). Measure on the real grill how wrong it reads and decide
  then whether it is worth fixing (e.g. turning the magnet so the arc falls near 270°).
