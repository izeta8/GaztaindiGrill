# AS5600 magnetic encoder

Measures the rotation (`0–359°`) of the left grill's (`grill/0`) motor shaft. An AS5600 sensor
reads a diametral magnet mounted on a shaft that is linked to the motor by two 1:1 gears with 42
teeth. Everything sits on the 15 mm green carriage (`Ref_Carro_Verde_15mm`): motor shaft at
`(X=0, Z=0)`, sensor shaft at `(X=0, Z=63 mm)`.

General printing rules and tolerances: [../README.md](../README.md).

## Files

| File | What it is |
|---|---|
| `encoder_as5600.blend` | Master model. The single source of truth for the geometry. |
| `encoder_as5600_ASA.3mf` | The 9 parts sliced in ASA on one bed, no supports, `v2_lowfan` + 10 min chamber preheat: ~6h 53m, 108 g. |

Outside the repo, in `C:\Users\Izeta\Downloads\Impresion3D_Pruebas\as5600-pruebas\`:

- `final_9_stls\`: the 9 STLs used for the repo's `.3mf`.
- `Carcasa_Sensor_AS5600_ASA_v2_lowfan.3mf`: the housing that printed well.
- `Porta_Iman_Reforzado_ASA_v2.3mf` / `.gcode`: solid magnet holder, 6 walls, `13m 37s`.
- `Tapa_Trasera_Sensor_ASA_v2_lowfan.3mf` / `.gcode`.

On Google Drive (My Drive): `Porta_Iman_Montaje_AS5600.png` and `Porta_Iman_Reforzado_ASA_v2.gcode`.

## Layout of the `.blend`

Any geometry change goes into the **three** part collections:

- `02_Sistema_Final_Montado`: assembled parts in world coordinates. The rotation axis is `Y`.
- `03_Vista_Explosionada`: `Exp_*` copies shifted `X = +155`.
- `04_Corte_Seccion`: `Corte_*` copies shifted `X = -155`, cut at `X = 0.05` (keeping
  `X < 0.05`).

`01_Contexto_Parrilla` is only a reference of the real surroundings: `Ref_Carro_Verde_15mm`
(`Y ∈ [-15.0, 0.0]`), `Ref_Motor_XD60GA775`, guides and walls.

### Print orientation of `Carcasa_Sensor_AS5600`

In world space it spans `Y ∈ [-39.6, -15.0]` (24.6 mm tall), `X ∈ [-27.354, +24.869]`,
`Z ∈ [42.0, 84.0]`. To print it resting on its base (`Y = -15.0`):

- `X_stl = X_world - X_mid`
- `Y_stl = Z_world - 63.0`
- `Z_stl = -15.0 - Y_world` (from 0 to 24.6 mm; determinant +1, no mirroring).

## Printed parts (ASA)

| # | Part | `Y` (mm) | State |
|---|---|---|---|
| 1 | `01_Engranaje_Motor_Z42_MitadA` | `0.7 .. 7.7` | Printed |
| 2 | `02_Engranaje_Motor_Z42_MitadB` | `0.7 .. 7.7` | Printed (the two halves clamp the motor shaft) |
| 3 | `03_Engranaje_Sensor_Z42` | `0.7 .. 7.7` | Printed and mounted on the sensor shaft |
| 4 | `04_Caja_Engranajes_Base` | `0.0 .. 9.0` | Printed (9 mm frame, 6 hex M3 pockets on the back, `Y = 0..2.7`) |
| 5 | `05_Tapa_Frontal_Engranajes` | `9.0 .. 16.5` | Printed (holds the front `626ZZ`) |
| 6 | `06_Carcasa_Sensor_AS5600` | `-39.6 .. -15.0` | Redesigned on 2026-12-08, printed well and mounted on the green plate. **One PCB pivot broke when mounting the PCB**; to be redesigned |
| 7 | `07_Arandela_Empuje_Rodamiento` | `-22.2 .. -21.0` | Printed (1.2 mm, between the rear bearing and the magnet holder) |
| 8 | `08_Porta_Iman_Reforzado` | `-32.6 .. -22.2` | **Cracked when the set screw was tightened.** Solid replacement sent to print on 2026-12-08 |
| 9 | `09_Tapa_Trasera_Sensor_Regleta` | `-78.4 .. -37.4` | Printed well (`v2_lowfan` profile) |

## Bought parts and fasteners

- **Sensor shaft:** stainless pin `Ø6.00 × 40 mm` (`Eje_Inox_6x40mm`, `Y ∈ [-26.3, +13.7]`).
- **Bearings:** 2× `626ZZ` (`Ø6 × Ø19 × 6`). Front one in the front cover (`Y = 8.3..14.3`),
  rear one in the sensor housing (`Y = -21.0..-15.0`).
- **Magnet:** diametral neodymium `Ø5 × 2 mm` (`Y = -32.6..-30.6`), flush in the front of the
  magnet holder.
- **Sensor:** `PCB_AS5600_23x23` (`Y = -37.45..-35.85`), chip facing the magnet (gap ≈ 1.5 mm),
  fixed with 4× `M3 × 6` (`Tornillos_PCB_M3x6`) threaded straight into the 4 `Ø2.75` pivots.
  The pivots are on the shaft side of the PCB (`Y = -35.85..-33.16`, `..-30.04` on the wall side),
  so the screws go in **from the back (header side)**: head on the PCB, tip towards the magnet
  (`Y = -37.45..-31.45`). `M3 × 6` because `M3 × 4` only bites `~2.4 mm` and longer than `M3 × 8`
  reaches the set screw's sweep; the head has room inside the back cover.
- **Wiring:** `Conector_Dupont_3Pin` + `Regleta_3Polos_25x16x14` inside the back cover.
- **Screws:**
  - PCB → housing: 4× `M3 × 6` from the back of the PCB into the pivots (see "Sensor" above).
  - Back cover → housing: 4× `M3 × 16` + 4 nuts in the ears' pockets.
  - Magnet holder: 1 captive M3 nut + 1 `M3 × 8` set screw against the shaft.
  - Front cover + gearbox → green plate: 6 M3 holes (`X = ±38.5`,
    `Z = -14 / 31.5 / 77`). At least 4 go through the plate with `M3 × 30` / `M3 × 35` + nut;
    those that only close cover against base use `M3 × 12` with the base's rear pocket.

## What is left

1. **Next step:** fix the PCB pivots of the housing (see "Known problems"). The user has not chosen
   how yet. The proposal on the table: turn each pivot into a full cylinder around its hole,
   longer on the shaft side, changing nothing else. Ask before modelling it.
2. Mount the new magnet holder behind the thrust washer: magnet flush and facing the PCB,
   set screw tightened **gently**.
3. Screw the PCB in, wire it to the terminal block in the back cover and close it with
   4× `M3 × 16`.
4. Fix the front cover + gearbox to the green carriage with through `M3 × 30/35` (`M3 × 12`
   where they only close cover against base).
5. Wire it to the ESP32 with 3 wires: VCC→3V3, GND→GND, OUT→**GPIO 34** (analog; the firmware
   reads it since `feat/as5600-rotor-encoder`). Then calibrate and check it on the grill: root
   `CLAUDE.md`, "To try in real life", item 16.

## Known problems

- **No module burned to PWM yet** (as of 2026-12-15). The burner firmware lives outside the repo
  in `Neria\as5600-burner\`; it only burns when `BURN` is typed. Lessons from four boards:
  - Wire for burning: VCC→3V3, GND→GND, SDA→D21, SCL→D22, OUT→D34, plus **4.7 kΩ from SDA and
    from SCL to 3V3**. The white modules' own pull-ups were not enough (I2C error 263).
  - Solder with little tin and check DIR–SCL, SCL–SDA, SDA–GPO do not beep: one board had the
    whole right column bridged. Leave GPO unsoldered.
  - The Fluke 322 only measures up to 400 Ω: an `OL` across a 1–10 kΩ resistor proves nothing.
  - 3V3 and GND swapped at the ESP32 killed one AS5600 (3.3 V at its pins, no I2C answer); the
    ESP32 survived.
  - White boards tie GPO to GND through R4 (`102`, 1 kΩ): OUT stayed stuck at 3.15 V until R4 was
    desoldered (2026-12-16). After that, PWM in RAM matched the I2C angle within 0.1°.
  - A breadboard column dropped SDA/SCL; with the module's own 10 kΩ pull-ups (R2/R3) and five
    direct female-female wires, I2C works with no external resistors.
  - First `BURN` (2026-12-16) did nothing: OTP still read CONF 0x0000. The ESP32 3V3 gives only
    ~3.2 V and the burn needs 3.3–3.5 V.
  - Second `BURN` (2026-12-16) with module VCC from an LM2596 buck at ~3.35 V (PWM in RAM matched
    I2C within 0.3°) also did nothing: after a full power cycle CONF is still 0x0000 and OUT is
    analog again. Likely a clone chip without working OTP; not proven.
  - Fallback under consideration: use OUT in its factory analog mode (no burn needed), read on
    GPIO 34 with averaging. Caveats: ESP32 ADC is blind near 0 V and 3.3 V (a few degrees around
    0°/360°), and averaging across the 359→0 jump must be circular.

- **Magnet holder:** the bridge behind the nut pocket is 2.42 mm (`X = 7.78..10.20`) and the
  screw hole cuts through it; it cracked when tightened. If the solid replacement breaks too:
  inside the housing there is `R_inner = 17.78 mm` at that height (`Y = -29..-22`), so that wall
  can be made **+1.5 mm** thicker (up to `X = 11.7`) without touching anything.

- **PCB screws go in crooked and stiff** (found when mounting, 2026-12-08). The CAD holes line up
  with the PCB (`X = ±8.5`, `Z = 54.5 / 71.5`, `Ø2.75`), but each pivot boss is only `2.95 mm`
  deep (`Y = -35.85..-32.90`) with air below, so the screw has no guide. Its wall on the shaft
  side thins from `3.6` to `~0.5 mm` (magnet holder clearance cut), so it gives way there and the
  screw leans towards the shaft. Screws longer than `M3 × 8` reach the set screw's sweep
  (`Y > -28.15`). **One pivot of the printed housing broke** while mounting (2026-12-08), so the PCB
  would hold on 3 screws. The user wants to redesign and reprint the housing.
  - *Tried and dropped (2026-12-08):* replacing the 4 pivots with two side ledges (`|X| ≥ 5`,
    `Y = -34.35..-30.4`) bridged from wall to wall. The user reverted it to the committed housing:
    covering the old pivots with booleans left thin fins and wedges (0.05–0.5 mm), and the
    ledges closed one of the two paths the magnet holder goes in through. Do not retry it as
    it was. If the pivots are redesigned, cut the old ones out first and check the part visually
    from several angles before handing it over. Its slices are in
    `as5600-pruebas\pivotes_v3\` (not used by anything).

## Change log

Newest first. One line per relevant change: date, what changed and why.

- **2026-12-20:** Assembled on grill 0 with the back cover on (the lid holds the shaft and PCB
  steadier; before it the reading swung ±18° at rest). Calibrated (`ROTOR_ZERO_DEG = 30`): turns every
  90°, flips and the short way all work. Blind arc at rack ~319–341°, accepted. Done.
- **2026-12-17:** First read on the ESP32 over jumper wires (analog OUT → GPIO 34, VCC from the
  shield's 3V3 pin because its V column must stay at 5 V for the W5500): the angle follows the
  shaft. Not calibrated yet. Next: mount the printed parts.
- **2026-12-15:** Tried to burn the AS5600 to PWM on four modules; none burned (see "Known
  problems"). One module died from swapped 3V3/GND. The CAD has not changed.

- **2026-12-12:** Added `Tornillos_PCB_M3x6` (4× `M3 × 6`, `Tornillo_M3_Inox`) to the 3 collections,
  to show which way the PCB is screwed: from its back into the housing's pivots. BVH check: they
  touch nothing but the housing and the PCB (thread). The housing has not changed.

- **2026-12-08:** `encoder_as5600_ASA.3mf` re-sliced with all `v2_lowfan` overrides (the previous
  one had the fan up to 80 %) and a 10 min chamber preheat (`G4 P600000` before
  `BED_MESH_CALIBRATE`). No printability warnings; part fan ≤ `S48` (19 %), overhangs `S89`
  (35 %), also on the back cover's last layers; the only `S200` is the factory purge line. Not
  printed. Copy outside the repo: `encoder_as5600_ASA_v2_lowfan_preheat.3mf` / `.gcode`.

- **2026-12-08:** Mounting the PCB: the self-tapping screws do not enter straight in the pivots.
  Cause measured in the `.blend` (see "Known problems"). The CAD has not changed.

- **2026-12-08:** `Carcasa_Sensor_AS5600` redesigned with no supports (all 153 G-code layers
  checked). It failed with spaghetti at `Z ≈ 16.3–18.8 mm` because of three things: (1) the PCB
  pivots were floating cones → 45° corbels anchored to the inner wall (`R = 17.80`), with radial
  clearance `≥ 1.20 mm` to the magnet holder and the set screw (`R_max = 14.27`); (2) the ears'
  nut slots (`AF 5.58`, `Z = 16.15..18.80`) left a semicircular overhang → turned 90° to a
  tangential entry with a 2.01 mm outer pillar, a 2-step bridge (slot `5.58 × 3.46` → square
  `3.42 × 3.42` → circle `Ø3.40`) and a 45° chamfer; (3) removed a 0.02 mm boolean membrane at
  `Y = -21.00` in the `626ZZ` seat. The repo's `.3mf` re-sliced with the new housing.
- **2026-12-08:** `Porta_Iman_Reforzado` cracked when the set screw was tightened. Replacement
  printed 100 % solid with 6 walls (outside the repo). The CAD has not changed.
