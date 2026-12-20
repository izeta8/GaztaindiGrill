# TODO

## AS5600 blind arc

The ESP32 ADC at 11 dB does not tell readings apart below ~0.1 V or above ~3.1 V, so about ±11°
around the AS5600's own 0° read clipped (ARCHITECTURE.md §7). With `ROTOR_ZERO_DEG = 30` that is rack
319–341°: a target there stops at the arc's edge, a few degrees off. Accepted on 2026-12-20 because
that tilt is rarely set. If it ever matters: turn the magnet on the shaft to move the arc to an
unused tilt and re-zero, or set the AS5600's output to 10–90 % of VDD over I2C at every boot (two more
wires), which removes it.
