# Bloquear programas con giros en la parrilla derecha

**Branch:** `feat/no-rotor-program-guard`

## Contexto

La parrilla derecha (1) no tiene rotor. Hoy, un programa con pasos `rotation` o `action: flip`
lanzado en ella arranca y el firmware se salta esos pasos sin avisar
(`ProgramManager::start_current_step()` → `MovementManager` devuelve sin hacer nada).

Ya existe el precedente para la temperatura: `ProgramManager::execute_program()` recorre los pasos
antes de ejecutar ninguno y rechaza con `no_sensor` si la parrilla no tiene termopar. El código
de error `no_rotor` ya existe en `GrillConstants.h` y en `commandErrors.ts`
("Parrilla honek ez du errotorerik"), así que no hay contrato nuevo.

**Desviación del TODO:** el TODO proponía un aviso en `stepNotice()`. No hace falta: si el botón
de la derecha queda bloqueado y el firmware rechaza el programa, ese aviso nunca llegaría a
verse (el simulador de programas siempre simula la izquierda). Basta con un helper que diga si
los pasos necesitan rotor.

## Tareas

### 1. ✅ Bloquear "Eskuinekoa" en `SelectGrillModal` si el programa tiene giros o temperatura

- Helpers en `src/utils/program.tsx`, junto a `parseSteps`: `needsRotor(steps)` (algún paso con `rotation` o
  `action === 'flip'`) y `needsSensor(steps)` (algún paso con `temperature`).
- `SelectGrillModal.tsx`: con un programa así, el botón de la derecha sale deshabilitado y debajo
  una línea que explica por qué (en euskera, como `WarningLine`).
- **Ficheros:** `GaztaindiGrill-NextJS/src/utils/program.tsx`,
  `GaztaindiGrill-NextJS/src/app/programs/list/components/SelectGrillModal.tsx`
- **Commit:** `feat: disable the right grill for programs it cannot run`
- **Verificación:** `npm run lint`; en el navegador con `scripts/fake-grill.mjs`, abrir un programa
  con un giro, otro con temperatura y otro sin ninguno, y comprobar el botón de la derecha.

### 2. ✅ El firmware rechaza con `no_rotor` los programas con giros en la parrilla sin rotor

- `ProgramManager::execute_program()`: junto al chequeo de `no_sensor`, si
  `!movement->has_rotor()` y algún paso tiene `rotation` o `action == "flip"`, contestar
  `ERROR_NO_ROTOR` antes de ejecutar ningún paso.
- `scripts/fake-grill.mjs`: el mismo rechazo en `action/program/execute`, junto al de `no_sensor`.
- **Ficheros:** `GaztaindiGrill-ESP32/lib/Grill/ProgramManager.cpp`,
  `GaztaindiGrill-NextJS/scripts/fake-grill.mjs`
- **Commit:** `feat: refuse programs with turns or flips on the grill without a rotor`
- **Verificación:** `pio run`; `npm run lint`; con el fake grill, mandar a mano el programa a
  `grill/1/action/program/execute` y ver `no_rotor` en `status/result`. En la parrilla real queda
  pendiente de flashear y probar en el caserío (añadirlo a la lista de CLAUDE.md).

### 3. ✅ Docs

- `/docs-sync`: `docs/mqtt.md` (fila de `no_rotor` en la tabla de errores y la frase sobre
  `no_sensor` en `action/program/execute`), y quitar la línea del TODO.

## Decidido

- La temperatura también se bloquea desde el modal (tarea 1).
- `edit_step` también se valida en el firmware (el usuario: la regla de negocio la impone el ESP32,
  no la web). `ProgramManager::missing_hardware()` lo comparten `execute_program()` y `edit_step()`;
  va en el mismo commit que la tarea 2 porque toca las mismas líneas.

### 4. ✅ `edit_step` aplica en el firmware las reglas que antes solo ponía la web

- Solo pasos futuros o la espera en curso, nunca una acción, y sin cambiar de tipo; si no,
  `step_not_editable` (código nuevo en `GrillConstants.h` y `commandErrors.ts`). Con el tipo fijo,
  el chequeo de hardware en `edit_step` sobra y se quitó.
- **Ficheros:** `ProgramManager.cpp/.h`, `GrillConstants.h`, `commandErrors.ts`, `fake-grill.mjs`
- **Verificación:** `pio run`, `npm run lint`, `npm run typecheck`, fake-grill con cada caso,
  `mqtt-contract-auditor`.
