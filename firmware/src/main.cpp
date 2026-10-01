/*
 * =====================================================================
 *  BioTilt Rotator — programa principal
 * =====================================================================
 *
 *  Qué hace:
 *    - Gira un motor paso a paso (NEMA 17) entre -60 y +60 RPM.
 *    - La velocidad se elige con un potenciómetro (perilla).
 *      Centro = detenido, derecha = sentido horario, izquierda = antihorario.
 *    - Acelera y frena suave (rampa), para no agitar de golpe las muestras.
 *    - Muestra la velocidad en un display de 4 dígitos (ej. " 30.0" o "-12.5").
 *    - También acepta comandos por el Monitor Serie: escribe 30 y Enter.
 *
 *  Hardware: Arduino Nano ESP32 + driver A4988 + NEMA 17 + potenciómetro
 *            + display de 7 segmentos x4 (cátodo común) + fuente de 12 V.
 *            Las conexiones están en la sección 1 y en docs/03-armado-paso-a-paso.md
 *
 *  Si recién empiezas, mira antes los programas de src/pasos/: cada uno
 *  agrega una sola pieza (motor -> potenciómetro -> display) y este archivo
 *  las junta todas.
 *
 *  Los comentarios que empiezan con "CONCEPTO" explican una idea de
 *  electrónica o programación que se usa justo en ese lugar.
 * =====================================================================
 */

#include <Arduino.h>

// =====================================================================
// 1. CONEXIONES: qué pin del Nano va a qué componente
// =====================================================================
//
// CONCEPTO — Pin digital (GPIO):
//   Un pin del microcontrolador que el programa puede poner en HIGH
//   (3.3 V) o en LOW (0 V), o bien leer si afuera hay HIGH o LOW.
//   OJO: el Nano ESP32 trabaja a 3.3 V. Nunca le metas 5 V ni 12 V a un pin.

// --- Driver del motor (A4988) ---
const int PIN_STEP = D2;  // cada pulso aquí = el motor avanza un (micro)paso
const int PIN_DIR  = D3;  // HIGH = horario, LOW = antihorario
const int PIN_EN   = D4;  // ENABLE: LOW = driver encendido, HIGH = apagado

// --- Potenciómetro (perilla de velocidad) ---
const int PIN_POTENCIOMETRO = A0;  // pata del medio del potenciómetro

// --- Display de 7 segmentos, 4 dígitos ---
//   Segmentos (a..g y el punto dp): D5..D12
//   "Comunes" de cada dígito:        D13, A1, A2, A3
const int PINES_SEGMENTOS[8] = {D5, D6, D7, D8, D9, D10, D11, D12};  // a, b, c, d, e, f, g, dp
const int PINES_DIGITOS[4]   = {D13, A1, A2, A3};                    // dígito 1 (izquierda) .. dígito 4

// =====================================================================
// 2. AJUSTES: valores que puedes cambiar sin tocar el resto del código
// =====================================================================

// CONCEPTO — Motor paso a paso:
//   No gira libre como un motor común: avanza a saltitos llamados "pasos".
//   Un NEMA 17 típico da 200 pasos por vuelta (1.8° cada uno).
const int PASOS_MOTOR_POR_VUELTA = 200;

// CONCEPTO — Micropasos (microstepping):
//   El A4988 puede dividir cada paso en partes más pequeñas para que el giro
//   sea más suave. Lo decide el hardware con los pines MS1, MS2 y MS3:
//       MS1  MS2  MS3   ->  división
//       LOW  LOW  LOW   ->  1    (paso completo)
//       HIGH LOW  LOW   ->  2    (medio paso)   <- este proyecto: MS1 a 3.3 V
//       HIGH HIGH LOW   ->  8
//       HIGH HIGH HIGH  ->  16
//   Este número TIENE que coincidir con cómo cableaste MS1/MS2/MS3.
//   Si no coincide, el motor gira más rápido o más lento de lo que muestra
//   el display (ej. con 1/16 cableado iría 8 veces más lento).
const int MICROPASOS = 2;
const int PASOS_POR_VUELTA = PASOS_MOTOR_POR_VUELTA * MICROPASOS;  // 400 pulsos = 1 vuelta

// Rango de velocidad de la perilla (RPM = revoluciones por minuto).
// Negativo = sentido contrario. Un rotador de tubos suele usar 5–30 RPM.
const float RPM_MINIMO = -60.0;
const float RPM_MAXIMO = 60.0;

// "Zona muerta": cerca del centro de la perilla el motor se detiene.
// Sin esto sería casi imposible dejarla justo en 0.0 (siempre hay algo de ruido).
const float ZONA_MUERTA_RPM = 1.0;

// CONCEPTO — Rampa de aceleración:
//   Un motor paso a paso no puede saltar de 0 a 60 RPM de golpe: pierde pasos
//   (zumba y vibra en vez de girar). Además los tubos se agitarían bruscamente.
//   Por eso la velocidad cambia de a poco: 20 RPM por segundo -> 0 a 60 en 3 s.
const float ACELERACION_RPM_POR_SEGUNDO = 20.0;

// =====================================================================
// 3. MOTOR: generar los pulsos de STEP sin detener el programa
// =====================================================================
//
// CONCEPTO — Por qué NO usamos delay() aquí:
//   delay() congela el programa entero. Mientras espera, no podría leer la
//   perilla ni refrescar el display (se vería parpadear o apagado).
//   En cambio usamos micros(), un reloj que cuenta microsegundos desde que se
//   encendió la placa: en cada vuelta del loop preguntamos "¿ya pasó el tiempo
//   para el próximo pulso?". Si no, seguimos con otras tareas. Esto se llama
//   programación "no bloqueante" y es la base para hacer varias cosas "a la vez".

float rpmActual = 0;    // velocidad a la que gira AHORA (cambia de a poco por la rampa)
float rpmObjetivo = 0;  // velocidad pedida por la perilla o el Monitor Serie

unsigned long medioPeriodoUs = 0;  // tiempo en HIGH (y luego en LOW) de cada pulso. 0 = detenido
unsigned long ultimoCambioStepUs = 0;
bool stepEnAlto = false;

// Fija la velocidad del motor y calcula cada cuánto mandar un pulso.
void fijarVelocidad(float rpm) {
  rpmActual = rpm;

  if (rpm == 0) {
    medioPeriodoUs = 0;  // sin pulsos = motor quieto (pero frenado, porque EN sigue en LOW)
    return;
  }

  // El signo decide el sentido; el valor absoluto decide la rapidez.
  digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);

  // Ejemplo con 30 RPM:  30 vueltas/min * 400 pulsos/vuelta / 60 s = 200 pulsos por segundo.
  // Cada pulso dura 1/200 s = 5000 µs: 2500 µs en HIGH y 2500 µs en LOW.
  float pulsosPorSegundo = fabs(rpm) * PASOS_POR_VUELTA / 60.0;
  medioPeriodoUs = (unsigned long)(500000.0 / pulsosPorSegundo);
}

// Se llama muchas veces por segundo desde loop(): si toca, cambia STEP de nivel.
// Cada subida LOW -> HIGH hace avanzar el motor un micropaso.
void generarPasos() {
  if (medioPeriodoUs == 0) {
    if (stepEnAlto) {  // deja STEP en LOW al detenerse
      digitalWrite(PIN_STEP, LOW);
      stepEnAlto = false;
    }
    return;
  }

  unsigned long ahora = micros();
  if (ahora - ultimoCambioStepUs >= medioPeriodoUs) {
    ultimoCambioStepUs = ahora;
    stepEnAlto = !stepEnAlto;
    digitalWrite(PIN_STEP, stepEnAlto ? HIGH : LOW);
  }
}

// Acerca rpmActual a rpmObjetivo un poquito cada vez que se llama (cada 10 ms).
// Si hay que invertir el sentido, la velocidad pasa naturalmente por 0:
// el motor frena, se detiene y recién entonces acelera hacia el otro lado.
const unsigned long INTERVALO_RAMPA_MS = 10;

void actualizarRampa() {
  if (rpmActual == rpmObjetivo) return;

  float escalon = ACELERACION_RPM_POR_SEGUNDO * INTERVALO_RAMPA_MS / 1000.0;  // 0.2 RPM cada 10 ms

  if (fabs(rpmObjetivo - rpmActual) <= escalon) {
    fijarVelocidad(rpmObjetivo);  // llegamos
    Serial.printf("Velocidad alcanzada: %.1f RPM\n", rpmActual);
  } else if (rpmObjetivo > rpmActual) {
    fijarVelocidad(rpmActual + escalon);
  } else {
    fijarVelocidad(rpmActual - escalon);
  }
}

// Pide una nueva velocidad (la rampa se encarga de llegar a ella).
void pedirVelocidad(float rpm) {
  if (fabs(rpm) < ZONA_MUERTA_RPM) rpm = 0;
  rpmObjetivo = rpm;
  Serial.printf("Nueva velocidad pedida: %.1f RPM\n", rpm);
}

// =====================================================================
// 4. POTENCIÓMETRO: leer la perilla
// =====================================================================
//
// CONCEPTO — Potenciómetro y divisor de tensión:
//   Es una resistencia con una pata del medio (el "cursor") que se desliza.
//   Con 3.3 V en un extremo y GND en el otro, el cursor entrega un voltaje
//   entre 0 V y 3.3 V según dónde esté la perilla.
//
// CONCEPTO — ADC (conversor analógico-digital):
//   analogRead() mide ese voltaje y lo convierte en un número.
//   Con 12 bits de resolución: 0 V -> 0  y  3.3 V -> 4095  (2^12 - 1).
//
// CONCEPTO — Pin "flotante":
//   Si A0 no está conectado a nada, la lectura salta al azar (capta ruido
//   como una antena). Por eso el motor se movería solo si falta ese cable.

const int RESOLUCION_ADC_BITS = 12;
const int LECTURA_MAXIMA = 4095;

// El ADC siempre tiene un poco de ruido: la lectura baila unas cuantas
// unidades aunque nadie toque la perilla. Solo hacemos caso a cambios
// mayores que esto (histéresis). 40 de 4095 es ~1 %.
const int UMBRAL_CAMBIO_LECTURA = 40;
int ultimaLecturaUsada = -1000;  // valor imposible: obliga a usar la primera lectura

const unsigned long INTERVALO_POTENCIOMETRO_MS = 10;

int leerPotenciometro() {
  // Promediar 4 lecturas reduce el ruido.
  long suma = 0;
  for (int i = 0; i < 4; i++) suma += analogRead(PIN_POTENCIOMETRO);
  return suma / 4;
}

void revisarPotenciometro() {
  int lectura = leerPotenciometro();
  if (abs(lectura - ultimaLecturaUsada) <= UMBRAL_CAMBIO_LECTURA) return;  // casi igual: ignorar
  ultimaLecturaUsada = lectura;

  // Regla de tres: 0 -> RPM_MINIMO, 4095 -> RPM_MAXIMO (y la mitad -> 0 RPM).
  float fraccion = lectura / (float)LECTURA_MAXIMA;  // 0.0 a 1.0
  float rpm = RPM_MINIMO + fraccion * (RPM_MAXIMO - RPM_MINIMO);
  pedirVelocidad(rpm);
}

// =====================================================================
// 5. DISPLAY de 7 segmentos x 4 dígitos
// =====================================================================
//
// CONCEPTO — Display de 7 segmentos:
//   Cada dígito tiene 7 LEDs con forma de rayita (a..g) más el punto (dp):
//
//          aaa
//         f   b
//         f   b
//          ggg
//         e   c
//         e   c
//          ddd   dp
//
// CONCEPTO — Cátodo común:
//   En cada dígito, todos los LEDs comparten la pata negativa ("común").
//   Un segmento se enciende si su pin está en HIGH Y el común de ese dígito
//   está en LOW (así la corriente puede pasar del segmento al común).
//
// CONCEPTO — Multiplexado:
//   Los 4 dígitos comparten los mismos 8 cables de segmentos. Entonces se
//   enciende UN dígito a la vez, muy rápido (cada 2 ms). El ojo no alcanza a
//   ver el cambio (persistencia de la visión) y parece que los 4 están
//   encendidos juntos. Así se usan 12 pines en vez de 32.

// Si tu display es de ÁNODO común, cambia esto a true (se invierten los niveles).
const bool DISPLAY_ANODO_COMUN = false;

// Qué segmentos se encienden para cada número (1 = encendido).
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
const bool FORMA_GUION[7]   = {0, 0, 0, 0, 0, 0, 1};       // "-" (solo el segmento g)
const bool FORMA_APAGADO[7] = {0, 0, 0, 0, 0, 0, 0};

// Códigos especiales para lo que muestra cada dígito (además de 0..9).
const int APAGADO = -1;
const int GUION = -2;

int contenidoDigito[4] = {APAGADO, APAGADO, APAGADO, APAGADO};
bool puntoDigito[4] = {false, false, false, false};

const unsigned long TIEMPO_POR_DIGITO_US = 2000;  // 2 ms cada dígito -> los 4 se refrescan 125 veces/s
unsigned long ultimoCambioDigitoUs = 0;
int digitoEncendido = 0;

// Enciende o apaga un segmento (considera si el display es cátodo o ánodo común).
void escribirSegmento(int pin, bool encendido) {
  bool nivel = DISPLAY_ANODO_COMUN ? !encendido : encendido;
  digitalWrite(pin, nivel ? HIGH : LOW);
}

void escribirComun(int digito, bool activo) {
  // Cátodo común: el común se ACTIVA en LOW.
  bool nivel = DISPLAY_ANODO_COMUN ? activo : !activo;
  digitalWrite(PINES_DIGITOS[digito], nivel ? HIGH : LOW);
}

// Decide qué mostrar según la velocidad actual.
//   Detenido -> "----"
//   -12.5    -> "-12.5"   (el primer dígito se usa para el signo menos)
//     5.0    -> "  5.0"   (sin ceros a la izquierda)
void prepararNumero(float rpm) {
  if (rpm == 0) {
    for (int i = 0; i < 4; i++) {
      contenidoDigito[i] = GUION;
      puntoDigito[i] = false;
    }
    return;
  }

  // Trabajamos con un entero de décimas: 12.5 RPM -> 125
  long decimas = lround(fabs(rpm) * 10);
  if (decimas > 999) decimas = 999;  // caben 2 enteros y 1 decimal: máximo 99.9

  int decenas  = decimas / 100;        // 125 -> 1
  int unidades = (decimas / 10) % 10;  // 125 -> 2
  int decimal  = decimas % 10;         // 125 -> 5

  contenidoDigito[0] = (rpm < 0) ? GUION : APAGADO;   // signo
  contenidoDigito[1] = (decenas == 0) ? APAGADO : decenas;
  contenidoDigito[2] = unidades;
  contenidoDigito[3] = decimal;

  for (int i = 0; i < 4; i++) puntoDigito[i] = (i == 2);  // punto decimal después de las unidades: XX.X
}

// Multiplexado: cada 2 ms apaga el dígito actual y enciende el siguiente.
void refrescarDisplay() {
  unsigned long ahora = micros();
  if (ahora - ultimoCambioDigitoUs < TIEMPO_POR_DIGITO_US) return;
  ultimoCambioDigitoUs = ahora;

  // 1) Apagar el dígito anterior ANTES de cambiar los segmentos.
  //    Si no, se vería un "fantasma" del número anterior en el dígito equivocado.
  escribirComun(digitoEncendido, false);

  // 2) Pasar al siguiente dígito (0, 1, 2, 3, 0, 1, ...).
  digitoEncendido = (digitoEncendido + 1) % 4;

  // 3) Poner los segmentos con la forma que corresponde a ese dígito.
  const bool* forma = FORMA_APAGADO;
  int contenido = contenidoDigito[digitoEncendido];
  if (contenido == GUION) forma = FORMA_GUION;
  else if (contenido >= 0 && contenido <= 9) forma = FORMA_NUMERO[contenido];

  for (int s = 0; s < 7; s++) escribirSegmento(PINES_SEGMENTOS[s], forma[s]);
  escribirSegmento(PINES_SEGMENTOS[7], puntoDigito[digitoEncendido]);  // dp

  // 4) Encender el común de ese dígito.
  escribirComun(digitoEncendido, true);
}

// =====================================================================
// 6. MONITOR SERIE: recibir comandos desde el computador
// =====================================================================
//
// CONCEPTO — Comunicación serie:
//   El Nano y el computador se mandan texto por el cable USB, letra por letra.
//   115200 es la velocidad (baudios): el Monitor Serie debe usar la misma.
//   Aquí, si escribes "30" + Enter, el motor va a 30 RPM. "0" lo detiene.
//   La perilla vuelve a mandar en cuanto la muevas.

void revisarMonitorSerie() {
  static String textoRecibido;  // "static": conserva lo recibido entre llamadas

  while (Serial.available()) {
    char letra = (char)Serial.read();

    if (letra != '\n' && letra != '\r') {
      textoRecibido += letra;  // todavía no termina la línea: seguir juntando
      continue;
    }
    if (textoRecibido.length() == 0) continue;

    float rpm = textoRecibido.toFloat();  // "30" -> 30.0  (un texto no numérico da 0)
    textoRecibido = "";

    if (rpm >= RPM_MINIMO && rpm <= RPM_MAXIMO) {
      pedirVelocidad(rpm);
      ultimaLecturaUsada = leerPotenciometro();  // así la perilla no lo pisa hasta que la muevas
    } else {
      Serial.printf("Valor fuera de rango. Usa un número entre %.0f y %.0f.\n", RPM_MINIMO, RPM_MAXIMO);
    }
  }
}

// =====================================================================
// 7. SETUP y LOOP
// =====================================================================
//
// CONCEPTO — setup() y loop():
//   setup() se ejecuta UNA vez al encender (o al apretar RESET): configura pines.
//   loop() se repite para siempre, miles de veces por segundo. Cada tarea
//   revisa rápido si le toca hacer algo y devuelve el control.

unsigned long ultimoPotenciometroMs = 0;
unsigned long ultimaRampaMs = 0;

void setup() {
  Serial.begin(115200);

  // CONCEPTO — pinMode(OUTPUT): el pin pasa a "mandar" un voltaje (HIGH o LOW).
  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);
  digitalWrite(PIN_STEP, LOW);
  digitalWrite(PIN_EN, LOW);  // LOW = driver habilitado: las bobinas reciben corriente

  for (int i = 0; i < 8; i++) {
    pinMode(PINES_SEGMENTOS[i], OUTPUT);
    escribirSegmento(PINES_SEGMENTOS[i], false);
  }
  for (int i = 0; i < 4; i++) {
    pinMode(PINES_DIGITOS[i], OUTPUT);
    escribirComun(i, false);
  }

  analogReadResolution(RESOLUCION_ADC_BITS);

  // El Nano ESP32 usa USB nativo: espera hasta 2 s a que abras el Monitor Serie
  // para que no se pierdan los primeros mensajes.
  unsigned long inicio = millis();
  while (!Serial && millis() - inicio < 2000) delay(10);

  Serial.println("BioTilt Rotator listo.");
  Serial.printf("Gira la perilla (%.0f a %.0f RPM) o escribe un número y Enter. 0 = detener.\n",
                RPM_MINIMO, RPM_MAXIMO);
}

void loop() {
  revisarMonitorSerie();

  unsigned long ahoraMs = millis();

  // Leer la perilla cada 10 ms (más seguido no hace falta: una mano es mucho más lenta).
  if (ahoraMs - ultimoPotenciometroMs >= INTERVALO_POTENCIOMETRO_MS) {
    ultimoPotenciometroMs = ahoraMs;
    revisarPotenciometro();
  }

  // Avanzar la rampa cada 10 ms.
  if (ahoraMs - ultimaRampaMs >= INTERVALO_RAMPA_MS) {
    ultimaRampaMs = ahoraMs;
    actualizarRampa();
  }

  generarPasos();            // ¿toca pulso en STEP?
  prepararNumero(rpmActual); // qué mostrar
  refrescarDisplay();        // ¿toca cambiar de dígito?
}
