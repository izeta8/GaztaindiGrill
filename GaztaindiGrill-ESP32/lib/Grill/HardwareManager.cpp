
#include <HardwareManager.h>

// rotor, rotorEncoder and thermocouple are only allocated for grill 0 in setup_devices().
// They must start as nullptr so the guards elsewhere can tell "absent" from garbage.
HardwareManager::HardwareManager(int index, GrillMQTT* mqtt):
    mqtt(mqtt), drive(nullptr), encoder(nullptr), rotorEncoder(nullptr),
    rotor(nullptr), thermocouple(nullptr), grillIndex(index) {}

bool HardwareManager::setup_devices() {
   
    mqtt->print("Configuring devices for grill " + String(grillIndex));

    // ENCODER
    encoder = new DeviceEncoder(PIN_SPI_CS_GRILL_ENC[grillIndex]);
    if (!encoder->begin(PULSES_ENCODER_GRILL, DATA_INTERVAL_GRILL, false)) {
        mqtt->print("Error Begin Encoder " + String(grillIndex));
        return false;
    }
    
    // LINEAL ACTUATOR
    drive = new CytronMD(PWM_DIR, PIN_GRILL_PWM[grillIndex], PIN_GRILL_DIR[grillIndex]);

    // LINEAL ACTUATOR LIMIT SWITCH (RESET)
    pinMode(PIN_CS_LIMIT_LINEAL[grillIndex], INPUT_PULLUP);
    
    // ROTOR LIMIT SWITCH (RESET)
    pinMode(PIN_CS_LIMIT_ROTOR, INPUT_PULLUP);
    
    // ROTOR AND THERMOCOUPLE (LEFT SIDE ONLY)
    if (grillIndex == 0)
    {
        // Rotor
        // IN3/IN4 swapped: with the motor as wired now, this way rotate_clockwise() makes the tilt count up.
        rotor = new DeviceRotorDrive(PIN_EN4, PIN_EN3, PIN_ENB);
        
        // Rotor Encoder
        rotorEncoder = new As5600Analog(PIN_ROTOR_ANGLE, GrillConstants::ROTOR_ADC_SAMPLES,
                                        ROTOR_MV_SPAN, ROTOR_DIRECTION, ROTOR_ZERO_DEG);
        rotorEncoder->begin();

        // Thermocouple. Hardware SPI: software SPI would take pins 18/19 from the encoders and the W5500.
        thermocouple = new Adafruit_MAX31855(PIN_SPI_CS_GRILL_PT);
        thermocouple->begin();
    }

    return true;
}

void HardwareManager::reset_encoder(DeviceEncoder* selected_encoder) {
    selected_encoder->reset_counter(PULSES_ENCODER_GRILL);
}

