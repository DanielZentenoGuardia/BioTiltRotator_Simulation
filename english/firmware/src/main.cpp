/*
 * =====================================================================
 *  BioTilt Rotator — main program
 * =====================================================================
 *
 *  What it does:
 *    - Turns a stepper motor (NEMA 17) between -60 and +60 RPM.
 *    - The speed is chosen with a potentiometer (knob).
 *      Center = stopped, right = clockwise, left = counterclockwise.
 *    - Speeds up and slows down smoothly (ramp) so the samples aren't jolted.
 *    - Shows the speed on a 4-digit display (e.g. " 30.0" or "-12.5").
 *    - Also accepts commands from the Serial Monitor: type 30 and Enter.
 *
 *  Hardware: Arduino Nano ESP32 + A4988 driver + NEMA 17 + potentiometer
 *            + 4-digit 7-segment display (common cathode) + 12 V supply
 *            (lab supply or 3S battery). The connections are in section 1.
 *
 *  If you're just starting, look at the programs in src/steps/ first: each
 *  one adds a single part (motor -> potentiometer -> display) and this file
 *  puts them all together.
 *
 *  Comments that start with "CONCEPT" explain an electronics or
 *  programming idea that is used right at that spot.
 * =====================================================================
 */

#include <Arduino.h>

// =====================================================================
// 1. CONNECTIONS: which Nano pin goes to which component
// =====================================================================
//
// CONCEPT — Digital pin (GPIO):
//   A microcontroller pin that the program can set HIGH (3.3 V) or
//   LOW (0 V), or read to see whether the outside is HIGH or LOW.
//   CAREFUL: the Nano ESP32 runs at 3.3 V. Never put 5 V or 12 V on a pin.

// --- Motor driver (A4988) ---
const int PIN_STEP = D2;  // each pulse here = the motor advances one (micro)step
const int PIN_DIR  = D3;  // HIGH = clockwise, LOW = counterclockwise
const int PIN_EN   = D4;  // ENABLE: LOW = driver on, HIGH = off

// --- Potentiometer (speed knob) ---
const int PIN_POTENTIOMETER = A0;  // middle leg of the potentiometer

// --- 7-segment display, 4 digits ---
//   Segments (a..g and the dot dp): D5..D12
//   "Commons" of each digit:          D13, A1, A2, A3
const int SEGMENT_PINS[8] = {D5, D6, D7, D8, D9, D10, D11, D12};  // a, b, c, d, e, f, g, dp
const int DIGIT_PINS[4]   = {D13, A1, A2, A3};                    // digit 1 (left) .. digit 4

// =====================================================================
// 2. SETTINGS: values you can change without touching the rest of the code
// =====================================================================

// CONCEPT — Stepper motor:
//   It doesn't spin freely like a regular motor: it moves in small jumps called
//   "steps". A typical NEMA 17 has 200 steps per revolution (1.8° each).
const int MOTOR_STEPS_PER_REV = 200;

// CONCEPT — Microstepping:
//   The A4988 can split each step into smaller parts so the rotation is
//   smoother. The hardware decides it with pins MS1, MS2 and MS3:
//       MS1  MS2  MS3   ->  division
//       LOW  LOW  LOW   ->  1    (full step)
//       HIGH LOW  LOW   ->  2    (half step)   <- this project: MS1 to 3.3 V
//       HIGH HIGH LOW   ->  8
//       HIGH HIGH HIGH  ->  16
//   This number MUST match how you wired MS1/MS2/MS3.
//   If it doesn't, the motor turns faster or slower than the display says
//   (e.g. with 1/16 wired it would go 8 times slower).
const int MICROSTEPS = 2;
const int STEPS_PER_REV = MOTOR_STEPS_PER_REV * MICROSTEPS;  // 400 pulses = 1 revolution

// Knob speed range (RPM = revolutions per minute).
// Negative = opposite direction. A tube rotator usually runs at 5–30 RPM.
const float MIN_RPM = -60.0;
const float MAX_RPM = 60.0;

// "Dead zone": near the center of the knob the motor stops.
// Without it, it would be almost impossible to land exactly on 0.0 (there's always some noise).
const float DEAD_ZONE_RPM = 1.0;

// CONCEPT — Acceleration ramp:
//   A stepper motor can't jump from 0 to 60 RPM at once: it loses steps
//   (it buzzes and vibrates instead of turning). The tubes would also be shaken.
//   So the speed changes gradually: 20 RPM per second -> 0 to 60 in 3 s.
const float ACCELERATION_RPM_PER_SECOND = 20.0;

// =====================================================================
// 3. MOTOR: generate the STEP pulses without stopping the program
// =====================================================================
//
// CONCEPT — Why we DON'T use delay() here:
//   delay() freezes the whole program. While waiting, it couldn't read the
//   knob or refresh the display (it would flicker or go dark).
//   Instead we use micros(), a clock that counts microseconds since the board
//   was powered on: on every pass of the loop we ask "is it time for the next
//   pulse yet?". If not, we move on to other tasks. This is called
//   "non-blocking" programming and it's the basis for doing several things "at once".

float currentRpm = 0;  // speed it is turning at NOW (changes gradually because of the ramp)
float targetRpm = 0;   // speed requested by the knob or the Serial Monitor

unsigned long halfPeriodUs = 0;  // time HIGH (and then LOW) for each pulse. 0 = stopped
unsigned long lastStepToggleUs = 0;
bool stepHigh = false;

// Sets the motor speed and works out how often to send a pulse.
void setSpeed(float rpm) {
  currentRpm = rpm;

  if (rpm == 0) {
    halfPeriodUs = 0;  // no pulses = motor still (but holding, because EN stays LOW)
    return;
  }

  // The sign decides the direction; the absolute value decides how fast.
  digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);

  // Example at 30 RPM:  30 rev/min * 400 pulses/rev / 60 s = 200 pulses per second.
  // Each pulse lasts 1/200 s = 5000 µs: 2500 µs HIGH and 2500 µs LOW.
  float pulsesPerSecond = fabs(rpm) * STEPS_PER_REV / 60.0;
  halfPeriodUs = (unsigned long)(500000.0 / pulsesPerSecond);
}

// Called many times per second from loop(): when it's time, toggles STEP.
// Each LOW -> HIGH edge advances the motor one microstep.
void generateSteps() {
  if (halfPeriodUs == 0) {
    if (stepHigh) {  // leave STEP LOW when stopping
      digitalWrite(PIN_STEP, LOW);
      stepHigh = false;
    }
    return;
  }

  unsigned long now = micros();
  if (now - lastStepToggleUs >= halfPeriodUs) {
    lastStepToggleUs = now;
    stepHigh = !stepHigh;
    digitalWrite(PIN_STEP, stepHigh ? HIGH : LOW);
  }
}

// Moves currentRpm a little closer to targetRpm each time it's called (every 10 ms).
// If the direction has to reverse, the speed naturally goes through 0:
// the motor slows down, stops, and only then speeds up the other way.
const unsigned long RAMP_INTERVAL_MS = 10;

void updateRamp() {
  if (currentRpm == targetRpm) return;

  float increment = ACCELERATION_RPM_PER_SECOND * RAMP_INTERVAL_MS / 1000.0;  // 0.2 RPM every 10 ms

  if (fabs(targetRpm - currentRpm) <= increment) {
    setSpeed(targetRpm);  // we're there
    Serial.printf("Speed reached: %.1f RPM\n", currentRpm);
  } else if (targetRpm > currentRpm) {
    setSpeed(currentRpm + increment);
  } else {
    setSpeed(currentRpm - increment);
  }
}

// Requests a new speed (the ramp takes care of getting there).
void requestSpeed(float rpm) {
  if (fabs(rpm) < DEAD_ZONE_RPM) rpm = 0;
  targetRpm = rpm;
  Serial.printf("New speed requested: %.1f RPM\n", rpm);
}

// =====================================================================
// 4. POTENTIOMETER: read the knob
// =====================================================================
//
// CONCEPT — Potentiometer and voltage divider:
//   It's a resistor with a middle leg (the "wiper") that slides.
//   With 3.3 V on one end and GND on the other, the wiper gives a voltage
//   between 0 V and 3.3 V depending on where the knob is.
//
// CONCEPT — ADC (analog-to-digital converter):
//   analogRead() measures that voltage and turns it into a number.
//   With 12-bit resolution: 0 V -> 0  and  3.3 V -> 4095  (2^12 - 1).
//
// CONCEPT — "Floating" pin:
//   If A0 isn't connected to anything, the reading jumps around randomly (it
//   picks up noise like an antenna). That's why the motor would move by itself
//   if that wire were missing.

const int ADC_RESOLUTION_BITS = 12;
const int MAX_READING = 4095;

// The ADC always has a bit of noise: the reading wanders a few units even
// if nobody touches the knob. We only act on changes bigger than this
// (hysteresis). 40 out of 4095 is ~1 %.
const int READING_CHANGE_THRESHOLD = 40;
int lastUsedReading = -1000;  // impossible value: forces the first reading to be used

const unsigned long POTENTIOMETER_INTERVAL_MS = 10;

int readPotentiometer() {
  // Averaging 4 readings reduces the noise.
  long sum = 0;
  for (int i = 0; i < 4; i++) sum += analogRead(PIN_POTENTIOMETER);
  return sum / 4;
}

void checkPotentiometer() {
  int reading = readPotentiometer();
  if (abs(reading - lastUsedReading) <= READING_CHANGE_THRESHOLD) return;  // almost the same: ignore
  lastUsedReading = reading;

  // Simple proportion: 0 -> MIN_RPM, 4095 -> MAX_RPM (and the middle -> 0 RPM).
  float fraction = reading / (float)MAX_READING;  // 0.0 to 1.0
  float rpm = MIN_RPM + fraction * (MAX_RPM - MIN_RPM);
  requestSpeed(rpm);
}

// =====================================================================
// 5. 7-segment DISPLAY x 4 digits
// =====================================================================
//
// CONCEPT — 7-segment display:
//   Each digit has 7 bar-shaped LEDs (a..g) plus the dot (dp):
//
//          aaa
//         f   b
//         f   b
//          ggg
//         e   c
//         e   c
//          ddd   dp
//
// CONCEPT — Common cathode:
//   In each digit, all the LEDs share the negative leg (the "common").
//   A segment lights up if its pin is HIGH AND that digit's common is LOW
//   (so current can flow from the segment to the common).
//
// CONCEPT — Multiplexing:
//   The 4 digits share the same 8 segment wires. So ONE digit is lit at a
//   time, very fast (every 2 ms). The eye can't see the switching
//   (persistence of vision) and all 4 seem to be lit together.
//   This uses 12 pins instead of 32.

// If your display is common ANODE, change this to true (the levels are inverted).
const bool DISPLAY_COMMON_ANODE = false;

// Which segments light up for each number (1 = on).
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
const bool DASH_SHAPE[7]  = {0, 0, 0, 0, 0, 0, 1};       // "-" (segment g only)
const bool BLANK_SHAPE[7] = {0, 0, 0, 0, 0, 0, 0};

// Special codes for what each digit shows (besides 0..9).
const int BLANK = -1;
const int DASH = -2;

int digitContent[4] = {BLANK, BLANK, BLANK, BLANK};
bool digitPoint[4] = {false, false, false, false};

const unsigned long TIME_PER_DIGIT_US = 2000;  // 2 ms per digit -> all 4 refresh 125 times/s
unsigned long lastDigitChangeUs = 0;
int litDigit = 0;

// Turns a segment on or off (handles common cathode or common anode).
void writeSegment(int pin, bool on) {
  bool level = DISPLAY_COMMON_ANODE ? !on : on;
  digitalWrite(pin, level ? HIGH : LOW);
}

void writeCommon(int digit, bool active) {
  // Common cathode: the common is ACTIVE when LOW.
  bool level = DISPLAY_COMMON_ANODE ? active : !active;
  digitalWrite(DIGIT_PINS[digit], level ? HIGH : LOW);
}

// Decides what to show based on the current speed.
//   Stopped -> "----"
//   -12.5   -> "-12.5"   (the first digit is used for the minus sign)
//     5.0   -> "  5.0"   (no leading zeros)
void prepareNumber(float rpm) {
  if (rpm == 0) {
    for (int i = 0; i < 4; i++) {
      digitContent[i] = DASH;
      digitPoint[i] = false;
    }
    return;
  }

  // We work with an integer number of tenths: 12.5 RPM -> 125
  long tenths = lround(fabs(rpm) * 10);
  if (tenths > 999) tenths = 999;  // 2 integer digits and 1 decimal fit: max 99.9

  int tens     = tenths / 100;        // 125 -> 1
  int units    = (tenths / 10) % 10;  // 125 -> 2
  int decimal  = tenths % 10;         // 125 -> 5

  digitContent[0] = (rpm < 0) ? DASH : BLANK;   // sign
  digitContent[1] = (tens == 0) ? BLANK : tens;
  digitContent[2] = units;
  digitContent[3] = decimal;

  for (int i = 0; i < 4; i++) digitPoint[i] = (i == 2);  // decimal point after the units: XX.X
}

// Multiplexing: every 2 ms turn off the current digit and turn on the next one.
void refreshDisplay() {
  unsigned long now = micros();
  if (now - lastDigitChangeUs < TIME_PER_DIGIT_US) return;
  lastDigitChangeUs = now;

  // 1) Turn off the previous digit BEFORE changing the segments.
  //    Otherwise a "ghost" of the previous number would show on the wrong digit.
  writeCommon(litDigit, false);

  // 2) Move to the next digit (0, 1, 2, 3, 0, 1, ...).
  litDigit = (litDigit + 1) % 4;

  // 3) Set the segments to the shape for that digit.
  const bool* shape = BLANK_SHAPE;
  int content = digitContent[litDigit];
  if (content == DASH) shape = DASH_SHAPE;
  else if (content >= 0 && content <= 9) shape = DIGIT_SHAPE[content];

  for (int s = 0; s < 7; s++) writeSegment(SEGMENT_PINS[s], shape[s]);
  writeSegment(SEGMENT_PINS[7], digitPoint[litDigit]);  // dp

  // 4) Turn on that digit's common.
  writeCommon(litDigit, true);
}

// =====================================================================
// 6. SERIAL MONITOR: receive commands from the computer
// =====================================================================
//
// CONCEPT — Serial communication:
//   The Nano and the computer send each other text over the USB cable, one
//   character at a time. 115200 is the speed (baud): the Serial Monitor must
//   use the same. Here, if you type "30" + Enter, the motor goes to 30 RPM.
//   "0" stops it. The knob takes over again as soon as you move it.

void checkSerialMonitor() {
  static String receivedText;  // "static": keeps what was received between calls

  while (Serial.available()) {
    char c = (char)Serial.read();

    if (c != '\n' && c != '\r') {
      receivedText += c;  // the line isn't finished yet: keep collecting
      continue;
    }
    if (receivedText.length() == 0) continue;

    float rpm = receivedText.toFloat();  // "30" -> 30.0  (non-numeric text gives 0)
    receivedText = "";

    if (rpm >= MIN_RPM && rpm <= MAX_RPM) {
      requestSpeed(rpm);
      lastUsedReading = readPotentiometer();  // so the knob doesn't override it until you move it
    } else {
      Serial.printf("Value out of range. Use a number between %.0f and %.0f.\n", MIN_RPM, MAX_RPM);
    }
  }
}

// =====================================================================
// 7. SETUP and LOOP
// =====================================================================
//
// CONCEPT — setup() and loop():
//   setup() runs ONCE at power-on (or when you press RESET): it configures pins.
//   loop() repeats forever, thousands of times per second. Each task
//   quickly checks whether it has something to do and hands back control.

unsigned long lastPotentiometerMs = 0;
unsigned long lastRampMs = 0;

void setup() {
  Serial.begin(115200);

  // CONCEPT — pinMode(OUTPUT): the pin now "drives" a voltage (HIGH or LOW).
  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);
  digitalWrite(PIN_STEP, LOW);
  digitalWrite(PIN_EN, LOW);  // LOW = driver enabled: the coils get current

  for (int i = 0; i < 8; i++) {
    pinMode(SEGMENT_PINS[i], OUTPUT);
    writeSegment(SEGMENT_PINS[i], false);
  }
  for (int i = 0; i < 4; i++) {
    pinMode(DIGIT_PINS[i], OUTPUT);
    writeCommon(i, false);
  }

  analogReadResolution(ADC_RESOLUTION_BITS);

  // The Nano ESP32 uses native USB: wait up to 2 s for you to open the Serial
  // Monitor so the first messages aren't lost.
  unsigned long start = millis();
  while (!Serial && millis() - start < 2000) delay(10);

  Serial.println("BioTilt Rotator ready.");
  Serial.printf("Turn the knob (%.0f to %.0f RPM) or type a number and Enter. 0 = stop.\n",
                MIN_RPM, MAX_RPM);
}

void loop() {
  checkSerialMonitor();

  unsigned long nowMs = millis();

  // Read the knob every 10 ms (more often isn't needed: a hand is much slower).
  if (nowMs - lastPotentiometerMs >= POTENTIOMETER_INTERVAL_MS) {
    lastPotentiometerMs = nowMs;
    checkPotentiometer();
  }

  // Advance the ramp every 10 ms.
  if (nowMs - lastRampMs >= RAMP_INTERVAL_MS) {
    lastRampMs = nowMs;
    updateRamp();
  }

  generateSteps();            // time for a STEP pulse?
  prepareNumber(currentRpm);  // what to show
  refreshDisplay();           // time to switch digits?
}
