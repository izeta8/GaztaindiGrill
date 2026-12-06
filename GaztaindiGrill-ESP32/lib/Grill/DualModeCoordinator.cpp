#include "DualModeCoordinator.h"
#include "Grill.h"

DualModeCoordinator::DualModeCoordinator(Grill* grill0, Grill* grill1) 
    : grill0(grill0), grill1(grill1), resetState(IDLE), meetAt(0), direction0(0), direction1(0) {
}

bool DualModeCoordinator::are_both_at_top() {
    return grill0->is_at_top() && grill1->is_at_top();
}

bool DualModeCoordinator::is_dual_mode_active() {
    // Dual mode will only be active if it has been reset
    return grill0->get_mode() == DUAL && resetState == READY;
}

void DualModeCoordinator::start_reset_sequence() {
    if (resetState == IDLE) {
        resetState = RESETTING;

        // Notify the system is resetting
        client.publish(GrillConstants::TOPIC_RESET_STATUS, GrillConstants::PAYLOAD_RESETTING, true);

        long pos0 = grill0->get_encoder();
        long pos1 = grill1->get_encoder();

        // Both travel at once and meet halfway, rounded up. Never below a tilted rack's floor:
        // the raw moves used here skip the floor go_to() applies.
        meetAt = (pos0 + pos1 + 1) / 2;
        meetAt = max(meetAt, (long)grill0->tilt_floor());
        meetAt = max(meetAt, (long)grill1->tilt_floor());

        direction0 = (meetAt > pos0) ? 1 : (meetAt < pos0) ? -1 : 0;
        direction1 = (meetAt > pos1) ? 1 : (meetAt < pos1) ? -1 : 0;

        // Without both readings there is no halfway: the old lower-one-goes-up rule takes over.
        if (pos0 == GrillConstants::ENCODER_ERROR || pos1 == GrillConstants::ENCODER_ERROR) {
            direction0 = 0;
            direction1 = 0;
        }

        drive(grill0, direction0);
        drive(grill1, direction1);
    }
}

void DualModeCoordinator::drive(Grill* grill, int direction) {
    if (direction > 0) { grill->go_up_raw(); }
    else if (direction < 0) { grill->go_down_raw(); }
    else { grill->stop_lineal_actuator_raw(); }
}

// Passing the target counts: the actuator coasts, and turning back would make it hunt.
bool DualModeCoordinator::has_reached(long position, int direction) {
    if (direction > 0) { return position >= meetAt; }
    if (direction < 0) { return position <= meetAt; }
    return true;
}

void DualModeCoordinator::update() {
    
    // If neither grill is in DUAL mode, reset the state and exit.
    if (grill0->get_mode() != DUAL && grill1->get_mode() != DUAL) {
        // Back to single mid-sync (cancelled): clear the retained status or clients keep waiting.
        if (resetState == RESETTING) {
            client.publish(GrillConstants::TOPIC_RESET_STATUS, GrillConstants::PAYLOAD_RESET_READY, true);
        }
        resetState = IDLE;
        return;
    }

    // --- State Machine ---
    switch (resetState) {
        case IDLE:
            // If DUAL mode has just been activated, initiate the reset
            if (grill0->get_mode() == DUAL || grill1->get_mode() == DUAL) {
                start_reset_sequence();
            }
            break;

        case RESETTING:
            {
                long pos0 = grill0->get_encoder();
                long pos1 = grill1->get_encoder();

                // Never drive down without knowing where the grill is.
                if (pos0 == GrillConstants::ENCODER_ERROR || pos1 == GrillConstants::ENCODER_ERROR) {
                    grill0->stop_lineal_actuator_raw();
                    grill1->stop_lineal_actuator_raw();
                    break;
                }

                // If they are synchronized within the margin, we are ready
                if (abs(pos0 - pos1) <= GrillConstants::SYNC_MARGIN) {
                    grill0->stop_lineal_actuator_raw();
                    grill1->stop_lineal_actuator_raw();
                    
                    resetState = READY;
                    
                    // Notify the system has been resetted 
                    client.publish(GrillConstants::TOPIC_RESET_STATUS, GrillConstants::PAYLOAD_RESET_READY, true);
                } else if (!has_reached(pos0, direction0) || !has_reached(pos1, direction1)) {
                    // Each one stops on its own once it gets to the meeting height
                    drive(grill0, has_reached(pos0, direction0) ? 0 : direction0);
                    drive(grill1, has_reached(pos1, direction1) ? 0 : direction1);
                } else {
                    // Both there but a coast left them apart: the lower one closes the gap
                    if (pos0 < pos1) {
                        grill0->go_up_raw();
                        grill1->stop_lineal_actuator_raw();
                    } else {
                        grill1->go_up_raw();
                        grill0->stop_lineal_actuator_raw();
                    }
                }
            }
            break;

        case READY:
            // Once ready, execute normal synchronized movement.
            DualModeDirection direction = grill0->get_dual_direction();
            execute_synchronized_movement(direction);
            break;
    }
}

void DualModeCoordinator::execute_synchronized_movement(DualModeDirection direction) {
    // This functions is only executed when resetState is READY
    switch (direction) {
        case UPWARDS:
            grill0->go_up_raw();
            grill1->go_up_raw();
            break;
        case STILL:
            grill0->stop_lineal_actuator_raw();
            grill1->stop_lineal_actuator_raw();
            break;
        case DOWNWARDS:
            grill0->go_down_raw();
            grill1->go_down_raw();
            break;
    }
}