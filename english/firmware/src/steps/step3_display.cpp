/*
 * =====================================================================
 *  STEP 3 — Light up the 7-segment display
 * =====================================================================
 *
 *  Goal: check the display wiring. The display shows the knob position
 *  converted to RPM (e.g. "-30.0"), without moving the motor.
 *  First it runs a test: it lights each digit with an "8." for half a
 *  second, from left to right. If one doesn't light up, check its
 *  common wire (DIG1..DIG4).
 *
 *  Wiring needed: the Nano, the potentiometer and the display.
 *
 *  How to upload it:  pio run -e step3 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_POTENTIOMETER = A0;
const int SEGMENT_PINS[8] = {D5, D6, D7, D8, D9, D10, D11, D12};  // a, b, c, d, e, f, g, dp
const int DIGIT_PINS[4]   = {D13, A1, A2, A3};                    // digit 1 .. digit 4

// CONCEPT — Common cathode:
//   segment on = its pin HIGH  and  the digit's common LOW.

//                                  a  b  c  d  e  f  g
const bool DIGIT_SHAPE[10][7] = {{1, 1, 1, 1, 1, 1, 0},   // 0
                                 {0, 1, 1, 0, 0, 0, 0},   // 1
                                 {1, 1, 0, 1, 1, 0, 1},   // 2
                                 {1, 1, 1, 1, 0, 0, 1},   // 3
                                 {0, 1, 1, 0, 0, 1, 1},   // 4
                                 {1, 0, 1, 1, 0, 1, 1},   // 5
                                 {1, 0, 1, 1, 1, 1, 1},   // 6
                                 {1, 1, 1, 0, 0, 0, 0},   // 7
                                 {1, 1, 1, 1, 1, 1, 1},   // 8
                                 {1, 1, 1, 1, 0, 1, 1}};  // 9
const int BLANK = -1;
const int DASH = -2;

int content[4] = {BLANK, BLANK, BLANK, BLANK};
int digitWithPoint = 2;

// Shows ONE digit: turns all off, sets the segments and turns on only that common.
void showDigit(int digit) {
  for (int i = 0; i < 4; i++) digitalWrite(DIGIT_PINS[i], HIGH);  // HIGH = common off

  int value = content[digit];
  for (int s = 0; s < 7; s++) {
    bool on = false;
    if (value >= 0 && value <= 9) on = DIGIT_SHAPE[value][s];
    if (value == DASH) on = (s == 6);  // segment g only
    digitalWrite(SEGMENT_PINS[s], on ? HIGH : LOW);
  }
  digitalWrite(SEGMENT_PINS[7], digit == digitWithPoint ? HIGH : LOW);

  digitalWrite(DIGIT_PINS[digit], LOW);  // LOW = this digit lights up
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 8; i++) pinMode(SEGMENT_PINS[i], OUTPUT);
  for (int i = 0; i < 4; i++) pinMode(DIGIT_PINS[i], OUTPUT);
  analogReadResolution(12);

  // Test: "8." on each digit, one at a time.
  Serial.println("Step 3: testing digits 1, 2, 3, 4");
  for (int d = 0; d < 4; d++) {
    for (int i = 0; i < 4; i++) content[i] = (i == d) ? 8 : BLANK;
    digitWithPoint = d;
    showDigit(d);
    delay(500);
  }
  digitWithPoint = 2;
}

void loop() {
  // Convert the knob to RPM, same as in step 2.
  float rpm = -60.0 + (analogRead(PIN_POTENTIOMETER) / 4095.0) * 120.0;
  if (fabs(rpm) < 1.0) rpm = 0;

  if (rpm == 0) {
    for (int i = 0; i < 4; i++) content[i] = DASH;  // "----"
  } else {
    long tenths = lround(fabs(rpm) * 10);  // 12.5 -> 125
    content[0] = rpm < 0 ? DASH : BLANK;
    content[1] = tenths / 100 == 0 ? BLANK : tenths / 100;
    content[2] = (tenths / 10) % 10;
    content[3] = tenths % 10;
  }

  // CONCEPT — Multiplexing:
  //   We show the 4 digits one after another, 2 ms each. It's so fast that
  //   the eye sees them all lit at once. (We use delay() here because this
  //   program does nothing else; main.cpp does it without delay so the motor isn't slowed.)
  for (int d = 0; d < 4; d++) {
    showDigit(d);
    delay(2);
  }
}
