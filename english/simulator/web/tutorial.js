// Guided build: walks the user wire by wire, explains each concept and
// checks each step by looking at the real electrical connections of the
// assembly (not the exact hole: any equivalent hole works).
window.createTutorial = function (ctx) {
  'use strict';
  const { S, M, post, setPot } = ctx;
  const $ = id => document.getElementById(id);
  const con = (a, b) => M.inNet(a, b);
  const parDe = mot => ['1A', '1B', '2A', '2B'].find(o => con('MOT:' + mot, 'DRV:' + o));
  // Is there a wire that leaves column `col` (rows f–j) and reaches the net of `nodo`?
  const cableDesdeColumna = (col, nodo) => S.wires.some(w =>
    [[w.a, w.b], [w.b, w.a]].some(([x, y]) => new RegExp('^[f-j]' + col + '$').test(x) && con(y, nodo)));

  // The programs go in order: step1 → step2 → step3 → main. A program step is
  // done if you already loaded that program or a later one (so "pending" doesn't go back).
  const ORDEN_FW = ['steps/step1_motor.cpp', 'steps/step2_potentiometer.cpp', 'steps/step3_display.cpp', 'main.cpp'];
  const yaCargado = prog => ORDEN_FW.indexOf(S.current) >= ORDEN_FW.indexOf(prog);
  const ROJO = '#e53935', NEGRO = '#212121', NARANJA = '#fb8c00', AMARILLO = '#fdd835', VERDE = '#43a047', AZUL = '#1e88e5', MORADO = '#8e24aa', BLANCO = '#f5f5f5';
  // Has the build moved to the battery? (then the lab supply wires are no longer needed)
  const enBateria = () => S.wires.some(w => /^(CEL|BMS)/.test(w.a) || /^(CEL|BMS)/.test(w.b));
  const llegaAPoste = nodo => M.members(M.netRoot(nodo)).some(m => m.startsWith('PB:'));

  // ------------------------------------------------------------------
  // Steps. Each one: stage, title, what to do, suggested wire (for
  // "Do it for me"), how to tell it's done and the key concepts.
  // ------------------------------------------------------------------
  const C = (t, d) => ({ t, d });
  const SEGMENTOS = [
    ['A', 'D5', 'a10', 11, 'the top bar'], ['B', 'D6', 'a9', 7, 'top right'], ['C', 'D7', 'a8', 4, 'bottom right'],
    ['D', 'D8', 'a7', 2, 'the bottom bar'], ['E', 'D9', 'a6', 1, 'bottom left'], ['F', 'D10', 'a5', 10, 'top left'],
    ['G', 'D11', 'a4', 5, 'the middle bar'], ['DP', 'D12', 'a3', 3, 'the decimal point'],
  ];
  const DIGITOS = [['DIG1', 'D13', 'j3', 12], ['DIG2', 'A1', 'j7', 9], ['DIG3', 'A2', 'j8', 8], ['DIG4', 'A3', 'j9', 6]];

  const conceptoSegmento = {
    A: [C('7-segment display', `Each digit is 7 bar-shaped LEDs, called <b>a</b> to <b>g</b>, plus the dot <b>dp</b>. Turning some on and others off draws the numbers:
<pre class="tut-code">   aaa
  f   b
   ggg
  e   c
   ddd  dp</pre>`),
      C('LED and current-limiting resistor', `An LED is a diode: it lets current through in one direction only and gives off light. Too much current burns it, so in real life a <b>series resistor</b> is used with each segment. With Ohm's law: (3.3 V − 1.8 V for the LED) / 1000 Ω ≈ <b>1.5 mA</b>, which is safe for the pin. The simulator doesn't draw it, but use it on your real breadboard (470 Ω to 1 kΩ).`)],
    B: [C('Common cathode', `In each digit, the 8 LEDs share their negative leg: the <b>common</b> (cathode). A segment lights up when its pin is <b>HIGH</b> and its digit's common is <b>LOW</b>: that way current flows from the segment pin, through the LED, into the common.`)],
    C: [C('One wire per segment', 'Each Nano pin (D5 to D12) controls the same segment on all 4 digits at once. So how does it show different numbers on each digit? You\'ll see when you connect the commons (multiplexing).')],
    D: [C('Shape table', 'In <code>main.cpp</code> the <code>DIGIT_SHAPE</code> table says which segments to light for each number. For example, 7 uses a, b and c: <code>{1, 1, 1, 0, 0, 0, 0}</code>.')],
    E: [C('Real display pins', 'On a real 12-pin display (5641AS or 3461AS), look at it from the front with the dots at the bottom: pins 1–6 are at the bottom (left to right) and 7–12 at the top (right to left). The pin number of each segment is in each step\'s instruction.')],
    F: [C('Check carefully', 'Segment wires get crossed easily. If in real life a number looks "odd" (for example, a 2 that looks like a 5), two segments are almost always swapped.')],
    G: [C('The minus sign', `Segment <b>g</b> is the middle bar. The firmware uses it only to draw the <b>−</b> sign for negative speeds and the dashes <code>----</code> when the motor is stopped: <code>DASH_SHAPE = {0,0,0,0,0,0,1}</code>.`)],
    DP: [C('Decimal point', 'The display shows the speed with one decimal: <code>XX.X</code>. The firmware turns on the dot only on the third digit: <code>digitPoint[i] = (i == 2)</code>.')],
  };
  const conceptoDigito = {
    DIG1: [C('Digit 1 common', 'Now we connect the commons, one per digit. The firmware sets the common of the digit it wants to light <b>LOW</b> and the other three <b>HIGH</b>.'),
      C('Lesson from the real build', 'Digit 1 is the one that shows the minus sign. When the real prototype was built, this wire was in the wrong place: the display showed only 3 dashes and never the − sign. Positive numbers looked fine, so the mistake went unnoticed until negative speeds were tested. If it happens to you, check display pin 12 → D13.')],
    DIG2: [C('Multiplexing', 'The 4 digits share the same 8 segment wires. The trick: light <b>one digit at a time</b>, 2 ms each. The eye can\'t see the switching (persistence of vision) and all 4 seem to be lit together. This uses 12 pins instead of 32.')],
    DIG3: [C('Current in the common', 'When a digit shows an "8.", its common carries the current of all 8 segments together. That\'s why the segment resistors matter: without them, the common pin would have to handle more than the recommended current (~20 mA).')],
    DIG4: [C('Last digit', 'With this wire the display is complete. The step 3 program lights an "8." on each digit at startup: if one doesn\'t show, check its common.')],
  };

  const PASOS = [
    // ---------------- Before you start ----------------
    {
      fase: 'Before you start', titulo: 'Meet the breadboard',
      hacer: `Hover over the breadboard holes and look at the tooltip that says <b>what each one is connected to</b>. Once you understand how the columns and rails are connected, press <b>Next</b>.
<p class="tut-tip">To run a wire: click a hole and then another. To remove it: click the wire and press Delete (or double-click).</p>`,
      listo: () => true,
      conceptos: [
        C('Breadboard', 'It\'s a board for building circuits <b>without soldering</b>. Inside it has metal strips that join groups of holes:<ul><li>Each <b>5-hole column</b> (a–e, or f–j) is joined inside.</li><li>The <b>middle channel</b> separates a–e from f–j: they are not joined.</li><li>The horizontal <b>rails</b> (red + and blue −) run the full length and are used to distribute power.</li></ul>'),
        C('Closed circuit', 'Electric current needs a <b>round-trip</b> path: it leaves the + of a source, goes through the component and returns to the −. If the path is broken anywhere, nothing flows.'),
      ],
    },
    {
      fase: 'Before you start', titulo: 'Meet the parts',
      hacer: 'Look at the assembly: the Nano ESP32 and the A4988 driver are already plugged into the breadboard. The motor, power supply, potentiometer and display are around it. Press <b>Next</b> to start wiring.',
      listo: () => true,
      conceptos: [
        C('Arduino Nano ESP32', 'It\'s the <b>brain</b>: it runs the program. It works at <b>3.3 V</b>: its pins output 3.3 V (HIGH) or 0 V (LOW), and they get damaged if they receive 5 V or 12 V.'),
        C('A4988 driver', 'The Nano can\'t drive the motor directly because its pins supply very little current. The driver takes <b>pulses</b> from the Nano and delivers current from the 12 V supply to the coils.'),
        C('NEMA 17 stepper motor', 'It turns in precise little jumps called <b>steps</b>: 200 per revolution (1.8° each). It has 2 coils and 4 wires.'),
        C('The two "sides" of the circuit', '<b>Logic</b> (3.3 V, little current): Nano, signals, potentiometer, display.<br><b>Power</b> (12 V, more current): power supply and motor.<br>The driver sits in the middle and joins both sides. Mixing them up by mistake is the most common way to burn something.'),
      ],
    },

    // ---------------- 1. Logic power ----------------
    {
      fase: '1 · Power (3.3 V)', titulo: 'Wire 1 · Nano 3.3 V to the + rail',
      hacer: 'With a <b>red</b> wire, connect the Nano\'s <b>3V3</b> pin to the <b>top + rail</b>.',
      cable: ['i4', 'TP2', ROJO], listo: () => con('NANO:3V3', 'RAIL_TP'),
      logro: 'Now the whole top + rail has 3.3 V available.',
      conceptos: [
        C('Voltage', 'It\'s the "pressure" that pushes current, measured in volts (V). The Nano\'s <b>3V3</b> pin supplies 3.3 V, which we\'ll distribute along the + rail to power the driver and the potentiometer.'),
        C('Wire colors', 'Wires are all the same inside, but using colors helps avoid mistakes. This project\'s convention: <b>red</b> = 3.3 V, <b>black</b> = GND, <b>orange</b> = 12 V for the motor.'),
      ],
    },
    {
      fase: '1 · Power (3.3 V)', titulo: 'Wire 2 · Nano GND to the − rail',
      hacer: 'With a <b>black</b> wire, connect a Nano <b>GND</b> pin to the <b>top − rail</b>.',
      cable: ['a14', 'TN14', NEGRO], listo: () => con('NANO:GND', 'RAIL_TN'),
      conceptos: [
        C('GND (ground)', 'It\'s the <b>0 V</b> point: the reference all voltages are measured from. When we say "3.3 V", we mean "3.3 V above GND". It\'s also the current\'s return path.'),
      ],
    },
    {
      fase: '1 · Power (3.3 V)', titulo: 'Wire 3 · Join the two − rails',
      hacer: 'With a <b>black</b> wire, connect the <b>top − rail</b> to the <b>bottom − rail</b> (for example, at the right end).',
      cable: ['TN62', 'BN62', NEGRO], listo: () => con('RAIL_TN', 'RAIL_BN'),
      conceptos: [
        C('The rails aren\'t joined to each other', 'The top and bottom rails are independent. Joining the two − rails gives you GND both at the top and at the bottom.<br><br><b>In real life:</b> some long breadboards have their rails <b>split in the middle</b> (you can tell because the red or blue line is interrupted). If so, add a jumper between the two halves.'),
      ],
    },

    // ---------------- 2. Driver: logic side ----------------
    {
      fase: '2 · A4988 driver', titulo: 'Wire 4 · Driver VDD to 3.3 V',
      hacer: 'With a <b>red</b> wire, connect the A4988\'s <b>VDD</b> pin (bottom row of the driver) to the <b>top + rail</b> (3.3 V).',
      cable: ['i32', 'TP35', ROJO], listo: () => con('DRV:VDD', 'NANO:3V3'),
      conceptos: [
        C('Two supplies on the driver', 'The A4988 has two power inputs that must not be confused:<ul><li><b>VDD</b>: powers its "brain" with <b>3.3 V</b> (the logic).</li><li><b>VMOT</b>: the power for the motor, between <b>8 and 35 V</b> (12 V here).</li></ul>If you put 12 V on VDD, the driver burns instantly.'),
      ],
    },
    {
      fase: '2 · A4988 driver', titulo: 'Wire 5 · Driver GND',
      hacer: 'With a <b>black</b> wire, connect the <b>GND</b> next to VDD (bottom right of the driver) to the <b>bottom − rail</b>.',
      cable: ['i33', 'BN33', NEGRO], listo: () => con('DRV:GND', 'NANO:GND'),
      conceptos: [
        C('Common GND', 'For the driver to understand the Nano\'s pulses, both must measure their voltages from the <b>same 0 V</b>. Without a shared GND, a "HIGH" from the Nano means nothing to the driver: it\'s like two people measuring heights from different floors.'),
      ],
    },
    {
      fase: '2 · A4988 driver', titulo: 'Wire 6 · RESET ↔ SLEEP jumper',
      hacer: 'With a short wire, connect the driver\'s <b>RST</b> pin to its <b>SLP</b> pin (top row, right next to each other).',
      cable: ['b30', 'b31', ROJO], listo: () => con('DRV:RST', 'DRV:SLP'),
      conceptos: [
        C('"Active low" pins', 'RESET and SLEEP do their job when they are <b>LOW</b>: when LOW the driver resets or goes to sleep. For normal operation, both must stay <b>HIGH</b>.'),
        C('Floating pin', 'A pin that isn\'t connected to anything is "floating": it picks up noise and its level changes randomly. If RESET is left floating, the driver can reset by itself and the motor won\'t move.'),
      ],
    },
    {
      fase: '2 · A4988 driver', titulo: 'Wire 7 · SLEEP to 3.3 V',
      hacer: 'With a <b>red</b> wire, connect the <b>SLP</b> pin (or RST, they\'re already joined) to the <b>top + rail</b>.',
      cable: ['a31', 'TP31', ROJO], listo: () => con('DRV:SLP', 'NANO:3V3'),
      conceptos: [
        C('Making sure it\'s HIGH', 'Many A4988 boards include an internal resistor (pull-up) that keeps SLEEP HIGH, but not all of them. With this wire, RESET and SLEEP are HIGH on any board and the driver is always <b>awake</b>.'),
      ],
    },
    {
      fase: '2 · A4988 driver', titulo: 'Wire 8 · MS1 to 3.3 V (half step)',
      hacer: 'With a <b>red</b> wire, connect the driver\'s <b>MS1</b> pin to the <b>top + rail</b>. Leave <b>MS2 and MS3 unconnected</b>.',
      cable: ['a27', 'TP27', ROJO],
      listo: () => con('DRV:MS1', 'NANO:3V3') && !con('DRV:MS2', 'NANO:3V3') && !con('DRV:MS3', 'NANO:3V3'),
      conceptos: [
        C('Microsteps', `The A4988 can split each motor step into smaller parts so it turns more smoothly. It's chosen with MS1, MS2 and MS3:
<table class="tut-tabla"><tr><th>MS1</th><th>MS2</th><th>MS3</th><th>Mode</th><th>Pulses/rev</th></tr>
<tr><td>—</td><td>—</td><td>—</td><td>full step</td><td>200</td></tr>
<tr class="act"><td>3.3 V</td><td>—</td><td>—</td><td>1/2 step</td><td>400</td></tr>
<tr><td>3.3 V</td><td>3.3 V</td><td>—</td><td>1/8 step</td><td>1600</td></tr>
<tr><td>3.3 V</td><td>3.3 V</td><td>3.3 V</td><td>1/16 step</td><td>3200</td></tr></table>`),
        C('Hardware and code must match', 'The firmware assumes half step: <code>const int MICROSTEPS = 2;</code><br>If you wire 1/16, the motor gets the same pulses but each one moves 8 times less: the display says 60 RPM and the shaft turns at 7.5 RPM. This really happened during the prototype tests.'),
      ],
    },

    // ---------------- 3. Control signals ----------------
    {
      fase: '3 · Control signals', titulo: 'Wire 9 · STEP ← D2',
      hacer: 'With a <b>yellow</b> wire, connect the Nano\'s <b>D2</b> pin to the driver\'s <b>STEP</b> pin.',
      cable: ['b13', 'b32', AMARILLO], listo: () => con('DRV:STEP', 'NANO:D2'),
      conceptos: [
        C('Pulses', 'A pulse is a quick LOW → HIGH → LOW change. Every time STEP goes from LOW to HIGH, the driver moves the motor <b>one microstep</b>. More pulses per second = more speed.'),
        C('From RPM to pulses', 'For 30 RPM at half step: 30 rev/min × 400 pulses/rev ÷ 60 s = <b>200 pulses per second</b>. In the code:<pre class="tut-code">float pulsesPerSecond = fabs(rpm) * STEPS_PER_REV / 60.0;</pre>'),
      ],
    },
    {
      fase: '3 · Control signals', titulo: 'Wire 10 · DIR ← D3',
      hacer: 'With a <b>blue</b> wire, connect the Nano\'s <b>D3</b> pin to the driver\'s <b>DIR</b> pin.',
      cable: ['a12', 'b33', AZUL], listo: () => con('DRV:DIR', 'NANO:D3'),
      conceptos: [
        C('Direction', 'DIR isn\'t pulses but a <b>fixed level</b>: HIGH = clockwise, LOW = counterclockwise. The firmware decides it from the sign of the speed:<pre class="tut-code">digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);</pre>'),
      ],
    },
    {
      fase: '3 · Control signals', titulo: 'Wire 11 · EN ← D4',
      hacer: 'With a <b>green</b> wire, connect the Nano\'s <b>D4</b> pin to the driver\'s <b>EN</b> pin.',
      cable: ['c11', 'b26', VERDE], listo: () => con('DRV:EN', 'NANO:D4'),
      conceptos: [
        C('ENABLE (active low)', 'With EN <b>LOW</b>, the driver sends current to the coils. With EN <b>HIGH</b> it turns them off and the shaft is free. The firmware keeps it LOW from the start: <code>digitalWrite(PIN_EN, LOW);</code>'),
        C('Holding torque', 'With EN LOW, the motor holds its position even when stopped (if you try to turn it by hand, it resists). That\'s why a stepper gets a bit warm even when it isn\'t turning: it\'s normal.'),
      ],
    },

    // ---------------- 4. Power (12 V) ----------------
    {
      fase: '4 · Power (12 V)', titulo: 'Wire 12 · Supply − to the − rail',
      hacer: 'The power supply must be <b>off</b>. With a <b>black</b> wire, connect the supply\'s <b>−</b> terminal to the <b>bottom − rail</b>.',
      cable: ['PSU:-', 'BN59', NEGRO], listo: () => con('PSU:-', 'NANO:GND') || enBateria(),
      conceptos: [
        C('Golden rule: wire with the power off', 'In real life, always connect and disconnect wires with the power supply <b>off</b>. A wire touching the wrong spot with the supply on can burn the driver or the Nano in an instant.'),
        C('Common GND with the supply too', 'The supply\'s − joins the same GND as the Nano and the driver. That way the whole circuit shares a single 0 V reference.'),
      ],
    },
    {
      fase: '4 · Power (12 V)', titulo: 'Wire 13 · VMOT to the bottom + rail',
      hacer: 'With an <b>orange</b> wire, connect the driver\'s <b>VMOT</b> pin (bottom left) to the <b>bottom + rail</b>. That rail will be the <b>12 V</b> one.',
      cable: ['i26', 'BP26', NARANJA], listo: () => con('DRV:VMOT', 'RAIL_BP'),
      conceptos: [
        C('The 12 V rail', 'From now on, the bottom + rail carries 12 V. <b>Never</b> connect anything from the logic side there (Nano, VDD, potentiometer, display): it would burn. The simulator will warn you if it happens.'),
        C('Capacitor on VMOT (real life)', 'Put a <b>100 µF</b> electrolytic capacitor (25 V or more) between VMOT and GND, as close to the driver as possible and with the leg marked − on GND. It absorbs the voltage spikes the motor produces and protects the A4988.'),
      ],
    },
    {
      fase: '4 · Power (12 V)', titulo: 'Wire 14 · Driver power GND',
      hacer: 'With a <b>black</b> wire, connect the <b>GND</b> pin next to VMOT to the <b>bottom − rail</b>.',
      cable: ['i27', 'BN27', NEGRO], listo: () => cableDesdeColumna(27, 'NANO:GND'),
      conceptos: [
        C('Return path', 'The motor current leaves the supply\'s +, goes through VMOT and the coils, and <b>returns</b> through this GND to the supply\'s −. The A4988\'s two GNDs are joined inside the board, but it\'s best for the motor current to use the GND next to VMOT.'),
      ],
    },
    {
      fase: '4 · Power (12 V)', titulo: 'Wire 15 · Supply + to the bottom + rail',
      hacer: 'With a <b>red</b> wire, connect the supply\'s <b>+</b> terminal to the <b>bottom + rail</b>. Don\'t turn the supply on yet.',
      cable: ['PSU:+', 'BP61', ROJO], listo: () => con('PSU:+', 'DRV:VMOT') || enBateria(),
      conceptos: [
        C('Switch (real life)', 'In the real prototype a rocker switch (I/O) was placed <b>in series</b> on this wire: the supply\'s + goes to one switch leg and the other leg goes to the rail. On "O" the motor has no power, even if the Nano stays on through USB.'),
        C('Reading a switch with the multimeter', 'To find which legs it uses, set the multimeter to continuity (the ·))) symbol): the pair that <b>beeps only in position I</b> is the switch. If two legs always beep, they\'re joined inside.'),
      ],
    },

    // ---------------- 5. Motor ----------------
    {
      fase: '5 · Motor', titulo: 'Load the step 1 program',
      hacer: 'Choose the <b>steps/step1_motor.cpp</b> program with the button below (or in the selector at the top right). This program turns one revolution in each direction, over and over.',
      programa: 'steps/step1_motor.cpp', listo: () => yaCargado('steps/step1_motor.cpp'),
      conceptos: [
        C('Build and upload', 'The C++ code you write is <b>compiled</b> (translated into microcontroller instructions) and <b>uploaded</b> to the Nano over USB. With the real Nano, the command is:<pre class="tut-code">pio run -e step1 -t upload</pre>The simulator does the same, but runs the program on your computer.'),
        C('Test one part at a time', 'Before using the full program, it\'s best to test each part separately. If something fails, you know exactly where to look.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Wire 16 · Coil A, first wire',
      hacer: 'With a <b>black</b> wire, connect the motor\'s <b>A+</b> wire to the driver\'s <b>1A</b> pin.',
      cable: ['j30', 'MOT:A+', NEGRO], listo: () => ['1A', '1B'].includes(parDe('A+')),
      conceptos: [
        C('Coils', 'Inside, the motor has <b>2 coils</b> (wound copper wire). Each coil has 2 wires: <b>A+/A−</b> and <b>B+/B−</b>. The driver has one pair of outputs per coil: <b>1A/1B</b> and <b>2A/2B</b>.'),
        C('Finding the pairs with the multimeter', 'On a real motor the colors vary. With the multimeter on <b>Ω</b> (200) and the motor disconnected, measure between two wires:<ul><li><b>A few ohms</b> (≈2–5 Ω) → same coil.</li><li><b>OL or "1"</b> → different coils.</li></ul>Both coils should read almost the same. The order of the probes doesn\'t matter when measuring Ω.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Wire 17 · Coil A, second wire',
      hacer: 'With a <b>green</b> wire, connect the motor\'s <b>A−</b> wire to the driver\'s <b>1B</b> pin.',
      cable: ['j31', 'MOT:A-', VERDE],
      listo: () => { const a = parDe('A+'), b = parDe('A-'); return !!a && !!b && a !== b && a[0] === b[0]; },
      conceptos: [
        C('One pair per coil', 'The two wires of the same coil must go to the <b>same pair</b> on the driver (1A and 1B). If they are split between different pairs, the motor just vibrates and buzzes.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Wire 18 · Coil B, first wire',
      hacer: 'With a <b>red</b> wire, connect the motor\'s <b>B+</b> wire to the driver\'s <b>2A</b> pin.',
      cable: ['j29', 'MOT:B+', ROJO], listo: () => ['2A', '2B'].includes(parDe('B+')),
      conceptos: [
        C('What if I reverse a coil?', 'If you swap the order of a coil\'s wires (for example, A+ on 1B and A− on 1A), the motor works the same but turns the other way. Nothing gets damaged.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Wire 19 · Coil B, second wire',
      hacer: 'With a <b>blue</b> wire, connect the motor\'s <b>B−</b> wire to the driver\'s <b>2B</b> pin.',
      cable: ['j28', 'MOT:B-', AZUL],
      listo: () => { const a = parDe('B+'), b = parDe('B-'); return !!a && !!b && a !== b && a[0] === b[0]; },
      conceptos: [
        C('Never with the power on', 'In real life, <b>don\'t connect or disconnect the motor with the power on</b>. Cutting a coil\'s current produces a voltage spike that can burn the A4988.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Turn the supply on at 12 V',
      hacer: 'Click the power supply: choose <b>12V</b> and press the switch to <b>turn it on</b>.',
      accion: () => { M.psuSet(12); if (!S.psu.on) M.psuToggle(); },
      listo: () => S.psu.on && S.psu.v === 12,
      conceptos: [
        C('12 V for a 4 V motor?', 'A motor can say "4.25 V, 1 A" and still be powered from 12 V. The A4988 doesn\'t pass the voltage straight through: it <b>limits the current</b>. It switches the current on and off thousands of times per second so it never exceeds the limit.'),
        C('Vref: the current limit', 'The limit is set with the A4988\'s <b>trimpot</b> (a miniature potentiometer), measuring the <b>Vref</b> voltage between its little screw and GND:<ul><li>Generic A4988 (R100 resistors): I ≈ Vref / 0.8</li><li>Pololu (R068): I ≈ Vref / 0.544</li></ul>Aim for ~70 % of the motor\'s current. For a 1 A motor, a Vref of <b>0.45 V</b> is safe with any board.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Watch the motor turn!',
      hacer: 'If everything is right, the motor turns one revolution in each direction. Also look at the <b>oscilloscope</b> (further down): D2 shows the pulses and D3 changes level with each change of direction.',
      listo: () => !!(S.mj && S.mj.motor.ok && S.tele && S.tele.half > 0),
      pendiente: 'Waiting for the motor to turn. If it doesn\'t, check the checklist below the assembly.',
      conceptos: [
        C('Oscilloscope', 'It\'s an instrument that draws how a voltage changes over time. Here it shows the STEP square wave: the time HIGH plus the time LOW is the <b>period</b> of each pulse. With 1250 µs + 1250 µs = 2500 µs, you get 400 pulses/s = 1 revolution per second.'),
        C('If in real life it buzzes and vibrates', 'The motor is <b>losing steps</b>. First check that the 4 motor wires make good contact (measure 1A–1B and 2A–2B right at the driver pins: ≈ 4–5 Ω). If they\'re fine, raise the Vref a little.'),
      ],
    },

    // ---------------- 6. Potentiometer ----------------
    {
      fase: '6 · Potentiometer', titulo: 'Load the step 2 program',
      hacer: 'Choose the <b>steps/step2_potentiometer.cpp</b> program. Now the knob controls the speed. Note: the motor will move strangely until you connect the potentiometer, and that\'s expected.',
      programa: 'steps/step2_potentiometer.cpp', listo: () => yaCargado('steps/step2_potentiometer.cpp'),
      conceptos: [
        C('A0 floating', 'Without the potentiometer, pin A0 isn\'t connected to anything: it\'s <b>floating</b> and the reading jumps around by itself, like an antenna picking up noise. That\'s why the motor changes speed randomly.'),
      ],
    },
    {
      fase: '6 · Potentiometer', titulo: 'Wire 20 · Potentiometer: GND',
      hacer: 'With a <b>black</b> wire, connect the potentiometer\'s <b>left leg (GND)</b> to the <b>top − rail</b>.',
      cable: ['d44', 'TN50', NEGRO], listo: () => con('POT:GND', 'NANO:GND'),
      conceptos: [
        C('Potentiometer', 'It\'s a resistor with a third leg (the <b>wiper</b>) that slides along it as you turn the knob. The end legs go to 3.3 V and GND, and the middle one gives a voltage in between.'),
      ],
    },
    {
      fase: '6 · Potentiometer', titulo: 'Wire 21 · Potentiometer: 3.3 V',
      hacer: 'With a <b>red</b> wire, connect the potentiometer\'s <b>right leg (VCC)</b> to the <b>top + rail</b> (3.3 V).',
      cable: ['d46', 'TP51', ROJO], listo: () => con('POT:VCC', 'NANO:3V3'),
      conceptos: [
        C('Always 3.3 V, never 5 V or 12 V', 'The wiper can reach the voltage at the end, and that voltage goes into pin A0. The ESP32\'s ADC only accepts up to 3.3 V: more than that damages the pin.'),
      ],
    },
    {
      fase: '6 · Potentiometer', titulo: 'Wire 22 · Wiper → A0',
      hacer: 'With a <b>purple</b> wire, connect the potentiometer\'s <b>middle leg (wiper)</b> to the Nano\'s <b>A0</b> pin.',
      cable: ['e45', 'j6', MORADO], listo: () => con('POT:SIG', 'NANO:A0'),
      conceptos: [
        C('Voltage divider', 'The potentiometer divides the 3.3 V in two parts. With the knob in the center, the wiper gives ~1.65 V; at one end 0 V and at the other 3.3 V.'),
        C('ADC (analog-to-digital converter)', '<code>analogRead(A0)</code> measures that voltage and turns it into a number. With 12 bits: <b>0 V → 0</b> and <b>3.3 V → 4095</b> (2¹² − 1). Then a simple proportion converts it to RPM:<pre class="tut-code">float rpm = -60.0 + (reading / 4095.0) * 120.0;</pre>'),
      ],
    },
    {
      fase: '6 · Potentiometer', titulo: 'Turn the knob',
      hacer: 'Drag the potentiometer knob (on the assembly or on the front panel) from one end to the other. Watch how the speed, the direction and the reading in the <b>Serial monitor</b> change.',
      entrar: st => { st.potInicio = S.pot; },
      accion: () => setPot(S.pot > 2048 ? 400 : 3700),
      listo: st => Math.abs(S.pot - (st.potInicio ?? S.pot)) > 1000,
      conceptos: [
        C('Dead zone', 'Near the center, the firmware treats any speed below 1 RPM as 0. Without this it would be almost impossible to stop the motor, because the reading always "wobbles" a bit from noise.'),
        C('ADC noise', 'Even if nobody touches the knob, the reading varies by a few units. The main program averages 4 readings and ignores changes smaller than 40 (<b>hysteresis</b>).'),
      ],
    },

    // ---------------- 7. Display ----------------
    {
      fase: '7 · Display', titulo: 'Load the step 3 program',
      hacer: 'Choose the <b>steps/step3_display.cpp</b> program. This program shows the speed set by the knob on the display, without moving the motor.',
      programa: 'steps/step3_display.cpp', listo: () => yaCargado('steps/step3_display.cpp'),
      conceptos: [
        C('Test the display on its own', 'The display needs 12 wires and it\'s easy to make a mistake. Testing it alone (without the motor) lets you find a misplaced wire by looking at which segment or digit doesn\'t light up.'),
      ],
    },
    ...SEGMENTOS.map(([seg, pin, hoyo, pinDisplay, donde], i) => ({
      fase: '7 · Display', titulo: `Wire ${23 + i} · Segment ${seg} ← ${pin}`,
      hacer: `With a <b>green</b> wire, connect the Nano's <b>${pin}</b> pin to display segment <b>${seg}</b> (${donde}). On a real 12-pin display it's <b>pin ${pinDisplay}</b>.`,
      cable: [hoyo, 'DSP:' + seg, VERDE], listo: () => con('DSP:' + seg, 'NANO:' + pin),
      conceptos: conceptoSegmento[seg],
    })),
    ...DIGITOS.map(([dig, pin, hoyo, pinDisplay], i) => ({
      fase: '7 · Display', titulo: `Wire ${31 + i} · Digit ${i + 1} ← ${pin}`,
      hacer: `With a <b>purple</b> wire, connect the Nano's <b>${pin}</b> pin to the display's <b>${dig}</b> common. On a real 12-pin display it's <b>pin ${pinDisplay}</b>${i === 0 ? ' (top left, looking at it from the front with the dots at the bottom)' : ''}.`,
      cable: [hoyo, 'DSP:' + dig, MORADO], listo: () => con('DSP:' + dig, 'NANO:' + pin),
      conceptos: conceptoDigito[dig],
    })),

    // ---------------- 8. All together ----------------
    {
      fase: '8 · All together', titulo: 'Load the full program',
      hacer: 'Choose <b>main.cpp</b>: it combines the motor, the knob and the display, and adds the acceleration ramp and Serial monitor commands.',
      programa: 'main.cpp', listo: () => yaCargado('main.cpp'),
      conceptos: [
        C('Non-blocking program', 'Steps 1 and 3 used <code>delay()</code>, which freezes the whole program. If the full program did that, the display would go dark while the motor waits. That\'s why <code>main.cpp</code> uses <code>micros()</code>: on every pass of <code>loop()</code>, each task checks whether it\'s its turn and, if not, lets the next one run.'),
        C('setup() and loop()', '<code>setup()</code> runs only once at power-on (or when you press RESET). <code>loop()</code> repeats forever, thousands of times per second.'),
      ],
    },
    {
      fase: '8 · All together', titulo: 'Test the minus sign',
      hacer: 'Turn the knob to the <b>left</b> and wait for the motor to speed up. The first digit of the display should show the <b>−</b> sign and the motor should turn the other way.',
      accion: () => setPot(300),
      listo: () => { const d = (S.mj && S.mj.disp) || []; return S.current === 'main.cpp' && d.slice(0, 8).join('') === '00000010'; },
      pendiente: 'Waiting for the − sign on the first digit…',
      conceptos: [
        C('Acceleration ramp', 'The motor doesn\'t jump from one speed to another: it changes <b>20 RPM per second</b> (0 to 60 in 3 s). If it jumped all at once, it would lose steps and shake the tubes. To reverse direction, the speed goes down to 0 and then up the other way.'),
      ],
    },
    {
      fase: '8 · All together', titulo: 'Use the Serial monitor',
      hacer: 'In the <b>Serial monitor</b> (further down), type <code>30</code> and press Send. The motor will go to 30 RPM even if the knob says something else. Type <code>0</code> to stop it. If you move the knob again, it takes back control.',
      listo: () => true,
      conceptos: [
        C('Serial communication', 'The Nano and the computer send each other text over the USB cable, one character at a time. Both must use the same speed: <b>115200 baud</b>. When it receives an Enter, the firmware turns the text into a number with <code>toFloat()</code>.'),
      ],
    },

    // ---------------- 9. 3S battery ----------------
    {
      fase: '9 · 3S battery', titulo: 'Meet the battery',
      hacer: 'So far the motor has used the lab power supply. To make the rotator <b>portable</b>, you\'ll replace it with 3 18650 cells, a BMS and a USB-C charger. At the bottom left of the assembly are the <b>3 cells</b>, the <b>perfboard</b>, the <b>charger</b>, the <b>BMS</b> and the <b>KCD1 switch</b>. Press <b>Next</b>.',
      listo: () => true,
      conceptos: [
        C('18650 cell', 'It\'s a rechargeable lithium cell, 18 mm × 65 mm. Its voltage changes with the charge: <b>4.2 V</b> full, <b>3.7 V</b> at half charge and <b>3.0 V</b> empty. It must never drop below ~2.5 V or go above 4.2 V: that\'s why a BMS is used.'),
        C('Why 3 in series (3S)?', 'In series, the voltages add up: 3 × 3.7 V = <b>11.1 V</b> (12.6 V full, 9 V empty). The A4988 needs <b>at least 8 V</b> on VMOT, so 2 cells (7.4 V) aren\'t enough and 3 are. For the same reason the charger must be <b>3S</b>: it delivers 12.6 V, the pack\'s maximum.'),
        C('Lithium safety', 'A shorted cell delivers tens of amps: it heats up, swells and can catch fire. Build everything with the cells <b>out of the holder</b> and connect them last. The simulator warns you if you join a cell\'s two terminals.'),
      ],
    },
    {
      fase: '9 · 3S battery', titulo: 'Wire 35 · Cell 1 + → Cell 2 −',
      hacer: 'With a <b>white</b> wire (in real life, a nickel strip or the cell holder), connect the <b>+</b> terminal of <b>cell 1</b> to the <b>−</b> terminal of <b>cell 2</b>.',
      cable: ['CEL1:+', 'CEL2:-', BLANCO], listo: () => con('CEL1:+', 'CEL2:-'),
      conceptos: [
        C('Series connection', 'In series, the + of one cell goes to the − of the next. The current flows through all of them one after another and the voltages add up. If you joined + to + (in parallel), the voltage would still be 3.7 V.'),
      ],
    },
    {
      fase: '9 · 3S battery', titulo: 'Wire 36 · Cell 2 + → Cell 3 −',
      hacer: 'With another <b>white</b> wire, connect the <b>+</b> terminal of <b>cell 2</b> to the <b>−</b> terminal of <b>cell 3</b>. Look at the pack voltage above the cells.',
      cable: ['CEL2:+', 'CEL3:-', BLANCO], listo: () => con('CEL2:+', 'CEL3:-'),
      logro: '3S pack built: there are ~11 V between the − of cell 1 and the + of cell 3.',
      conceptos: [
        C('Matched cells', 'Use cells of the same model and with similar charge (measure each one: they shouldn\'t differ by more than 0.1 V). The prototype mixed one 2400 mAh cell with two 3600 mAh cells: it works, but the smaller one runs out first and limits the runtime.'),
      ],
    },
    {
      fase: '9 · 3S battery', titulo: 'Disconnect the lab power supply',
      hacer: 'Turn off the power supply and <b>remove its two wires</b> (+ and −). From now on the 12 V will come from the battery.',
      accion: () => { if (S.psu.on) M.psuToggle(); M.removeWiresAt('PSU:'); },
      listo: () => !S.psu.on && !S.wires.some(w => w.a.startsWith('PSU') || w.b.startsWith('PSU')),
      pendiente: 'Waiting for you to turn off the supply and remove its wires…',
      conceptos: [
        C('One source at a time', 'Never join the lab supply\'s output with the battery\'s: if their voltages differ, one pushes current into the other. The simulator flags it as danger.'),
      ],
    },

    // ---------------- 10. Power board (perfboard) ----------------
    {
      fase: '10 · Power board', titulo: 'Meet the perfboard',
      hacer: 'Hover over the pads of the green board: unlike the breadboard, <b>each hole is isolated</b>. The black squares are <b>posts</b> (soldered male pins) and they have their names: B−, B1, B2, B+, P+ and P−. Press <b>Next</b>.',
      listo: () => true,
      conceptos: [
        C('Breadboard vs. perfboard', 'On the breadboard the connections are temporary and made by internal strips. The perfboard has no strips: each pad is a copper island, and the joints are made by <b>soldering</b>. It\'s the permanent version: it doesn\'t come loose with the motor\'s vibrations.'),
        C('Posts', 'At each junction a <b>loose male pin</b> (a "post") is soldered. All the wires of that junction are soldered together at the <b>base of the pin</b>, above the board and against the plastic. That way you don\'t need solder bridges or jumpers, and each junction can be measured with the multimeter at the tip of the pin.'),
        C('Soldering well', 'Heat the pin and the wire at the same time with the iron tip and bring the solder to the <b>metal</b>, not to the tip. A good joint is shiny and volcano-shaped. If it\'s dull or ball-shaped, reheat it.'),
      ],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 37 · BMS B− → B− post',
      hacer: 'With a <b>black</b> wire, connect the BMS <b>B−</b> pad to the board\'s <b>B− post</b>.',
      cable: ['BMS:B-', 'PB:2-1', NEGRO], listo: () => llegaAPoste('BMS:B-'),
      conceptos: [
        C('BMS (Battery Management System)', 'It\'s the board that <b>protects</b> the battery: it cuts the output if a cell drops below ~2.5 V (over-discharge), goes above 4.25 V (overcharge) or if there\'s a short circuit. To do that it measures <b>each cell separately</b> with the B−, B1, B2 and B+ wires.'),
      ],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 38 · Cell 1 − → B− post',
      hacer: 'With a <b>black</b> wire, connect the <b>−</b> terminal of <b>cell 1</b> to the <b>same B− post</b>.',
      cable: ['CEL1:-', 'PB:2-1', NEGRO], listo: () => con('CEL1:-', 'BMS:B-'),
      conceptos: [
        C('The same post', 'The BMS wire and the cell wire are soldered at the base of the <b>same pin</b>. That way they\'re joined, and you can measure the cell at the tip of the pin without touching the BMS.'),
        C('Measure before soldering', 'Before soldering a cell\'s wire, measure the voltage of its loose end relative to the − of cell 1. You should see ~0 V (B−), ~3.7 V (B1), ~7.4 V (B2) and ~11.1 V (B+). If a number doesn\'t match, that wire goes to another cell.'),
      ],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 39 · BMS B1 → B1 post',
      hacer: 'With a <b>yellow</b> wire, connect the BMS <b>B1</b> pad to the <b>B1 post</b>.',
      cable: ['BMS:B1', 'PB:5-1', AMARILLO], listo: () => llegaAPoste('BMS:B1'),
      conceptos: [C('B1 = 4.2 V max.', 'B1 measures the junction between cell 1 and cell 2. On some BMS boards the pad says "4.2V" instead of B1: it\'s the maximum voltage at that point with the battery full.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 40 · Cell 1 + / Cell 2 − → B1 post',
      hacer: 'With a <b>yellow</b> wire, connect the <b>+</b> terminal of <b>cell 1</b> (already joined to the − of cell 2) to the <b>B1 post</b>.',
      cable: ['CEL1:+', 'PB:5-1', AMARILLO], listo: () => con('CEL1:+', 'BMS:B1'),
      conceptos: [C('Balancing', 'With B1 and B2, the BMS knows the voltage of each cell. Many BMS boards also <b>balance</b>: they discharge the fullest cell a little so all three finish charging at the same voltage.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 41 · BMS B2 → B2 post',
      hacer: 'With a <b>yellow</b> wire, connect the BMS <b>B2</b> pad to the <b>B2 post</b>.',
      cable: ['BMS:B2', 'PB:8-1', AMARILLO], listo: () => llegaAPoste('BMS:B2'),
      conceptos: [C('B2 = 8.4 V max.', 'B2 measures the junction between cell 2 and cell 3: two full cells, 8.4 V.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 42 · Cell 2 + / Cell 3 − → B2 post',
      hacer: 'With a <b>yellow</b> wire, connect the <b>+</b> terminal of <b>cell 2</b> to the <b>B2 post</b>.',
      cable: ['CEL2:+', 'PB:8-1', AMARILLO], listo: () => con('CEL2:+', 'BMS:B2'),
      conceptos: [C('Order matters', 'Connect the cells to the BMS in order: <b>B−, B1, B2 and B+</b>. If a wire goes to the wrong cell, the BMS gets a voltage it doesn\'t expect and can be damaged. The simulator flags it as danger.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 43 · BMS B+ → B+ post',
      hacer: 'With an <b>orange</b> wire, connect the BMS <b>B+</b> pad to the <b>B+ post</b>.',
      cable: ['BMS:B+', 'PB:11-1', NARANJA], listo: () => llegaAPoste('BMS:B+'),
      conceptos: [C('B+ = 12.6 V max.', 'B+ is the + of the whole pack. On this BMS, B+ and P+ are the same trace: the protection acts on the negative (P−).')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 44 · Cell 3 + → B+ post',
      hacer: 'With an <b>orange</b> wire, connect the <b>+</b> terminal of <b>cell 3</b> to the <b>B+ post</b>. Look at the BMS LED.',
      cable: ['CEL3:+', 'PB:11-1', NARANJA], listo: () => con('CEL3:+', 'BMS:B+'),
      logro: 'The BMS now sees all 3 cells: its P+ / P− output is active.',
      conceptos: [C('Waking up the BMS', 'Some BMS boards start with the output cut off and only "wake up" the first time the charger is connected. If in real life you measure 0 V between P+ and P−, plug the charger in for a few seconds.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 45 · BMS P+ → P+ post',
      hacer: 'With a <b>red</b> wire, connect the BMS <b>P+</b> pad to the <b>P+ post</b>.',
      cable: ['BMS:P+', 'PB:14-4', ROJO], listo: () => llegaAPoste('BMS:P+'),
      conceptos: [C('B and P', 'The <b>B</b> pads go to the <b>battery</b> and the <b>P</b> pads to whatever uses or charges the battery (Pack). Everything that consumes power (the rotator) and the charger connect to P+ and P−, never directly to the cells: that way the BMS protects them.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 46 · BMS P− → P− post',
      hacer: 'With a <b>black</b> wire, connect the BMS <b>P−</b> pad to the <b>P− post</b>.',
      cable: ['BMS:P-', 'PB:14-7', NEGRO], listo: () => llegaAPoste('BMS:P-'),
      conceptos: [C('The protected negative', 'P− goes through the BMS transistors (MOSFETs): when it detects a problem, it opens them and P− is disconnected from B−. That\'s why the circuit GND is taken from P−, not from B−.')],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 47 · Charger BAT → P+ post',
      hacer: 'With a <b>red</b> wire, connect the charger\'s <b>BAT (+)</b> pad to the <b>P+ post</b>.',
      cable: ['CHG:BAT', 'PB:14-4', ROJO], listo: () => con('CHG:BAT', 'BMS:P+'),
      conceptos: [
        C('Lesson from the real build', 'In the prototype, the charger\'s red wire was soldered to the <b>GND</b> pad instead of <b>BAT</b>. It had to be desoldered and moved. Before soldering, read the silkscreen on each pad. The VIN and GND pads next to the USB-C connector are the 5 V <b>input</b>: they aren\'t used.'),
      ],
    },
    {
      fase: '10 · Power board', titulo: 'Wire 48 · Charger GND → P− post',
      hacer: 'With a <b>black</b> wire, connect the charger\'s <b>GND (−)</b> pad to the <b>P− post</b>.',
      cable: ['CHG:GND', 'PB:14-7', NEGRO], listo: () => con('CHG:GND', 'BMS:P-'),
      conceptos: [C('Test without cells', 'In real life, test the charger before connecting it to the cells: with the USB-C plugged in, measure between BAT and GND. It should read <b>~12.6 V</b>. If it reads 4.2 V or 8.4 V, the charger is 1S or 2S and won\'t work.')],
    },
    {
      fase: '10 · Power board', titulo: 'Charge the battery',
      hacer: 'Click <b>plug in</b>, next to the charger\'s USB-C connector. The LED turns red while charging and green when done. In the simulation charging takes ~90 s.',
      accion: () => { if (!M.bat().usb) M.usbToggle(); },
      listo: () => M.bat().usb && M.bat().chgToPack && M.bat().on,
      pendiente: 'Waiting for you to plug in the charger (and for BAT and GND to reach P+ and P−)…',
      conceptos: [
        C('CC/CV charging', 'The charger first delivers <b>constant current</b> (CC, for example 1 A) while the voltage rises. When it reaches <b>12.6 V</b> it holds that voltage (CV) and the current drops by itself. When almost no current flows in, the battery is full.'),
        C('Runtime', 'With 3 cells of 3000 mAh, the pack stores ~33 Wh. The rotator uses ~2.6 W at 60 RPM (measured on the prototype), so it lasts about <b>12 hours</b>.'),
      ],
    },

    // ---------------- 11. Switch and 12 V to the circuit ----------------
    {
      fase: '11 · Switch and 12 V', titulo: 'Wire 49 · P+ post → switch',
      hacer: 'Leave the switch on <b>O</b>. With an <b>orange</b> wire, connect the <b>P+ post</b> to <b>leg 1</b> of the KCD1 switch.',
      cable: ['PB:14-4', 'SW:1', NARANJA], listo: () => con('SW:1', 'BMS:P+') || con('SW:2', 'BMS:P+'),
      conceptos: [C('Switch in series', 'The switch cuts the battery\'s <b>+</b>: on <b>O</b> its two legs are separated and nothing gets power; on <b>I</b> they\'re joined. The P+ post ends up with three wires: the BMS P+, the charger BAT and the switch wire. That way the battery can be charged with the rotator off.')],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Wire 50 · Switch → 12 V rail (J4 +)',
      hacer: 'With an <b>orange</b> wire, connect <b>leg 2</b> of the switch to the <b>bottom + rail</b> (the 12 V one, where VMOT is).',
      cable: ['SW:2', 'BP55', NARANJA], listo: () => (con('SW:2', 'DRV:VMOT') && con('SW:1', 'BMS:P+')) || (con('SW:1', 'DRV:VMOT') && con('SW:2', 'BMS:P+')),
      conceptos: [C('J4 on the final board', 'On the soldered electronics board, this wire goes to the <b>J4 +</b> terminal block (12 V input), and from there a trace carries the 12 V to the A4988\'s VMOT and the Nano\'s VIN.')],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Wire 51 · P− post → − rail (J4 −)',
      hacer: 'With a <b>black</b> wire, connect the <b>P− post</b> to the <b>bottom − rail</b>.',
      cable: ['PB:14-7', 'BN53', NEGRO], listo: () => con('BMS:P-', 'NANO:GND'),
      conceptos: [C('Common GND with the battery', 'Same as with the power supply: the battery\'s − (P−) joins the GND of the Nano and the driver. Without this connection, the driver doesn\'t understand the Nano\'s pulses.')],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Wire 52 · Nano VIN to 12 V',
      hacer: 'With an <b>orange</b> wire, connect the Nano\'s <b>VIN</b> pin (bottom row, next to GND) to the <b>bottom + rail</b> (12 V).',
      cable: ['j17', 'BP17', NARANJA], listo: () => con('NANO:VIN', 'SW:2') || con('NANO:VIN', 'SW:1'),
      conceptos: [
        C('VIN: the 6 to 21 V input', 'The Nano ESP32 has an internal regulator: on <b>VIN</b> it accepts 6 to 21 V and turns it into the 3.3 V it uses. With this wire, the rotator works <b>without the computer</b>. While the USB is still connected, the Nano picks the source by itself.'),
        C('VIN yes, 3V3 and VBUS never', 'The 12 V can only go in through <b>VIN</b>. If it reaches 3V3, VBUS or any D/A pin, the ESP32 burns. The simulator flags it as danger.'),
      ],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Turn the switch on',
      hacer: 'Click the <b>KCD1</b> switch to move it to <b>I</b>. The motor should turn with power from the battery.',
      accion: () => { if (!S.sw) M.kcdToggle(); },
      listo: () => !!(S.sw && S.mj && S.mj.motor.ok && con('DRV:VMOT', 'BMS:P+')),
      pendiente: 'Waiting for the motor to turn on battery power. If it doesn\'t, check the checklist below the assembly.',
      conceptos: [
        C('What the switch cuts', 'On <b>O</b> the motor and the Nano (if the USB isn\'t connected) have no power. The BMS and the charger sit before the switch: the battery can be charged with the rotator off.'),
        C('Before closing the case', 'Measure with the multimeter: P+ to P− ≈ 11–12.6 V; J4 + to J4 − the same with the switch on I and 0 V on O; Nano VIN ≈ 12 V. Make sure no bare wire touches another.'),
      ],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Disconnect the computer',
      hacer: 'The computer USB was only used to <b>upload the program</b> and power the Nano while you were building. Click <b>disconnect USB</b>, under the computer (or click the computer in the 3D view). The rotator should keep turning on the battery.',
      accion: () => { if (S.pcUsb !== false) M.pcUsbToggle(); },
      listo: () => !!(S.pcUsb === false && M.nanoOn() && S.mj && S.mj.motor.ok),
      pendiente: 'Waiting for you to disconnect the USB and for the rotator to keep turning. If the Nano turns off, check the VIN wire to the 12 V rail and the switch.',
      conceptos: [
        C('What the USB was for', 'Over USB the firmware is uploaded to the Nano and the Serial monitor is used. While you were building, it also gave the Nano 5 V. Once uploaded, the program stays stored in the ESP32\'s memory: the computer isn\'t needed for it to run.'),
        C('If you want to reprogram it', 'Connect the USB again. It can stay connected together with the battery: the Nano takes power from the appropriate source.'),
      ],
    },
    {
      fase: '11 · Switch and 12 V', titulo: 'Charging after use: USB to the charger, not the Nano',
      hacer: 'You\'re done using the rotator and it\'s time to charge it. Move the <b>KCD1</b> switch to <b>O</b> and click <b>plug in</b>, next to the USB-C of the <b>3S charger</b>. The Nano\'s USB stays disconnected.',
      accion: () => { if (S.sw) M.kcdToggle(); if (S.pcUsb !== false) M.pcUsbToggle(); if (!M.bat().usb) M.usbToggle(); },
      listo: () => !!(!S.sw && S.pcUsb === false && M.bat().usb && !M.bat().chgRev && M.bat().chgToPack),
      pendiente: 'Waiting for: switch on O, charger plugged in and Nano USB disconnected.',
      conceptos: [
        C('Two USB-C ports, two jobs', '<ul><li><b>Nano USB:</b> uploads the program (firmware) and opens the Serial monitor. Only used when programming.</li><li><b>3S charger USB:</b> takes 5 V and raises it to 12.6 V to charge the battery through P+ and P−. It\'s the one used day to day.</li></ul>If you mix up the cables, nothing serious happens: the Nano doesn\'t charge the battery and the charger doesn\'t program the Nano.'),
        C('Charging with the switch on O', 'The charger and the BMS are <b>before</b> the switch: the battery charges even with the rotator off. That way the motor doesn\'t use power while charging.'),
        C('Which charger to use', 'Use a wall charger of <b>5 V and at least 2 A</b> (a phone charger works). A computer USB port supplies less current: charging is slower or may cut out. Check your module\'s datasheet for how much input current it needs.'),
        C('The charger LED', 'Red while charging, green when the battery reaches 12.6 V. With empty cells, a full charge takes several hours. In the simulator it\'s sped up (~90 s).'),
      ],
    },
    {
      fase: 'Done!', titulo: 'Circuit complete',
      hacer: '<p>You built the complete, portable BioTilt Rotator: 52 wires, 4 programs, the 3S battery with its BMS and charger, and the key concepts of each part.</p><p><b>What now?</b> Build it in real life following the <b>BioTiltRotator_Replicate</b> project guide. Before powering on, check:</p><ul><li>Common GND between the battery (P−), the driver and the Nano.</li><li>VDD to 3.3 V and VMOT to 12 V (never the other way around).</li><li>The 12 V only goes into the Nano through VIN.</li><li>100 µF capacitor on VMOT.</li><li>Vref set for your motor.</li><li>Cells to the BMS in order: B−, B1, B2, B+.</li><li>The charger on P+ / P− (BAT to P+).</li><li>The motor is connected and disconnected only with the switch on O.</li><li>With the firmware uploaded, the rotator works without the computer.</li><li>To charge: switch on O and USB-C in the charger (5 V, 2 A), not in the Nano.</li></ul>',
      listo: () => true,
      conceptos: [
        C('Experiment', 'Try changing things and see what happens:<ul><li>Put MS2 to 3.3 V: the shaft turns slower than the display says.</li><li>Remove the A0 wire: the motor goes crazy.</li><li>Change <code>ACCELERATION_RPM_PER_SECOND</code> in <code>main.cpp</code> and save: the simulator rebuilds by itself.</li></ul>'),
      ],
    },
  ];

  // ------------------------------------------------------------------
  // State and drawing
  // ------------------------------------------------------------------
  const CLAVE = 'biotilt-tutorial-paso';
  let i = 0, st = {};
  try { i = Math.min(PASOS.length - 1, Math.max(0, parseInt(localStorage.getItem(CLAVE) || '0', 10) || 0)); } catch (e) { /* no storage */ }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const totalCables = PASOS.filter(p => p.cable).length;

  function ir(n) {
    i = Math.max(0, Math.min(PASOS.length - 1, n)); st = {};
    const p = PASOS[i];
    if (p.entrar) p.entrar(st);
    try { localStorage.setItem(CLAVE, String(i)); } catch (e) { /* no storage */ }
    dibujar(); revisar(true);
  }

  function dibujar() {
    const p = PASOS[i];
    $('tutFase').textContent = p.fase;
    $('tutNum').textContent = `Step ${i + 1} of ${PASOS.length}`;
    $('tutBar').style.width = (100 * i / (PASOS.length - 1)) + '%';
    $('tutTitulo').textContent = p.titulo;
    let hacer = p.hacer;
    if (p.cable && !p.cable[1].startsWith('PSU') && !p.cable[0].startsWith('PSU')) {
      const otro = p.cable.some(x => /^(CEL|BMS|CHG|SW|PB)/.test(x));
      hacer += `<p class="tut-sug">Suggestion: from <b>${esc(M.label(p.cable[0]))}</b> to <b>${esc(M.label(p.cable[1]))}</b>. ${otro ? 'On the perfboard use the indicated post: the pads aren\'t joined to each other.' : 'Any hole in the same column or rail also works.'}</p>`;
    }
    $('tutHacer').innerHTML = hacer;
    $('tutConceptos').innerHTML = (p.conceptos || []).map((c, k) =>
      `<details class="tut-concepto"${k === 0 ? ' open' : ''}><summary><span class="tut-chip">Concept</span>${esc(c.t)}</summary><div>${c.d}</div></details>`).join('');
    $('tutAnt').disabled = i === 0;
    const auto = p.cable || p.programa || p.accion;
    $('tutAuto').hidden = !auto;
    $('tutAuto').textContent = p.programa ? 'Load program' : 'Do it for me';
  }

  let ultimo = null;
  function revisar(forzar) {
    const p = PASOS[i];
    // Action steps stay done once completed (the step 1 motor stops between
    // revolutions, and that must not "undo" the step).
    if (!p.cable && p.listo(st)) st.hecho = true;
    const ok = !!p.listo(st) || !!st.hecho;
    const peligro = S.mj && S.mj.danger;
    const clave = ok + '|' + peligro + '|' + i;
    if (clave === ultimo && !forzar) return;
    ultimo = clave;
    const e = $('tutEstado');
    if (peligro) {
      e.className = 'tut-estado bad';
      e.innerHTML = '<b>Careful!</b> There is a dangerous connection (see the checklist below the assembly). In real life this would burn something: fix it before going on.';
    } else if (ok) {
      e.className = 'tut-estado ok';
      e.innerHTML = '<b>✓ Done.</b> ' + (p.logro || (p.cable ? 'Connection verified.' : 'You can continue.'));
    } else {
      e.className = 'tut-estado';
      e.textContent = p.pendiente || (p.cable ? 'Waiting for the wire…' : p.programa ? 'Waiting for you to load the program…' : 'Waiting…');
    }
    $('tutSig').disabled = !ok || i === PASOS.length - 1;
    $('tutSig').classList.toggle('pulse', ok && !peligro && i < PASOS.length - 1);
  }

  function hacerPorMi() {
    const p = PASOS[i];
    if (p.programa) { S.current = p.programa; const sel = $('src'); if (sel) sel.value = p.programa; post('/fw', p.programa); return; }
    if (p.accion) { p.accion(st); return; }
    if (p.cable) {
      if (p.listo(st)) return;
      const [a, b, color] = p.cable;
      if (!M.free(a) || !M.free(b)) { M.say(`The suggested hole is already taken. Make this wire yourself: ${M.label(a)} → ${M.label(b)} (or an equivalent hole).`, true); return; }
      M.addWire(a, b, color);
      M.say(`Wire connected: ${M.label(a)} → ${M.label(b)}.`);
    }
  }

  function pendiente() {
    // First wiring or program step that isn't done (informational steps are skipped).
    const n = PASOS.findIndex(p => (p.cable || p.programa) && !p.listo({}));
    ir(n === -1 ? PASOS.length - 1 : n);
  }

  $('tutAnt').onclick = () => ir(i - 1);
  $('tutSig').onclick = () => ir(i + 1);
  $('tutAuto').onclick = hacerPorMi;
  $('tutPend').onclick = pendiente;
  $('tutReset').onclick = () => {
    const b = $('tutReset');
    if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = 'Sure? This removes all wires'; setTimeout(() => { delete b.dataset.confirm; b.textContent = 'Start over'; }, 3000); return; }
    delete b.dataset.confirm; b.textContent = 'Start over';
    M.clearWires(); if (S.psu.on) M.psuToggle(); if (S.sw) M.kcdToggle(); if (M.bat().usb) M.usbToggle(); if (S.pcUsb === false) M.pcUsbToggle();
    if (S.current !== 'main.cpp') { S.current = 'main.cpp'; post('/fw', 'main.cpp'); }
    ir(0);
  };
  $('tutTotal').textContent = `${totalCables} wires · ${PASOS.length} steps`;

  M.onUpdate(() => revisar());
  setInterval(() => revisar(), 250);
  ir(i);
};
