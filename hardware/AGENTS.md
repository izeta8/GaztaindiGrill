# AGENTS.md

Instructions for any AI agent working in `hardware/`. This file is the only copy: tool-specific files (`CLAUDE.md`, `.agents/rules/hardware.md`) just point here. A new tool gets a pointer too, never a second copy of these rules.

## Project

3D-printed parts for the grill, designed in Blender and printed on an Elegoo Centauri Carbon 2. Each subfolder is one mechanical assembly. The user moves between AI tools depending on usage limits, so the READMEs here are the hand-off: the next agent must be able to pick up from them alone.

- [README.md](README.md) — printer, materials, the ASA profile, measured tolerances, support-free design rules and how to slice.
- `<assembly>/README.md` — that assembly's files, parts, printing state, what is left and a dated change log.

## Keep the READMEs current (mandatory)

Any minimally relevant change updates the matching README **in the same turn**, before reporting back. Relevant means anything the next agent would otherwise have to rediscover:

- geometry changed in a `.blend` (part added, removed, resized, moved, redesigned);
- the final `.3mf` re-sliced, or its time, weight or settings changed;
- a part printed, failed, broke, was reprinted or was mounted;
- a new measured tolerance, slicer setting, printer quirk or design rule;
- a test file or slice saved outside the repo that matters later.

How:

1. In `<assembly>/README.md`, update the part table, "What is left" and "Known problems" so they describe the state now.
2. Add one entry at the top of its "Change log": `**YYYY-MM-DD:**` + what changed and why. Absolute dates only.
3. Lessons that apply to every part (tolerances, ASA profile, design rules, slicer quirks) go in `hardware/README.md`, not in the assembly.
4. The first item of "What is left" is the next step. "Known problems" also holds the user's decisions and what was tried and dropped, with the reason.
5. A new assembly gets its own folder with `.blend`, one `.3mf` and a `README.md` copying the as5600-encoder layout, plus a row in the table at the top of `hardware/README.md`.

Write the READMEs in English, short and factual. Do not paste whole G-code or slicer output.

## Rules

- **Use the Blender MCP first** to inspect or change a `.blend` (Blender open, MCP add-on on port `9876`). Only if the MCP is not available or does not answer, fall back to another way (e.g. `blender.exe -b <file> --python <script>`), and say so.
- **Only the master `.blend`, one final `.3mf` and the README go in an assembly folder.** STLs, tolerance coupons, partial slices and `.gcode` go in `C:\Users\Izeta\Downloads\Impresion3D_Pruebas\`. `*.blend1` is git-ignored.
- **The `.blend` is the source of truth.** In `encoder_as5600.blend`, every geometry change goes into the three part collections (`02_Sistema_Final_Montado`, `03_Vista_Explosionada`, `04_Corte_Seccion`); see the assembly README.
- **Do not touch the colours.** Each part's colour is the Base Color of its material (`ASA_Carcasa`, `ASA_PortaIman`...). A part you redesign keeps its material in all 3 copies: after a boolean or a mesh swap, check its slots and reassign it if needed. Do not edit, merge or delete materials, and leave the viewport in Material Preview (Solid shows them all grey).
- **A new part gets its own material with a colour no other part uses**, so it stands out in the assembly. Assign it to its 3 copies.
- **Slice with `slice_cc2.py`** (path in `README.md`), never with raw preset JSONs. Always apply the `v2_lowfan` ASA overrides.
- **Before handing over a support-free `.3mf`**, check the script's `printability_warnings`, then the critical layers of the G-code (bridges, overhangs), print time and fan values. Its vertex check misses flat overhangs.
- **Use the calibrated tolerances** in `README.md`, not nominal sizes.
- Do not claim a part fits or prints well unless it was printed and checked; say how it was verified (sliced, G-code inspected, printed, mounted).
