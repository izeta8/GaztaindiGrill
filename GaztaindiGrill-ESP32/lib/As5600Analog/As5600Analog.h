#ifndef As5600Analog_h
#define As5600Analog_h

#include <Arduino.h>

// AS5600 read through its analog OUT: 0 V at 0 degrees up to VDD just before 360.
class As5600Analog {
    public:
        As5600Analog(int pin, int samples, float mv_span, int direction, float zero_degrees);
        void begin();
        void update(); // One burst of reads; call every loop pass
        int get_angle(); // 0-359 from the last update(), zero and direction applied

    private:
        int _pin;
        int _samples;
        float _mv_span;
        int _direction;
        float _zero_degrees;
        int _angle;
};

#endif // As5600Analog_h
