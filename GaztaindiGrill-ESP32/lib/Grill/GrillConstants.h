#ifndef GRILL_CONSTANTS_H
#define GRILL_CONSTANTS_H

class GrillConstants {
public:

    // Maximum ammount of steps permitted in a program
    static constexpr int MAX_PROGRAM_STEPS = 50;

    static constexpr int NUM_GRILLS = 2;

    // Special values
    static constexpr int NO_TARGET = -999;
    static constexpr float ENCODER_ERROR = -9999.0f;
    
    // Hardware constants (PT100)
    static constexpr float RREF = 430.0f;
    static constexpr float RNOMINAL = 100.0f;
    
    // Margins
    static constexpr int POSITION_MARGIN = 0;
    static constexpr int ROTOR_MARGIN = 0;
    static constexpr int SYNC_MARGIN = 0; // Margin for dual mode synchronization

    // Rotation telemetry: a reading every few degrees while turning, and the exact one once still.
    static constexpr int ROTOR_PUBLISH_STEP = 5;
    static constexpr unsigned long ROTOR_SETTLE_MS = 300;

    // ADC reads averaged into each rotor angle, every loop pass (about 25 us each).
    static constexpr int ROTOR_ADC_SAMPLES = 16;

    // Rotor tilt faults. A cut OUT wire leaves GPIO 34 floating, which reads as noise; a lost VCC or
    // a jam reads as an angle that stops changing. The stuck time must cover crossing the ~22
    // degrees around the sensor's 0 that the ADC reads clipped.
    static constexpr float ROTOR_NOISE_MAX = 0.1f;            // 1 - mean resultant length of a burst
    static constexpr unsigned long ROTOR_FAULT_MS = 500;      // noisy this long means faulty
    static constexpr unsigned long ROTOR_STUCK_MS = 3000;     // turning without the angle changing

    // Temperature steps. The thermocouple rides with the rack, so these are what the meat gets,
    // not the embers. The sensor lags about 30 s, so a narrow band wants small steps.
    static constexpr int TEMPERATURE_BAND = 5;                             // degrees either side
    static constexpr int TEMPERATURE_STEP_PCT = 2;                         // travel per correction
    static constexpr unsigned long TEMPERATURE_SETTLE_MS = 10000;          // wait after a correction
    static constexpr unsigned long TEMPERATURE_REACH_TIMEOUT_MS = 600000;  // the step moves on anyway
    static constexpr int TEMPERATURE_AVERAGE_SAMPLES = 2;                  // one per TEMPERATURE_UPDATE_INTERVAL

    // Rotation headroom. The rack is 30 cm deep and turns on its central axis, so tilting it
    // 90 degrees drops its lower edge 15 cm. The linear actuator's whole travel is also 30 cm
    // and at 0% the rack reaches the embers, so those 15 cm are half the position range.
    static constexpr int ROTATION_MAX_DROP_PCT = 50;

    // Air left under the edge at 90 degrees: 3 cm over a 30 cm travel. Scaled by the tilt.
    static constexpr int CLEARANCE_PCT = 10;

    // Height a turn through 90 or 270 degrees demands before the rotor may start. It is
    // min_safe_position(90), the worst case.
    static constexpr int SAFE_ROTATION_POSITION_PCT = 60;

    // Rotor PWM duty. Manual turns run slower so the tilt can be set by eye; anything with a
    // destination runs flat out. Too low a duty stalls a loaded rack instead of moving it, so
    // lower this only against real weight.
    static constexpr int ROTOR_PWM_MANUAL = 160;
    static constexpr int ROTOR_PWM_FULL = 255;

    // Turns slow down over their last degrees: at full duty the rack coasts a degree past the target.
    static constexpr int ROTOR_APPROACH_DEG = 10;
    static constexpr int ROTOR_PWM_APPROACH = 160;

    // Timeouts
    static constexpr unsigned long RESET_TIMEOUT = 1000;
    static constexpr unsigned long MOVEMENT_TIMEOUT = 30000;
    
    // Time intervals
    static constexpr unsigned long TEMPERATURE_UPDATE_INTERVAL = 5000;
    static constexpr unsigned long PROGRAM_UPDATE_INTERVAL = 100;
    
    // --- MQTT TOPICS ---
    
    // -- Global Topics --
    static constexpr const char* TOPIC_LWT = "grill/connection";
    static constexpr const char* TOPIC_RESET_STATUS = "grill/reset_status";
    static constexpr const char* TOPIC_CURRENT_MODE = "grill/current_mode";
    static constexpr const char* TOPIC_REQ_MODE_CHANGE = "grill/request_mode_change";
    static constexpr const char* TOPIC_CMD_REQ_CURRENT_MODE = "grill/request_current_mode";
    static constexpr const char* TOPIC_CMD_SYS_RESTART = "grill/restart";
    static constexpr const char* TOPIC_CMD_SYS_EMERGENCY_STOP = "grill/emergency_stop";
    static constexpr const char* TOPIC_MQTT_LOGGER = "grill/mqtt_logger";
    static constexpr const char* TOPIC_TIME = "grill/time"; // current UTC unix time (retained)
    // Who did what, published once the order is applied. NOT retained: a toast or a phone alert.
    static constexpr const char* TOPIC_EVENT = "grill/event";
    
    // -- Command Topics (Client -> ESP32) --
    // Base: grill/{id}/...
    static constexpr const char* TOPIC_CMD_MOVE_VERTICAL = "action/movement/vertical";
    static constexpr const char* TOPIC_CMD_MOVE_ROTATION = "action/movement/rotation";
    static constexpr const char* TOPIC_CMD_SET_POSITION = "action/movement/set_position";
    static constexpr const char* TOPIC_CMD_SET_ROTATION = "action/movement/set_rotation";
    // Height and tilt in one manoeuvre: { "position": 0-100, "rotation": 0-359 }.
    static constexpr const char* TOPIC_CMD_SET_POSE = "action/movement/set_pose";

    static constexpr const char* TOPIC_CMD_PROG_EXECUTE = "action/program/execute";
    static constexpr const char* TOPIC_CMD_PROG_CANCEL = "action/program/cancel";
    static constexpr const char* TOPIC_CMD_PROG_SKIP_STEP = "action/program/skip_step";
    static constexpr const char* TOPIC_CMD_PROG_EDIT_STEP = "action/program/edit_step";
    static constexpr const char* TOPIC_CMD_REQ_PROG_STATUS = "action/request/program_status";   
    
    // -- State Topics (ESP32 -> Client) --
    // Base: grill/{id}/...
    static constexpr const char* TOPIC_LOG = "log";
    static constexpr const char* TOPIC_STATE_SENSOR_POSITION = "status/sensor/position";
    static constexpr const char* TOPIC_STATE_SENSOR_ROTATION = "status/sensor/rotation";
    static constexpr const char* TOPIC_STATE_SENSOR_TEMP = "status/sensor/temperature";

    // What each motor is really doing, whoever moved it: up/down/stop and clockwise/
    // counter_clockwise/stop. Retained, published only when it changes.
    static constexpr const char* TOPIC_STATE_MOVEMENT_VERTICAL = "status/movement/vertical";
    static constexpr const char* TOPIC_STATE_MOVEMENT_ROTATION = "status/movement/rotation";

    static constexpr const char* TOPIC_STATE_PROG_CURRENT = "status/program/current";

    // Answer to one command. NOT retained: it is a reply, not state, so replaying it
    // to the next client that connects would show a stale toast.
    static constexpr const char* TOPIC_STATE_RESULT = "status/result";

    // --- MQTT PAYLOADS ---
    
    // JSON field names for program steps
    static constexpr const char* JSON_TIME = "time";
    static constexpr const char* JSON_TEMPERATURE = "temperature";
    static constexpr const char* JSON_POSITION = "position";
    static constexpr const char* JSON_ROTATION = "rotation";
    static constexpr const char* JSON_ACTION = "action";
    static constexpr const char* JSON_REFERENCE_TYPE = "referenceType";
    // Inside status/program/current, only for relative programs: the height they add their steps to.
    static constexpr const char* JSON_POSITION_ANCHOR = "positionAnchor";

    // Editing a running program's step: { "index": 2, "step": { "time": 300 } }
    static constexpr const char* JSON_INDEX = "index";
    static constexpr const char* JSON_STEP = "step";

    // Temperature hold, inside status/program/current while a program holds one:
    // "hold": { "temperature": 180, "band": 5, "status": "holding" }
    static constexpr const char* JSON_HOLD = "hold";
    static constexpr const char* JSON_HOLD_BAND = "band";
    static constexpr const char* JSON_HOLD_STATUS = "status";
    static constexpr const char* PAYLOAD_HOLD_REACHING = "reaching";
    static constexpr const char* PAYLOAD_HOLD_HOLDING = "holding";
    static constexpr const char* PAYLOAD_HOLD_FIRE_TOO_WEAK = "fire_too_weak";
    static constexpr const char* PAYLOAD_HOLD_FIRE_TOO_STRONG = "fire_too_strong";
    static constexpr const char* PAYLOAD_HOLD_NOT_REACHED = "not_reached";
    static constexpr const char* PAYLOAD_HOLD_SENSOR_FAILED = "sensor_failed";

    // Request/response envelope. Every command arrives as { "value": ..., "requestId": ... }
    // and every answer goes out as { requestId, command, ok, error? }.
    static constexpr const char* JSON_REQUEST_ID = "requestId";
    static constexpr const char* JSON_VALUE = "value";
    static constexpr const char* JSON_COMMAND = "command";
    static constexpr const char* JSON_OK = "ok";
    static constexpr const char* JSON_ERROR = "error";
    // Optional in the envelope: who sent the command, echoed in grill/event.
    static constexpr const char* JSON_USER = "user";

    // grill/event: { type, user?, grill?, program?, step?, mode? }. "step" reuses JSON_STEP, 0-based.
    static constexpr const char* JSON_TYPE = "type";
    static constexpr const char* JSON_GRILL = "grill";
    static constexpr const char* JSON_PROGRAM = "program";
    static constexpr const char* JSON_MODE = "mode";
    static constexpr const char* EVENT_PROGRAM_STARTED = "program_started";
    static constexpr const char* EVENT_PROGRAM_CANCELLED = "program_cancelled";
    static constexpr const char* EVENT_PROGRAM_COMPLETED = "program_completed";
    static constexpr const char* EVENT_STEP_SKIPPED = "step_skipped";
    static constexpr const char* EVENT_STEP_EDITED = "step_edited";
    static constexpr const char* EVENT_MODE_CHANGED = "mode_changed";
    static constexpr const char* EVENT_EMERGENCY_STOP = "emergency_stop";


    // General payloads
    static constexpr const char* PAYLOAD_LWT_ONLINE  = "online";
    static constexpr const char* PAYLOAD_LWT_OFFLINE = "offline";

    static constexpr const char* PAYLOAD_RESETTING = "resetting";
    static constexpr const char* PAYLOAD_RESET_READY = "ready";


    // Command payloads
    static constexpr const char* PAYLOAD_UP = "up";
    static constexpr const char* PAYLOAD_DOWN = "down";
    static constexpr const char* PAYLOAD_STOP = "stop";
    static constexpr const char* PAYLOAD_CLOCKWISE = "clockwise";
    static constexpr const char* PAYLOAD_COUNTER_CLOCKWISE = "counter_clockwise";
    static constexpr const char* PAYLOAD_SINGLE = "single";
    static constexpr const char* PAYLOAD_DUAL = "dual";

    // Program reference type payloads
    static constexpr const char* PAYLOAD_REFERENCE_TYPE_ABSOLUTE = "absolute";
    static constexpr const char* PAYLOAD_REFERENCE_TYPE_RELATIVE = "relative";

    // Sentinel requestId: the answer is for every connected client, not just the
    // one that asked. Used for things that happen to the grill rather than to a
    // single request (emergency stop, a program cancelled by somebody else).
    static constexpr const char* PAYLOAD_REQUEST_ID_EVERYONE = "EVERYONE";

    // --- COMMAND ERROR CODES ---
    // Codes, never display text: the client owns the wording, so rewording a
    // message must not require reflashing the grill.
    static constexpr const char* ERROR_INVALID_JSON = "invalid_json";
    static constexpr const char* ERROR_NO_STEPS = "no_steps";
    static constexpr const char* ERROR_NO_ROTOR = "no_rotor";
    static constexpr const char* ERROR_ROTATION_OUT_OF_RANGE = "rotation_out_of_range";
    static constexpr const char* ERROR_MODE_CHANGE_DENIED = "mode_change_denied";
    static constexpr const char* ERROR_NO_PROGRAM_RUNNING = "no_program_running";
    static constexpr const char* ERROR_ENCODER_NOT_ANSWERING = "encoder_not_answering";
    static constexpr const char* ERROR_ROTATION_UNSAFE = "rotation_unsafe";
    static constexpr const char* ERROR_ROTOR_BUSY = "rotor_busy";
    static constexpr const char* ERROR_NO_SENSOR = "no_sensor";
    static constexpr const char* ERROR_STEP_NOT_EDITABLE = "step_not_editable";
};

#endif
