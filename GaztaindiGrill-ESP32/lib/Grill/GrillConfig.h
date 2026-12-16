#ifndef GRILL_CONFIG_H
#define GRILL_CONFIG_H

// Board wiring and deployment config: which GPIO drives what, and where the
// device finds the network. Changes when the physical board or the deployment
// does; contrast with GrillConstants.h, which is protocol/behaviour tuning
// shared by the business logic regardless of board revision.

#include <Arduino.h>
#include <IPAddress.h>

//====================================================================================
//   ESP32 PINOUTS
//====================================================================================

// PINS 34, 35, 36, 39 INPUT ONLY!

const int PIN_STATUS_LED     = 32;

// SPI bus. Not passed explicitly anywhere: the board is wired to the ESP32's
// default VSPI pins, so the plain SPI.begin() call already uses these.
const int PIN_SPI_MISO       = 19;
const int PIN_SPI_MOSI       = 23;
const int PIN_SPI_SCK        = 18;

// SPI SELEC Pt100 MAX31865
const int PIN_SPI_CS_GRILL_PT    = 14;

// SPI SELEC Encoders
const int PIN_SPI_CS_GRILL_ENC[] = {17, 16}; // Ezkerra: CS2, Eskubi CS3
// The rotor's old LS7366R is still on the board: its CS is held high so it never drives MISO.
const int PIN_SPI_CS_OLD_ROTOR_ENC = 5;

// Rotor tilt: AS5600 analog OUT. ADC1, the only ADC that works with the network up.
const int PIN_ROTOR_ANGLE        = 34;

// W5500 Ethernet chip-select
const int PIN_W5500_CS           = 2;


// Grill Linear Motor drive
const int PIN_GRILL_PWM[]        = {33, 26};
const int PIN_GRILL_DIR[]        = {25, 27};

// Rotor
const int PIN_EN3           = 12;
const int PIN_EN4           = 13;
const int PIN_ENB           = 21;

// Limit
const int PIN_CS_LIMIT_ROTOR      = 22;
const int PIN_CS_LIMIT_LINEAL []  = {4, 15};


//====================================================================================
//   NETWORK (Ethernet W5500 + MQTT + OTA)
//====================================================================================

// Locally-administered MAC for the W5500 (defined in GrillConfig.cpp).
extern byte ETH_MAC[];

// IP comes from DHCP (the router reserves 192.168.1.70 for ETH_MAC).
// Static fallback, used only if DHCP fails: same address as the reservation.
const unsigned long ETH_DHCP_TIMEOUT_MS = 10000;
const IPAddress ETH_FALLBACK_IP(192, 168, 1, 70);
const IPAddress ETH_GATEWAY (192, 168, 1, 1);
const IPAddress ETH_SUBNET  (255, 255, 255, 0);
const IPAddress ETH_DNS     (8, 8, 8, 8);

// MQTT broker
const char * const MQTT_SERVER   = "192.168.1.102"; // Home Assistant (Mosquitto add-on)
const int          MQTT_PORT     = 1883;
// MQTT_USER and MQTT_PASSWORD live in include/secrets.h, which git ignores.
#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Missing include/secrets.h: copy include/secrets.example.h and fill in the broker login"
#endif

// HTTP OTA endpoint port (POST /update)
const int          OTA_PORT      = 3232;

//====================================================================================
//   ENCODERS
//====================================================================================
const long PULSES_ENCODER_GRILL  = 5344L; // Default: 2400L
extern float DATA_INTERVAL_GRILL[]; // Declare as extern (Assign value in GrillConfig.cpp)

// Rotor tilt (AS5600). Calibrate on the grill: with ROTOR_ZERO_DEG = 0 and ROTOR_DIRECTION = 1,
// status/sensor/rotation shows the sensor's own angle.
const float ROTOR_MV_SPAN        = 3200.0f; // OUT at 360 degrees: the module's VDD, the ESP32's 3V3
const int   ROTOR_DIRECTION      = 1;       // -1 if the angle goes down while rotate_clockwise() runs
const float ROTOR_ZERO_DEG       = 0.0f;    // sensor angle with the rack flat

//====================================================================================
//   NTP
//====================================================================================
const char * const NTP_SERVER   = "1.es.pool.ntp.org";

#endif
