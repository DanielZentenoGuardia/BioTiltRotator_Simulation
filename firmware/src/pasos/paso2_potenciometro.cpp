/*
 * =====================================================================
 *  PASO 2 — Controlar la velocidad con el potenciómetro
 * =====================================================================
 *
 *  Objetivo: leer la perilla y usarla para elegir velocidad y sentido.
 *    Perilla a la izquierda -> -60 RPM (antihorario)
 *    Perilla al centro      ->   0 RPM (detenido)
 *    Perilla a la derecha   -> +60 RPM (horario)
 *  Abre el Monitor Serie (115200) para ver la lectura y las RPM.
 *
 *  Necesitas cableado: lo del paso 1 + el potenciómetro.
 *
 *  Cómo cargarlo:  pio run -e paso2 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_STEP = D2;
const int PIN_DIR  = D3;
const int PIN_EN   = D4;
const int PIN_POTENCIOMETRO = A0;

const int MICROPASOS = 2;  // medio paso (MS1 a 3.3 V)
const int PULSOS_POR_VUELTA = 200 * MICROPASOS;

// CONCEPTO — ADC de 12 bits:
//   analogRead() convierte el voltaje de A0 (0 a 3.3 V) en un número de 0 a 4095.
const int LECTURA_MAXIMA = 4095;

unsigned long medioPulsoUs = 0;  // 0 = motor detenido
unsigned long ultimoCambioUs = 0;
bool stepEnAlto = false;
unsigned long ultimoMensajeMs = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);
  digitalWrite(PIN_EN, LOW);
  analogReadResolution(12);
  Serial.println("Paso 2: gira la perilla");
}

void loop() {
  // 1) Leer la perilla y convertirla en RPM (regla de tres).
  int lectura = analogRead(PIN_POTENCIOMETRO);
  float rpm = -60.0 + (lectura / (float)LECTURA_MAXIMA) * 120.0;
  if (fabs(rpm) < 1.0) rpm = 0;  // zona muerta en el centro

  // 2) Calcular cada cuánto mandar un pulso.
  if (rpm == 0) {
    medioPulsoUs = 0;
  } else {
    digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);
    float pulsosPorSegundo = fabs(rpm) * PULSOS_POR_VUELTA / 60.0;
    medioPulsoUs = (unsigned long)(500000.0 / pulsosPorSegundo);
  }

  // 3) Generar el pulso SIN delay(): solo cambiamos STEP si ya pasó el tiempo.
  //    CONCEPTO — micros(): microsegundos desde que se encendió la placa.
  //    Comparando "ahora - antes" sabemos cuánto tiempo pasó, sin detenernos.
  if (medioPulsoUs > 0 && micros() - ultimoCambioUs >= medioPulsoUs) {
    ultimoCambioUs = micros();
    stepEnAlto = !stepEnAlto;
    digitalWrite(PIN_STEP, stepEnAlto ? HIGH : LOW);
  }

  // 4) Informar 2 veces por segundo (imprimir en cada vuelta saturaría el Monitor Serie).
  if (millis() - ultimoMensajeMs >= 500) {
    ultimoMensajeMs = millis();
    Serial.printf("lectura A0 = %4d  ->  %6.1f RPM\n", lectura, rpm);
  }
}
