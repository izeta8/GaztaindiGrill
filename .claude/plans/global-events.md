# Eventos globales: quién hizo qué, en toasts y en Home Assistant

**Branch:** `feat/global-events`

## Contexto

Los usuarios quieren enterarse de lo que hacen los demás en la parrilla. Dos capas:

- **Web:** toasts con otro diseño (se ve que lo hizo otra persona), solo si no lo hiciste tú.
- **Home Assistant:** avisos al móvil. Lo monta otra sesión en `gaztaindi-infra`
  (`ha-avisos-parrilla`) sobre este mismo contrato: «Programa amaitu egin da: X» y
  «Parrilako ordenagailua ez dago sarera konektatuta» (se quita al volver la conexión).

Decisión de arquitectura: **el firmware es quien publica los eventos**, después de aplicar la
orden. Quién la dio viaja en el sobre de cada comando, junto al `requestId`. Así un evento solo
existe si de verdad pasó, y la web y Home Assistant leen la misma fuente.

## Contrato

- Sobre: `{ "value": ..., "requestId": "...", "user": "Jon" }`. `user` es opcional (un
  `mosquitto_pub` a mano no lo lleva).
- Topic nuevo **`grill/event`**, QoS 1, **no retenido**. Payload
  `{ type, user?, grill?, program?, step?, mode? }`:

| `type` | Campos | Cuándo |
|---|---|---|
| `program_started` | grill, program, user | `execute` aceptado |
| `program_cancelled` | grill, program, user | `cancel` aceptado (también el de una parada de emergencia) |
| `program_completed` | grill, program | El programa acaba solo |
| `step_skipped` | grill, step, user | `skip_step` aceptado (`step` desde 0) |
| `step_edited` | grill, step, user | `edit_step` aceptado |
| `mode_changed` | mode (`single`/`dual`), user | El modo cambia de verdad |
| `emergency_stop` | user | `emergency_stop` recibido |

Toasts (`[usuario]` delante, texto en euskera dado por el usuario):

| Evento | Texto |
|---|---|
| `program_started` | `"Kostila" programa abiarazi da ezkerreko parrilan` (`eskuineko` en la 1) |
| `program_cancelled` | `"Kostila" programa kantzelatu da` |
| `step_skipped` | `Programaren 3. pausua saltatu da` |
| `step_edited` | `Programaren 3. pausua editatu da` |
| `mode_changed` | `Parrillaren erabilera modua aldatu da: Banaka` (`Batera` en dual) |
| `emergency_stop` | `Larrialdiko galdialdia aktibatu da` (en rojo) |

`program_completed` no lleva toast (la web ya lo enseña); es para Home Assistant.

## Tareas

### 1. Firmware: leer `user` del sobre y publicar `grill/event`

- `GrillConstants.h`: `TOPIC_EVENT`, `JSON_USER`, `JSON_TYPE`, `JSON_GRILL`, `JSON_PROGRAM`,
  `JSON_STEP`, `JSON_MODE`, `EVENT_*`.
- `GrillMQTT`: `GrillRequest.user`; `parse_request()` lo lee; un `publish_event()`.
- `ProgramManager` / `Grill` / `GrillSystem` / gestor de modo: publicar cada evento donde la
  orden se aplica.
- **Commit:** `feat: publish who did what on grill/event from the firmware`
- **Verificación:** `pio run`.

### 2. Web: mandar `user` en cada comando

- `useMqtt.sendCommand()` añade el nombre del usuario actual al sobre; `constants/mqtt.ts` con
  el topic.
- **Commit:** `feat: send the current user with every grill command`
- **Verificación:** `npm run lint`, `npm run typecheck`.

### 3. Web: toasts de lo que hacen los demás

- Suscripción a `grill/event`; toast con diseño propio (nombre de la persona arriba con icono,
  texto debajo, barra lateral): verde al lanzar, rojo al cancelar, azul pasos y modo, rojo
  fuerte en la parada de emergencia (se queda hasta cerrarla; el resto 6 s). No sale si `user`
  es el actual (en minúsculas); sin `user` pone "Norbait".
- **Commit:** `feat: toast what other users do on the grill`
- **Verificación:** `npm run lint`; en el navegador con el fake-grill, mandando eventos con otro
  usuario.

### 4. fake-grill: los mismos eventos

- **Commit:** `feat: publish grill/event from the fake grill`
- **Verificación:** fake-grill contra el broker local.

### 5. Docs y auditoría

- `mqtt-contract-auditor`; `docs/mqtt.md`, `ARCHITECTURE.md`, CLAUDE.md (raíz y web), punto
  nuevo en la lista del caserío.
- **Commit:** `docs: document grill/event and the user in the command envelope`
