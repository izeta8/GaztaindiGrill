// Fake ESP32 for developing without the grill. Speaks the contract in GrillConstants.h
// against a local broker: `npm run fake-grill`, with the web's MQTT_HOST set to localhost.
import mqtt from 'mqtt'

const URL = process.env.MQTT_URL || 'mqtt://localhost:1883'
const TICK_MS = 100
const POSITION_PER_SECOND = 8
const DEGREES_PER_SECOND = 30
const TEMPERATURE_INTERVAL_MS = 5000
// There is no fire to regulate, so a temperature step just waits this long.
const TEMPERATURE_STEP_MS = 5000

const grills = [0, 1].map((id) => ({
  id,
  hasRotor: id === 0,
  position: 100,
  targetPosition: null,
  // The motors, as the firmware drives them: a go-to only sets a direction and a target.
  drive: 'stop',
  rotation: 0,
  targetRotation: null,
  spin: 'stop',
  positionAfterRotation: null,
  published: { position: null, rotation: null, vertical: null, spinning: null },
  program: null,
  stepIndex: 0,
  stepStartUnix: 0,
  stepStage: 'waiting',
  waitUntil: 0,
  anchor: 0,
}))
let mode = 'single'
let syncing = false

const client = mqtt.connect(URL, {
  clientId: `fake-grill-${Math.random().toString(16).slice(2, 8)}`,
  will: { topic: 'grill/connection', payload: 'offline', retain: true, qos: 1 },
})

const publish = (topic, payload, retain = false) =>
  client.publish(topic, String(payload), { qos: 1, retain })

const reply = (base, requestId, command, error) =>
  publish(`${base}/status/result`, JSON.stringify({ requestId, command, ok: !error, ...(error && { error }) }))

client.on('connect', () => {
  console.log(`[fake-grill] connected to ${URL}`)
  client.subscribe(['grill/+/action/#', 'grill/request_mode_change', 'grill/request_current_mode', 'grill/emergency_stop', 'grill/restart'])

  publish('grill/connection', 'online', true)
  publish('grill/reset_status', 'ready', true)
  publish('grill/current_mode', mode, true)
  publish('grill/time', Math.floor(Date.now() / 1000), true)
  for (const g of grills) publishProgram(g)
})

client.on('error', (err) => console.error('[fake-grill]', err.message))

client.on('message', (topic, buffer) => {
  let value = buffer.toString()
  let requestId = 'EVERYONE'
  try {
    const parsed = JSON.parse(value)
    if (parsed && typeof parsed === 'object' && 'requestId' in parsed) {
      value = parsed.value
      requestId = parsed.requestId
    }
  } catch { /* bare payload */ }

  const match = topic.match(/^grill\/(\d)\/(.+)$/)
  if (!match) return handleSystem(topic.slice('grill/'.length), value, requestId)

  const g = grills[Number(match[1])]
  const command = match[2]
  const base = `grill/${g.id}`
  console.log(`[fake-grill] ${topic} <- ${JSON.stringify(value)}`)

  switch (command) {
    case 'action/movement/vertical':
      g.targetPosition = null
      g.drive = value
      break
    case 'action/movement/set_position':
      goTo(g, parseInt(value, 10))
      break
    case 'action/movement/rotation':
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      g.targetRotation = null
      g.spin = value
      break
    case 'action/movement/set_rotation': {
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      const degrees = parseInt(value, 10)
      if (!(degrees >= 0 && degrees < 360)) return reply(base, requestId, command, 'rotation_out_of_range')
      startRotationTo(g, degrees)
      break
    }
    case 'action/movement/set_pose': {
      // Turns first and moves afterwards, like the guard on the real grill. The safe-height
      // lift is left out: it changes when the rack arrives, not where it ends up.
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      if (typeof value?.position !== 'number' || typeof value?.rotation !== 'number') {
        return reply(base, requestId, command, 'invalid_json')
      }
      if (!(value.rotation >= 0 && value.rotation < 360)) {
        return reply(base, requestId, command, 'rotation_out_of_range')
      }
      startRotationTo(g, value.rotation)
      g.positionAfterRotation = Math.max(0, Math.min(100, value.position))
      break
    }
    case 'action/movement/reset_rotation':
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      g.rotation = 0
      g.targetRotation = null
      break
    case 'action/program/execute':
      if (!Array.isArray(value?.steps)) return reply(base, requestId, command, 'no_steps')
      const missing = value.steps.map((s) => missingHardware(g, s)).find(Boolean)
      if (missing) return reply(base, requestId, command, missing)
      g.program = value
      g.anchor = Math.round(g.position)
      startStep(g, 0)
      break
    case 'action/program/cancel':
      if (!g.program) {
        publishProgram(g)
        return reply(base, requestId, command, 'no_program_running')
      }
      stopProgram(g)
      break
    case 'action/program/skip_step':
      if (!g.program) {
        publishProgram(g)
        return reply(base, requestId, command, 'no_program_running')
      }
      startStep(g, g.stepIndex + 1)
      break
    case 'action/program/edit_step': {
      if (!g.program) {
        publishProgram(g)
        return reply(base, requestId, command, 'no_program_running')
      }
      const index = value?.index
      if (!Number.isInteger(index) || index < 0 || index >= g.program.steps.length || typeof value?.step !== 'object') {
        return reply(base, requestId, command, 'invalid_json')
      }
      // As ProgramManager::edit_step(): a step to come or the wait under way, same type, never an action.
      const kind = stepKind(g.program.steps[index])
      const editable = index > g.stepIndex || (index === g.stepIndex && kind === 'time' && g.stepStage === 'waiting')
      if (!editable || kind === 'action' || stepKind(value.step) !== kind) {
        return reply(base, requestId, command, 'step_not_editable')
      }
      g.program.steps[index] = value.step
      // A wait under way starts its clock again, as in the firmware.
      if (index === g.stepIndex && g.stepStage === 'waiting') {
        const now = Date.now()
        g.stepStartUnix = Math.floor(now / 1000)
        g.waitUntil = now + (value.step.time || 0) * 1000
      }
      publishProgram(g)
      break
    }
    case 'action/request/program_status':
      publishProgram(g)
      break
  }
  reply(base, requestId, command)
})

function handleSystem(command, value, requestId) {
  console.log(`[fake-grill] grill/${command} <- ${JSON.stringify(value)}`)
  if (command === 'request_mode_change' && (value === 'single' || value === 'dual')) {
    mode = value
    publish('grill/current_mode', mode, true)
    // Like DualModeCoordinator: both meet halfway, rounded up. Single mid-sync stops them there.
    if (mode === 'dual' && !syncing) {
      syncing = true
      publish('grill/reset_status', 'resetting', true)
      const meetAt = Math.ceil((grills[0].position + grills[1].position) / 2)
      for (const g of grills) Object.assign(g, { targetPosition: meetAt, drive: meetAt > g.position ? 'up' : meetAt < g.position ? 'down' : 'stop' })
    } else if (mode === 'single' && syncing) {
      syncing = false
      for (const g of grills) Object.assign(g, { drive: 'stop', targetPosition: null })
      publish('grill/reset_status', 'ready', true)
    }
  } else if (command === 'request_current_mode') {
    publish('grill/current_mode', mode)
  } else if (command === 'emergency_stop') {
    for (const g of grills) {
      Object.assign(g, { drive: 'stop', targetPosition: null, spin: 'stop', targetRotation: null, positionAfterRotation: null })
      if (g.program) stopProgram(g)
    }
  }
  reply('grill', requestId, command)
}

// MovementManager's rules, as src/utils/rotation.ts mirrors them, with GrillConstants.h's numbers.
const ROTOR_MARGIN = 3
const ROTATION_MAX_DROP_PCT = 50
const CLEARANCE_PCT = 10

// Lowest position a rack at this tilt may sit at without its lower edge reaching the embers.
function minSafePosition(degrees) {
  const fromHorizontal = ((degrees % 180) + 180) % 180
  if (fromHorizontal <= ROTOR_MARGIN || fromHorizontal >= 180 - ROTOR_MARGIN) return 0
  return Math.min(100, Math.ceil((ROTATION_MAX_DROP_PCT + CLEARANCE_PCT) * Math.abs(Math.sin((degrees * Math.PI) / 180))))
}

// MovementManager::go_to(): a tilted left rack never goes below the floor of its angle.
function goTo(g, position) {
  let target = Math.max(0, Math.min(100, position))
  if (g.hasRotor) target = Math.max(target, minSafePosition(Math.round(g.rotation)))
  g.targetPosition = target
  g.drive = target > g.position ? 'up' : target < g.position ? 'down' : 'stop'
}

// MovementManager::start_rotation_to(): the shorter way round, counting down on a tie.
function startRotationTo(g, degrees) {
  const up = (degrees - Math.round(g.rotation) + 360) % 360
  const down = (Math.round(g.rotation) - degrees + 360) % 360
  g.targetRotation = degrees
  g.spin = up < down ? 'clockwise' : 'counter_clockwise'
}

// The right grill has neither a rotor nor a thermocouple, as in ProgramManager::missing_hardware().
function missingHardware(g, step) {
  if (g.hasRotor) return null
  if (step.temperature != null) return 'no_sensor'
  if (step.rotation != null || step.action === 'flip') return 'no_rotor'
  return null
}

function stepKind(step) {
  if (step.action) return 'action'
  if (step.temperature != null) return 'temperature'
  if (step.position != null) return 'position'
  if (step.rotation != null) return 'rotation'
  if (step.time > 0) return 'time'
  return 'none'
}

// Same shape as ProgramManager::publish_program_status(): the whole program, retained.
function publishProgram(g) {
  const status = g.program
    ? {
        ...g.program,
        isRunning: true,
        currentStepIndex: g.stepIndex,
        elapsedTime: 0,
        ...(g.program.referenceType === 'relative' && { positionAnchor: g.anchor }),
        steps: g.program.steps.map((s, i) => (i === g.stepIndex ? { ...s, stepStartUnix: g.stepStartUnix } : s)),
      }
    : { isRunning: false }
  publish(`grill/${g.id}/status/program/current`, JSON.stringify(status), true)
}

function stopProgram(g) {
  Object.assign(g, { program: null, drive: 'stop', targetPosition: null, targetRotation: null, positionAfterRotation: null })
  publishProgram(g)
}

// Resolves the step type in the firmware's order: action, temperature, position, rotation, time.
function startStep(g, index) {
  if (index >= g.program.steps.length) return stopProgram(g)

  const step = g.program.steps[index]
  const now = Date.now()
  g.stepIndex = index
  g.stepStartUnix = Math.floor(now / 1000)
  g.stepStage = 'moving'

  if (step.action === 'flip' && g.hasRotor) {
    startRotationTo(g, (Math.round(g.rotation) + 180) % 360)
  } else if (step.temperature != null) {
    g.stepStage = 'waiting'
    g.waitUntil = now + TEMPERATURE_STEP_MS
  } else if (step.position != null) {
    goTo(g, g.program.referenceType === 'relative' ? g.anchor + step.position : step.position)
  } else if (step.rotation != null && g.hasRotor) {
    startRotationTo(g, step.rotation)
  } else {
    g.stepStage = 'waiting'
    g.waitUntil = now + (step.time || 0) * 1000
  }
  publishProgram(g)
}

function updateProgram(g) {
  if (!g.program) return
  const now = Date.now()
  if (g.stepStage === 'moving' && g.targetPosition === null && g.targetRotation === null && g.positionAfterRotation === null) {
    g.stepStage = 'waiting'
    g.waitUntil = now + (g.program.steps[g.stepIndex].time || 0) * 1000
  }
  if (g.stepStage === 'waiting' && now >= g.waitUntil) startStep(g, g.stepIndex + 1)
}

setInterval(() => {
  const step = (POSITION_PER_SECOND * TICK_MS) / 1000
  const turn = (DEGREES_PER_SECOND * TICK_MS) / 1000

  for (const g of grills) {
    if (g.drive !== g.published.vertical) {
      g.published.vertical = g.drive
      publish(`grill/${g.id}/status/movement/vertical`, g.drive, true)
    }
    if (g.hasRotor && g.spin !== g.published.spinning) {
      g.published.spinning = g.spin
      publish(`grill/${g.id}/status/movement/rotation`, g.spin, true)
    }

    if (g.drive === 'up' || g.drive === 'down') {
      g.position = Math.max(0, Math.min(100, g.position + (g.drive === 'up' ? step : -step)))
    }
    // handle_position_stop(): the target stops the motor, whichever way it was driven.
    if (g.targetPosition !== null && Math.abs(g.targetPosition - g.position) <= step) {
      g.position = g.targetPosition
      g.targetPosition = null
      g.drive = 'stop'
    }

    if (g.spin === 'clockwise' || g.spin === 'counter_clockwise') {
      g.rotation = (g.rotation + (g.spin === 'clockwise' ? turn : -turn) + 360) % 360
    }
    if (g.targetRotation !== null && Math.abs(((g.targetRotation - g.rotation + 540) % 360) - 180) <= turn) {
      g.rotation = g.targetRotation
      g.targetRotation = null
      g.spin = 'stop'
      if (g.positionAfterRotation !== null) {
        goTo(g, g.positionAfterRotation)
        g.positionAfterRotation = null
      }
    }

    const position = Math.round(g.position)
    if (position !== g.published.position) {
      g.published.position = position
      publish(`grill/${g.id}/status/sensor/position`, position, true)
    }

    const rotation = Math.round(g.rotation)
    if (g.hasRotor && rotation !== g.published.rotation) {
      g.published.rotation = rotation
      publish(`grill/${g.id}/status/sensor/rotation`, rotation, true)
    }

    updateProgram(g)
  }

  if (syncing && grills.every((g) => g.targetPosition === null)) {
    syncing = false
    publish('grill/reset_status', 'ready', true)
  }
}, TICK_MS)

// Only the left grill has a thermocouple. Closer to the embers means hotter.
setInterval(() => {
  const temperature = Math.round(320 - grills[0].position * 2 + (Math.random() * 6 - 3))
  publish('grill/0/status/sensor/temperature', temperature)
}, TEMPERATURE_INTERVAL_MS)

const shutdown = () => {
  publish('grill/connection', 'offline', true)
  client.end(false, () => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
