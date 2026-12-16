# TODO

## Measure the AS5600 blind arc on the grill

The ESP32 ADC at 11 dB does not tell readings apart below ~0.1 V or above ~3.1 V, so about ±11°
around the AS5600's own 0° read clipped (ARCHITECTURE.md §7). Nothing handles it yet. Measure on the
grill how many degrees the reading stays still, and with what error the rotor stops on targets
inside it. If it matters, the cheapest fix is mechanical: turn the magnet on the shaft so the arc
falls on a tilt programs rarely stop at (around 270°), then recalibrate `ROTOR_ZERO_DEG`. The ADC is
also not linear near the rails (bench: 1864 mV read vs ~1809 expected, ~6°); a lookup table
from measured points would fix that if the turns land off.
