/*
 * =====================================================================
 *  STEP 1 — Make the motor turn
 * =====================================================================
 *
 *  Goal: check that the Nano, the A4988 driver and the motor are wired
 *  correctly. The motor turns 1 revolution one way, waits 1 second,
 *  turns 1 revolution the other way, and repeats forever.
 *
 *  Wiring needed: power, A4988 driver and motor.
 *  (The potentiometer and the display are not needed yet.)
 *
 *  How to upload it:  pio run -e step1 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_STEP = D2;  // pulses: each LOW -> HIGH edge = one microstep
const int PIN_DIR  = D3;  // direction of rotation
const int PIN_EN   = D4;  // LOW = driver enabled

// CONCEPT — Microsteps:
//   With MS1 tied to 3.3 V (and MS2, MS3 left open) the A4988 runs in
//   half-step mode: the motor needs 200 x 2 = 400 pulses per revolution.
const int MICROSTEPS = 2;
const int PULSES_PER_REV = 200 * MICROSTEPS;

// How long each half of the pulse lasts. Bigger = slower.
// 1250 µs HIGH + 1250 µs LOW = 2500 µs per pulse
//   -> 400 pulses/s -> 1 revolution per second = 60 RPM.
const unsigned int HALF_PULSE_US = 1250;

void turnOneRevolution(bool clockwise) {
  // CONCEPT — digitalWrite(): sets a pin HIGH (3.3 V) or LOW (0 V).
  digitalWrite(PIN_DIR, clockwise ? HIGH : LOW);
  delayMicroseconds(5);  // the A4988 needs DIR to be stable before the first pulse

  for (int i = 0; i < PULSES_PER_REV; i++) {
    digitalWrite(PIN_STEP, HIGH);
    delayMicroseconds(HALF_PULSE_US);
    digitalWrite(PIN_STEP, LOW);
    delayMicroseconds(HALF_PULSE_US);
  }
  // delay() is fine here because the program does nothing else.
  // It can't be used like this in main.cpp: it would freeze the knob and the display.
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);

  digitalWrite(PIN_STEP, LOW);
  digitalWrite(PIN_EN, LOW);  // enable the driver

  Serial.println("Step 1: motor test");
}

void loop() {
  Serial.println("1 revolution clockwise");
  turnOneRevolution(true);
  delay(1000);

  Serial.println("1 revolution counterclockwise");
  turnOneRevolution(false);
  delay(1000);
}
