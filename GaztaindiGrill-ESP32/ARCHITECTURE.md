# Arquitectura del Firmware - GaztaindiGrill

Este documento describe la arquitectura del software para el microcontrolador ESP32 del proyecto GaztaindiGrill. Su objetivo es servir como guía de mantenimiento y referencia para futuras modificaciones.

## 1. Estructura de Clases y Separación de Responsabilidades

El firmware sigue un diseño orientado a objetos para separar las responsabilidades y facilitar su mantenimiento. Las clases principales son:

-   **`GaztaindiGrill.cpp` (Fichero Principal):**
    -   Es el punto de entrada de la aplicación (`setup()` y `loop()`).
    -   Gestiona las conexiones primarias (WiFi y MQTT).
    -   Actúa como un **despachador principal**: en el `loop()` llama a las actualizaciones de los sistemas principales y en el `callback` de MQTT enruta los mensajes a la clase `Grill` correspondiente.

-   **`GrillSystem`:**
    -   Clase contenedora que gestiona el conjunto de todas las parrillas (`Grill`). En nuestro caso, crea y mantiene las 2 instancias de `Grill`.

-   **`Grill`:**
    -   Representa una única parrilla. Actúa como una **fachada (Facade)** que simplifica la interacción con los subsistemas.
    -   Recibe los comandos MQTT (ej: `action/program/execute`) y los delega al gestor apropiado (ej: `ProgramManager`).

-   **`ProgramManager`:**
    -   **Es el cerebro de la ejecución de programas.** Contiene la máquina de estados (`ProgramState`, `StepState`) que controla el avance de un programa paso a paso.
    -   Interpreta el JSON del programa y lo convierte en una secuencia de acciones. Cada paso es **una sola cosa**, y `start_current_step()` decide cuál en este orden: `action`, `temperature`, `position`, `rotation`, `time` (espera). Un paso sin ninguno de esos campos se salta.
    -   Mantiene el estado del programa actual **en RAM** (no sobrevive a reinicios en la versión actual).

-   **`MovementManager`:**
    -   Responsable de todo el movimiento físico: actuador lineal (posición) y motor de rotación (inclinación).
    -   Aloja el **seguro de holgura de rotación** descrito en §6.
    -   Todo arranque o parada de un motor pasa por sus seis funciones básicas (`go_up_raw()`, `go_down_raw()`, `stop_lineal_actuator_raw()`, `rotate_clockwise()`, `rotate_counter_clockwise()`, `stop_rotor()`), que apuntan lo que hace cada motor. `publish_movement_state()`, en cada vuelta del bucle, lo publica retenido en `status/movement/vertical` y `status/movement/rotation` solo si ha cambiado, así que los mandos de la web reflejan el motor real aunque lo haya movido un programa, la igualación de dual u otro usuario.

-   **`GrillMQTT`:**
    -   Es un "wrapper" o envoltorio que simplifica la comunicación con el broker MQTT. Centraliza la lógica para publicar y suscribirse a topics, parsearlos, etc.
    -   `parse_topic()` es quien antepone el prefijo: `grill/{id}/<accion>` para una parrilla concreta, o `grill/<accion>` cuando el índice es `-1` (instancia de sistema).
    -   Implementa además el protocolo petición/respuesta descrito en §2.

-   **`DualModeCoordinator`:**
    -   Coordina las dos parrillas cuando el sistema está en modo `dual` (frente a `single`), incluyendo la recalibración conjunta que publica `grill/reset_status`.

-   **`HardwareManager`, `GrillSensor`, `StatusLed`:**
    -   Clases de bajo nivel que abstraen la interacción directa con el hardware (sensores, motores, LEDs).

## 2. Protocolo de Comandos: Petición / Respuesta

Los comandos no son "dispara y olvida". Todo lo que llega a un topic `action/...` viene envuelto como `{ "value": <payload>, "requestId": "<uuid>" }`, y el ESP32 contesta en `grill/{id}/status/result` (QoS 1, **sin retain**) con `{ requestId, command, ok, error? }`.

El flujo dentro del firmware:

1.  El despachador (`GaztaindiGrill.cpp`) llama a `GrillMQTT::parse_request()`, que desenvuelve el sobre **una sola vez**. Si el payload no es JSON (un `mosquitto_pub` a pelo, un cliente antiguo), sigue siendo utilizable: se trata como `value` plano y se le asigna el `requestId` centinela `EVERYONE`.
2.  Se pasa la `GrillRequest` **por referencia** al handler. Es un valor por petición y no estado dentro de `GrillMQTT` a propósito: `client.loop()` puede entregar varios mensajes en una misma iteración, y un "id actual" como miembro de la clase acabaría respondiendo al cliente equivocado.
3.  **El éxito es lo que no falló.** Los handlers solo escriben sus rechazos (`reply_error()`); al volver, el despachador llama a `reply_ok_if_unanswered()`, que responde `ok` si nadie contestó.
4.  `defer()` marca la petición como respondida sin responder: es para resultados que se deciden en una iteración posterior del `loop()` (el cambio de modo), que contestarán con `reply_to()`.
5.  Una petición con id `EVERYONE` **no** recibe ok automático: significa que nadie está esperando. Esto es lo que evita que el ESP32 se conteste a sí mismo al releer, al arrancar, sus propios topics retenidos (`current_mode`, `reset_status`).

Los códigos de error (`ERROR_*` en `GrillConstants.h`) son códigos máquina, nunca texto de interfaz: el texto vive en el cliente, para que reescribir un mensaje no obligue a reflashear la parrilla.

### Eventos: quién hizo qué

El sobre puede traer también `user`, el nombre de quien mandó la orden; `parse_request()` lo guarda en `GrillRequest.user`. Cuando una orden se aplica de verdad, el firmware lo cuenta en `grill/event` (sin retain) con `GrillMQTT::publish_event()`:

- `ProgramManager`: `program_started` al final de `execute_program()`, `program_cancelled` en `cancel_program()` (el `cancel`, un `execute` encima de otro programa y la parada de emergencia pasan por ahí), `program_completed` cuando `update_program()` acaba los pasos, `step_skipped` y `step_edited`.
- `GrillSystem`: `emergency_stop`, y `mode_changed` en `set_system_mode()` cuando el cambio vino de `request_mode_change`. `ModeManager` guarda el usuario junto al `requestId`, porque el cambio se decide en otra iteración del `loop()`.

La tabla completa está en `GaztaindiGrill-NextJS/docs/mqtt.md` (flujo 6). La web enseña estos eventos como toasts y Home Assistant manda avisos al móvil con ellos.

## 3. Flujo de Sincronización de Estado (Multi-Usuario)

Este es el flujo clave para asegurar que cualquier cliente que se conecte pueda ver el estado actual de un programa en ejecución.

**Problema:** Un nuevo cliente (Usuario B) se conecta y necesita saber qué programa está ejecutando la parrilla, que fue iniciado por el Usuario A. No puede pedirlo a la API, porque la API podría tener una versión más nueva del programa que la que se está cocinando ahora mismo. La fuente de verdad es la RAM del ESP32.

**Solución: un único topic retenido.**

`ProgramManager::publish_program_status()` publica el estado en `grill/{id}/status/program/current` **con el flag `retain`**, y ese mensaje contiene el programa **entero**, no solo el progreso:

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

El broker guarda el último mensaje retenido y se lo entrega automáticamente a cualquier cliente en cuanto se suscribe. **No hace falta ninguna petición de detalles**: el cliente nuevo tiene la información completa nada más conectarse.

Detalles que importan:

-   Los campos vacíos de cada paso se **omiten** del JSON en lugar de enviarse a `null`.
-   `stepStartUnix` se inyecta **solo en el paso actual**: es el timestamp UTC en que arrancó ese paso, y es lo que permite a un cliente recién conectado calcular bien el tiempo restante en lugar de suponer que el paso empezó cuando él llegó.
-   `positionAnchor` se añade **solo en los programas `relative`**: es el `positionAnchor` que `execute_program()` tomó del encoder, la altura a la que se suman los pasos. El cliente lo necesita para simular los pasos que faltan desde donde está la parrilla.
-   Cuando no hay nada ejecutándose el payload es `{ "isRunning": false }`, también retenido, lo que limpia el estado en todos los clientes.
-   El retenido sobrevive a un reinicio del ESP32, así que el firmware lo **reescribe** en tres momentos además de cada avance: al arrancar (`GrillSystem::initialize_system()`, antes de esperar al reset), en cada reconexión al broker (`connect_to_mqtt()`) y cuando rechaza un `cancel` o `skip_step` con `no_program_running`. Tras un reinicio eso publica `false`; tras un corte de red sin reinicio, el programa real que sigue en RAM.
-   `action/program/edit_step` (`{ index, step }`) reescribe un paso de la copia en RAM y republica el retenido: los cambios son solo para esa ejecución, nunca vuelven a la API. `ProgramManager::edit_step()` comprueba que haya programa y que `index` esté dentro del array, y rechaza con `step_not_editable` un paso ya hecho, uno en marcha que no sea una espera, una acción o un cambio de tipo (`step_kind()`, en el orden de `start_current_step()`). Mantener el tipo es lo que impide que una edición meta en la parrilla 1 un giro o una temperatura que `missing_hardware()` habría rechazado al ejecutar. Una espera en curso vuelve a empezar con el tiempo nuevo (`stepDurationStart` y `stepStartUnix` se reinician), para que lo que pone el usuario cuente desde ese momento; un paso de movimiento o temperatura ya arrancado sigue como empezó.
-   Existe `grill/{id}/action/request/program_status`, que fuerza una republicación. El cliente web **no lo usa**; queda como herramienta de depuración manual.

> Versiones anteriores de este documento describían un esquema de petición/respuesta con `get_running_program_details` y `running_program_details_response`. **Ese esquema ya no existe**, y sus topics tampoco.

## 4. Gestión de Desconexiones (Robustez del Sistema)

Para evitar "estados fantasma" en los clientes (que la UI muestre un programa en ejecución cuando el ESP32 está apagado), se utiliza el mecanismo **Last Will and Testament (LWT)** de MQTT.

-   **Al Conectar:** El ESP32 se registra en el broker con una "última voluntad" sobre el topic **global** `grill/connection` (`TOPIC_LWT`): si se desconecta de forma inesperada, el broker publicará `offline` ahí. Es un único topic para todo el sistema, no uno por parrilla — las dos parrillas viven en el mismo microcontrolador, así que caen juntas.
-   **Al Desconectar:** El broker ejecuta la "voluntad" y notifica a todos los clientes.
-   **En el Cliente:** La aplicación web está suscrita a `grill/connection`. Si recibe `offline`, marca la parrilla como desconectada; si se intenta enviar un comando en ese estado, avisa en vez de fallar en silencio. El LWT **no** limpia el programa en ejecución: `RunningProgramsContext` no mira `grill/connection`, así que el panel sigue visible (con los botones desactivados) hasta que el ESP32 vuelve y reescribe `status/program/current` (§3).
-   **Recalibración:** aparte del LWT, `grill/reset_status` (retenido) alterna entre `resetting` y `ready`. Mientras está en `resetting` el firmware rechaza cualquier comando de parrilla con el código de error `resetting`. Al pasar a dual, `DualModeCoordinator` mueve las dos parrillas a la vez hasta la altura media (redondeada hacia arriba, y nunca por debajo del suelo de inclinación de la izquierda): la de arriba baja y la de abajo sube. Cada una para al llegar o pasarse; si la inercia las deja separadas, la más baja sube hasta igualar. Si un encoder no contesta, las dos paran y no se baja a ciegas. El cambio de modo sí entra: pedir `single` a mitad de la igualación de `DualModeCoordinator` para los dos actuadores donde estén, y el coordinador publica `ready` al ver que ha dejado de estar en dual, porque si no el estado retenido se quedaría en `resetting`. `resetting` se publica una sola vez, al empezar a igualar.

## 5. Nota sobre la Persistencia de Estado (Futuras Mejoras)

**IMPORTANTE:** La versión actual del firmware **NO guarda el estado de ejecución si el ESP32 se reinicia o se corta la alimentación.**

-   **Efecto:** un corte de luz **cancela** el programa. Al arrancar, el firmware publica `{ "isRunning": false }` en las dos parrillas para que ningún cliente siga mostrando el programa perdido (§3).

-   **Decisión de Diseño:** Se eliminó la lógica de guardado en la memoria Flash interna para simplificar el código y evitar el desgaste prematuro del chip por escrituras constantes.

-   **Solución Futura (Ideal):** Para implementar una reanudación precisa al segundo, la solución correcta es añadir al circuito un chip de **memoria FRAM (RAM Ferroeléctrica)**.
    -   La FRAM permite escrituras constantes y rápidas sin desgaste y no es volátil.
    -   La arquitectura futura consistiría en guardar el JSON del programa en la Flash una vez, y actualizar el progreso (`paso_actual`, `segundos_transcurridos`) en la FRAM cada segundo.

## 6. Seguro de Holgura de Rotación

La rejilla mide 30 cm de fondo y gira sobre su eje central, así que inclinarla 90° baja su borde 15 cm. El recorrido completo del actuador lineal es también de 30 cm y a la posición 0 % la rejilla ya llega a las brasas: esos 15 cm son **la mitad del recorrido**.

Sin seguro, pedir un giro con la parrilla abajo mete la rejilla en la brasa.

**Qué hace.** Ante un giro con destino, `MovementManager` guarda la posición actual, sube a la altura que ese giro concreto necesita, gira, y vuelve a donde estaba.

```
IDLE ──(giro pedido, demasiado bajo)──► LIFTING ──(arriba)──► ROTATING ──(rotor parado)──► RETURNING ──► IDLE
  └──(ya hay holgura)──────────────────────────────────────► ROTATING ──► ...
```

El guard avanza en cada iteración del `loop()` desde `GrillSystem::handle_rotor_operations()`, que ya solo se ejecuta para la parrilla 0.

**Cuánto sube.** `min_safe_position(θ) = (50 + CLEARANCE_PCT)·|sin θ|`, redondeado hacia arriba: el margen de 3 cm bajo el borde crece con la inclinación igual que la caída, así que a 4° pide un 5 % y a 90° un 60 %, sin saltar de golpe al empezar a inclinar. Con una excepción: a menos de `ROTOR_MARGIN` de la horizontal (0° o 180°) devuelve 0, porque no hay borde colgando y la parrilla puede bajar del todo.

La altura que se exige no es la del ángulo destino sino la del **peor punto del arco recorrido**, que calcula `min_safe_position_for_turn()`. Un volteo de 180° cruza los 90° aunque empiece y acabe en horizontal, así que pide el máximo (`SAFE_ROTATION_POSITION_PCT`, 60 %); un giro de 10° no cruza nada y desde el 20 % no sube. Solo cuenta lo que el giro empeora: si ningún punto del arco cuelga más que la rejilla ahora, no sube nada. Un giro hacia plano (de 20° a 0°, de 90° a 0°) nunca sube, aunque la parrilla esté por debajo del suelo del ángulo del que sale.

**Qué cubre y qué no.** Cubre los cuatro caminos que pasan por `go_to_rotor()`: `action/movement/set_rotation`, `action/movement/set_pose`, los pasos de rotación de un programa y la acción `flip` (vía `turn_around()`). **No** cubre los giros manuales (`rotate_clockwise()` / `rotate_counter_clockwise()`): esos los da alguien mirando la parrilla, y frenarlos con una subida automática estorbaba más de lo que protegía. Tampoco pone tope a los movimientos verticales normales.

**Altura e inclinación juntas (`set_pose`).** `go_to_rotor()` acepta una altura final: en vez de volver a donde estaba, la maniobra acaba donde pide el comando. Si esa altura ya es más alta que la que exige el giro, sube directamente hasta ella y se ahorra el viaje de vuelta. El suelo lo pone `go_to()`, así que un destino bajo con la rejilla inclinada se queda en la altura segura. El handler rechaza antes con `rotor_busy` si hay un programa o un movimiento en marcha: la maniobra mide contra la inclinación de la que parte, y pisarla a medias la dejaría midiendo contra otra.

**Interacción con los programas.** `has_any_active_target()` cuenta el estado del guard además de los tres targets. Sin eso, entre la subida y el giro hay un instante en que `targetPosition` ya está limpio y `targetDegrees` todavía no está puesto, y `ProgramManager::check_target_reached()` daría el paso por terminado a mitad de maniobra. Con ello, el tiempo de un paso empieza a contar cuando la maniobra entera ha acabado.

**Saltar un paso no espera al guard.** `action/program/skip_step` llega a `ProgramManager::skip_current_step()`, que limpia los tres targets, llama a `reset_rotation_guard()` y para actuador y rotor donde estén, en cualquier fase: subiendo, girando o volviendo. Saltar a mitad de giro deja la rejilla inclinada, y el paso siguiente arranca desde ahí.

**Suelo en `go_to()`.** Una rejilla que se queda inclinada —tras un paso `rotation`, o tras saltar un paso a mitad de giro— seguiría colgando por debajo de su eje, así que `go_to()` sube cualquier destino hasta `min_safe_position()` del ángulo actual y lo anota en el log. Cubre `set_position`, los pasos de posición de un programa y las propias llamadas del guard, que ya piden alturas por encima del suelo. Los movimientos manuales (`up`/`down`) siguen sin tope: los da alguien mirando la parrilla. En la parrilla 1 no se consulta, porque no lleva encoder de rotor.

**Si no se puede asegurar**, el firmware responde `rotation_unsafe`: o el encoder de posición no contesta al recibir el comando, o la subida no llegó dentro de `MOVEMENT_TIMEOUT`. Como en el segundo caso la respuesta llega tarde, el handler llama a `defer()` y contesta después con `reply_to()`.

> **Supuesto de operación:** el encoder del rotor es incremental y `DeviceEncoder::begin()` lo pone a 0 en cada arranque, sin homing. El firmware da por hecho que **al encender la rejilla está horizontal**. No hay código que lo verifique, pero corregirlo ya no obliga a reiniciar: ver §7.

## 7. Recolocar el Cero del Rotor

Como el cero lo fija `begin()` al arrancar, lo que la parrilla llama 0° es la inclinación que tenía la rejilla al encenderse. Si se montó torcida, todo el §6 mide contra un cero equivocado.

`grill/{id}/action/movement/reset_rotation` (sin `value`) declara cero la inclinación actual. El handler de `Grill` rechaza antes de tocar nada:

-   **`no_rotor`** en la parrilla 1, que no lleva rotor.
-   **`rotor_busy`** si hay un programa en marcha o `has_any_active_target()` es cierto. El seguro del §6 calcula cuánto subir a partir del ángulo **reportado**; mover el cero a mitad de maniobra lo dejaría midiendo contra un marco que ya no existe.

**Por qué publica él mismo el 0.** `GrillSensor::reset_rotor_encoder()` pone `lastRotorEncoderValue` a 0 y publica `"0"` retenido en `status/sensor/rotation` a mano, en vez de dejarlo para el `update_rotor_encoder()` del `loop()`. Tiene que hacerlo porque `get_rotor_encoder_value()` trata una lectura de 0 como muestra mala y devuelve el último valor bueno: por esa vía el topic retenido se quedaría con el ángulo viejo para siempre.

## 8. Pasos de Temperatura

El termopar va montado a la altura de la rejilla y sube y baja con ella. No mide la brasa sino lo que le llega a la carne, así que las temperaturas de los programas se escriben en esa escala: no son comparables con una pistola de infrarrojos apuntando al carbón.

**Qué hace un paso `temperature`.** `ProgramManager` arranca una regulación por pasos:

-   Decide sobre la media de las últimas `TEMPERATURE_AVERAGE_SAMPLES` lecturas de `GrillSensor`, no sobre la última.
-   Dentro de `TEMPERATURE_BAND` no mueve nada. Por debajo baja la parrilla `TEMPERATURE_STEP_PCT` (se acerca a la brasa); por encima la sube.
-   Tras cada corrección espera `TEMPERATURE_SETTLE_MS` a que el termopar reaccione. La espera cuenta desde que el actuador llega, no desde que arranca.

El paso termina la primera vez que la lectura entra en el margen. Si no entra en `TEMPERATURE_REACH_TIMEOUT_MS`, el programa sigue igualmente: nunca se queda colgado por un fuego que no llega.

**Mantener, no buscar una vez.** La regulación sobrevive al paso que la arrancó y sigue durante los pasos siguientes, que es lo que compensa una brasa que se va apagando. La paran:

-   un paso `position`, porque pide una altura explícita;
-   otro paso `temperature`, que la sustituye;
-   saltar el propio paso de temperatura (saltar un paso posterior no la para);
-   el fin o la cancelación del programa, y la parada de emergencia, que ahora cancela el programa en marcha para que nada vuelva a mover la parrilla después de pararla.

Un paso `rotation` o `flip` no la para: mientras `has_any_active_target()` sea cierto (el giro o la subida del seguro del §6) la regulación no corrige, y retoma cuando termina.

**Límites.** Mueve con `go_to()`, así que con la rejilla inclinada nunca baja del suelo seguro del §6. Si hace falta más calor y ya está en ese suelo, o menos y ya está al 100 %, no mueve y lo registra como `fire_too_weak` o `fire_too_strong`. Sin lectura del termopar o del encoder no mueve (`sensor_failed`).

**Ajuste.** Todas las cifras son constantes en `GrillConstants.h`. Con un margen estrecho y un sensor que tarda unos 30 s en asentarse, si la parrilla no para de corregir el orden de ajuste es: subir `TEMPERATURE_SETTLE_MS`, bajar `TEMPERATURE_STEP_PCT` y, por último, ampliar `TEMPERATURE_BAND`.
