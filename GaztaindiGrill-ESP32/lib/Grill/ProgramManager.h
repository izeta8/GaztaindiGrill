#ifndef GRILL_PROGRAM_H
#define GRILL_PROGRAM_H

#include <ArduinoJson.h>
#include <GrillMQTT.h>
#include <MovementManager.h>
#include <GrillSensor.h>
#include <Utils.h>
#include <StatusLED.h>

struct Step {
    int time;
    int temperature;
    int position; // GrillConstants::NO_TARGET if not set. Meaning (absolute % or relative delta) depends on Program::referenceType.
    int rotation;
    String action;
};

struct Program {
    int id = -1;
    String name;
    String description;
    String creatorName;
    int usageCount = 0;
    int stepsCount = 0;
    String referenceType = GrillConstants::PAYLOAD_REFERENCE_TYPE_ABSOLUTE;
    Step steps[GrillConstants::MAX_PROGRAM_STEPS];
};

class ProgramManager {
public:
    ProgramManager(int index, GrillMQTT* mqtt, MovementManager* movement, GrillSensor* sensor, StatusLED* statusLed);

    // ----------------- PROGRAMS ----------------- //
    void update_program();
    void execute_program(GrillRequest& request);
    void publish_program_status();
    void finish_program(bool forcedCancelation);
    // Ends a running program and says who did it on grill/event; does nothing when none runs.
    void cancel_program(const String& user);
    void skip_current_step(const String& user);
    void edit_step(GrillRequest& request);
    bool is_program_running();

private:

    int grillIndex;

    GrillMQTT* mqtt;
    MovementManager* movement;
    GrillSensor* sensor;
    StatusLED* statusLed;

    // Por ahora solo se use el IDLE. Se deberia quitar esto? 
    // Quizas en un futuro se quiere mostar al usuario el estado del programa? 
    enum ProgramState {
        PROGRAM_IDLE,
        PROGRAM_RUNNING,
        PROGRAM_COMPLETED,
        PROGRAM_CANCELLED
    } programState = PROGRAM_IDLE;
    
    enum StepState {
        STEP_STARTING,
        STEP_MOVING_TO_TARGET,
        STEP_REACHING_TEMPERATURE,
        STEP_WAITING_TIME,
        STEP_EXECUTING_ACTION,
        STEP_COMPLETED
    } stepState = STEP_STARTING;

    // How the temperature hold is going. Every change is republished, never every correction.
    enum HoldStatus {
        HOLD_REACHING,
        HOLD_HOLDING,
        HOLD_FIRE_TOO_WEAK,    // at the lowest it may go and still too cold
        HOLD_FIRE_TOO_STRONG,  // at the top and still too hot
        HOLD_NOT_REACHED,      // the step gave up waiting and moved on
        HOLD_SENSOR_FAILED     // no reading: the grill stays where it is
    } holdStatus = HOLD_REACHING;

    // The error code for a step this grill cannot run, or nullptr.
    const char* missing_hardware(JsonObject step);

    enum StepKind { KIND_ACTION, KIND_TEMPERATURE, KIND_POSITION, KIND_ROTATION, KIND_TIME, KIND_NONE };
    StepKind step_kind(const Step& step);

    void start_temperature_hold(int temperature);
    // Returns whether a hold was running, so the caller knows the status needs republishing.
    bool stop_temperature_hold();
    const char* hold_status_payload();
    void update_temperature_hold();
    void check_temperature_reached();
    void set_hold_status(HoldStatus status);

    void start_current_step();
    void check_target_reached();
    void check_time_elapsed();
    void execute_current_action();
    void advance_to_next_step();
    int resolve_target_position(int stepPosition);
    void read_step(JsonObject source, Step& step);

    Program currentProgram;

    int programCurrentStep;
    unsigned long stepDurationStart;
    uint32_t stepStartUnix; // Timestamp of when a step started (this is to indicate in the client how many seconds has being executing)
    int positionAnchor; // Grill position (0-100%) captured at execute_program(); used as the base for "relative" referenceType.

    // Temperature a step asked for, kept through the steps after it. NO_TARGET when not holding.
    int holdTemperature;
    bool holdReached;               // entered the band at least once since the step started
    unsigned long holdStartedAt;
    unsigned long lastCorrectionAt; // the settle time counts from here
};

#endif
