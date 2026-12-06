#ifndef DUAL_MODE_COORDINATOR_H
#define DUAL_MODE_COORDINATOR_H

#include <ModeManager.h>

// Forward declaration to avoid circular dependency
class Grill;

enum DualResetState {
    IDLE,
    RESETTING,
    READY
};


class DualModeCoordinator {
public:
    DualModeCoordinator(Grill* grill0, Grill* grill1);

    // Verify if the dual mode is active
    bool is_dual_mode_active();

    // States machine logic
    void update();

    // Starts moving both grills towards the height they will meet at
    void start_reset_sequence();

private:
    Grill* grill0;
    Grill* grill1;
    DualResetState resetState;

    // Where the two grills meet, and which way each one travels to it: 1 up, -1 down, 0 none.
    long meetAt;
    int direction0;
    int direction1;

    bool are_both_at_top();
    void execute_synchronized_movement(DualModeDirection direction);
    void drive(Grill* grill, int direction);
    bool has_reached(long position, int direction);

};

#endif
