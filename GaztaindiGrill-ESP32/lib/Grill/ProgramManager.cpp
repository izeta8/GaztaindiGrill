#include <ProgramManager.h>

ProgramManager::ProgramManager(int index, GrillMQTT* mqtt, MovementManager* movement, GrillSensor* sensor, StatusLED* statusLed) :
    grillIndex(index),
    mqtt(mqtt),
    movement(movement),
    sensor(sensor),
    statusLed(statusLed),
    programCurrentStep(0),
    stepDurationStart(0),
    stepStartUnix(0),
    positionAnchor(0),
    holdTemperature(GrillConstants::NO_TARGET),
    holdReached(false),
    holdStartedAt(0),
    lastCorrectionAt(0)
     {}

    
void ProgramManager::execute_program(GrillRequest& request) {

    // A new program replaces the one running.
    cancel_program(request.user);

    // Usamos JsonDocument para que v7 gestione la memoria
    JsonDocument envelope;
    DeserializationError error = deserializeJson(envelope, request.raw);

    if (error) {
        mqtt->print("Error deserializing the program JSON.");
        mqtt->reply_error(request, GrillConstants::ERROR_INVALID_JSON);
        return;
    }

    // The program itself travels under "value", like every other command's payload.
    JsonObject doc = envelope[GrillConstants::JSON_VALUE];

    // Extract the program Id. We will use -1 if doesnt exist.
    currentProgram.id = doc["programId"] | -1;
    currentProgram.description = doc["description"] | "";
    currentProgram.name = doc["name"] | "";
    currentProgram.creatorName = doc["creatorName"] | "";
    currentProgram.usageCount = doc["usageCount"] | -1;
    currentProgram.referenceType = doc[GrillConstants::JSON_REFERENCE_TYPE] | GrillConstants::PAYLOAD_REFERENCE_TYPE_ABSOLUTE;

    // Anchor for "relative" referenceType: the grill's position right now, before the program moves it.
    // Captured once and never re-read, so a bad reading here would silently mis-place every step of
    // the whole program. Refusing to start is far cheaper than cooking in the wrong position.
    if (currentProgram.referenceType == GrillConstants::PAYLOAD_REFERENCE_TYPE_RELATIVE) {
        long currentPosition = sensor->get_encoder_value();

        if (currentPosition == GrillConstants::ENCODER_ERROR) {
            mqtt->print("Cannot start a relative program: the encoder is not answering.");
            mqtt->reply_error(request, GrillConstants::ERROR_ENCODER_NOT_ANSWERING);
            return;
        }

        positionAnchor = currentPosition;
    } else {
        // Unused in absolute mode; cleared so the log below never shows a stale anchor.
        positionAnchor = 0;
    }

    mqtt->print("Executing program with ID: " + String(currentProgram.id) +
                " | referenceType: " + currentProgram.referenceType +
                " | positionAnchor: " + String(positionAnchor));

    // Extract the steps array from the JSON object
    JsonArray stepsArray = doc["steps"].as<JsonArray>();
    if (stepsArray.isNull()) {
        mqtt->print("Error: JSON does not contain a 'steps' array.");
        mqtt->reply_error(request, GrillConstants::ERROR_NO_STEPS);
        return;
    }

    // Checked before a single step runs: a program refused halfway would leave the grill
    // wherever its earlier steps had put it.
    for (JsonObject v : stepsArray) {
        const char* missing = missing_hardware(v);
        if (missing) {
            mqtt->print("Error: a step needs hardware this grill does not have.");
            mqtt->reply_error(request, missing);
            return;
        }
    }

    // Reset value for steps count (in the loop we will set the good value)
    currentProgram.stepsCount = 0;
    
    for (JsonObject v : stepsArray) {
       
        if (currentProgram.stepsCount >= GrillConstants::MAX_PROGRAM_STEPS) break; // Array protection

        read_step(v, currentProgram.steps[currentProgram.stepsCount]);
        currentProgram.stepsCount++;
    }

    // Init state variables
    programCurrentStep = 0;
    stepDurationStart = millis();
    
    // Init states machine
    programState = PROGRAM_RUNNING;
    stepState = STEP_STARTING;

    // Indicate the frontend that the program is being executed.
    publish_program_status();
    mqtt->publish_event(GrillConstants::EVENT_PROGRAM_STARTED, request.user, currentProgram.name);
}

void ProgramManager::cancel_program(const String& user) {
    if (!is_program_running()) { return; }
    mqtt->publish_event(GrillConstants::EVENT_PROGRAM_CANCELLED, user, currentProgram.name);
    finish_program(true);
}

void ProgramManager::finish_program(bool forcedCancelation = false) {

    // Depending if has been forced or not the color will deffer.
    if (forcedCancelation) {
        statusLed->pulse(3, CRGB::Orange1, 250, 250, LedState::OFF);
        mqtt->print("Program cancelled and system restarted."); 
    } else {
        statusLed->pulse(3, CRGB::Green, 200, 200, LedState::OFF);
        mqtt->print("Program completed successfully");
    }

    // Clear targets and stop actuator.
    movement->targetPosition = GrillConstants::NO_TARGET;
    movement->targetDegrees = GrillConstants::NO_TARGET;
    // A rotation held waiting for a lift has to go too, or it would fire once the grill is up.
    movement->reset_rotation_guard();
    movement->stop_lineal_actuator();
    // With targetDegrees cleared, handle_rotor_stop() would never stop a turn under way.
    movement->stop_rotor();
    stop_temperature_hold();

    // Clear the in-memory program
    programCurrentStep = 0;
    stepDurationStart = 0;
    
    // Reset state machine
    programState = PROGRAM_IDLE;
    stepState = STEP_COMPLETED;

    // Public final status
    publish_program_status();

}

void ProgramManager::update_program() {

    // Si no hay programa activo, salir
    if (programState != PROGRAM_RUNNING) {
        return;
    }

    // Blink the light to indicate a program is being executed.
    statusLed->setState(LedState::PROGRAM_RUNNING);
    
    // Verify if all the steps have been completed
    if (programCurrentStep >= currentProgram.stepsCount) {
        mqtt->publish_event(GrillConstants::EVENT_PROGRAM_COMPLETED, "", currentProgram.name);
        finish_program();
        return;
    }
    
    // Runs on every pass, whatever the step: a hold outlives the step that started it.
    update_temperature_hold();

    Step& currentStep = currentProgram.steps[programCurrentStep];
    
    // Máquina de estados para el paso actual
    switch (stepState) {
        case STEP_STARTING:
            start_current_step();
            break;
            
        case STEP_MOVING_TO_TARGET:
            check_target_reached();
            break;

        case STEP_REACHING_TEMPERATURE:
            check_temperature_reached();
            break;
            
        case STEP_WAITING_TIME:
            check_time_elapsed();
            break;
            
        case STEP_EXECUTING_ACTION:
            execute_current_action();
            break;
            
        case STEP_COMPLETED:
            advance_to_next_step();
            break;
    }
}

void ProgramManager::start_current_step() {
    
    Step& step = currentProgram.steps[programCurrentStep];
    
    stepStartUnix = Utils::get_current_unix_time();

    mqtt->print("Starting step " + String(programCurrentStep + 1) + "/" + String(currentProgram.stepsCount));
    
    // Verificar qué tipo de paso es
    if (step.action != "") {
        // Es una acción
        stepState = STEP_EXECUTING_ACTION;
    } else if (step.temperature != -1) {
        start_temperature_hold(step.temperature);
        stepState = STEP_REACHING_TEMPERATURE;
    } else if (step.position != GrillConstants::NO_TARGET) {
        // An explicit height replaces whatever temperature was being held.
        if (stop_temperature_hold()) { publish_program_status(); }
        // Movimiento por posición (absoluta o relativa al punto de inicio del programa)
        int resolvedTarget = resolve_target_position(step.position);
        mqtt->print("Position step: raw=" + String(step.position) +
                    " mode=" + currentProgram.referenceType +
                    " anchor=" + String(positionAnchor) +
                    " -> resolvedTarget=" + String(resolvedTarget));
        movement->go_to(resolvedTarget);
        stepState = STEP_MOVING_TO_TARGET;
    } else if (step.rotation != -1) {
        // Rotation step. Nobody is waiting on this one, so failures go to EVERYONE.
        movement->go_to_rotor(step.rotation, GrillConstants::PAYLOAD_REQUEST_ID_EVERYONE, "");
        stepState = STEP_MOVING_TO_TARGET;
    } else if (step.time > 0) {
        // Wait step. Starts its own clock; moving steps get theirs in check_target_reached().
        stepDurationStart = millis();
        stepState = STEP_WAITING_TIME;
    } else {
        mqtt->print("Step " + String(programCurrentStep + 1) + " has nothing to do, skipping it");
        stepState = STEP_COMPLETED;
    }
}

void ProgramManager::check_target_reached() {
    // Verificar si MovementManager terminó el movimiento
    if (!movement->has_any_active_target()) {
        mqtt->print("Target reached for step " + String(programCurrentStep + 1));
        stepDurationStart = millis();
        stepState = STEP_WAITING_TIME;
    }
}

void ProgramManager::check_time_elapsed() {
    Step& step = currentProgram.steps[programCurrentStep];
    unsigned long stepElapsedTime = millis() - stepDurationStart;
    
    if (stepElapsedTime >= step.time * 1000) {
        mqtt->print("Time elapsed for step " + String(programCurrentStep + 1));
        stepState = STEP_COMPLETED;
    }
}

void ProgramManager::execute_current_action() {
    Step& step = currentProgram.steps[programCurrentStep];
    
    if (step.action == "flip") {
        mqtt->print("Executing flip action");
        movement->turn_around();
        stepState = STEP_MOVING_TO_TARGET;
    } else {
        mqtt->print("Unknown action: " + String(step.action));
        stepState = STEP_COMPLETED;
    }
}


void ProgramManager::read_step(JsonObject source, Step& step) {
    step.time = source[GrillConstants::JSON_TIME] | 0;
    step.temperature = source[GrillConstants::JSON_TEMPERATURE] | -1;
    // NO_TARGET (not -1) marks "not set", since relative mode allows negative position deltas.
    // (Copied to a local first: ArduinoJson's operator| binds its default by reference, which
    // would otherwise require an out-of-line definition for this header-only static constexpr.)
    const int noPositionTarget = GrillConstants::NO_TARGET;
    step.position = source[GrillConstants::JSON_POSITION] | noPositionTarget;
    step.rotation = source[GrillConstants::JSON_ROTATION] | -1;
    step.action = source[GrillConstants::JSON_ACTION] | "";
}

// Only for this run: nothing goes back to the API. A step already under way keeps running as it
// began, except a wait, which starts its clock again so the new time counts from now.
void ProgramManager::edit_step(GrillRequest& request) {
    JsonDocument envelope;
    if (deserializeJson(envelope, request.raw) != DeserializationError::Ok) {
        mqtt->reply_error(request, GrillConstants::ERROR_INVALID_JSON);
        return;
    }

    JsonObject edit = envelope[GrillConstants::JSON_VALUE];
    JsonObject step = edit[GrillConstants::JSON_STEP];
    int index = edit[GrillConstants::JSON_INDEX] | -1;

    // A bad index would write outside the steps array.
    if (step.isNull() || index < 0 || index >= currentProgram.stepsCount) {
        mqtt->reply_error(request, GrillConstants::ERROR_INVALID_JSON);
        return;
    }

    // Only a step still to come or the wait under way, never an action, and never into another
    // type: a program that passed missing_hardware() then stays runnable on this grill.
    Step edited;
    read_step(step, edited);
    StepKind kind = step_kind(currentProgram.steps[index]);
    // STEP_WAITING_TIME is also where a movement or temperature step sits once it arrives.
    bool editable = index > programCurrentStep ||
                    (index == programCurrentStep && kind == KIND_TIME && stepState == STEP_WAITING_TIME);
    if (!editable || kind == KIND_ACTION || step_kind(edited) != kind) {
        mqtt->reply_error(request, GrillConstants::ERROR_STEP_NOT_EDITABLE);
        return;
    }

    currentProgram.steps[index] = edited;

    if (index == programCurrentStep && stepState == STEP_WAITING_TIME) {
        stepDurationStart = millis();
        stepStartUnix = Utils::get_current_unix_time();
    }
    mqtt->print("Step " + String(index + 1) + " edited for this run");
    publish_program_status();
    mqtt->publish_event(GrillConstants::EVENT_STEP_EDITED, request.user, currentProgram.name, index);
}

// Resolved in start_current_step()'s order.
ProgramManager::StepKind ProgramManager::step_kind(const Step& step) {
    if (step.action != "") { return KIND_ACTION; }
    if (step.temperature != -1) { return KIND_TEMPERATURE; }
    if (step.position != GrillConstants::NO_TARGET) { return KIND_POSITION; }
    if (step.rotation != -1) { return KIND_ROTATION; }
    if (step.time > 0) { return KIND_TIME; }
    return KIND_NONE;
}

// The right grill has neither a rotor nor a thermocouple.
const char* ProgramManager::missing_hardware(JsonObject step) {
    if (!sensor->has_thermocouple() && !step[GrillConstants::JSON_TEMPERATURE].isNull()) {
        return GrillConstants::ERROR_NO_SENSOR;
    }
    if (!movement->has_rotor() &&
        (!step[GrillConstants::JSON_ROTATION].isNull() || step[GrillConstants::JSON_ACTION] == "flip")) {
        return GrillConstants::ERROR_NO_ROTOR;
    }
    return nullptr;
}

void ProgramManager::skip_current_step(const String& user) {
    mqtt->print("Skipping step " + String(programCurrentStep + 1));
    mqtt->publish_event(GrillConstants::EVENT_STEP_SKIPPED, user, currentProgram.name, programCurrentStep);

    movement->targetPosition = GrillConstants::NO_TARGET;
    movement->targetDegrees = GrillConstants::NO_TARGET;
    // Skipping the temperature step itself means that temperature is no longer wanted. Skipping
    // a later step keeps holding it.
    if (stepState == STEP_REACHING_TEMPERATURE) { stop_temperature_hold(); }
    // Otherwise a held rotation would still fire once the lift it was waiting for ends.
    movement->reset_rotation_guard();
    movement->stop_lineal_actuator();
    movement->stop_rotor();

    advance_to_next_step();
}

void ProgramManager::advance_to_next_step() {
    mqtt->print("Step " + String(programCurrentStep + 1) + " completed");
    programCurrentStep++;
    stepState = STEP_STARTING;

    // We must notify that the step has changed.
    publish_program_status(); 
}

// ------------- TEMPERATURE HOLD ------------- //

void ProgramManager::start_temperature_hold(int temperature) {
    holdTemperature = temperature;
    holdReached = false;
    holdStartedAt = millis();
    // Counted as settled already, so the first correction does not wait.
    lastCorrectionAt = millis() - GrillConstants::TEMPERATURE_SETTLE_MS;
    holdStatus = HOLD_REACHING;
    mqtt->print("Holding " + String(temperature) + " +-" + String(GrillConstants::TEMPERATURE_BAND));
    publish_program_status();
}

bool ProgramManager::stop_temperature_hold() {
    if (holdTemperature == GrillConstants::NO_TARGET) { return false; }
    holdTemperature = GrillConstants::NO_TARGET;
    mqtt->print("Temperature hold stopped");
    return true;
}

void ProgramManager::check_temperature_reached() {
    bool timedOut = millis() - holdStartedAt >= GrillConstants::TEMPERATURE_REACH_TIMEOUT_MS;
    if (!holdReached && !timedOut) { return; }

    // A program never hangs on a fire that cannot get there; it carries on and keeps trying.
    if (!holdReached) { set_hold_status(HOLD_NOT_REACHED); }

    // Only this step is over: the hold carries on through the steps after it.
    stepDurationStart = millis();
    stepState = STEP_WAITING_TIME;
}

void ProgramManager::update_temperature_hold() {
    if (holdTemperature == GrillConstants::NO_TARGET) { return; }

    // Another move owns the actuator: this hold's last correction, or the rotation guard. The
    // settle time counts from when it ends, not from when it started.
    if (movement->has_any_active_target()) {
        lastCorrectionAt = millis();
        return;
    }
    if (millis() - lastCorrectionAt < GrillConstants::TEMPERATURE_SETTLE_MS) { return; }

    int temperature = sensor->get_average_temperature();
    long position = sensor->get_encoder_value();

    if (!sensor->is_valid_temperature(temperature) || position == (long)GrillConstants::ENCODER_ERROR) {
        set_hold_status(HOLD_SENSOR_FAILED);
        return;
    }

    int error = temperature - holdTemperature;

    if (abs(error) <= GrillConstants::TEMPERATURE_BAND) {
        holdReached = true;
        set_hold_status(HOLD_HOLDING);
        return;
    }

    // Too cold means closer to the embers, which is down. A tilted rack has a floor above 0.
    int lowest = movement->has_rotor() ? movement->min_safe_position(sensor->get_rotor_encoder_value()) : 0;

    if (error < 0 && position <= lowest) {
        set_hold_status(HOLD_FIRE_TOO_WEAK);
        return;
    }
    if (error > 0 && position >= 100) {
        set_hold_status(HOLD_FIRE_TOO_STRONG);
        return;
    }

    int target = (int)position + ((error < 0) ? -GrillConstants::TEMPERATURE_STEP_PCT
                                              : GrillConstants::TEMPERATURE_STEP_PCT);
    mqtt->print("Temperature " + String(temperature) + " for " + String(holdTemperature) +
                ", moving from " + String(position) + " to " + String(target));
    movement->go_to(target);
    lastCorrectionAt = millis();

    // Moving again means the fire or the sensor came back: those warnings no longer hold.
    if (holdStatus == HOLD_FIRE_TOO_WEAK || holdStatus == HOLD_FIRE_TOO_STRONG ||
        holdStatus == HOLD_SENSOR_FAILED) {
        set_hold_status(holdReached ? HOLD_HOLDING : HOLD_REACHING);
    }
}

void ProgramManager::set_hold_status(HoldStatus status) {
    if (status == holdStatus) { return; }
    holdStatus = status;
    mqtt->print("Temperature hold: " + String(hold_status_payload()));
    publish_program_status();
}

const char* ProgramManager::hold_status_payload() {
    switch (holdStatus) {
        case HOLD_HOLDING:         return GrillConstants::PAYLOAD_HOLD_HOLDING;
        case HOLD_FIRE_TOO_WEAK:   return GrillConstants::PAYLOAD_HOLD_FIRE_TOO_WEAK;
        case HOLD_FIRE_TOO_STRONG: return GrillConstants::PAYLOAD_HOLD_FIRE_TOO_STRONG;
        case HOLD_NOT_REACHED:     return GrillConstants::PAYLOAD_HOLD_NOT_REACHED;
        case HOLD_SENSOR_FAILED:   return GrillConstants::PAYLOAD_HOLD_SENSOR_FAILED;
        default:                   return GrillConstants::PAYLOAD_HOLD_REACHING;
    }
}

int ProgramManager::resolve_target_position(int stepPosition) {
    int target = stepPosition;

    if (currentProgram.referenceType == GrillConstants::PAYLOAD_REFERENCE_TYPE_RELATIVE) {
        target = positionAnchor + stepPosition;
    }

    // Clamp to the encoder's valid range regardless of mode.
    if (target < 0) target = 0;
    if (target > 100) target = 100;

    return target;
}

bool ProgramManager::is_program_running() {
    return programState == PROGRAM_RUNNING;
}

void ProgramManager::publish_program_status() {

    JsonDocument doc; 
    
    bool isRunning = is_program_running();
    doc["isRunning"] = isRunning;

    if (isRunning) {
        doc["name"] = currentProgram.name;
        doc["programId"] = currentProgram.id;
        doc["currentStepIndex"] = programCurrentStep;
        doc["referenceType"] = currentProgram.referenceType;
        if (currentProgram.referenceType == GrillConstants::PAYLOAD_REFERENCE_TYPE_RELATIVE) {
            doc[GrillConstants::JSON_POSITION_ANCHOR] = positionAnchor;
        }

        // Runtime state like stepStartUnix: the client cannot work it out from the steps, since
        // skipping the temperature step drops the hold while that step is still in the list.
        if (holdTemperature != GrillConstants::NO_TARGET) {
            JsonObject hold = doc[GrillConstants::JSON_HOLD].to<JsonObject>();
            hold[GrillConstants::JSON_TEMPERATURE] = holdTemperature;
            hold[GrillConstants::JSON_HOLD_BAND] = GrillConstants::TEMPERATURE_BAND;
            hold[GrillConstants::JSON_HOLD_STATUS] = hold_status_payload();
        }

        // We manually build the steps array to inject runtime data
        JsonArray stepsArr = doc["steps"].to<JsonArray>();
        
        for (int i = 0; i < currentProgram.stepsCount; i++) {
            JsonObject sObj = stepsArr.add<JsonObject>();
            Step& s = currentProgram.steps[i];
            
            if (s.time != 0) sObj["time"] = s.time;
            if (s.temperature != -1) sObj["temperature"] = s.temperature;
            if (s.position != GrillConstants::NO_TARGET) sObj["position"] = s.position;
            if (s.rotation != -1) sObj["rotation"] = s.rotation;
            if (s.action != "") sObj["action"] = s.action;

            // If the step is the current one add step start timestamp
            if (i == programCurrentStep) {
                sObj["stepStartUnix"] = stepStartUnix;
            }
        }
    }

    String jsonOutput;
    serializeJson(doc, jsonOutput);
    
    String responseTopic = mqtt->parse_topic(GrillConstants::TOPIC_STATE_PROG_CURRENT);
    mqtt->publish_message(responseTopic, jsonOutput.c_str(), true);
}