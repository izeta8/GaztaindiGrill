#ifndef GRILL_MOVEMENT_H
#define GRILL_MOVEMENT_H

#include <GrillMQTT.h>
#include <HardwareManager.h>
#include <GrillSensor.h>
#include <ModeManager.h>
#include <GrillConstants.h>
#include <StatusLED.h>

class MovementManager {
public:
    MovementManager(int index, GrillMQTT* mqtt, HardwareManager* hardware, GrillSensor* sensor, ModeManager* modeManager, StatusLED* statusLed);

    // ---------------- MOVEMENTS ----------------- //
    void go_up();
    void go_up_raw();
    void go_down();
    void go_down_raw();
    void stop_lineal_actuator();
    void stop_lineal_actuator_raw();

    // Only grill 0 is built with a rotor; on grill 1 hardware->rotor is null.
    bool has_rotor();

    void turn_around();
    void rotate_clockwise(int speed);
    void rotate_counter_clockwise(int speed);
    void stop_rotor();
    void publish_movement_state();

    // ------------------- GO_TO ------------------ //
    void go_to(int position);
    // Returns true when the answer is deferred: a lift had to start first, so whether the
    // turn happens is only known later. The requester travels with the call so a second
    // command arriving mid-lift cannot steal the first one's answer. With a finalPosition the
    // rack ends there instead of back where it started.
    bool go_to_rotor(int grades, const String& requestId, const String& command,
                     int finalPosition = GrillConstants::NO_TARGET);

    // ------------------- RESETS ------------------ //
    void start_reset();
    bool check_reset_status();
    void emergency_stop();
    void cancel_move();
    bool is_resetting();

    // ---- HANDLE STOPS (GO_TO / PROGRAM) ---- //
    void handle_rotor_stop();
    void handle_position_stop();

    // ---------- ROTATION HEADROOM GUARD ---------- //
    int min_safe_position(int degrees);
    // Floor of the current tilt; the worst case when the tilt is unknown, 0 without a rotor.
    int tilt_floor();
    // False while the tilt sensor reads noise or a turn found the angle stuck.
    bool rotor_angle_known();
    // Lowest position the whole arc from one angle to another stays safe at.
    int min_safe_position_for_turn(int fromAngle, int toAngle);
    void update_rotation_guard();
    void reset_rotation_guard();

    // -------------- GO_TO TARGETS ------------- //
    int targetDegrees;
    int targetPosition;
    bool has_any_active_target();

private:

    int grillIndex;
    bool isLinearResetting;

    StatusLED* statusLed;
    GrillMQTT* mqtt;
    HardwareManager* hardware;
    GrillSensor* sensor;
    ModeManager* modeManager;

    enum RotationGuardState {
        GUARD_IDLE,
        GUARD_LIFTING,   // raising to a safe height; the rotor has not started yet
        GUARD_ROTATING,  // the rotor is running
        GUARD_RETURNING  // going back down to positionBeforeRotation
    };

    RotationGuardState guardState;
    int pendingRotationDegrees; // held target angle while GUARD_LIFTING
    int positionBeforeRotation; // where to come back to; NO_TARGET when no lift was needed
    int positionAfterRotation;  // where set_pose wants to end; wins over positionBeforeRotation

    // Who is waiting for a rotation that had to lift first, and since when. EVERYONE means
    // nobody asked, so only a failure is worth broadcasting.
    String pendingRotationRequestId;
    String pendingRotationCommand;
    unsigned long liftStartedAt;

    // Stuck-turn check: the angle seen last and when it last changed during a turn. A stuck
    // angle stays NO_TARGET until a turn finds one, and clears once the angle moves again.
    int lastTurnAngle;
    unsigned long lastTurnAngleChangeAt;
    int rotorStuckAngle;

    // Payload constants, so a pointer comparison is enough. Published null until the first loop.
    const char* linearState;
    const char* rotorState;
    int rotorSpeed;
    bool rotorTurnedBack;
    const char* publishedLinearState;
    const char* publishedRotorState;

    void start_rotation_to(int degrees);

};

#endif
