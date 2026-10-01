/*
 * =====================================================================
 *  PASO 3 — Encender el display de 7 segmentos
 * =====================================================================
 *
 *  Objetivo: comprobar el cableado del display. Muestra en el display lo
 *  que marca la perilla convertido a RPM (ej. "-30.0"), sin mover el motor.
 *  Primero hace una prueba: enciende cada dígito con un "8." durante medio
 *  segundo, de izquierda a derecha. Si alguno no se enciende, revisa su
 *  cable de común (DIG1..DIG4).
 *
 *  Necesitas cableado: el Nano, el potenciómetro y el display.
 *
 *  Cómo cargarlo:  pio run -e paso3 -t upload
 * =====================================================================
 */

#include <Arduino.h>

const int PIN_POTENCIOMETRO = A0;
const int PINES_SEGMENTOS[8] = {D5, D6, D7, D8, D9, D10, D11, D12};  // a, b, c, d, e, f, g, dp
const int PINES_DIGITOS[4]   = {D13, A1, A2, A3};                    // dígito 1 .. dígito 4

// CONCEPTO — Cátodo común:
//   segmento encendido = su pin en HIGH  y  el común del dígito en LOW.

//                                   a  b  c  d  e  f  g
const bool FORMA_NUMERO[10][7] = {{1, 1, 1, 1, 1, 1, 0},   // 0
                                  {0, 1, 1, 0, 0, 0, 0},   // 1
                                  {1, 1, 0, 1, 1, 0, 1},   // 2
                                  {1, 1, 1, 1, 0, 0, 1},   // 3
                                  {0, 1, 1, 0, 0, 1, 1},   // 4
                                  {1, 0, 1, 1, 0, 1, 1},   // 5
                                  {1, 0, 1, 1, 1, 1, 1},   // 6
                                  {1, 1, 1, 0, 0, 0, 0},   // 7
                                  {1, 1, 1, 1, 1, 1, 1},   // 8
                                  {1, 1, 1, 1, 0, 1, 1}};  // 9
const int APAGADO = -1;
const int GUION = -2;

int contenido[4] = {APAGADO, APAGADO, APAGADO, APAGADO};
int digitoConPunto = 2;

// Muestra UN dígito: apaga todos, pone los segmentos y enciende solo ese común.
void mostrarDigito(int digito) {
  for (int i = 0; i < 4; i++) digitalWrite(PINES_DIGITOS[i], HIGH);  // HIGH = común apagado

  int valor = contenido[digito];
  for (int s = 0; s < 7; s++) {
    bool encendido = false;
    if (valor >= 0 && valor <= 9) encendido = FORMA_NUMERO[valor][s];
    if (valor == GUION) encendido = (s == 6);  // solo el segmento g
    digitalWrite(PINES_SEGMENTOS[s], encendido ? HIGH : LOW);
  }
  digitalWrite(PINES_SEGMENTOS[7], digito == digitoConPunto ? HIGH : LOW);

  digitalWrite(PINES_DIGITOS[digito], LOW);  // LOW = este dígito se enciende
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 8; i++) pinMode(PINES_SEGMENTOS[i], OUTPUT);
  for (int i = 0; i < 4; i++) pinMode(PINES_DIGITOS[i], OUTPUT);
  analogReadResolution(12);

  // Prueba: "8." en cada dígito, uno por uno.
  Serial.println("Paso 3: prueba de dígitos 1, 2, 3, 4");
  for (int d = 0; d < 4; d++) {
    for (int i = 0; i < 4; i++) contenido[i] = (i == d) ? 8 : APAGADO;
    digitoConPunto = d;
    mostrarDigito(d);
    delay(500);
  }
  digitoConPunto = 2;
}

void loop() {
  // Convertir la perilla en RPM, igual que en el paso 2.
  float rpm = -60.0 + (analogRead(PIN_POTENCIOMETRO) / 4095.0) * 120.0;
  if (fabs(rpm) < 1.0) rpm = 0;

  if (rpm == 0) {
    for (int i = 0; i < 4; i++) contenido[i] = GUION;  // "----"
  } else {
    long decimas = lround(fabs(rpm) * 10);  // 12.5 -> 125
    contenido[0] = rpm < 0 ? GUION : APAGADO;
    contenido[1] = decimas / 100 == 0 ? APAGADO : decimas / 100;
    contenido[2] = (decimas / 10) % 10;
    contenido[3] = decimas % 10;
  }

  // CONCEPTO — Multiplexado:
  //   Mostramos los 4 dígitos uno tras otro, 2 ms cada uno. Es tan rápido que
  //   el ojo los ve todos encendidos a la vez. (Aquí usamos delay() porque este
  //   programa no hace nada más; main.cpp lo hace sin delay para no frenar el motor.)
  for (int d = 0; d < 4; d++) {
    mostrarDigito(d);
    delay(2);
  }
}
