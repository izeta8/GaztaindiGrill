// This nested object provides a structured and type-safe way to access the new topic hierarchy.
export const TOPICS = {
  GLOBAL: {
    LWT: 'connection',
    LOG: 'log',
    RESET_STATUS: 'reset_status',
    RESTART: 'restart',
    EMERGENCY_STOP: 'emergency_stop',
    // Who did what, published by the ESP32 once it applies an order. Not retained.
    EVENT: 'event',
  },
  MODE: {
    CURRENT_MODE: 'current_mode',
    REQUEST_CURRENT_MODE: 'request_current_mode',
    REQUEST_MODE_CHANGE: 'request_mode_change',
  },
  ACTION: { // Commands from Client to ESP32
    MOVEMENT: {
      VERTICAL: 'action/movement/vertical',
      ROTATION: 'action/movement/rotation',
      SET_POSITION: 'action/movement/set_position',
      SET_ROTATION: 'action/movement/set_rotation',
      // Height and tilt in one manoeuvre: { position: 0-100, rotation: 0-359 }.
      SET_POSE: 'action/movement/set_pose',
      RESET_ROTATION: 'action/movement/reset_rotation',
    },
    PROGRAM: {
      EXECUTE: 'action/program/execute',
      CANCEL: 'action/program/cancel',
      SKIP_STEP: 'action/program/skip_step',
      EDIT_STEP: 'action/program/edit_step',
    },
    REQUEST: {
      PROGRAM_STATUS: 'action/request/program_status'
    }
  },
  STATUS: { // State messages from ESP32 to Client
    SENSOR: {
      POSITION: 'status/sensor/position',
      ROTATION: 'status/sensor/rotation',
      TEMPERATURE: 'status/sensor/temperature',
    },
    // What each motor is doing right now, whoever moved it. Retained.
    MOVEMENT: {
      VERTICAL: 'status/movement/vertical',
      ROTATION: 'status/movement/rotation',
    },
    PROGRAM: {
      CURRENT: 'status/program/current',
    },
    // The ESP32's answer to one command. Not retained, unlike every other status/ topic,
    // because it is a reply rather than state.
    RESULT: 'status/result',
  },
};

// The ESP32 sends this instead of a requestId when the answer is for everyone watching the
// grill rather than for whoever sent the command.
export const REQUEST_ID_EVERYONE = 'EVERYONE';

// "type" of a grill/event message: { type, user?, grill?, program?, step?, mode? }.
export const GRILL_EVENTS = {
  PROGRAM_STARTED: 'program_started',
  PROGRAM_CANCELLED: 'program_cancelled',
  PROGRAM_COMPLETED: 'program_completed',
  STEP_SKIPPED: 'step_skipped',
  STEP_EDITED: 'step_edited',
  MODE_CHANGED: 'mode_changed',
  EMERGENCY_STOP: 'emergency_stop',
} as const;

// --- MQTT PAYLOADS ---

// Command payloads
export const PAYLOAD_UP = "up";
export const PAYLOAD_DOWN = "down";
export const PAYLOAD_STOP = "stop";

export const PAYLOAD_CLOCKWISE = "clockwise";
export const PAYLOAD_COUNTER_CLOCKWISE = "counter_clockwise";

export const PAYLOAD_SINGLE = "single";
export const PAYLOAD_DUAL = "dual";