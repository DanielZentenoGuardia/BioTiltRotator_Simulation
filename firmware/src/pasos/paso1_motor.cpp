/*
 * =====================================================================
 *  PASO 1 — Hacer girar el motor
 * =====================================================================
 *
 *  Objetivo: comprobar que el Nano, el driver A4988 y el motor están bien
 *  conectados. El motor da 1 vuelta en un sentido, espera 1 segundo,
 *  da 1 vuelta en el otro sentido, y repite para siempre.
 *
 *  Necesitas cableado: alimentación, driver A4988 y motor.
 *  (Todavía no hace falta el potenciómetro ni el display.)
 *
 *  Cómo cargarlo:  pio run -e paso1 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_STEP = D2;  // pulsos: cada subida LOW -> HIGH = un micropaso
const int PIN_DIR  = D3;  // sentido de giro
const int PIN_EN   = D4;  // LOW = driver encendido

// CONCEPTO — Micropasos:
//   Con MS1 conectado a 3.3 V (y MS2, MS3 libres) el A4988 trabaja en medio
//   paso: el motor necesita 200 x 2 = 400 pulsos para dar una vuelta.
const int MICROPASOS = 2;
const int PULSOS_POR_VUELTA = 200 * MICROPASOS;

// Cuánto dura cada mitad del pulso. Más grande = más lento.
// 1250 µs en HIGH + 1250 µs en LOW = 2500 µs por pulso
//   -> 400 pulsos/s -> 1 vuelta por segundo = 60 RPM.
const unsigned int MEDIO_PULSO_US = 1250;

void darUnaVuelta(bool horario) {
  // CONCEPTO — digitalWrite(): pone un pin en HIGH (3.3 V) o LOW (0 V).
  digitalWrite(PIN_DIR, horario ? HIGH : LOW);
  delayMicroseconds(5);  // el A4988 necesita que DIR esté estable antes del primer pulso

  for (int i = 0; i < PULSOS_POR_VUELTA; i++) {
    digitalWrite(PIN_STEP, HIGH);
    delayMicroseconds(MEDIO_PULSO_US);
    digitalWrite(PIN_STEP, LOW);
    delayMicroseconds(MEDIO_PULSO_US);
  }
  // Aquí delay() está bien porque el programa no hace nada más.
  // En main.cpp no se puede usar así: congelaría la perilla y el display.
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);

  digitalWrite(PIN_STEP, LOW);
  digitalWrite(PIN_EN, LOW);  // habilita el driver

  Serial.println("Paso 1: prueba del motor");
}

void loop() {
  Serial.println("1 vuelta en sentido horario");
  darUnaVuelta(true);
  delay(1000);

  Serial.println("1 vuelta en sentido antihorario");
  darUnaVuelta(false);
  delay(1000);
}
