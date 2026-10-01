// Ejecuta setup()/loop() del firmware en el computador con un reloj virtual.
// Modela el cableado físico del BioTilt Rotator (mismo que main.cpp):
//   D2 STEP, D3 DIR, D4 EN -> A4988      A0 <- potenciómetro
//   D5..D12 segmentos a..g,dp            D13, A1, A2, A3 comunes de dígito (activos en LOW)
//
// Protocolo por stdin (una orden por línea):
//   P <0..4095>   posición del potenciómetro en cuentas de 12 bits
//   N <0|1>       ruido del ADC apagado/encendido
//   R <texto>     texto enviado por el monitor serie (se agrega '\n')
// Salida por stdout:
//   S <ms> <texto>   línea impresa por Serial
//   T {json}         telemetría cada 33 ms virtuales
#include "Arduino.h"

#include <algorithm>
#include <chrono>
#include <deque>
#include <iostream>
#include <mutex>
#include <random>
#include <thread>
#include <map>
#include <vector>

void setup();
void loop();

namespace {

const int PIN_STEP = D2, PIN_DIR = D3, PIN_EN = D4, PIN_POT = A0;
const int SEG_PINS[8] = {D5, D6, D7, D8, D9, D10, D11, D12};
const int DIG_PINS[4] = {D13, A1, A2, A3};

const uint64_t LOOP_COSTO_US = 3;        // costo aproximado de una vuelta de loop()
const uint64_t ANALOGREAD_COSTO_US = 10; // analogRead() del ESP32 no es instantáneo
const uint64_t TELEMETRIA_US = 33000;
const uint64_t LATCH_VIGENCIA_US = 50000; // un dígito que no se refresca en 50 ms se ve apagado

uint64_t vus = 0;
int nivel[64] = {0};
int adcBits = 12;

std::mutex mtx;  // protege potCuentas, ruido, rx
int potCuentas = 2048;
bool ruido = true;
std::deque<char> rx;

std::mutex outMtx;
std::string lineaSerial;

int64_t pasosNetos = 0;
uint64_t flancosSubida = 0;
uint64_t ultimaSubidaStep = 0, periodoStep = 0; // medido entre flancos de subida
int ultimoAdc = 0;

// ---- Salidas para la vista de protoboard ----
// La página decide qué se enciende según los cables que arme el usuario, así
// que necesita saber qué pines configuró el firmware como salida y qué
// combinaciones de niveles mantuvo (y cuánto tiempo) durante cada ventana.
// Bit n = pin n (D0..D13 = 0..13, A0..A7 = 20..27). STEP (D2) se excluye de
// las combinaciones porque conmuta miles de veces por segundo.
uint32_t modoSalida = 0;
uint32_t mascaraActual = 0;
uint64_t desdeMascara = 0;
std::map<uint32_t, uint64_t> tiempoPorMascara;

uint32_t mascaraNiveles() {
  uint32_t m = 0;
  for (int p = 0; p < 32; p++) if (nivel[p]) m |= 1u << p;
  return m;
}

void registrarMascara() {
  uint32_t m = mascaraNiveles() & ~(1u << 2);
  if (m == mascaraActual) return;
  tiempoPorMascara[mascaraActual] += vus - desdeMascara;
  mascaraActual = m;
  desdeMascara = vus;
}
uint8_t latch[4] = {0};
uint64_t latchT[4] = {0};
bool latchValido[4] = {false};

uint64_t proximaTelemetria = TELEMETRIA_US;
uint64_t flancosEnUltimaTelemetria = 0;
uint64_t ultimoChequeo = 0;
auto inicioReal = std::chrono::steady_clock::now();
std::mt19937 rng(1234);
std::normal_distribution<double> gauss(0.0, 6.0);

void emitir(const std::string& s) {
  std::lock_guard<std::mutex> g(outMtx);
  fwrite(s.data(), 1, s.size(), stdout);
  fputc('\n', stdout);
  fflush(stdout);
}

void enviarTelemetria() {
  uint64_t flancos = flancosSubida - flancosEnUltimaTelemetria;
  flancosEnUltimaTelemetria = flancosSubida;
  double hz = flancos / (TELEMETRIA_US / 1e6);
  // Sin pulsos recientes (o el primero tras una pausa larga) = motor detenido.
  uint64_t desde = vus - ultimaSubidaStep;
  bool activo = periodoStep < 1000000 && desde < std::max<uint64_t>(2 * periodoStep, 1000);
  uint64_t medio = activo ? periodoStep / 2 : 0;
  int dig[4];
  for (int i = 0; i < 4; i++)
    dig[i] = (latchValido[i] && vus - latchT[i] < LATCH_VIGENCIA_US) ? latch[i] : 0;
  double real = std::chrono::duration<double>(std::chrono::steady_clock::now() - inicioReal).count();

  // Cierra la ventana de combinaciones y envía las 12 más largas.
  tiempoPorMascara[mascaraActual] += vus - desdeMascara;
  desdeMascara = vus;
  std::vector<std::pair<uint64_t, uint32_t>> orden;
  for (auto& kv : tiempoPorMascara) if (kv.second > 0) orden.push_back({kv.second, kv.first});
  std::sort(orden.begin(), orden.end(), [](auto& a, auto& b) { return a.first > b.first; });
  if (orden.size() > 12) orden.resize(12);
  tiempoPorMascara.clear();
  std::string fr = "[";
  for (size_t i = 0; i < orden.size(); i++) {
    if (i) fr += ",";
    fr += "[" + std::to_string(orden[i].second) + "," + std::to_string(orden[i].first) + "]";
  }
  fr += "]";

  char buf[400];
  snprintf(buf, sizeof buf,
           "T {\"t\":%llu,\"net\":%lld,\"pul\":%llu,\"hz\":%.1f,\"half\":%llu,\"step\":%d,\"dir\":%d,\"en\":%d,"
           "\"adc\":%d,\"dig\":[%d,%d,%d,%d],\"speed\":%.3f,\"out\":%u,\"lv\":%u,",
           (unsigned long long)(vus / 1000), (long long)pasosNetos, (unsigned long long)flancosSubida, hz,
           (unsigned long long)medio, nivel[PIN_STEP], nivel[PIN_DIR], nivel[PIN_EN], ultimoAdc, dig[0], dig[1],
           dig[2], dig[3], real > 0 ? (vus / 1e6) / real : 1.0, modoSalida, mascaraNiveles());
  emitir(std::string(buf) + "\"fr\":" + fr + "}");
}

// Avanza el reloj virtual; mantiene la simulación a velocidad real.
void avanzar(uint64_t us) {
  vus += us;
  while (vus >= proximaTelemetria) {
    enviarTelemetria();
    proximaTelemetria += TELEMETRIA_US;
  }
  if (vus - ultimoChequeo >= 2000) {
    ultimoChequeo = vus;
    auto real = std::chrono::duration_cast<std::chrono::microseconds>(
                    std::chrono::steady_clock::now() - inicioReal).count();
    if ((int64_t)vus > real + 3000)
      std::this_thread::sleep_for(std::chrono::microseconds((int64_t)vus - real - 1000));
  }
}

void actualizarLatch() {
  uint8_t segs = 0;
  for (int k = 0; k < 8; k++) segs |= (nivel[SEG_PINS[k]] ? 1 : 0) << k;
  for (int i = 0; i < 4; i++) {
    if (nivel[DIG_PINS[i]] == LOW) {  // común conectado directo: LOW = dígito encendido
      latch[i] = segs;
      latchT[i] = vus;
      latchValido[i] = true;
    }
  }
}

bool esPinDisplay(int pin) {
  for (int p : SEG_PINS) if (p == pin) return true;
  for (int p : DIG_PINS) if (p == pin) return true;
  return false;
}

void leerStdin() {
  std::string linea;
  while (std::getline(std::cin, linea)) {
    if (linea.size() < 2) continue;
    std::lock_guard<std::mutex> g(mtx);
    char cmd = linea[0];
    std::string arg = linea.substr(2);
    if (cmd == 'P') potCuentas = std::max(0, std::min(4095, atoi(arg.c_str())));
    else if (cmd == 'N') ruido = arg == "1";
    else if (cmd == 'R') { for (char c : arg) rx.push_back(c); rx.push_back('\n'); }
  }
  std::exit(0);  // el servidor cerró la tubería
}

}  // namespace

// ==================== API Arduino ====================
void pinMode(int pin, int mode) {
  if (pin < 0 || pin >= 32) return;
  if (mode == OUTPUT) modoSalida |= 1u << pin;
  else modoSalida &= ~(1u << pin);
}

void digitalWrite(int pin, int value) {
  if (pin < 0 || pin >= 64) return;
  int antes = nivel[pin];
  nivel[pin] = value ? HIGH : LOW;
  if (pin == PIN_STEP && antes != nivel[pin]) {
    if (nivel[pin] == HIGH) {
      periodoStep = vus - ultimaSubidaStep;
      ultimaSubidaStep = vus;
      flancosSubida++;
      if (nivel[PIN_EN] == LOW) pasosNetos += nivel[PIN_DIR] ? 1 : -1;  // EN activo en LOW
    }
  }
  if (esPinDisplay(pin)) actualizarLatch();
  if (pin != PIN_STEP) registrarMascara();
}

int digitalRead(int pin) { return (pin >= 0 && pin < 64) ? nivel[pin] : LOW; }

int analogRead(int pin) {
  avanzar(ANALOGREAD_COSTO_US);
  if (pin != PIN_POT) return 0;
  int v;
  {
    std::lock_guard<std::mutex> g(mtx);
    v = potCuentas + (ruido ? (int)std::lround(gauss(rng)) : 0);
  }
  v = std::max(0, std::min(4095, v));
  ultimoAdc = v;
  return v >> (12 - adcBits);
}

void analogReadResolution(int bits) { adcBits = std::max(1, std::min(12, bits)); }

unsigned long micros() { avanzar(1); return (unsigned long)vus; }
unsigned long millis() { avanzar(1); return (unsigned long)(vus / 1000); }

void delay(unsigned long ms) {
  for (unsigned long i = 0; i < ms; i++) avanzar(1000);
}

void delayMicroseconds(unsigned int us) { avanzar(us); }

// ==================== Serial ====================
SimSerial Serial;

int SimSerial::available() {
  std::lock_guard<std::mutex> g(mtx);
  return (int)rx.size();
}

int SimSerial::read() {
  std::lock_guard<std::mutex> g(mtx);
  if (rx.empty()) return -1;
  char c = rx.front();
  rx.pop_front();
  return (unsigned char)c;
}

void SimSerial::write(const char* s) {
  for (; *s; s++) {
    if (*s == '\n') {
      emitir("S " + std::to_string(vus / 1000) + " " + lineaSerial);
      lineaSerial.clear();
    } else if (*s != '\r') {
      lineaSerial += *s;
    }
  }
}

int main() {
  std::thread(leerStdin).detach();
  inicioReal = std::chrono::steady_clock::now();
  setup();
  for (;;) {
    loop();
    avanzar(LOOP_COSTO_US);
  }
}
