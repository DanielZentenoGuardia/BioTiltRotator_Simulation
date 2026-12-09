# BioTilt Rotator — Simulator with a guided build

> 🇪🇸 **Versión en español:** en la [raíz del repositorio](../README.md).

Build the circuit of the **BioTilt Rotator** (a lab tube rotator) **wire by wire** on a 3D breadboard, with an explanation of each electronics concept right when you need it. At the end you'll have the complete circuit running the **real firmware**, without buying anything and with no risk of burning components.

It's designed for people who are **just getting started with electronics**. When you finish, you can build it in real life with the guide in the **BioTiltRotator_Replicate** repository.

---

## What you'll do

The **Guided build** panel walks you through 71 steps and 52 wires, split into stages:

| Stage | What you connect | Concepts you learn |
|---|---|---|
| Before you start | — | Breadboard, closed circuit, what each part does |
| 1 · Power | Nano 3.3 V and GND | Voltage, GND, rails |
| 2 · A4988 driver | VDD, GND, RESET/SLEEP, MS1 | Two power supplies, active-low pins, floating pins, microsteps |
| 3 · Control signals | STEP, DIR, EN | Pulses, from RPM to pulses per second, holding torque |
| 4 · Power (12 V) | Power supply, VMOT, power GND | Wiring with the power off, common GND, capacitor, switch |
| 5 · Motor | The 4 coil wires | Coils, multimeter, current limit (Vref), oscilloscope |
| 6 · Potentiometer | GND, 3.3 V and wiper to A0 | Voltage divider, ADC, noise, dead zone |
| 7 · Display | 8 segments and 4 commons | LED, current-limiting resistor, common cathode, multiplexing |
| 8 · All together | — | Non-blocking program, acceleration ramp, serial communication |
| 9 · 3S battery | 2 nickel strips between cells; the lab supply is removed | 18650 cells, series connection, lithium safety |
| 10 · Power board | BMS (B−, B1, B2, B+, P+, P−) and USB-C charger to the perfboard posts | BMS and balancing, order of the sense wires, CC/CV charging |
| 11 · Switch and 12 V | P+ → KCD1 → VMOT, P− → GND, Nano VIN to 12 V; at the end the computer USB is disconnected and the battery is charged through the charger's USB | Power cut-off, running without the computer, runtime |

**How each step works:**
- It tells you **which wire to connect**, with a suggested hole. Any equivalent hole (in the same column or rail) also works.
- It **checks the real electrical connection**: the *Next* button turns on when the wire is in the right place.
- It explains the step's **key concepts**, with snippets of the code where they are used.
- If you get lost, **Do it for me** connects the suggested wire.
- It warns you if you make a dangerous connection (for example, 12 V on a 3.3 V pin).
- It changes the **program** running on the simulated Nano, just like in the real build: first the motor only, then the knob, then the display and finally everything together.

## How to use it

### Requirements
- **Python 3** (no extra packages).
- A **C++ compiler**:
  - macOS: Xcode Command Line Tools (`xcode-select --install`).
  - Linux: `sudo apt install clang` (or g++).
  - Windows: use WSL, or install LLVM/clang and set the `CXX` variable (see below).
- A modern browser (Chrome, Firefox, Edge or Safari).

### Start
From the repository root:
```sh
cd english
python3 simulator/server.py
```
Then open **http://localhost:8766** in the browser. The Spanish version uses port 8765, so both can run at the same time without mixing up.

**Other ways:**
- **macOS:** double-click `english/open-simulator.command`, or double-click `abrir-simulador.command` in the repository root and choose **2) English**.
- **VS Code** (with the repository root open): Terminal → Run Task… → **BioTilt Simulator (English)**.

To use another compiler: `CXX=g++ python3 simulator/server.py` (from the `english` folder).

### Controls
| Action | How |
|---|---|
| Run a wire | Click a hole, then click another |
| See what is connected | Hover over a hole |
| Remove a wire | Click the wire and press Delete (or double-click) |
| Orbit the 3D camera | Drag · scroll = zoom · right-click = pan |
| Turn the power supply on or choose the voltage | Click the power supply |
| Turn the potentiometer | Drag the knob |
| Plug in or unplug the charger | Click "plug in" (2D) or the charger (3D) |
| Turn the KCD1 switch on or off | Click the switch |
| Connect or disconnect the computer USB | Click "disconnect USB" (2D) or the computer (3D) |

The assembly is saved automatically (in `english/simulator/assembly.json`), so you can close it and continue later.

## What else the page shows

- **Checklist** below the assembly: it checks the whole circuit (shorts, common GND, driver awake, coils…).
- **Rotator view** with the tubes turning at the shaft's real speed.
- **Front panel:** the display and the knob.
- **Signal chain:** the level of each pin, live.
- **Oscilloscope** for STEP, DIR and EN.
- **Serial monitor:** what the firmware prints. You can also type commands to it.

## Experiment with the code

The firmware is in `firmware/src/` and is **exactly the same** code that is uploaded to the real Nano:

| File | What it does |
|---|---|
| `steps/step1_motor.cpp` | One revolution in each direction |
| `steps/step2_potentiometer.cpp` | The knob controls the speed |
| `steps/step3_display.cpp` | The display shows the knob |
| `main.cpp` | Everything together, with a ramp and serial commands |

Open a `.cpp`, change something (for example `ACCELERATION_RPM_PER_SECOND` or `MAX_RPM`) and **save**: the simulator rebuilds and restarts by itself. If there's an error, it shows up on the page.

To upload it to a real Nano ESP32: `cd firmware && pio run -e main -t upload` (requires [PlatformIO](https://platformio.org/)).

## How it works inside

```
firmware/src/*.cpp ──built with──► simulator/arduino/Arduino.h   (replaces the Arduino API)
                                   simulator/host/host_main.cpp   (virtual clock and pins)
                    = program that runs on your computer
                              │  telemetry (pin levels)
                              ▼
simulator/server.py ──► browser: simulator/web/
                          ├── assembly.js     breadboard, wires and electrical checks
                          ├── assembly3d.js   3D view
                          ├── tutorial.js     guided build (steps and concepts)
                          └── index.html      panels, oscilloscope, serial monitor
```

- `Arduino.h` mimics `digitalWrite`, `analogRead`, `micros`, `Serial`… so the firmware builds on the computer without changes.
- `host_main.cpp` runs `setup()` and `loop()` with a virtual clock at real-time speed and records what each pin does.
- The page decides what happens based on **the wires you connected**: if STEP doesn't reach the driver, the motor doesn't turn, even if the firmware sends pulses.

### Limitations
- Timing is approximate: it doesn't reproduce the ESP32's exact timing.
- The simulator doesn't draw the display resistors or the VMOT capacitor. The tutorial explains where they go in real life.
- Step loss is estimated with a fixed threshold (~1400 full steps per second).
- Battery charging is sped up (0 → 100 % in ~90 s) and the cell model is simplified: linear voltage between 3.0 and 4.2 V per cell, with no internal resistance and no discharge from the motor's consumption.

## Third-party licenses
- [three.js](https://threejs.org/) (MIT): `simulator/web/vendor/LICENSE-three.txt`
- [wokwi-elements](https://github.com/wokwi/wokwi-elements) (MIT): `simulator/web/vendor/LICENSE-wokwi-elements.txt`
