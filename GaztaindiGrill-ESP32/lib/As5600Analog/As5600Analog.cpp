#include "As5600Analog.h"

// Noise of a degree would flip the shown angle between two values at rest.
const float HYSTERESIS_DEG = 1.0f;

As5600Analog::As5600Analog(int pin, int samples, float mv_span, int direction, float zero_degrees) {
    _pin = pin;
    _samples = samples;
    _mv_span = mv_span;
    _direction = direction;
    _zero_degrees = zero_degrees;
    _angle = -1;
    _spread = 0;
}

void As5600Analog::begin() {
    analogSetPinAttenuation(_pin, ADC_11db);
    update();
}

void As5600Analog::update() {
    // Averaged on the circle: OUT jumps from VDD to 0 V at 360, and a plain mean of
    // samples either side of it would land near 180.
    float sum_sin = 0, sum_cos = 0;
    for (int i = 0; i < _samples; i++) {
        float degrees = constrain(analogReadMilliVolts(_pin) / _mv_span, 0.0f, 1.0f) * 360.0f;
        sum_sin += sinf(degrees * DEG_TO_RAD);
        sum_cos += cosf(degrees * DEG_TO_RAD);
    }
    float sensor_degrees = atan2f(sum_sin, sum_cos) * RAD_TO_DEG;
    _spread = 1.0f - sqrtf(sum_sin * sum_sin + sum_cos * sum_cos) / _samples;

    float angle = fmodf(_direction * (sensor_degrees - _zero_degrees) + 720.0f, 360.0f);
    float moved = fabsf(remainderf(angle - _angle, 360.0f));
    if (_angle < 0 || moved > HYSTERESIS_DEG) {
        _angle = lroundf(angle) % 360;
    }
}

int As5600Analog::get_angle() {
    return _angle;
}

float As5600Analog::get_spread() {
    return _spread;
}
