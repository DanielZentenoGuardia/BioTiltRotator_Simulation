# BioTilt Rotator — Simulador con armado guiado

> 🇬🇧 **English version:** the whole simulator (page, guided build and firmware) is also available in English in the [`english/`](english/) folder. See [english/README.md](english/README.md).

Arma el circuito del **BioTilt Rotator** (un rotador de tubos de laboratorio) **cable por cable**, en una protoboard 3D, con una explicación de cada concepto de electrónica justo cuando lo necesitas. Al final tendrás el circuito completo funcionando con el **firmware real**, sin comprar nada y sin riesgo de quemar componentes.

Está pensado para personas que **recién empiezan en electrónica**. Cuando termines, puedes armarlo en la vida real con la guía del repositorio **BioTiltRotator_Replicate**.

---

## Qué vas a hacer

El panel **Armado guiado** te lleva por 71 pasos y 52 cables, divididos en etapas:

| Etapa | Qué conectas | Conceptos que aprendes |
|---|---|---|
| Antes de empezar | — | Protoboard, circuito cerrado, qué hace cada pieza |
| 1 · Alimentación | 3.3 V y GND del Nano | Voltaje, GND, rieles |
| 2 · Driver A4988 | VDD, GND, RESET/SLEEP, MS1 | Dos alimentaciones, pines activos en bajo, pin flotante, micropasos |
| 3 · Señales de control | STEP, DIR, EN | Pulsos, de RPM a pulsos por segundo, torque de retención |
| 4 · Potencia (12 V) | Fuente, VMOT, GND de potencia | Cablear sin energía, GND común, condensador, interruptor |
| 5 · Motor | 4 cables de las bobinas | Bobinas, multímetro, límite de corriente (Vref), osciloscopio |
| 6 · Potenciómetro | GND, 3.3 V y cursor a A0 | Divisor de tensión, ADC, ruido, zona muerta |
| 7 · Display | 8 segmentos y 4 comunes | LED, resistencia limitadora, cátodo común, multiplexado |
| 8 · Todo junto | — | Programa no bloqueante, rampa de aceleración, comunicación serie |
| 9 · Batería 3S | 2 tiras de níquel entre celdas; se retira la fuente | Celdas 18650, conexión en serie, seguridad del litio |
| 10 · Placa de potencia | BMS (B−, B1, B2, B+, P+, P−) y cargador USB-C a los postes de la placa preperforada | BMS y balanceo, orden de los cables de sensado, carga CC/CV |
| 11 · Interruptor y 12 V | P+ → KCD1 → VMOT, P− → GND, VIN del Nano a 12 V; al final se desconecta el USB del computador y se carga la batería por el USB del cargador | Corte de energía, alimentación sin computador, autonomía |

**Cómo funciona cada paso:**
- Te dice **qué cable conectar**, con un agujero sugerido. Cualquier agujero equivalente (de la misma columna o riel) también sirve.
- **Verifica la conexión eléctrica real**: el botón *Siguiente* se activa cuando el cable está bien puesto.
- Explica los **conceptos clave** de ese paso, con trozos del código donde se usan.
- Si te pierdes, **Hazlo por mí** conecta el cable sugerido.
- Te avisa si haces una conexión peligrosa (por ejemplo, 12 V en un pin de 3.3 V).
- Va cambiando el **programa** que corre el Nano simulado, igual que en el armado real: primero solo el motor, después la perilla, luego el display y al final todo junto.

## Cómo usarlo

### Requisitos
- **Python 3** (sin paquetes extra).
- Un **compilador de C++**:
  - macOS: Xcode Command Line Tools (`xcode-select --install`).
  - Linux: `sudo apt install clang` (o g++).
  - Windows: usa WSL, o instala LLVM/clang y define la variable `CXX` (ver más abajo).
- Un navegador moderno (Chrome, Firefox, Edge o Safari).

### Iniciar
```sh
python3 simulador/server.py
```
Luego abre **http://localhost:8765** en el navegador.

**Otras formas:**
- **macOS:** doble clic en `abrir-simulador.command`. Te pregunta el idioma: **1) Español** o **2) English**.
- **VS Code:** Terminal → Run Task… → **Simulador BioTilt** (o **BioTilt Simulator (English)**).

### Versión en inglés
Todo el simulador está traducido en la carpeta [`english/`](english/): la página, el armado guiado, los mensajes de revisión y el firmware (con nombres de variables en inglés). Para abrirla:
```sh
cd english
python3 simulator/server.py
```
Luego abre **http://localhost:8766**. Usa un puerto distinto al español (8765), así que las dos versiones pueden estar abiertas a la vez sin mezclarse.

Para usar otro compilador: `CXX=g++ python3 simulador/server.py`.

### Controles
| Acción | Cómo |
|---|---|
| Tender un cable | Clic en un agujero, luego clic en otro |
| Ver qué está conectado | Pasa el cursor sobre un agujero |
| Quitar un cable | Clic sobre el cable y tecla Supr (o doble clic) |
| Girar la cámara 3D | Arrastrar · rueda = zoom · clic derecho = desplazar |
| Encender la fuente o elegir el voltaje | Clic en la fuente |
| Girar el potenciómetro | Arrastrar la perilla |
| Enchufar o desenchufar el cargador | Clic en "enchufar" (2D) o en el cargador (3D) |
| Encender o apagar el interruptor KCD1 | Clic en el interruptor |
| Conectar o desconectar el USB del computador | Clic en "desconectar USB" (2D) o en el computador (3D) |

El montaje se guarda solo (en `simulador/montaje.json`), así que puedes cerrar y seguir después.

## Qué más muestra la página

- **Lista de revisión** bajo el montaje: revisa todo el circuito (cortos, GND común, driver despierto, bobinas…).
- **Vista del rotador** con los tubos girando a la velocidad real del eje.
- **Panel frontal:** el display y la perilla.
- **Cadena de señal:** el nivel de cada pin, en vivo.
- **Osciloscopio** de STEP, DIR y EN.
- **Monitor serie:** lo que imprime el firmware. También puedes escribirle comandos.

## Experimenta con el código

El firmware está en `firmware/src/` y es **exactamente el mismo** que se carga en el Nano real:

| Archivo | Qué hace |
|---|---|
| `pasos/paso1_motor.cpp` | Una vuelta en cada sentido |
| `pasos/paso2_potenciometro.cpp` | La perilla controla la velocidad |
| `pasos/paso3_display.cpp` | El display muestra la perilla |
| `main.cpp` | Todo junto, con rampa y comandos serie |

Abre un `.cpp`, cambia algo (por ejemplo `ACELERACION_RPM_POR_SEGUNDO` o `RPM_MAXIMO`) y **guarda**: el simulador recompila y reinicia solo. Si hay un error, aparece en la página.

Para cargarlo en un Nano ESP32 real: `cd firmware && pio run -e principal -t upload` (requiere [PlatformIO](https://platformio.org/)).

## Cómo funciona por dentro

```
firmware/src/*.cpp ──compila con──► simulador/arduino/Arduino.h   (reemplaza la API de Arduino)
                                    simulador/host/host_main.cpp   (reloj virtual y pines)
                    = programa que corre en tu computador
                              │  telemetría (niveles de pines)
                              ▼
simulador/server.py ──► navegador: simulador/web/
                          ├── montaje.js     protoboard, cables y revisión eléctrica
                          ├── montaje3d.js   vista 3D
                          ├── tutorial.js    armado guiado (pasos y conceptos)
                          └── index.html     paneles, osciloscopio, monitor serie
```

- `Arduino.h` imita `digitalWrite`, `analogRead`, `micros`, `Serial`… para que el firmware compile en el computador sin cambios.
- `host_main.cpp` ejecuta `setup()` y `loop()` con un reloj virtual a velocidad real y registra qué hace cada pin.
- La página decide qué pasa según **los cables que conectaste**: si STEP no llega al driver, el motor no gira, aunque el firmware mande pulsos.

### Límites
- El tiempo es aproximado: no reproduce la temporización exacta del ESP32.
- El simulador no dibuja las resistencias del display, el condensador ni el interruptor. El tutorial explica dónde van en la vida real.
- La pérdida de pasos se estima con un umbral fijo (~1400 pasos completos por segundo).
- La carga de la batería está acelerada (0 → 100 % en ~90 s) y el modelo de las celdas es simplificado: voltaje lineal entre 3,0 y 4,2 V por celda, sin resistencia interna ni descarga por consumo del motor.

## Licencias de terceros
- [three.js](https://threejs.org/) (MIT): `simulador/web/vendor/LICENSE-three.txt`
- [wokwi-elements](https://github.com/wokwi/wokwi-elements) (MIT): `simulador/web/vendor/LICENSE-wokwi-elements.txt`
