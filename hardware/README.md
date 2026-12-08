# Hardware — 3D-printed parts

Physical parts of the grill designed in Blender and printed on the Elegoo Centauri Carbon 2.
Each subfolder is one mechanical assembly with its `.blend`, its final `.3mf` and a `README.md`
holding its state.

| Folder | What it is |
|---|---|
| [as5600-encoder/](as5600-encoder/README.md) | AS5600 magnetic encoder that measures the left grill's rotation. |

This file holds what applies to every part: printer, materials, the ASA profile, measured
tolerances and support-free design rules. The rules for AI agents are in
[AGENTS.md](AGENTS.md).

## What goes in the repo and what does not

- Each subfolder holds only the master `.blend`, **one** final `.3mf` with every part and the
  `README.md`.
- Tolerance tests, loose STLs, `.gcode` and partial slices go in
  `C:\Users\Izeta\Downloads\Impresion3D_Pruebas\`, never in the repo.
- `*.blend1` (Blender's automatic backup) is in `.gitignore`.

## Printer and materials

- **Printer:** Elegoo Centauri Carbon 2 (enclosed CoreXY, `256 × 256 × 256 mm`, `0.4 mm`
  nozzle, Canvas multi-filament changer). LAN IP `192.168.1.33`, ElegooLink.
- **Slicer:** `C:\Program Files\ElegooSlicer\elegoo-slicer.exe` (based on OrcaSlicer). System
  presets in `%APPDATA%\ElegooSlicer\system\Elegoo\`.
- The slicer's CLI produces `.3mf` and `.gcode`, but it **cannot** send a print over
  ElegooLink: open the `.3mf` in Elegoo Slicer and send it from there (or move the `.gcode` to
  the phone).
- **Filaments** (all with an `@ECC2` preset):
  - `Elegoo ASA @ECC2` (black): mechanical parts and anything near the heat (holds ~95–100 °C).
  - `Elegoo PETG HF @ECC2` (white / black): functional parts at room temperature.
  - `Elegoo PLA @ECC2` (black): quick prototypes.

## Screws on hand

The user's decision: **every part is designed for this kit** (1320 pieces), nothing else gets
bought.

- Socket head cap screws (Allen): `M3 × 4` and `M3 × 5` (50 each), `M3 × 6` and `M3 × 8`
  (40 each), `M3 × 10 / 12 / 16 / 18 / 20` (30 each).
- `M3` hex nuts, flat washers and split lock washers (330 each), and an Allen key.

Machine screws only: no self-tapping screws and nothing longer than `M3 × 20`.

## Slicing: `slice_cc2.py`

Do not call `elegoo-slicer.exe` by hand with loose JSONs. Use this script (any AI, or by
hand):

`C:\Users\Izeta\.gemini\config\skills\centauri-carbon2-print\scripts\slice_cc2.py`

There is a single copy. `C:\Users\Izeta\.claude\skills\centauri-carbon2-print` is a link to that
folder; if another AI needs the skill, link it the same way instead of copying it.

What it solves:

1. **Preset inheritance:** the CLI loses the parent preset's values when given the leaf JSON
   (the bed dropped to 45 °C). The script merges the whole `inherits` chain.
2. **The GUI resets the settings:** if `different_settings_to_system` is empty in the `.3mf`,
   opening it makes Elegoo Slicer go back to factory values. The script fills it in and the
   changes show in orange.
3. **Warning about vertices in mid-air** on support-free parts. It only finds single points,
   not flat overhanging faces: check the critical G-code layers as well.
4. If the parts do not fit on one bed, it says so and gives time and weight per bed.

Example (PowerShell):

```powershell
python "C:\Users\Izeta\.gemini\config\skills\centauri-carbon2-print\scripts\slice_cc2.py" `
  --stl "C:\Users\Izeta\Downloads\Impresion3D_Pruebas\part.stl" `
  --out "C:\Users\Izeta\Downloads\Impresion3D_Pruebas\part_ASA.3mf" `
  --filament "Elegoo ASA @ECC2" `
  --process "0.16mm Optimal @Elegoo CC2 0.4 nozzle" `
  --proc-override '{"wall_loops":"4","sparse_infill_density":"40%","sparse_infill_pattern":"gyroid","enable_support":"0","brim_type":"outer_only","brim_width":"8","brim_object_gap":"0","precise_outer_wall":"1","initial_layer_speed":"30","initial_layer_infill_speed":"50","reduce_crossing_wall":"1"}' `
  --fila-override '{"filament_shrink":["99.55%"],"textured_plate_temp":["100"],"textured_plate_temp_initial_layer":["100"],"fan_min_speed":["10"],"fan_max_speed":["20"],"overhang_fan_speed":["35"],"close_fan_the_first_x_layers":["5"],"slow_down_layer_time":["10"],"slow_down_min_speed":["25"]}'
```

## ASA profile (`v2_lowfan`)

The `Elegoo ASA @ECC2` preset runs the part fan at 62–80 % on short layers
(`M106 S158..S204`): the part shrinks suddenly and lifts off. **Always** override in
`--fila-override`:

| Setting | Value |
|---|---|
| `fan_min_speed` / `fan_max_speed` | `["10"]` / `["20"]` |
| `overhang_fan_speed` | `["35"]` |
| `close_fan_the_first_x_layers` | `["5"]` |
| `slow_down_layer_time` / `slow_down_min_speed` | `["10"]` / `["25"]` |
| `filament_shrink` | `["99.55%"]` (makes up for ~0.45 % shrinkage) |
| `textured_plate_temp` / `textured_plate_temp_initial_layer` | `["100"]` |

Also:

- **Plate:** always `Textured PEI Plate` (side A). Wash it with hot water and dish soap when
  switching from PLA/PETG to ASA or if it has grease on it.
- **Brim:** `outer_only`, `brim_object_gap: "0"`. Width `8` on tall parts (> 25 mm), `5` on
  short parts (~10 mm).
- **Chamber preheat on tall parts:** 10 min in `machine_start_gcode` with `G4 P600000`
  (Klipper uses milliseconds; **never** `G4 S600`), placed **before** `BED_MESH_CALIBRATE` and
  the purge line. Door and lid closed.
- **Several parts with a brim:** keep them at least `2 × brim_width + 3 mm` apart so the brims
  do not weld together (for example between gear teeth).

## Tolerances measured in ASA

0.4 nozzle, 0.16 layer, 4 walls, `precise_outer_wall=1`, shrink 99.55 %.

| Item | Nominal | Size in the CAD | Result |
|---|---|---|---|
| Diametral magnet `Ø5 × 2` | `Ø5.00` | **`Ø5.18`** | Press fit, flush |
| Stainless shaft `Ø6`, sliding | `Ø6.00` | **`Ø6.30`** | Turns smoothly in bushings |
| Stainless shaft `Ø6`, with set screw | `Ø6.00` | **`Ø6.12`** | No play + radial M3 set screw |
| M3 nut DIN 934, side pocket | `AF 5.50` | **`AF 5.58`** | Firm, does not fall out (`5.65` was loose) |
| M3 nut DIN 934, vertical drop-in | `AF 5.50` | **`AF 5.55 × 2.55`** | Clean |
| `626ZZ` bearing (OD `Ø19`) | `Ø19.00` | **`Ø19.10`** | Firm |
| M3 self-tapping hole | `M3` | **`Ø2.75`** | Threads straight into ASA |

## Support-free design in Blender

1. **STL export:** millimetres (`scale_length = 0.001`), part resting on `Z = 0`,
   `bpy.ops.wm.stl_export(..., global_scale=1.0, ascii_format=False)`. Always check the
   bounding box in mm.
2. **`UNION` booleans:** overlap the pieces by at least 1 mm, never coplanar faces.
3. **No floating cones:** a pivot inside a hollow cylinder grows from the wall with a 45°
   corbel.
4. **Nut slots in round ears:** a tangential slot with a continuous outer pillar + a 2-step
   bridge (`0.32 mm` slot `AF × D` → `0.32 mm` square `D × D` → circle `ØD`) + a 45° chamfer at
   the mouth. That way the slicer never draws curves in mid-air.
5. **Short bushings with a roof (magnet holder):** a single-piece `Ø6.12` bushing + an M3 set
   screw with a captive nut, not a split clamp. Wall behind the nut `≥ 3.5 mm` if it will be
   tightened hard.
6. **Allen key:** check that a 2.5 mm Allen key (short arm ~18–20 mm) and the screw fit through
   the pocket's opening before exporting.
