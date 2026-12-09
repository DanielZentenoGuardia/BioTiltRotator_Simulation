/*
 * =====================================================================
 *  STEP 2 — Control the speed with the potentiometer
 * =====================================================================
 *
 *  Goal: read the knob and use it to choose speed and direction.
 *    Knob to the left   -> -60 RPM (counterclockwise)
 *    Knob in the center ->   0 RPM (stopped)
 *    Knob to the right  -> +60 RPM (clockwise)
 *  Open the Serial Monitor (115200) to see the reading and the RPM.
 *
 *  Wiring needed: everything from step 1 + the potentiometer.
 *
 *  How to upload it:  pio run -e step2 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_STEP = D2;
const int PIN_DIR  = D3;
const int PIN_EN   = D4;
const int PIN_POTENTIOMETER = A0;

const int MICROSTEPS = 2;  // half step (MS1 to 3.3 V)
const int PULSES_PER_REV = 200 * MICROSTEPS;

// CONCEPT — 12-bit ADC:
//   analogRead() turns the voltage on A0 (0 to 3.3 V) into a number from 0 to 4095.
const int MAX_READING = 4095;

unsigned long halfPulseUs = 0;  // 0 = motor stopped
unsigned long lastToggleUs = 0;
bool stepHigh = false;
unsigned long lastMessageMs = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);
  digitalWrite(PIN_EN, LOW);
  analogReadResolution(12);
  Serial.println("Step 2: turn the knob");
}

void loop() {
  // 1) Read the knob and convert it to RPM (simple proportion).
  int reading = analogRead(PIN_POTENTIOMETER);
  float rpm = -60.0 + (reading / (float)MAX_READING) * 120.0;
  if (fabs(rpm) < 1.0) rpm = 0;  // dead zone in the center

  // 2) Work out how often to send a pulse.
  if (rpm == 0) {
    halfPulseUs = 0;
  } else {
    digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);
    float pulsesPerSecond = fabs(rpm) * PULSES_PER_REV / 60.0;
    halfPulseUs = (unsigned long)(500000.0 / pulsesPerSecond);
  }

  // 3) Generate the pulse WITHOUT delay(): only toggle STEP once enough time has passed.
  //    CONCEPT — micros(): microseconds since the board was powered on.
  //    Comparing "now - before" tells us how much time passed, without stopping.
  if (halfPulseUs > 0 && micros() - lastToggleUs >= halfPulseUs) {
    lastToggleUs = micros();
    stepHigh = !stepHigh;
    digitalWrite(PIN_STEP, stepHigh ? HIGH : LOW);
  }

  // 4) Report twice per second (printing on every loop would flood the Serial Monitor).
  if (millis() - lastMessageMs >= 500) {
    lastMessageMs = millis();
    Serial.printf("A0 reading = %4d  ->  %6.1f RPM\n", reading, rpm);
  }
}
