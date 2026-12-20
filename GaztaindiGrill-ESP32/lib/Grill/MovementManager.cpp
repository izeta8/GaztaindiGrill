

#include <MovementManager.h>

MovementManager::MovementManager(int index, GrillMQTT* mqtt, HardwareManager* hardware, GrillSensor* sensor, ModeManager* modeManager, StatusLED* statusLed): 
    grillIndex(index), 
    mqtt(mqtt),
    hardware(hardware),
    sensor(sensor),
    modeManager(modeManager),
    targetPosition(GrillConstants::NO_TARGET),
    targetDegrees(GrillConstants::NO_TARGET),
    statusLed(statusLed),
    isLinearResetting(false),
    guardState(GUARD_IDLE),
    pendingRotationDegrees(GrillConstants::NO_TARGET),
    positionBeforeRotation(GrillConstants::NO_TARGET),
    positionAfterRotation(GrillConstants::NO_TARGET),
    pendingRotationRequestId(GrillConstants::PAYLOAD_REQUEST_ID_EVERYONE),
    pendingRotationCommand(""),
    liftStartedAt(0),
    lastTurnAngle(GrillConstants::NO_TARGET),
    lastTurnAngleChangeAt(0),
    rotorStuckAngle(GrillConstants::NO_TARGET),
    linearState(GrillConstants::PAYLOAD_STOP),
    rotorState(GrillConstants::PAYLOAD_STOP),
    rotorSpeed(0),
    rotorTurnedBack(false),
    publishedLinearState(nullptr),
    publishedRotorState(nullptr)
     {}


/// ----------- LINEAL ACTUATOR ----------- ///

void MovementManager::go_up() {

    if (modeManager->mode == DUAL)
    {
        modeManager->dual_direction = UPWARDS;
    } else 
    {
        go_up_raw();
    }
}

void MovementManager::go_up_raw() {
    hardware->drive->setSpeed(-255);
    linearState = GrillConstants::PAYLOAD_UP;
}

void MovementManager::go_down() {

    if (modeManager->mode == DUAL)
    {
        modeManager->dual_direction = DOWNWARDS;
    } else 
    {
        go_down_raw();
    }
}

void MovementManager::go_down_raw() {
    hardware->drive->setSpeed(255);
    linearState = GrillConstants::PAYLOAD_DOWN;
}

void MovementManager::stop_lineal_actuator() {
    if (modeManager->mode == DUAL)
    {
        modeManager->dual_direction = STILL;
    } else 
    {
        stop_lineal_actuator_raw();
    }
}

void MovementManager::stop_lineal_actuator_raw() {
    hardware->drive->setSpeed(0);
    linearState = GrillConstants::PAYLOAD_STOP;
}

/// ----------- ROTOR ----------- ///

bool MovementManager::has_rotor()
{
    return hardware->rotor != nullptr;
}

void MovementManager::rotate_clockwise(int speed)
{
    if (!has_rotor()) { return; }
    hardware->rotor->set_speed(speed);
    hardware->rotor->rotate_clockwise();
    rotorState = GrillConstants::PAYLOAD_CLOCKWISE;
    rotorSpeed = speed;
}

void MovementManager::rotate_counter_clockwise(int speed)
{
    if (!has_rotor()) { return; }
    hardware->rotor->set_speed(speed);
    hardware->rotor->rotate_counter_clockwise();
    rotorState = GrillConstants::PAYLOAD_COUNTER_CLOCKWISE;
    rotorSpeed = speed;
}

void MovementManager::stop_rotor()
{
    if (!has_rotor()) { return; }
    hardware->rotor->stop();
    rotorState = GrillConstants::PAYLOAD_STOP;
}

// Called every loop; the motors change from many places, so they are compared here once.
void MovementManager::publish_movement_state()
{
    if (linearState != publishedLinearState) {
        mqtt->publish_message(mqtt->parse_topic(GrillConstants::TOPIC_STATE_MOVEMENT_VERTICAL), linearState, true);
        publishedLinearState = linearState;
    }
    if (has_rotor() && rotorState != publishedRotorState) {
        mqtt->publish_message(mqtt->parse_topic(GrillConstants::TOPIC_STATE_MOVEMENT_ROTATION), rotorState, true);
        publishedRotorState = rotorState;
    }
}

void MovementManager::turn_around() {
    mqtt->print("Turning around");
    int currentInclination = sensor->get_rotor_encoder_value();
    int targetInclination = (currentInclination + 180) % 360;
    // Nobody is waiting on this one: it is a program's flip action, not a client command.
    go_to_rotor(targetInclination, GrillConstants::PAYLOAD_REQUEST_ID_EVERYONE, "");
}


/// -------------------------- ///
///            GO TOs          /// 
/// -------------------------- ///

// ------------- ROTOR ------------- //

bool MovementManager::go_to_rotor(int degrees, const String& requestId, const String& command,
                                  int finalPosition) {

    // The MQTT boundary (Grill::handle_mqtt_message) validates this too, and can answer the
    // client. Kept here as well because turn_around() reaches this directly.
    if (!has_rotor() || degrees < 0 || degrees >= 360) { return false; }

    if (!rotor_angle_known()) {
        mqtt->print("Rotation refused: the tilt sensor is not answering");
        return false;
    }

    long currentPosition = sensor->get_encoder_value();

    // Without a position reading there is no way to know whether the tilt would reach the
    // embers, so the turn does not start at all.
    if (currentPosition == (long)GrillConstants::ENCODER_ERROR) {
        mqtt->print("Rotation refused: the position encoder is not answering");
        return false;
    }

    // Already at the angle: a set_pose here is just a move, and a plain rotation has nothing to
    // do. Starting the rotor for a turn of zero would only make it twitch.
    int turn = (degrees - sensor->get_rotor_encoder_value() + 360) % 360;
    if (turn > 180) { turn = 360 - turn; }

    if (turn <= GrillConstants::ROTOR_MARGIN) {
        if (finalPosition != GrillConstants::NO_TARGET) { go_to(finalPosition); }
        return false;
    }

    positionAfterRotation = finalPosition;

    // Only as high as this particular turn needs: a small tilt asks for far less than a flip.
    int required = min_safe_position_for_turn(sensor->get_rotor_encoder_value(), degrees);

    // Lifting straight to the destination when it is higher saves coming back down afterwards.
    if (finalPosition > required) { required = finalPosition; }

    if (currentPosition < required) {

        positionBeforeRotation = (int)currentPosition;
        pendingRotationDegrees = degrees;
        guardState = GUARD_LIFTING;
        pendingRotationRequestId = requestId;
        pendingRotationCommand = command;
        liftStartedAt = millis();

        mqtt->print("Rotation held: raising from " + String(currentPosition) + " to " +
                    String(required) + " first");

        go_to(required);
        return true;
    }

    // Already high enough. Nothing to come back down to, so no position is remembered.
    guardState = GUARD_ROTATING;
    start_rotation_to(degrees);
    return false;
}

void MovementManager::start_rotation_to(int degrees) {

    int currentRotorPosition = sensor->get_rotor_encoder_value();
    targetDegrees = degrees;
    rotorTurnedBack = false;
    lastTurnAngle = currentRotorPosition;
    lastTurnAngleChangeAt = millis();

    // Degrees to cover each way round. The shorter one wins: from 0 to 200 the rack turns back
    // through 359, not forward through 100.
    int degreesUp = (targetDegrees - currentRotorPosition + 360) % 360;
    int degreesDown = (currentRotorPosition - targetDegrees + 360) % 360;

    mqtt->print("New target: " + String(targetDegrees) + " (current: " + String(currentRotorPosition) + ")");

    // Measured on the grill: rotate_clockwise() is the one that makes the encoder count up.
    // In the handle_rotor_stop() function that is called in loop, we handle when we have to stop
    int speed = min(degreesUp, degreesDown) <= GrillConstants::ROTOR_APPROACH_DEG
        ? GrillConstants::ROTOR_PWM_APPROACH : GrillConstants::ROTOR_PWM_FULL;

    if (degreesUp < degreesDown)
    {
        rotate_clockwise(speed);
    } else
    {
        rotate_counter_clockwise(speed);
    }
}

/// ------------------------------------ ///
///       ROTATION HEADROOM GUARD        ///
/// ------------------------------------ ///

// Lowest position (0-100%) at which the rack may sit at this tilt without its lower edge
// reaching the embers.
int MovementManager::min_safe_position(int degrees) {

    // Horizontal, either face up, has no edge hanging below the axis, so the grill may go all
    // the way down. ROTOR_MARGIN is the same tolerance handle_rotor_stop() settles for.
    int fromHorizontal = degrees % 180;
    if (fromHorizontal < 0) { fromHorizontal += 180; }

    if (fromHorizontal <= GrillConstants::ROTOR_MARGIN ||
        fromHorizontal >= 180 - GrillConstants::ROTOR_MARGIN) {
        return 0;
    }

    // The clearance grows with the tilt like the drop does, so a slight tilt asks for a slight lift.
    float lift = (GrillConstants::ROTATION_MAX_DROP_PCT + GrillConstants::CLEARANCE_PCT) *
                 fabs(sin(radians(degrees)));
    int minimum = (int)ceil(lift);

    if (minimum > 100) { minimum = 100; }
    return minimum;
}

// True when travelling `span` degrees from `start` passes over `angle`.
static bool arc_covers(int start, int span, int angle) {
    return ((angle - start + 360) % 360) <= span;
}

// The rack keeps tilting as it turns, so the whole arc has to clear the embers, not just the
// destination. Only the two ends and a crossing of 90 or 270 can be the worst point of it.
// 0 when no point of the arc hangs lower than the rack does now, as in any turn towards flat.
int MovementManager::min_safe_position_for_turn(int fromAngle, int toAngle) {

    // start_rotation_to() always takes the shorter way round.
    int forward = (toAngle - fromAngle + 360) % 360;
    int span = (forward <= 180) ? forward : 360 - forward;
    int start = (forward <= 180) ? fromAngle : toAngle;

    int fromFloor = min_safe_position(fromAngle);
    int worst;

    if (arc_covers(start, span, 90) || arc_covers(start, span, 270)) {
        worst = GrillConstants::SAFE_ROTATION_POSITION_PCT;
    } else {
        int toFloor = min_safe_position(toAngle);
        worst = (fromFloor > toFloor) ? fromFloor : toFloor;
    }

    return (worst > fromFloor) ? worst : 0;
}

// Advances the guard. Called every loop from GrillSystem::handle_rotor_operations(), right
// after handle_rotor_stop(), so the targets it reads are already up to date.
void MovementManager::update_rotation_guard() {

    switch (guardState) {

        case GUARD_LIFTING:
            // The lift is over once handle_position_stop() has cleared the target.
            if (targetPosition == GrillConstants::NO_TARGET) {
                mqtt->print("Safe height reached, starting the held rotation");
                guardState = GUARD_ROTATING;
                start_rotation_to(pendingRotationDegrees);
                pendingRotationDegrees = GrillConstants::NO_TARGET;

                // The turn is under way, which is the answer whoever asked has been waiting
                // for since the lift began. Same rule as reply_ok_if_unanswered(): EVERYONE
                // means nobody asked, so a success is not worth broadcasting.
                if (pendingRotationRequestId != GrillConstants::PAYLOAD_REQUEST_ID_EVERYONE) {
                    mqtt->reply_to(pendingRotationRequestId, pendingRotationCommand, true, nullptr);
                    pendingRotationRequestId = GrillConstants::PAYLOAD_REQUEST_ID_EVERYONE;
                    pendingRotationCommand = "";
                }
                break;
            }

            // The actuator never got there: jammed, or the encoder died mid-move. A failure is
            // broadcast even when nobody asked, because the grill just refused to do something
            // a program told it to.
            if (millis() - liftStartedAt > GrillConstants::MOVEMENT_TIMEOUT) {
                mqtt->print("The grill did not reach a safe height in time, rotation cancelled");
                stop_lineal_actuator();
                targetPosition = GrillConstants::NO_TARGET;
                mqtt->reply_to(pendingRotationRequestId, pendingRotationCommand, false,
                               GrillConstants::ERROR_ROTATION_UNSAFE);
                reset_rotation_guard();
            }
            break;

        case GUARD_ROTATING:
            // handle_rotor_stop() clears the target once the rotor settles on the angle.
            if (targetDegrees == GrillConstants::NO_TARGET) {

                // Where set_pose asked to end, or back where the lift started. Without either
                // there is nowhere to go: nothing was lifted and nobody asked for a height.
                int destination = (positionAfterRotation != GrillConstants::NO_TARGET)
                                      ? positionAfterRotation
                                      : positionBeforeRotation;

                if (destination == GrillConstants::NO_TARGET) {
                    reset_rotation_guard();
                    break;
                }

                // The rack may have settled still tilted, and then it cannot come all the way
                // down: go_to() raises the destination to the floor of the angle it stopped at.
                mqtt->print("Rotation done at " + String(sensor->get_rotor_encoder_value()) +
                            ", going to " + String(destination));

                guardState = GUARD_RETURNING;
                go_to(destination);
            }
            break;

        case GUARD_RETURNING:
            // Back down. handle_position_stop() clears the target once it arrives.
            if (targetPosition == GrillConstants::NO_TARGET) {
                reset_rotation_guard();
            }
            break;

        default:
            break;
    }
}

void MovementManager::reset_rotation_guard() {
    guardState = GUARD_IDLE;
    pendingRotationDegrees = GrillConstants::NO_TARGET;
    positionBeforeRotation = GrillConstants::NO_TARGET;
    positionAfterRotation = GrillConstants::NO_TARGET;
}

void MovementManager::handle_rotor_stop() {

    int angle = sensor->get_rotor_encoder_value();
    if (rotorStuckAngle != GrillConstants::NO_TARGET && angle != rotorStuckAngle) {
        rotorStuckAngle = GrillConstants::NO_TARGET;
    }

    if (targetDegrees == GrillConstants::NO_TARGET) { return; }

    // A turn cannot steer blind. The guard then takes the rack to the worst-case floor.
    if (!rotor_angle_known()) {
        mqtt->print("Rotation stopped: the tilt sensor is not answering");
        stop_rotor();
        targetDegrees = GrillConstants::NO_TARGET;
        return;
    }

    // Short-way distance: 358 is 2 degrees from a target of 0, not 358.
    int distance = (angle - targetDegrees + 360) % 360;
    if (distance > 180) { distance = 360 - distance; }

    if (distance <= GrillConstants::ROTOR_MARGIN) {
        stop_rotor();
        targetDegrees = GrillConstants::NO_TARGET;
        return;
    }

    // Past the target, after an overshoot or a bad reading: turn back once instead of going round.
    // Passing it again means the reading never lands on it (the blind arc), so it stops there.
    int degreesUp = (targetDegrees - angle + 360) % 360;
    bool clockwise = degreesUp < 360 - degreesUp;
    if (clockwise != (rotorState == GrillConstants::PAYLOAD_CLOCKWISE)) {
        if (rotorTurnedBack) {
            mqtt->print("Rotation stopped at " + String(angle) + ": passed " + String(targetDegrees) + " twice");
            stop_rotor();
            targetDegrees = GrillConstants::NO_TARGET;
            return;
        }
        rotorTurnedBack = true;
        if (clockwise) {
            rotate_clockwise(GrillConstants::ROTOR_PWM_APPROACH);
        } else {
            rotate_counter_clockwise(GrillConstants::ROTOR_PWM_APPROACH);
        }
        return;
    }

    if (distance <= GrillConstants::ROTOR_APPROACH_DEG && rotorSpeed != GrillConstants::ROTOR_PWM_APPROACH) {
        hardware->rotor->set_speed(GrillConstants::ROTOR_PWM_APPROACH);
        rotorSpeed = GrillConstants::ROTOR_PWM_APPROACH;
    }

    if (angle != lastTurnAngle) {
        lastTurnAngle = angle;
        lastTurnAngleChangeAt = millis();
    } else if (millis() - lastTurnAngleChangeAt >= GrillConstants::ROTOR_STUCK_MS) {
        mqtt->print("Rotation stopped: the tilt stayed at " + String(angle) + " while turning");
        stop_rotor();
        targetDegrees = GrillConstants::NO_TARGET;
        rotorStuckAngle = angle;
    }
}

int MovementManager::tilt_floor() {
    if (!has_rotor()) { return 0; }
    if (!rotor_angle_known()) { return GrillConstants::SAFE_ROTATION_POSITION_PCT; }
    return min_safe_position(sensor->get_rotor_encoder_value());
}

bool MovementManager::rotor_angle_known() {
    return sensor->is_rotor_encoder_ok() && rotorStuckAngle == GrillConstants::NO_TARGET;
}

// ------------- LINEAL ACTUATOR ------------- //

void MovementManager::go_to(int position) {

    if (position < 0) position = 0;
    if (position > 100) position = 100;

    // A tilted rack hangs below its axis, so the floor of the angle it sits at wins over a lower
    // target. Grill 1 has no rotor encoder to ask, and its rack never tilts.
    if (has_rotor()) {
        int safetyFloor = tilt_floor();
        if (position < safetyFloor) {
            mqtt->print("Target " + String(position) + " raised to " + String(safetyFloor) +
                        ": the rack is tilted");
            position = safetyFloor;
        }
    }

    targetPosition = position;
    int currentPercentage = sensor->get_encoder_value();

    mqtt->print("New target: " + String(position) + " (current: " + String(currentPercentage) + ")");

    // handle_position_stop(), called every loop, stops the actuator once it gets there.
    if (currentPercentage < position) {
        go_up();
    } else if (currentPercentage > position) {
        go_down();
    }
}

void MovementManager::handle_position_stop() {
    int currentPercentage = sensor->get_encoder_value();

    if (abs(currentPercentage - targetPosition) <= GrillConstants::POSITION_MARGIN && targetPosition != GrillConstants::NO_TARGET ) {
        stop_lineal_actuator();
        targetPosition = GrillConstants::NO_TARGET;
    } 
}


/// ------------------------------------ ///
///             RESET SYSTEMS            /// 
/// ------------------------------------ ///

void MovementManager::start_reset()
{
    isLinearResetting = true;
    go_up(); 
    mqtt->print("Moving linear actuators to top");
}

bool MovementManager::check_reset_status()
{
    if (sensor->is_at_top()) {
        stop_lineal_actuator();
        hardware->reset_encoder(hardware->encoder);
        sensor->update_encoder();
        isLinearResetting = false;
        return true;
    }
    return false;
}

void MovementManager::emergency_stop()
{
    stop_lineal_actuator();
    stop_rotor();
    isLinearResetting = false;
    targetDegrees = GrillConstants::NO_TARGET;
    targetPosition = GrillConstants::NO_TARGET;
    // Otherwise a held rotation would stay armed and fire on the next lift.
    reset_rotation_guard();
    mqtt->print("EMERGENCY STOP EXECUTED");
}

// A manual stop in the middle of a go_to or a set_pose. Stopping only the motor would leave the
// target set, and every later rotation would be refused with rotor_busy.
void MovementManager::cancel_move()
{
    if (!has_any_active_target()) { return; }

    // Both motors: a guarded turn moves one axis after the other, and the idle one may be next.
    stop_lineal_actuator();
    stop_rotor();
    targetDegrees = GrillConstants::NO_TARGET;
    targetPosition = GrillConstants::NO_TARGET;
    reset_rotation_guard();
    mqtt->print("Move cancelled by a manual stop");
}

bool MovementManager::is_resetting()
{
    return isLinearResetting;
}

bool MovementManager::has_any_active_target() {
    // The guard has to count. Between the lift and the rotation there is a moment where
    // targetPosition is already cleared and targetDegrees is not set yet; without this last
    // check ProgramManager::check_target_reached() would call the step done mid-manoeuvre,
    // before the rack has turned at all.
    return (targetPosition != GrillConstants::NO_TARGET ||
            targetDegrees != GrillConstants::NO_TARGET ||
            guardState != GUARD_IDLE);
}