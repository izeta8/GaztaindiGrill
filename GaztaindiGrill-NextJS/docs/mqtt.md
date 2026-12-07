# Arquitectura de Comunicación y Flujos MQTT

Este documento describe la comunicación en tiempo real entre la **Parrilla (ESP32)** y el **Cliente Web (navegador)**. El **servidor de Next.js** no participa en estos flujos: sus rutas `/api` solo sirven el CRUD HTTP de programas, categorías y usuarios (ver [api.md](api.md)).

> **Fuente de verdad:** los nombres de topic, payloads y códigos de error los define el firmware en
> `GaztaindiGrill-ESP32/lib/Grill/GrillConstants.h`. El espejo del cliente vive en
> `src/constants/mqtt.ts` y `src/constants/commandErrors.ts`. Este documento explica *cómo encajan*;
> si alguna vez difiere de esos ficheros, mandan ellos.

## Diagrama de alto nivel

```mermaid
flowchart LR
    WEB["<b>Cliente Web</b><br/>navegador"]
    API["<b>Servidor Next.js</b><br/>rutas /api"]
    BROKER{{"<b>Broker MQTT</b><br/>Mosquitto"}}
    ESP["<b>Parrilla</b><br/>ESP32"]

    WEB -->|"HTTP CRUD<br/>programas, categorías y usuarios"| API
    WEB -->|"MQTT sobre WebSocket<br/>publica grill/{id}/action/...<br/>se suscribe a grill/{id}/status/..."| BROKER
    BROKER -->|"MQTT sobre TCP<br/>se suscribe al comodín grill/{id}/action/<br/>publica grill/{id}/status/..."| ESP
```

- **HTTP/S:** solo datos persistidos (CRUD) entre **Cliente Web** y las rutas `/api` del **servidor Next.js**.
- **MQTT:** todo lo demás — comandos manuales, ejecución de programas, telemetría de sensores, modo single/dual y estado de conexión — **exclusivamente entre Cliente Web y Parrilla**.
- El cliente se conecta por **WebSocket** (`ws://` o `wss://`, puerto 1884/8884 por defecto, configurable con `MQTT_PROTOCOL` y `MQTT_PORT`). El **host** sale de `MQTT_HOST`; vacío, es el host desde el que se sirvió la página. Todas las `MQTT_*` son variables del **servidor**, no `NEXT_PUBLIC_*`: el layout raíz las lee en cada petición (`src/server/mqttConfig.ts`) y se las pasa a `MqttProvider` (`src/hooks/useMqtt.tsx`), así que cambiar de broker pide reiniciar el contenedor, no reconstruir la imagen. El ESP32 se conecta por TCP normal.

---

## Convención de topics

Hay dos familias de topics, y el prefijo se construye distinto en cada lado del contrato:

| | Topics globales | Topics por parrilla |
|---|---|---|
| **Forma** | `grill/<algo>` (plano) | `grill/{id}/<algo>` donde `{id}` es `0` o `1` (`NUM_GRILLS = 2`) |
| **Ejemplos** | `grill/connection`, `grill/restart`, `grill/current_mode` | `grill/0/action/movement/vertical`, `grill/1/status/sensor/position` |
| **En el firmware** | La constante ya **incluye** el prefijo: `TOPIC_LWT = "grill/connection"` | La constante va **sin** prefijo (`"action/movement/vertical"`); `GrillMQTT::parse_topic()` antepone `grill/{id}/` al publicar |
| **En el cliente** | La constante va **sin** prefijo (`GLOBAL.LWT = 'connection'`) y cada llamada escribe `` `grill/${TOPICS.GLOBAL.LWT}` `` | Igual: la constante va desnuda y cada llamada escribe `` `grill/${grillIndex}/${topic}` `` |

Consecuencia práctica: **constantes que parecen iguales en los dos ficheros no son comparables directamente** — hay que comparar el topic completo resultante. Y como en el cliente no existe un helper central que construya el topic (el prefijo se reescribe a mano en ~15 sitios), un prefijo mal puesto es un bug de *ese* punto de llamada, no de las constantes.

Dentro de una parrilla, el segundo nivel separa la dirección:

- `action/...` → **cliente → ESP32** (comandos). El ESP32 se suscribe con un comodín: `grill/{id}/action/#`.
- `status/...` → **ESP32 → cliente** (telemetría y estado).

---

## Envoltorio petición/respuesta

Los comandos **no** son "dispara y olvida". Todo lo que el cliente publica en un topic `action/...` (o en un topic global de sistema) va envuelto así:

```json
{ "value": "up", "requestId": "9f2c-...", "user": "Jon" }
```

- `value` es el payload real: un escalar (`"up"`, `"50"`) o un objeto entero (el programa a ejecutar).
- `user` es el nombre del usuario elegido en la app (`CurrentUserContext` se lo pasa a `useMqtt` con `setCommandUser()`). Es opcional: un `mosquitto_pub` a mano no lo lleva. El firmware solo lo usa para decir quién hizo qué en `grill/event`.
- `requestId` lo genera `useMqtt.sendCommand()` y se guarda en un mapa de comandos pendientes (con TTL de 30 s, para que una respuesta que nunca llega no filtre memoria).

El ESP32 contesta **siempre en `grill/{id}/status/result`** (o `grill/status/result` para comandos de sistema), con QoS 1 y **sin retain** — es una respuesta, no estado, y replicarla al siguiente cliente que conecte mostraría un toast obsoleto:

```json
{ "requestId": "9f2c-...", "command": "action/movement/vertical", "ok": true }
{ "requestId": "9f2c-...", "command": "action/movement/rotation", "ok": false, "error": "no_rotor" }
```

Reglas del protocolo, tal y como están implementadas:

- **El éxito es "lo que no falló".** El despachador del firmware llama a `reply_ok()` automáticamente si el handler terminó sin responder (`Grill::reply_ok_if_unanswered`). Los handlers solo escriben sus fallos.
- **`defer()`** silencia ese ok automático cuando la respuesta llega más tarde: un cambio de modo que se resuelve varias iteraciones de `loop()` después, o un `set_rotation` que primero tiene que subir la parrilla a una altura segura.
- **`requestId: "EVERYONE"`** es el centinela para respuestas dirigidas a *todos* los clientes conectados, no al que preguntó. Es también lo que el firmware asigna cuando el payload **no** trae envoltorio (un `mosquitto_pub` a pelo, o un mensaje retenido que el propio ESP32 se relee al arrancar); en ese caso no se envía ok automático, porque no hay nadie esperando.
- El cliente se suscribe a `grill/+/status/result` **y** a `grill/status/result`, porque `+` casa exactamente un nivel y no cubriría los comandos de sistema.
- Un resultado cuyo `requestId` no está en el mapa de pendientes y no es `EVERYONE` se ignora en silencio: es el comando de otro usuario, y un toast que no corresponde a ninguna acción propia solo confunde.

```mermaid
sequenceDiagram
    participant C as Cliente Web
    participant B as Broker
    participant E as ESP32

    C->>B: grill/0/action/movement/vertical<br/>{ value: "up", requestId: "abc" }
    B->>E: (suscrito a grill/0/action/#)
    E->>E: MovementManager::go_up()
    E->>B: grill/0/status/result<br/>{ requestId: "abc", command: "action/movement/vertical", ok: true }
    B->>C: correlaciona "abc" con el comando pendiente
    E-->>B: grill/0/status/sensor/position (retained, cada 1,5 s)
    B-->>C: actualiza la UI
```

---

## Tabla de topics

### Globales (sistema)

| Topic | Dirección | Retained | Payload | Propósito |
| --- | --- | --- | --- | --- |
| `grill/connection` | ESP32 → Cliente | sí (LWT) | `online` / `offline` | Last Will and Testament. Es como el cliente sabe que la parrilla está viva. |
| `grill/reset_status` | ESP32 → Cliente | sí | `resetting` / `ready` | El sistema está recalibrando; el cliente muestra `ResettingOverlay` y el firmware ignora comandos mientras dure. |
| `grill/current_mode` | ESP32 → Cliente | sí | `single` / `dual` | Modo actual. Retenido para que un cliente nuevo lo tenga al conectar; el propio ESP32 se resuscribe a él para releerlo al arrancar. |
| `grill/request_current_mode` | Cliente → ESP32 | no | `"requestCurrentMode"` | Pide una publicación del modo actual. `CurrentModeContext` lo repite cada segundo (en modo `silent`) hasta conocer el modo. |
| `grill/request_mode_change` | Cliente → ESP32 | no | `single` / `dual` | Solicita cambiar de modo. La respuesta va diferida (`defer`): puede acabar en `mode_change_denied`. |
| `grill/restart` | Cliente → ESP32 | no | `"restart"` | Reinicia el microcontrolador. Responde `ok` *antes* de reiniciar, porque `ESP.restart()` no retorna. |
| `grill/emergency_stop` | Cliente → ESP32 | no | `"stop"` | Parada de emergencia de las dos parrillas. |
| `grill/time` | ESP32 → Cliente | sí | unix time UTC | Hora del ESP32 tras sincronizar NTP. **Hoy el cliente no se suscribe a este topic.** |
| `grill/status/result` | ESP32 → Cliente | no | ver envoltorio | Respuesta a un comando de sistema (los publica un `GrillMQTT` con índice `-1`). |
| `grill/event` | ESP32 → Cliente | no | `{ type, user?, grill?, program?, step?, mode? }` | Quién hizo qué, publicado después de aplicar la orden. Lo leen los toasts de la web y Home Assistant. Ver flujo 6. |

### Por parrilla — `action/...` (Cliente → ESP32)

| Topic | `value` | Propósito |
| --- | --- | --- |
| `grill/{id}/action/movement/vertical` | `up` / `down` / `stop` | Movimiento vertical continuo del actuador lineal. |
| `grill/{id}/action/movement/rotation` | `clockwise` / `counter_clockwise` / `stop` | Rotación continua, **sin seguro de altura**: la da alguien mirando la parrilla. Solo la parrilla 0 tiene rotor; en la 1 devuelve `no_rotor`. |
| `grill/{id}/action/movement/set_position` | `0`–`100` | Ir a una posición concreta. |
| `grill/{id}/action/movement/set_rotation` | `0`–`359` | Ir a un ángulo concreto. Si la parrilla está demasiado baja para inclinarse sin tocar la brasa, **sube primero, gira y vuelve**, y la respuesta se difiere hasta que el giro arranca. Fuera de rango → `rotation_out_of_range`; sin rotor → `no_rotor`; si no se puede asegurar → `rotation_unsafe`. |
| `grill/{id}/action/movement/set_pose` | `{ "position": 0-100, "rotation": 0-359 }` | Altura e inclinación en una sola maniobra: sube lo que pida el giro, gira y acaba en la altura pedida, sin bajar del suelo seguro del ángulo final. La usa la vista de posición de la web. Sin rotor → `no_rotor`; falta un campo → `invalid_json`; ángulo fuera de rango → `rotation_out_of_range`; con un programa o un movimiento en marcha → `rotor_busy`; si no se puede asegurar → `rotation_unsafe`. La respuesta se difiere igual que en `set_rotation`. |
| `grill/{id}/action/movement/reset_rotation` | `""` | Pone el cero del rotor en la inclinación actual, sin reiniciar. Republica `status/sensor/rotation` a `0`. Sin rotor → `no_rotor`; con un programa o un movimiento en marcha → `rotor_busy`. |
| `grill/{id}/action/program/execute` | objeto programa (ver abajo) | Ejecuta un programa completo. |
| `grill/{id}/action/program/cancel` | `""` | Cancela el programa en curso. Si no hay ninguno → `no_program_running`. |
| `grill/{id}/action/program/skip_step` | `""` | Abandona el paso en curso y arranca el siguiente, en cualquier fase del paso: para actuador y rotor donde estén y anula el seguro de giro. Si era el último, el programa termina. Si no hay programa → `no_program_running`. |
| `grill/{id}/action/program/edit_step` | `{ "index": 1, "step": { "time": 300 } }` | Reemplaza el paso `index` del programa en curso **solo para esta ejecución**: el programa guardado en la API no cambia. Republica `status/program/current`. Una espera en curso **vuelve a empezar** con el tiempo nuevo (se reinicia su reloj y su `stepStartUnix`); cualquier otro paso ya arrancado sigue como empezó. Solo se pueden editar los pasos que faltan y la espera en curso, nunca una acción, y el paso nuevo debe ser del mismo tipo que el que reemplaza (lo que hace imposible meter un giro o una temperatura en la parrilla 1); si no → `step_not_editable`. Si no hay programa → `no_program_running`; `index` fuera de rango o sin `step` → `invalid_json`. |
| `grill/{id}/action/request/program_status` | — | Fuerza una publicación de `status/program/current`. **El cliente no lo usa hoy**; existe en firmware y constantes como herramienta de depuración manual. |

El payload de `execute` (`value`) es el objeto que arma `src/app/programs/list/page.tsx`:

```json
{
  "programId": 123,
  "name": "Chuletón",
  "description": "...",
  "creatorName": "...",
  "usageCount": 4,
  "referenceType": "absolute",
  "steps": [
    { "position": 40 },
    { "time": 300 },
    { "rotation": 90 },
    { "action": "flip" }
  ]
}
```

Cada paso hace **una sola cosa**. `time` a solas es un **paso de espera**, no un retardo pegado a un movimiento: los pasos que mueven la parrilla no llevan tiempo y avanzan en cuanto llegan a su destino. El firmware resuelve el tipo en el orden `action` → `temperature` → `position` → `rotation` → `time`, y se salta un paso que no traiga ninguno.

Ojo: la API guarda los pasos como **string JSON** (`steps_json`); el cliente hace `JSON.parse` antes de mandarlo, así que por MQTT `steps` viaja como array de verdad. `referenceType` `relative` hace que el firmware ancle las posiciones a la posición actual al arrancar el programa; si el encoder no responde en ese momento, el programa **no arranca** y contesta `encoder_not_answering`. Un programa con algún paso `temperature` enviado a la parrilla 1, que no tiene termopar, tampoco arranca: contesta `no_sensor` antes de ejecutar ningún paso. Lo mismo con un paso `rotation` o una acción `flip` en la parrilla 1, que no tiene rotor: contesta `no_rotor`. La web ya no deja elegir la derecha para esos programas.

### Por parrilla — `status/...` (ESP32 → Cliente)

| Topic | Retained | Payload | Propósito |
| --- | --- | --- | --- |
| `grill/{id}/status/sensor/position` | sí | número | Posición del encoder (0–100). Se publica cada `SENSOR_UPDATE_INTERVAL` (1,5 s). |
| `grill/{id}/status/sensor/rotation` | sí | número | Ángulo del rotor. |
| `grill/{id}/status/sensor/temperature` | sí | número | Temperatura en °C (PT100). |
| `grill/{id}/status/movement/vertical` | sí | `up` / `down` / `stop` | Lo que hace de verdad el actuador lineal, lo haya movido quien sea: un mando, un `set_position`, un programa, la igualación de dual o un cambio de modo. `MovementManager::publish_movement_state()` lo publica solo cuando cambia. Los mandos de `/control` se pintan con esto, no con la última orden enviada. |
| `grill/{id}/status/movement/rotation` | sí | `clockwise` / `counter_clockwise` / `stop` | Lo mismo para el rotor. Solo la parrilla 0. |
| `grill/{id}/status/program/current` | **sí** | objeto (ver abajo) | Estado **completo** del programa en ejecución. |
| `grill/{id}/status/result` | no | ver envoltorio | Respuesta a un comando de esa parrilla. |
| `grill/{id}/log` | no | texto | Trazas del firmware (`GrillMQTT::print()` espeja aquí todo lo que va al serie). |

`status/program/current` es el topic central de la experiencia multiusuario. Lo publica `ProgramManager::publish_program_status()` **con retain**, y lleva el programa entero, no solo el progreso:

```json
{
  "isRunning": true,
  "name": "Chuletón",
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

- Los campos vacíos de un paso se **omiten** (el firmware solo escribe los que tienen valor).
- `stepStartUnix` se inyecta **solo en el paso actual**: es el timestamp UTC en que empezó, y es lo que permite al cliente pintar una cuenta atrás correcta aunque se conecte a mitad.
- `hold` aparece **solo mientras un paso `temperature` mantiene una temperatura**, y sobrevive a ese paso: la regulación sigue durante los pasos de espera siguientes. Es `{ "temperature": 180, "band": 5, "status": "..." }`, con `status` en `reaching` (buscándola), `holding` (dentro del margen), `fire_too_weak` (parrilla en su altura mínima y aún por debajo), `fire_too_strong` (al 100 % y aún por encima), `not_reached` (el paso agotó su plazo y el programa siguió) o `sensor_failed` (sin lectura del termopar; la parrilla no se mueve). Se republica cuando cambia el estado, nunca en cada corrección. El cliente lo enseña como una línea fija en el panel de ejecución, sin toasts.
- `positionAnchor` aparece **solo en los programas `relative`**: es la altura (0-100) a la que el firmware suma sus pasos, la que tenía la parrilla al arrancar. El cliente lo usa para simular los pasos que faltan y avisar de los que no harán lo escrito; sin él tendría que suponer que el ancla es la altura actual, que en marcha ya no lo es.
- Cuando no hay programa corriendo el payload es simplemente `{ "isRunning": false }`.
- El firmware lo reescribe al arrancar, en cada reconexión al broker y al rechazar un `cancel` o `skip_step` con `no_program_running`. Así un retenido de antes de un reinicio no deja un programa fantasma en la UI.

---

## Flujos principales

### Flujo 1: ejecución de un programa

```mermaid
sequenceDiagram
    participant A as Cliente A
    participant B as Broker
    participant E as ESP32
    participant C as Cliente B

    A->>B: grill/0/action/program/execute<br/>{ value: {programId, steps, ...}, requestId }
    B->>E: comando
    E->>E: ProgramManager::execute_program()<br/>(guarda el programa en RAM)
    E->>B: grill/0/status/result { ok: true }
    E->>B: grill/0/status/program/current (retained)
    B->>A: progreso
    B->>C: progreso (todos los clientes suscritos)
```

1. El cliente publica el programa completo en `grill/0/action/program/execute`.
2. El ESP32 lo guarda en RAM (**no** en flash: un reinicio pierde el programa en curso, es un compromiso deliberado para no desgastar la flash) y arranca la máquina de estados. Al volver de un reinicio publica `{ "isRunning": false }`, así que para los clientes el programa queda cancelado.
3. Con cada avance publica `status/program/current` retenido.
4. Todos los clientes suscritos actualizan su UI. `RunningProgramsContext` se suscribe con comodín a `grill/+/status/program/current`, así que cubre las dos parrillas con una sola suscripción.
5. **Saltar paso**: el botón de `ProgramExecutionStatus` publica `action/program/skip_step`, sin confirmación. El ESP32 avanza y republica `status/program/current` con el nuevo `currentStepIndex`, o `{ "isRunning": false }` si era el último. En `localhost` no hay ESP32, así que `useGrillCommands` publica ese estado él mismo, igual que hace con el cancel.
6. **Editar un paso en marcha**: el lápiz de un paso en la lista "Secuencia" abre la misma modal de pasos de crear programas, con el tipo bloqueado y sin vista 3D, y publica `action/program/edit_step`. Solo lo llevan los pasos futuros y la espera en curso, nunca una acción. El ESP32 reescribe el paso en RAM y republica `status/program/current`. En la espera en curso la modal abre con lo que le queda, y lo que se ponga cuenta desde ahora: el firmware reinicia esa espera, así que la lista muestra ese tiempo y la cuenta atrás empieza en él. En `localhost`, `useGrillCommands` republica el estado él mismo.

### Flujo 2: sincronización de un cliente nuevo

Aquí **no hay petición de detalles**. Como `status/program/current` va retenido y lleva el programa entero, el broker se lo entrega al cliente nuevo en cuanto se suscribe, sin que este tenga que pedir nada ni consultar la API:

```mermaid
sequenceDiagram
    participant C as Cliente nuevo
    participant B as Broker
    participant E as ESP32

    E->>B: grill/0/status/program/current (retained)
    C->>B: subscribe grill/+/status/program/current
    B-->>C: mensaje retenido con el programa completo
    Note over C: UI completa sin ninguna petición extra
```

Detalle de implementación en el cliente: `useMqtt.subscribe()` registra el handler local **antes** de suscribirse en el broker, precisamente para no perderse el mensaje retenido que llega inmediatamente después.

### Flujo 3: control manual

`ControlPad` → `useGrillCommands` → `sendCommand()`, que antepone `grill/{grillIndex}/` y envuelve el payload. Los topics son los cuatro de `action/movement/...`. El hook valida rangos en cliente (posición 0–100, rotación 0–360, temperatura 0–500) antes de publicar, y el firmware vuelve a validar en su frontera.

`handleSetTemperature` hoy **no publica nada**: muestra un aviso de "pendiente de implementación en el firmware".

### Flujo 4: cambio de modo single/dual

1. `CurrentModeContext` publica `grill/request_current_mode` cada segundo hasta recibir el modo (en modo `silent`, para no encadenar toasts).
2. La página `/mode` publica `grill/request_mode_change` con `single` o `dual`.
3. El firmware **no responde en el acto**: `modeManager->requestMode()` solo registra la intención y llama a `defer()`. La decisión se toma en una iteración posterior del `loop()`, y ahí sale un `ok` o un `mode_change_denied`.
4. El nuevo modo se publica retenido en `grill/current_mode`.

### Flujo 5: desconexión y reinicio

- **Caída de la parrilla**: el broker publica el LWT `offline` en `grill/connection`. El cliente marca la parrilla como desconectada y desactiva los controles. Si se intenta publicar un comando con la parrilla `offline`, `useMqtt.publish()` avisa con un toast en vez de fallar en silencio. El panel del programa en ejecución **no** se limpia con el LWT: sigue visible hasta que el ESP32 vuelve y reescribe `status/program/current`.
- **Recalibración**: `grill/reset_status` pasa a `resetting` y vuelve a `ready`. Mientras está en `resetting`, el firmware rechaza cualquier comando de parrilla con el error `resetting`; `grill/request_mode_change` no, porque no pasa por `Grill`.
- **Cancelar la igualación al pasar a dual**: `ResettingOverlay` muestra "Ezeztatu" cuando el modo actual es `dual` (en un reinicio no sale). Publica `grill/request_mode_change` con `single`: el ESP32 para los dos actuadores donde estén, vuelve a single y, como estaba igualando, publica `ready`, que cierra la ventana. Las parrillas se quedan a alturas distintas.

### Flujo 6: eventos de quién hizo qué

El ESP32 publica en `grill/event`, **sin retain**, cada orden que de verdad aplica, con el `user` que venía en el sobre. Así un evento solo existe si pasó, y la web y Home Assistant leen la misma fuente. Los campos vacíos no se mandan; `grill` es 0 o 1 y `step` cuenta desde 0.

| `type` | Campos | Cuándo |
| --- | --- | --- |
| `program_started` | `grill`, `program`, `user` | `execute` aceptado |
| `program_cancelled` | `grill`, `program`, `user` | `cancel` con un programa en marcha, un `execute` encima de otro o una parada de emergencia |
| `program_completed` | `grill`, `program` | El programa acaba solo |
| `step_skipped` | `grill`, `program`, `step`, `user` | `skip_step` aceptado |
| `step_edited` | `grill`, `program`, `step`, `user` | `edit_step` aceptado |
| `mode_changed` | `mode` (`single`/`dual`), `user` | El modo cambia de verdad por `request_mode_change` (no al releer el retenido al arrancar) |
| `emergency_stop` | `user` | `emergency_stop` recibido |

En la web, `GrillEventToasts` (montado en `providers.tsx`) los enseña con `OtherUserToast`: el nombre arriba con un icono de personas y el texto debajo. Verde al lanzar un programa, rojo al cancelarlo, azul para pasos y modo, y rojo fuerte para la parada de emergencia, que se queda hasta cerrarla; los demás duran 6 s. No sale si `user` es el usuario actual (comparados en minúsculas), y sin `user` pone "Norbait". `program_completed` no tiene toast: es para Home Assistant.

---

## Códigos de error

El firmware envía **códigos**, nunca texto de interfaz: así reescribir un mensaje no obliga a reflashear la parrilla. La traducción a castellano vive en `src/constants/commandErrors.ts`.

| Código | Cuándo |
| --- | --- |
| `invalid_json` | El programa recibido en `execute` no deserializa, o a `set_pose` le falta `position` o `rotation`. |
| `no_steps` | El programa no trae array `steps`. |
| `no_rotor` | Comando de rotación, o programa con pasos `rotation` o `flip`, dirigido a una parrilla sin rotor (la 1). |
| `rotation_out_of_range` | `set_rotation` o `set_pose` fuera de `[0, 360)`. |
| `mode_change_denied` | El cambio de modo no se pudo aplicar. |
| `no_program_running` | `cancel`, `skip_step` o `edit_step` sin programa en curso. Antes de contestar, el firmware republica `status/program/current`, que corrige al cliente que creía ver un programa. |
| `rotation_unsafe` | Un giro con destino que no se puede asegurar: el encoder de posición no contesta, o la subida previa no llegó dentro de `MOVEMENT_TIMEOUT`. |
| `rotor_busy` | `reset_rotation` o `set_pose` con un programa en marcha o un movimiento sin terminar. |
| `encoder_not_answering` | Programa `relative` que no puede anclar su posición inicial. |
| `no_sensor` | Programa con pasos `temperature` enviado a una parrilla sin termopar (la 1). |
| `step_not_editable` | `edit_step` sobre un paso ya hecho, un paso en marcha que no es una espera, una acción, o con un paso de otro tipo. |
| `resetting` | Cualquier comando recibido durante una recalibración. |

`resetting` es el único que **no** tiene una constante `ERROR_*` en `GrillConstants.h`: el firmware reutiliza `PAYLOAD_RESETTING` como código de error. Es correcto, pero es la clase de detalle que una comparación mecánica entre los dos ficheros marca como divergencia.

---

## Depuración

```bash
mosquitto_sub -v -t 'grill/#'
```

Para simular un comando a mano, recuerda el envoltorio (aunque el firmware también acepta payloads planos, tratándolos como `EVERYONE`):

```bash
mosquitto_pub -t 'grill/0/action/movement/vertical' -m '{"value":"up","requestId":"manual-1"}'
```

Cuando el broker es `localhost` —`MQTT_HOST=localhost`, o vacío con la página en localhost— el cliente activa además algunos atajos de simulación (ver `src/utils/mqttSimulators.ts` e `isLocalBroker` en `useGrillCommands`), que publican estado *impostando al ESP32* en vez de mandarle órdenes.
