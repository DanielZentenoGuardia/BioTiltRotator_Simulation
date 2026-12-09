// Simulated Arduino.h to build the firmware on the computer (not on the ESP32).
// It only implements what the BioTilt Rotator firmware uses. Time is
// virtual: simulator/host/host_main.cpp keeps it and it advances with each call.
#pragma once

#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <math.h>
#include <stdlib.h>
#include <string>

#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2

#ifndef PI
#define PI 3.14159265358979323846
#endif

// Internal simulator numbering (doesn't match the ESP32's real GPIOs).
static const int D0 = 0, D1 = 1, D2 = 2, D3 = 3, D4 = 4, D5 = 5, D6 = 6, D7 = 7,
                 D8 = 8, D9 = 9, D10 = 10, D11 = 11, D12 = 12, D13 = 13;
static const int A0 = 20, A1 = 21, A2 = 22, A3 = 23, A4 = 24, A5 = 25, A6 = 26, A7 = 27;

void pinMode(int pin, int mode);
void digitalWrite(int pin, int value);
int digitalRead(int pin);
int analogRead(int pin);
void analogReadResolution(int bits);
unsigned long micros();
unsigned long millis();
void delay(unsigned long ms);
void delayMicroseconds(unsigned int us);

class String {
 public:
  String() {}
  String(const char* s) : s_(s ? s : "") {}
  String& operator=(const char* s) { s_ = s ? s : ""; return *this; }
  String& operator+=(char c) { s_ += c; return *this; }
  String& operator+=(const char* s) { s_ += s; return *this; }
  unsigned int length() const { return (unsigned int)s_.size(); }
  float toFloat() const { return (float)atof(s_.c_str()); }  // same as Arduino: "abc" -> 0
  long toInt() const { return atol(s_.c_str()); }
  const char* c_str() const { return s_.c_str(); }

 private:
  std::string s_;
};

class SimSerial {
 public:
  void begin(unsigned long) {}
  explicit operator bool() const { return true; }  // the simulated serial monitor is always connected
  int available();
  int read();
  void print(const char* s) { write(s); }
  void print(const String& s) { write(s.c_str()); }
  void print(char c) { char b[2] = {c, 0}; write(b); }
  void print(int v) { printf("%d", v); }
  void print(long v) { printf("%ld", v); }
  void print(unsigned long v) { printf("%lu", v); }
  void print(double v) { printf("%.2f", v); }
  void println() { write("\n"); }
  template <typename T> void println(T v) { print(v); write("\n"); }
  int printf(const char* fmt, ...) {
    char buf[512];
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(buf, sizeof buf, fmt, ap);
    va_end(ap);
    write(buf);
    return n;
  }
  void write(const char* s);
};

extern SimSerial Serial;
