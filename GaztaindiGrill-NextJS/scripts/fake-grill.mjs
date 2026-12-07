// Fake ESP32 for developing without the grill. Speaks the contract in GrillConstants.h
// against a local broker: `npm run fake-grill`, with the web's MQTT_HOST set to localhost.
import mqtt from 'mqtt'

const URL = process.env.MQTT_URL || 'mqtt://localhost:1883'
const TICK_MS = 100
const POSITION_PER_SECOND = 8
const DEGREES_PER_SECOND = 30
const TEMPERATURE_INTERVAL_MS = 5000
// ProgramManager's temperature hold, with GrillConstants.h's numbers.
const TEMPERATURE_BAND = 5
const TEMPERATURE_STEP_PCT = 2
const TEMPERATURE_SETTLE_MS = 10000
const TEMPERATURE_REACH_TIMEOUT_MS = 600000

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
  // MovementManager's rotation guard: lift, turn, then back down. pendingReply is whoever waits for the turn to start.
  guard: 'idle',
  pendingRotation: null,
  positionBeforeRotation: null,
  positionAfterRotation: null,
  pendingReply: null,
  published: { position: null, rotation: null, vertical: null, spinning: null },
  program: null,
  stepIndex: 0,
  stepStartUnix: 0,
  stepStage: 'waiting',
  waitUntil: 0,
  anchor: 0,
  // The last two readings, averaged like GrillSensor::get_average_temperature().
  temperatures: [],
  hold: null,
}))
let mode = 'single'
let syncing = false
// ModeManager::dual_direction: in dual mode, once synced, every height move drives both grills.
let dualDirection = 'stop'

const client = mqtt.connect(URL, {
  clientId: `fake-grill-${Math.random().toString(16).slice(2, 8)}`,
  will: { topic: 'grill/connection', payload: 'offline', retain: true, qos: 1 },
})

const publish = (topic, payload, retain = false) =>
  client.publish(topic, String(payload), { qos: 1, retain })

const reply = (base, requestId, command, error) =>
  publish(`${base}/status/result`, JSON.stringify({ requestId, command, ok: !error, ...(error && { error }) }))

// GrillMQTT::publish_event(): empty fields are left out.
const publishEvent = (type, fields) =>
  publish('grill/event', JSON.stringify(Object.fromEntries(Object.entries({ type, ...fields }).filter(([, v]) => v != null && v !== ''))))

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
  let user
  try {
    const parsed = JSON.parse(value)
    if (parsed && typeof parsed === 'object' && 'requestId' in parsed) {
      value = parsed.value
      requestId = parsed.requestId
      user = parsed.user
    }
  } catch { /* bare payload */ }

  const match = topic.match(/^grill\/(\d)\/(.+)$/)
  if (!match) return handleSystem(topic.slice('grill/'.length), value, requestId, user)

  const g = grills[Number(match[1])]
  const command = match[2]
  const base = `grill/${g.id}`
  console.log(`[fake-grill] ${topic} <- ${JSON.stringify(value)}`)

  switch (command) {
    case 'action/movement/vertical':
      // A manual stop also ends a go-to, but never a program's own target.
      if (value === 'stop' && !g.program) cancelMove(g)
      setDrive(g, value)
      break
    case 'action/movement/set_position':
      goTo(g, parseInt(value, 10))
      break
    case 'action/movement/rotation':
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      if (value === 'stop' && !g.program) cancelMove(g)
      g.spin = value
      break
    case 'action/movement/set_rotation': {
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      const degrees = parseInt(value, 10)
      if (!(degrees >= 0 && degrees < 360)) return reply(base, requestId, command, 'rotation_out_of_range')
      if (goToRotor(g, degrees, null, { base, requestId, command })) return
      break
    }
    case 'action/movement/set_pose': {
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      if (typeof value?.position !== 'number' || typeof value?.rotation !== 'number') {
        return reply(base, requestId, command, 'invalid_json')
      }
      if (!(value.rotation >= 0 && value.rotation < 360)) {
        return reply(base, requestId, command, 'rotation_out_of_range')
      }
      // The manoeuvre reads the tilt it starts from, so it cannot begin on top of another one.
      if (g.program || hasActiveTarget(g)) return reply(base, requestId, command, 'rotor_busy')
      if (goToRotor(g, value.rotation, value.position, { base, requestId, command })) return
      break
    }
    case 'action/movement/reset_rotation':
      if (!g.hasRotor) return reply(base, requestId, command, 'no_rotor')
      if (g.program || hasActiveTarget(g)) return reply(base, requestId, command, 'rotor_busy')
      g.rotation = 0
      g.targetRotation = null
      break
    case 'action/program/execute':
      // ProgramManager::execute_program() ends the running program before it checks the new one.
      if (g.program) cancelProgram(g, user)
      if (!Array.isArray(value?.steps)) return reply(base, requestId, command, 'no_steps')
      const missing = value.steps.map((s) => missingHardware(g, s)).find(Boolean)
      if (missing) return reply(base, requestId, command, missing)
      g.program = value
      g.anchor = Math.round(g.position)
      startStep(g, 0)
      publishEvent('program_started', { user, grill: g.id, program: value.name })
      break
    case 'action/program/cancel':
      if (!g.program) {
        publishProgram(g)
        return reply(base, requestId, command, 'no_program_running')
      }
      cancelProgram(g, user)
      break
    case 'action/program/skip_step':
      if (!g.program) {
        publishProgram(g)
        return reply(base, requestId, command, 'no_program_running')
      }
      // Skipping the temperature step itself means that temperature is no longer wanted.
      publishEvent('step_skipped', { user, grill: g.id, program: g.program.name, step: g.stepIndex })
      if (g.stepStage === 'reaching') g.hold = null
      // The motors stop where they are; a held rotation must not fire after the lift.
      Object.assign(g, { targetPosition: null, targetRotation: null, spin: 'stop' })
      resetGuard(g)
      setDrive(g, 'stop')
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
      publishEvent('step_edited', { user, grill: g.id, program: g.program.name, step: index })
      break
    }
    case 'action/request/program_status':
      publishProgram(g)
      break
  }
  reply(base, requestId, command)
})

function handleSystem(command, value, requestId, user) {
  console.log(`[fake-grill] grill/${command} <- ${JSON.stringify(value)}`)
  if (command === 'request_mode_change' && (value === 'single' || value === 'dual')) {
    // GrillSystem::set_system_mode() refuses while a program runs.
    if (value !== mode && grills.some((g) => g.program)) return reply('grill', requestId, command, 'mode_change_denied')
    if (value !== mode) publishEvent('mode_changed', { user, mode: value })
    mode = value
    publish('grill/current_mode', mode, true)
    // Like DualModeCoordinator: both meet halfway, rounded up, never below a tilted rack's floor.
    // Single mid-sync stops them there.
    if (mode === 'dual' && !syncing) {
      syncing = true
      dualDirection = 'stop'
      publish('grill/reset_status', 'resetting', true)
      const meetAt = Math.max(Math.ceil((grills[0].position + grills[1].position) / 2), minSafePosition(Math.round(grills[0].rotation)))
      for (const g of grills) {
        g.syncDirection = meetAt > g.position ? 'up' : meetAt < g.position ? 'down' : 'stop'
        Object.assign(g, { meetAt, drive: g.syncDirection, targetPosition: null })
      }
    } else if (mode === 'single' && syncing) {
      syncing = false
      for (const g of grills) g.drive = 'stop'
      publish('grill/reset_status', 'ready', true)
    }
  } else if (command === 'request_current_mode') {
    publish('grill/current_mode', mode)
  } else if (command === 'emergency_stop') {
    publishEvent('emergency_stop', { user })
    for (const g of grills) {
      Object.assign(g, { targetPosition: null, spin: 'stop', targetRotation: null })
      setDrive(g, 'stop')
      resetGuard(g)
      if (g.program) cancelProgram(g, user)
    }
  }
  reply('grill', requestId, command)
}

// MovementManager's rules, as src/utils/rotation.ts mirrors them, with GrillConstants.h's numbers.
const ROTOR_MARGIN = 3
const ROTATION_MAX_DROP_PCT = 50
const CLEARANCE_PCT = 10
const SAFE_ROTATION_POSITION_PCT = 60

// Lowest position a rack at this tilt may sit at without its lower edge reaching the embers.
function minSafePosition(degrees) {
  const fromHorizontal = ((degrees % 180) + 180) % 180
  if (fromHorizontal <= ROTOR_MARGIN || fromHorizontal >= 180 - ROTOR_MARGIN) return 0
  return Math.min(100, Math.ceil((ROTATION_MAX_DROP_PCT + CLEARANCE_PCT) * Math.abs(Math.sin((degrees * Math.PI) / 180))))
}

// Lowest position the whole arc from one angle to the other stays safe at; 0 for a turn towards flat.
function minSafePositionForTurn(from, to) {
  const forward = (to - from + 360) % 360
  const span = forward <= 180 ? forward : 360 - forward
  const start = forward <= 180 ? from : to
  const covers = (angle) => (angle - start + 360) % 360 <= span
  const fromFloor = minSafePosition(from)
  const worst = covers(90) || covers(270) ? SAFE_ROTATION_POSITION_PCT : Math.max(fromFloor, minSafePosition(to))
  return worst > fromFloor ? worst : 0
}

// MovementManager::go_to(): a tilted left rack never goes below the floor of its angle.
function goTo(g, position) {
  let target = Math.max(0, Math.min(100, position))
  if (g.hasRotor) target = Math.max(target, minSafePosition(Math.round(g.rotation)))
  g.targetPosition = target
  setDrive(g, target > g.position ? 'up' : target < g.position ? 'down' : 'stop')
}

// MovementManager::go_up()/go_down()/stop_lineal_actuator(): in dual mode they steer both grills.
function setDrive(g, direction) {
  if (mode === 'dual') dualDirection = direction
  else g.drive = direction
}

// MovementManager::start_rotation_to(): the shorter way round, counting down on a tie.
function startRotationTo(g, degrees) {
  const up = (degrees - Math.round(g.rotation) + 360) % 360
  const down = (Math.round(g.rotation) - degrees + 360) % 360
  g.targetRotation = degrees
  g.spin = up < down ? 'clockwise' : 'counter_clockwise'
}

// MovementManager::go_to_rotor(). Returns true when the answer waits for a lift to end.
function goToRotor(g, degrees, finalPosition = null, request = null) {
  if (!g.hasRotor || !(degrees >= 0 && degrees < 360)) return false
  const from = Math.round(g.rotation)
  let turn = (degrees - from + 360) % 360
  if (turn > 180) turn = 360 - turn
  // Already at the angle: a set_pose is just a move, and a rotation has nothing to do.
  if (turn <= ROTOR_MARGIN) {
    if (finalPosition !== null) goTo(g, finalPosition)
    return false
  }

  g.positionAfterRotation = finalPosition
  const required = Math.max(minSafePositionForTurn(from, degrees), finalPosition ?? 0)
  const position = Math.round(g.position)
  if (position < required) {
    Object.assign(g, { guard: 'lifting', positionBeforeRotation: position, pendingRotation: degrees, pendingReply: request })
    goTo(g, required)
    return true
  }
  g.guard = 'rotating'
  startRotationTo(g, degrees)
  return false
}

// MovementManager::update_rotation_guard(), after the motors have moved this tick.
function updateGuard(g) {
  if (g.guard === 'lifting' && g.targetPosition === null) {
    g.guard = 'rotating'
    startRotationTo(g, g.pendingRotation)
    g.pendingRotation = null
    if (g.pendingReply) {
      const { base, requestId, command } = g.pendingReply
      reply(base, requestId, command)
      g.pendingReply = null
    }
  } else if (g.guard === 'rotating' && g.targetRotation === null) {
    const destination = g.positionAfterRotation ?? g.positionBeforeRotation
    if (destination === null) return resetGuard(g)
    g.guard = 'returning'
    goTo(g, destination)
  } else if (g.guard === 'returning' && g.targetPosition === null) {
    resetGuard(g)
  }
}

function resetGuard(g) {
  Object.assign(g, { guard: 'idle', pendingRotation: null, positionBeforeRotation: null, positionAfterRotation: null })
}

// MovementManager::cancel_move(): both motors, since a guarded turn moves one axis after the other.
function cancelMove(g) {
  if (!hasActiveTarget(g)) return
  Object.assign(g, { targetPosition: null, targetRotation: null, spin: 'stop' })
  resetGuard(g)
  setDrive(g, 'stop')
}

function hasActiveTarget(g) {
  return g.targetPosition !== null || g.targetRotation !== null || g.guard !== 'idle'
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
        ...(g.hold && { hold: { temperature: g.hold.temperature, band: TEMPERATURE_BAND, status: g.hold.status } }),
        steps: g.program.steps.map((s, i) => (i === g.stepIndex ? { ...s, stepStartUnix: g.stepStartUnix } : s)),
      }
    : { isRunning: false }
  publish(`grill/${g.id}/status/program/current`, JSON.stringify(status), true)
}

function stopProgram(g) {
  Object.assign(g, { program: null, targetPosition: null, targetRotation: null, hold: null })
  setDrive(g, 'stop')
  resetGuard(g)
  publishProgram(g)
}

function cancelProgram(g, user) {
  publishEvent('program_cancelled', { user, grill: g.id, program: g.program.name })
  stopProgram(g)
}

// Resolves the step type in the firmware's order: action, temperature, position, rotation, time.
function startStep(g, index) {
  if (index >= g.program.steps.length) {
    publishEvent('program_completed', { grill: g.id, program: g.program.name })
    return stopProgram(g)
  }

  const step = g.program.steps[index]
  const now = Date.now()
  g.stepIndex = index
  g.stepStartUnix = Math.floor(now / 1000)
  g.stepStage = 'moving'

  if (step.action === 'flip' && g.hasRotor) {
    goToRotor(g, (Math.round(g.rotation) + 180) % 360)
  } else if (step.temperature != null) {
    // Counted as settled already, so the first correction does not wait.
    g.hold = { temperature: step.temperature, reached: false, startedAt: now, lastCorrection: now - TEMPERATURE_SETTLE_MS, status: 'reaching' }
    g.stepStage = 'reaching'
  } else if (step.position != null) {
    // An explicit height replaces whatever temperature was being held.
    g.hold = null
    goTo(g, g.program.referenceType === 'relative' ? g.anchor + step.position : step.position)
  } else if (step.rotation != null && g.hasRotor) {
    goToRotor(g, step.rotation)
  } else {
    g.stepStage = 'waiting'
    g.waitUntil = now + (step.time || 0) * 1000
  }
  publishProgram(g)
}

function updateProgram(g) {
  if (!g.program) return
  const now = Date.now()
  updateHold(g, now)
  // The step ends once the temperature is reached, or gives up waiting; the hold carries on.
  if (g.stepStage === 'reaching' && (g.hold.reached || now - g.hold.startedAt >= TEMPERATURE_REACH_TIMEOUT_MS)) {
    if (!g.hold.reached) setHoldStatus(g, 'not_reached')
    g.stepStage = 'waiting'
    g.waitUntil = now
  }
  if (g.stepStage === 'moving' && !hasActiveTarget(g)) {
    g.stepStage = 'waiting'
    g.waitUntil = now + (g.program.steps[g.stepIndex].time || 0) * 1000
  }
  if (g.stepStage === 'waiting' && now >= g.waitUntil) startStep(g, g.stepIndex + 1)
}

// ProgramManager::update_temperature_hold(): a 2 % move at a time, then wait for the fire to settle.
function updateHold(g, now) {
  if (!g.hold) return
  if (hasActiveTarget(g)) {
    g.hold.lastCorrection = now
    return
  }
  if (now - g.hold.lastCorrection < TEMPERATURE_SETTLE_MS || g.temperatures.length === 0) return

  const temperature = Math.round(g.temperatures.reduce((a, b) => a + b, 0) / g.temperatures.length)
  const error = temperature - g.hold.temperature
  const position = Math.round(g.position)
  if (Math.abs(error) <= TEMPERATURE_BAND) {
    g.hold.reached = true
    return setHoldStatus(g, 'holding')
  }
  const lowest = g.hasRotor ? minSafePosition(Math.round(g.rotation)) : 0
  if (error < 0 && position <= lowest) return setHoldStatus(g, 'fire_too_weak')
  if (error > 0 && position >= 100) return setHoldStatus(g, 'fire_too_strong')

  goTo(g, position + (error < 0 ? -TEMPERATURE_STEP_PCT : TEMPERATURE_STEP_PCT))
  g.hold.lastCorrection = now
  if (['fire_too_weak', 'fire_too_strong', 'sensor_failed'].includes(g.hold.status)) {
    setHoldStatus(g, g.hold.reached ? 'holding' : 'reaching')
  }
}

function setHoldStatus(g, status) {
  if (g.hold.status === status) return
  g.hold.status = status
  publishProgram(g)
}

setInterval(() => {
  const step = (POSITION_PER_SECOND * TICK_MS) / 1000
  const turn = (DEGREES_PER_SECOND * TICK_MS) / 1000

  // DualModeCoordinator: synced grills both follow the shared direction.
  if (mode === 'dual' && !syncing) for (const g of grills) g.drive = dualDirection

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
      setDrive(g, 'stop')
    }
    // While syncing each one stops on its own once it gets to the meeting height; passing counts.
    if (syncing && g.drive !== 'stop' && (g.syncDirection === 'up' ? g.position >= g.meetAt : g.position <= g.meetAt)) {
      g.position = g.meetAt
      g.drive = 'stop'
    }

    if (g.spin === 'clockwise' || g.spin === 'counter_clockwise') {
      g.rotation = (g.rotation + (g.spin === 'clockwise' ? turn : -turn) + 360) % 360
    }
    if (g.targetRotation !== null && Math.abs(((g.targetRotation - g.rotation + 540) % 360) - 180) <= turn) {
      g.rotation = g.targetRotation
      g.targetRotation = null
      g.spin = 'stop'
    }
    updateGuard(g)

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

  if (syncing && grills.every((g) => g.drive === 'stop')) {
    syncing = false
    publish('grill/reset_status', 'ready', true)
  }
}, TICK_MS)

// Only the left grill has a thermocouple. Closer to the embers means hotter.
setInterval(() => {
  const temperature = Math.round(320 - grills[0].position * 2 + (Math.random() * 6 - 3))
  grills[0].temperatures = [...grills[0].temperatures, temperature].slice(-2)
  publish('grill/0/status/sensor/temperature', temperature)
}, TEMPERATURE_INTERVAL_MS)

const shutdown = () => {
  publish('grill/connection', 'offline', true)
  client.end(false, () => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
