// Armado guiado: lleva al usuario cable por cable, explica cada concepto y
// verifica cada paso mirando las conexiones eléctricas reales del montaje
// (no el agujero exacto: cualquier agujero equivalente sirve).
window.createTutorial = function (ctx) {
  'use strict';
  const { S, M, post, setPot } = ctx;
  const $ = id => document.getElementById(id);
  const con = (a, b) => M.inNet(a, b);
  const parDe = mot => ['1A', '1B', '2A', '2B'].find(o => con('MOT:' + mot, 'DRV:' + o));
  // ¿Hay un cable que sale de la columna `col` (filas f–j) y llega a la red de `nodo`?
  const cableDesdeColumna = (col, nodo) => S.wires.some(w =>
    [[w.a, w.b], [w.b, w.a]].some(([x, y]) => new RegExp('^[f-j]' + col + '$').test(x) && con(y, nodo)));

  // Los programas van en orden: paso1 → paso2 → paso3 → main. Un paso de programa queda
  // listo si ya cargaste ese programa o uno posterior (así "pendiente" no vuelve atrás).
  const ORDEN_FW = ['pasos/paso1_motor.cpp', 'pasos/paso2_potenciometro.cpp', 'pasos/paso3_display.cpp', 'main.cpp'];
  const yaCargado = prog => ORDEN_FW.indexOf(S.current) >= ORDEN_FW.indexOf(prog);
  const ROJO = '#e53935', NEGRO = '#212121', NARANJA = '#fb8c00', AMARILLO = '#fdd835', VERDE = '#43a047', AZUL = '#1e88e5', MORADO = '#8e24aa', BLANCO = '#f5f5f5';
  // ¿Ya se pasó a la batería? (entonces los cables de la fuente de laboratorio ya no hacen falta)
  const enBateria = () => S.wires.some(w => /^(CEL|BMS)/.test(w.a) || /^(CEL|BMS)/.test(w.b));
  const llegaAPoste = nodo => M.members(M.netRoot(nodo)).some(m => m.startsWith('PB:'));

  // ------------------------------------------------------------------
  // Pasos. Cada uno: fase, título, qué hacer, cable sugerido (para
  // "Hazlo por mí"), cómo saber si está listo y los conceptos clave.
  // ------------------------------------------------------------------
  const C = (t, d) => ({ t, d });
  const SEGMENTOS = [
    ['A', 'D5', 'a10', 11, 'la rayita de arriba'], ['B', 'D6', 'a9', 7, 'arriba a la derecha'], ['C', 'D7', 'a8', 4, 'abajo a la derecha'],
    ['D', 'D8', 'a7', 2, 'la rayita de abajo'], ['E', 'D9', 'a6', 1, 'abajo a la izquierda'], ['F', 'D10', 'a5', 10, 'arriba a la izquierda'],
    ['G', 'D11', 'a4', 5, 'la rayita del medio'], ['DP', 'D12', 'a3', 3, 'el punto decimal'],
  ];
  const DIGITOS = [['DIG1', 'D13', 'j3', 12], ['DIG2', 'A1', 'j7', 9], ['DIG3', 'A2', 'j8', 8], ['DIG4', 'A3', 'j9', 6]];

  const conceptoSegmento = {
    A: [C('Display de 7 segmentos', `Cada dígito son 7 LEDs con forma de rayita, llamados <b>a</b> a <b>g</b>, más el punto <b>dp</b>. Encendiendo algunos y otros no se dibujan los números:
<pre class="tut-code">   aaa
  f   b
   ggg
  e   c
   ddd  dp</pre>`),
      C('LED y resistencia limitadora', `Un LED es un diodo: deja pasar corriente en un solo sentido y emite luz. Si le das demasiada corriente se quema, por eso en la vida real se pone una <b>resistencia en serie</b> con cada segmento. Con la ley de Ohm: (3.3 V − 1.8 V del LED) / 1000 Ω ≈ <b>1.5 mA</b>, que es seguro para el pin. El simulador no la dibuja, pero en tu protoboard real úsala (470 Ω a 1 kΩ).`)],
    B: [C('Cátodo común', `En cada dígito, los 8 LEDs comparten su pata negativa: el <b>común</b> (cátodo). Un segmento se enciende cuando su pin está en <b>HIGH</b> y el común de su dígito está en <b>LOW</b>: así la corriente fluye del pin del segmento, a través del LED, hacia el común.`)],
    C: [C('Un cable por segmento', 'Cada pin del Nano (D5 a D12) controla el mismo segmento en los 4 dígitos a la vez. ¿Cómo muestra entonces números distintos en cada dígito? Lo verás al conectar los comunes (multiplexado).')],
    D: [C('Tabla de formas', 'En <code>main.cpp</code> la tabla <code>FORMA_NUMERO</code> dice qué segmentos encender para cada número. Por ejemplo, el 7 usa a, b y c: <code>{1, 1, 1, 0, 0, 0, 0}</code>.')],
    E: [C('Pines del display real', 'En un display real de 12 pines (5641AS o 3461AS), míralo de frente con los puntos abajo: los pines 1–6 están abajo (de izquierda a derecha) y los 7–12 arriba (de derecha a izquierda). El número de pin de cada segmento aparece en la instrucción de cada paso.')],
    F: [C('Revisa con calma', 'Los cables de segmento se cruzan fácilmente. Si en la vida real un número se ve "raro" (por ejemplo, un 2 que parece un 5), casi siempre hay dos segmentos intercambiados.')],
    G: [C('El signo menos', `El segmento <b>g</b> es la rayita del medio. El firmware lo usa solo para dibujar el signo <b>−</b> de las velocidades negativas y los guiones <code>----</code> cuando el motor está detenido: <code>FORMA_GUION = {0,0,0,0,0,0,1}</code>.`)],
    DP: [C('Punto decimal', 'El display muestra la velocidad con un decimal: <code>XX.X</code>. El firmware enciende el punto solo en el tercer dígito: <code>puntoDigito[i] = (i == 2)</code>.')],
  };
  const conceptoDigito = {
    DIG1: [C('El común del dígito 1', 'Ahora conectamos los comunes, uno por dígito. El firmware pone en <b>LOW</b> el común del dígito que quiere encender y en <b>HIGH</b> los otros tres.'),
      C('Lección del armado real', 'El dígito 1 es el que muestra el signo menos. Cuando se armó el prototipo real, este cable estaba mal puesto: el display mostraba solo 3 guiones y nunca el signo −. Los números positivos se veían bien, así que el error pasó desapercibido hasta probar velocidades negativas. Si te pasa, revisa el pin 12 del display → D13.')],
    DIG2: [C('Multiplexado', 'Los 4 dígitos comparten los mismos 8 cables de segmentos. El truco: encender <b>un dígito a la vez</b>, 2 ms cada uno. El ojo no alcanza a ver el cambio (persistencia de la visión) y parece que los 4 están encendidos juntos. Así se usan 12 pines en vez de 32.')],
    DIG3: [C('Corriente en el común', 'Cuando un dígito muestra un "8.", su común recibe la corriente de los 8 segmentos juntos. Por eso las resistencias de los segmentos son importantes: sin ellas, el pin del común tendría que soportar más corriente de la recomendada (~20 mA).')],
    DIG4: [C('Último dígito', 'Con este cable el display queda completo. El programa del paso 3 enciende un "8." en cada dígito al arrancar: si alguno no se ve, revisa su común.')],
  };

  const PASOS = [
    // ---------------- Antes de empezar ----------------
    {
      fase: 'Antes de empezar', titulo: 'Conoce la protoboard',
      hacer: `Pasa el cursor sobre los agujeros de la protoboard y fíjate en el globo que dice <b>con qué está conectado</b> cada uno. Cuando entiendas cómo se conectan las columnas y los rieles, pulsa <b>Siguiente</b>.
<p class="tut-tip">Para tender un cable: clic en un agujero y clic en otro. Para quitarlo: clic sobre el cable y tecla Supr (o doble clic).</p>`,
      listo: () => true,
      conceptos: [
        C('Protoboard', 'Es una placa para armar circuitos <b>sin soldar</b>. Por dentro tiene láminas de metal que unen grupos de agujeros:<ul><li>Cada <b>columna de 5 agujeros</b> (a–e, o f–j) está unida por dentro.</li><li>El <b>canal del medio</b> separa a–e de f–j: no están unidas.</li><li>Los <b>rieles</b> horizontales (+ rojo y − azul) recorren todo el largo y se usan para repartir la alimentación.</li></ul>'),
        C('Circuito cerrado', 'La corriente eléctrica necesita un camino de <b>ida y vuelta</b>: sale del + de una fuente, pasa por el componente y vuelve al −. Si el camino se corta en cualquier punto, no circula nada.'),
      ],
    },
    {
      fase: 'Antes de empezar', titulo: 'Conoce las piezas',
      hacer: 'Mira el montaje: el Nano ESP32 y el driver A4988 ya están insertados en la protoboard. El motor, la fuente, el potenciómetro y el display están alrededor. Pulsa <b>Siguiente</b> para empezar a cablear.',
      listo: () => true,
      conceptos: [
        C('Arduino Nano ESP32', 'Es el <b>cerebro</b>: ejecuta el programa. Funciona a <b>3.3 V</b>: sus pines dan 3.3 V (HIGH) o 0 V (LOW), y se dañan si reciben 5 V o 12 V.'),
        C('Driver A4988', 'El Nano no puede mover el motor directamente porque sus pines dan muy poca corriente. El driver recibe <b>pulsos</b> del Nano y entrega a las bobinas la corriente de la fuente de 12 V.'),
        C('Motor paso a paso NEMA 17', 'Gira a saltitos precisos llamados <b>pasos</b>: 200 por vuelta (1.8° cada uno). Tiene 2 bobinas y 4 cables.'),
        C('Las dos "partes" del circuito', '<b>Lógica</b> (3.3 V, poca corriente): Nano, señales, potenciómetro, display.<br><b>Potencia</b> (12 V, más corriente): fuente y motor.<br>El driver está en medio y une ambas partes. Mezclarlas por error es la forma más común de quemar algo.'),
      ],
    },

    // ---------------- 1. Alimentación de la lógica ----------------
    {
      fase: '1 · Alimentación (3.3 V)', titulo: 'Cable 1 · 3.3 V del Nano al riel +',
      hacer: 'Con un cable <b>rojo</b>, une el pin <b>3V3</b> del Nano con el <b>riel superior +</b>.',
      cable: ['i4', 'TP2', ROJO], listo: () => con('NANO:3V3', 'RAIL_TP'),
      logro: 'Ahora todo el riel superior + tiene 3.3 V disponibles.',
      conceptos: [
        C('Voltaje', 'Es la "presión" que empuja la corriente, y se mide en voltios (V). El pin <b>3V3</b> del Nano entrega 3.3 V, que vamos a repartir por el riel + para alimentar el driver y el potenciómetro.'),
        C('Colores de cables', 'Los cables son todos iguales por dentro, pero usar colores ayuda a no equivocarse. Convención de este proyecto: <b>rojo</b> = 3.3 V, <b>negro</b> = GND, <b>naranja</b> = 12 V del motor.'),
      ],
    },
    {
      fase: '1 · Alimentación (3.3 V)', titulo: 'Cable 2 · GND del Nano al riel −',
      hacer: 'Con un cable <b>negro</b>, une un pin <b>GND</b> del Nano con el <b>riel superior −</b>.',
      cable: ['a14', 'TN14', NEGRO], listo: () => con('NANO:GND', 'RAIL_TN'),
      conceptos: [
        C('GND (tierra)', 'Es el punto de <b>0 V</b>: la referencia desde la que se miden todos los voltajes. Cuando decimos "3.3 V", queremos decir "3.3 V más que GND". También es el camino de vuelta de la corriente.'),
      ],
    },
    {
      fase: '1 · Alimentación (3.3 V)', titulo: 'Cable 3 · Une los dos rieles −',
      hacer: 'Con un cable <b>negro</b>, une el <b>riel superior −</b> con el <b>riel inferior −</b> (por ejemplo, en el extremo derecho).',
      cable: ['TN62', 'BN62', NEGRO], listo: () => con('RAIL_TN', 'RAIL_BN'),
      conceptos: [
        C('Los rieles no están unidos entre sí', 'El riel de arriba y el de abajo son independientes. Uniendo los dos rieles − tienes GND disponible arriba y abajo.<br><br><b>En la vida real:</b> algunas protoboards largas tienen los rieles <b>cortados a la mitad</b> (se nota porque la línea roja o azul se interrumpe). Si te pasa, pon un cable puente entre las dos mitades.'),
      ],
    },

    // ---------------- 2. Driver: parte lógica ----------------
    {
      fase: '2 · Driver A4988', titulo: 'Cable 4 · VDD del driver a 3.3 V',
      hacer: 'Con un cable <b>rojo</b>, une el pin <b>VDD</b> del A4988 (fila de abajo del driver) con el <b>riel superior +</b> (3.3 V).',
      cable: ['i32', 'TP35', ROJO], listo: () => con('DRV:VDD', 'NANO:3V3'),
      conceptos: [
        C('Dos alimentaciones en el driver', 'El A4988 tiene dos entradas de energía que no se deben confundir:<ul><li><b>VDD</b>: alimenta su "cerebro" con <b>3.3 V</b> (la lógica).</li><li><b>VMOT</b>: la energía para el motor, entre <b>8 y 35 V</b> (aquí 12 V).</li></ul>Si pones 12 V en VDD, el driver se quema al instante.'),
      ],
    },
    {
      fase: '2 · Driver A4988', titulo: 'Cable 5 · GND del driver',
      hacer: 'Con un cable <b>negro</b>, une el <b>GND</b> que está junto a VDD (abajo a la derecha del driver) con el <b>riel inferior −</b>.',
      cable: ['i33', 'BN33', NEGRO], listo: () => con('DRV:GND', 'NANO:GND'),
      conceptos: [
        C('GND común', 'Para que el driver entienda los pulsos del Nano, ambos deben medir sus voltajes desde el <b>mismo 0 V</b>. Sin un GND compartido, un "HIGH" del Nano no significa nada para el driver: es como si dos personas midieran alturas desde pisos distintos.'),
      ],
    },
    {
      fase: '2 · Driver A4988', titulo: 'Cable 6 · Puente RESET ↔ SLEEP',
      hacer: 'Con un cable corto, une el pin <b>RST</b> con el pin <b>SLP</b> del driver (fila de arriba, uno al lado del otro).',
      cable: ['b30', 'b31', ROJO], listo: () => con('DRV:RST', 'DRV:SLP'),
      conceptos: [
        C('Pines "activos en bajo"', 'RESET y SLEEP hacen su función cuando están en <b>LOW</b>: en LOW el driver se reinicia o se duerme. Para que funcione normal, ambos deben quedar en <b>HIGH</b>.'),
        C('Pin flotante', 'Un pin que no está conectado a nada queda "flotando": capta ruido y su nivel cambia al azar. Si RESET queda al aire, el driver puede reiniciarse solo y el motor no se mueve.'),
      ],
    },
    {
      fase: '2 · Driver A4988', titulo: 'Cable 7 · SLEEP a 3.3 V',
      hacer: 'Con un cable <b>rojo</b>, une el pin <b>SLP</b> (o el RST, que ya están unidos) con el <b>riel superior +</b>.',
      cable: ['a31', 'TP31', ROJO], listo: () => con('DRV:SLP', 'NANO:3V3'),
      conceptos: [
        C('Asegurar un HIGH', 'Muchas placas A4988 traen una resistencia interna (pull-up) que deja SLEEP en HIGH, pero no todas. Con este cable, RESET y SLEEP quedan en HIGH en cualquier placa y el driver está siempre <b>despierto</b>.'),
      ],
    },
    {
      fase: '2 · Driver A4988', titulo: 'Cable 8 · MS1 a 3.3 V (medio paso)',
      hacer: 'Con un cable <b>rojo</b>, une el pin <b>MS1</b> del driver con el <b>riel superior +</b>. Deja <b>MS2 y MS3 sin conectar</b>.',
      cable: ['a27', 'TP27', ROJO],
      listo: () => con('DRV:MS1', 'NANO:3V3') && !con('DRV:MS2', 'NANO:3V3') && !con('DRV:MS3', 'NANO:3V3'),
      conceptos: [
        C('Micropasos', `El A4988 puede dividir cada paso del motor en partes más chicas para que gire más suave. Se elige con MS1, MS2 y MS3:
<table class="tut-tabla"><tr><th>MS1</th><th>MS2</th><th>MS3</th><th>Modo</th><th>Pulsos/vuelta</th></tr>
<tr><td>—</td><td>—</td><td>—</td><td>paso completo</td><td>200</td></tr>
<tr class="act"><td>3.3 V</td><td>—</td><td>—</td><td>1/2 paso</td><td>400</td></tr>
<tr><td>3.3 V</td><td>3.3 V</td><td>—</td><td>1/8 paso</td><td>1600</td></tr>
<tr><td>3.3 V</td><td>3.3 V</td><td>3.3 V</td><td>1/16 paso</td><td>3200</td></tr></table>`),
        C('El hardware y el código deben coincidir', 'El firmware supone medio paso: <code>const int MICROPASOS = 2;</code><br>Si cableas 1/16, el motor recibe los mismos pulsos pero cada uno avanza 8 veces menos: el display dice 60 RPM y el eje gira a 7.5 RPM. Esto pasó de verdad durante las pruebas del prototipo.'),
      ],
    },

    // ---------------- 3. Señales de control ----------------
    {
      fase: '3 · Señales de control', titulo: 'Cable 9 · STEP ← D2',
      hacer: 'Con un cable <b>amarillo</b>, une el pin <b>D2</b> del Nano con el pin <b>STEP</b> del driver.',
      cable: ['b13', 'b32', AMARILLO], listo: () => con('DRV:STEP', 'NANO:D2'),
      conceptos: [
        C('Pulsos', 'Un pulso es un cambio rápido LOW → HIGH → LOW. Cada vez que STEP pasa de LOW a HIGH, el driver avanza el motor <b>un micropaso</b>. Más pulsos por segundo = más velocidad.'),
        C('De RPM a pulsos', 'Para 30 RPM con medio paso: 30 vueltas/min × 400 pulsos/vuelta ÷ 60 s = <b>200 pulsos por segundo</b>. En el código:<pre class="tut-code">float pulsosPorSegundo = fabs(rpm) * PASOS_POR_VUELTA / 60.0;</pre>'),
      ],
    },
    {
      fase: '3 · Señales de control', titulo: 'Cable 10 · DIR ← D3',
      hacer: 'Con un cable <b>azul</b>, une el pin <b>D3</b> del Nano con el pin <b>DIR</b> del driver.',
      cable: ['a12', 'b33', AZUL], listo: () => con('DRV:DIR', 'NANO:D3'),
      conceptos: [
        C('Dirección', 'DIR no son pulsos sino un <b>nivel fijo</b>: HIGH = sentido horario, LOW = antihorario. El firmware lo decide según el signo de la velocidad:<pre class="tut-code">digitalWrite(PIN_DIR, rpm > 0 ? HIGH : LOW);</pre>'),
      ],
    },
    {
      fase: '3 · Señales de control', titulo: 'Cable 11 · EN ← D4',
      hacer: 'Con un cable <b>verde</b>, une el pin <b>D4</b> del Nano con el pin <b>EN</b> del driver.',
      cable: ['c11', 'b26', VERDE], listo: () => con('DRV:EN', 'NANO:D4'),
      conceptos: [
        C('ENABLE (activo en bajo)', 'Con EN en <b>LOW</b>, el driver manda corriente a las bobinas. Con EN en <b>HIGH</b> las apaga y el eje queda suelto. El firmware lo deja en LOW desde el inicio: <code>digitalWrite(PIN_EN, LOW);</code>'),
        C('Torque de retención', 'Con EN en LOW, el motor mantiene su posición aunque esté detenido (si intentas girarlo con la mano, se resiste). Por eso un stepper se calienta un poco aunque no gire: es normal.'),
      ],
    },

    // ---------------- 4. Potencia (12 V) ----------------
    {
      fase: '4 · Potencia (12 V)', titulo: 'Cable 12 · − de la fuente al riel −',
      hacer: 'La fuente debe estar <b>apagada</b>. Con un cable <b>negro</b>, une el borne <b>−</b> de la fuente con el <b>riel inferior −</b>.',
      cable: ['PSU:-', 'BN59', NEGRO], listo: () => con('PSU:-', 'NANO:GND') || enBateria(),
      conceptos: [
        C('Regla de oro: cablear sin energía', 'En la vida real, conecta y desconecta cables siempre con la fuente <b>apagada</b>. Un cable que roza el lugar equivocado con la fuente encendida puede quemar el driver o el Nano en un instante.'),
        C('GND común también con la fuente', 'El − de la fuente se une al mismo GND del Nano y del driver. Así, todo el circuito comparte una sola referencia de 0 V.'),
      ],
    },
    {
      fase: '4 · Potencia (12 V)', titulo: 'Cable 13 · VMOT al riel + inferior',
      hacer: 'Con un cable <b>naranja</b>, une el pin <b>VMOT</b> del driver (abajo a la izquierda) con el <b>riel inferior +</b>. Ese riel será el de <b>12 V</b>.',
      cable: ['i26', 'BP26', NARANJA], listo: () => con('DRV:VMOT', 'RAIL_BP'),
      conceptos: [
        C('El riel de 12 V', 'Desde ahora, el riel inferior + llevará 12 V. <b>Nunca</b> conectes ahí nada del lado lógico (Nano, VDD, potenciómetro, display): se quemaría. El simulador te avisará si pasa.'),
        C('Condensador en VMOT (vida real)', 'Pon un condensador electrolítico de <b>100 µF</b> (25 V o más) entre VMOT y GND, lo más cerca del driver posible y con la pata marcada con − en GND. Absorbe los picos de voltaje que genera el motor y protege al A4988.'),
      ],
    },
    {
      fase: '4 · Potencia (12 V)', titulo: 'Cable 14 · GND de potencia del driver',
      hacer: 'Con un cable <b>negro</b>, une el pin <b>GND</b> que está junto a VMOT con el <b>riel inferior −</b>.',
      cable: ['i27', 'BN27', NEGRO], listo: () => cableDesdeColumna(27, 'NANO:GND'),
      conceptos: [
        C('Camino de retorno', 'La corriente del motor sale del + de la fuente, pasa por VMOT y las bobinas, y <b>vuelve</b> por este GND hasta el − de la fuente. Los dos GND del A4988 están unidos dentro de la placa, pero conviene que la corriente del motor use el GND que está junto a VMOT.'),
      ],
    },
    {
      fase: '4 · Potencia (12 V)', titulo: 'Cable 15 · + de la fuente al riel + inferior',
      hacer: 'Con un cable <b>rojo</b>, une el borne <b>+</b> de la fuente con el <b>riel inferior +</b>. No enciendas la fuente todavía.',
      cable: ['PSU:+', 'BP61', ROJO], listo: () => con('PSU:+', 'DRV:VMOT') || enBateria(),
      conceptos: [
        C('Interruptor (vida real)', 'En el prototipo real se puso un interruptor basculante (I/O) <b>en serie</b> en este cable: el + de la fuente va a una pata del interruptor y la otra pata va al riel. En "O" el motor queda sin energía, aunque el Nano siga encendido por USB.'),
        C('Leer un interruptor con el multímetro', 'Para saber qué patas usa, pon el multímetro en continuidad (el símbolo ·)))): el par que <b>pita solo en la posición I</b> es el interruptor. Si dos patas pitan siempre, están unidas por dentro.'),
      ],
    },

    // ---------------- 5. Motor ----------------
    {
      fase: '5 · Motor', titulo: 'Carga el programa del paso 1',
      hacer: 'Elige el programa <b>pasos/paso1_motor.cpp</b> con el botón de abajo (o en el selector de arriba a la derecha). Este programa da una vuelta en cada sentido, una y otra vez.',
      programa: 'pasos/paso1_motor.cpp', listo: () => yaCargado('pasos/paso1_motor.cpp'),
      conceptos: [
        C('Compilar y cargar', 'El código en C++ que escribes se <b>compila</b> (se traduce a instrucciones del microcontrolador) y se <b>carga</b> en el Nano por USB. Con el Nano real, el comando es:<pre class="tut-code">pio run -e paso1 -t upload</pre>El simulador hace lo mismo, pero ejecuta el programa en tu computador.'),
        C('Probar por partes', 'Antes de usar el programa completo, conviene probar cada pieza por separado. Si algo falla, sabes exactamente dónde buscar.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Cable 16 · Bobina A, primer cable',
      hacer: 'Con un cable <b>negro</b>, une el cable <b>A+</b> del motor con el pin <b>1A</b> del driver.',
      cable: ['j30', 'MOT:A+', NEGRO], listo: () => ['1A', '1B'].includes(parDe('A+')),
      conceptos: [
        C('Bobinas', 'Por dentro, el motor tiene <b>2 bobinas</b> (alambre de cobre enrollado). Cada bobina tiene 2 cables: <b>A+/A−</b> y <b>B+/B−</b>. El driver tiene un par de salidas por bobina: <b>1A/1B</b> y <b>2A/2B</b>.'),
        C('Identificar los pares con el multímetro', 'En un motor real los colores varían. Con el multímetro en <b>Ω</b> (200) y el motor suelto, mide entre dos cables:<ul><li><b>Pocos ohms</b> (≈2–5 Ω) → son la misma bobina.</li><li><b>OL o "1"</b> → son bobinas distintas.</li></ul>Las dos bobinas deben marcar casi lo mismo. En el multímetro, el orden de las puntas no importa para medir Ω.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Cable 17 · Bobina A, segundo cable',
      hacer: 'Con un cable <b>verde</b>, une el cable <b>A−</b> del motor con el pin <b>1B</b> del driver.',
      cable: ['j31', 'MOT:A-', VERDE],
      listo: () => { const a = parDe('A+'), b = parDe('A-'); return !!a && !!b && a !== b && a[0] === b[0]; },
      conceptos: [
        C('Un par por bobina', 'Los dos cables de una misma bobina deben ir al <b>mismo par</b> del driver (1A y 1B). Si se reparten entre pares distintos, el motor solo vibra y zumba.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Cable 18 · Bobina B, primer cable',
      hacer: 'Con un cable <b>rojo</b>, une el cable <b>B+</b> del motor con el pin <b>2A</b> del driver.',
      cable: ['j29', 'MOT:B+', ROJO], listo: () => ['2A', '2B'].includes(parDe('B+')),
      conceptos: [
        C('¿Y si invierto una bobina?', 'Si cambias el orden de los cables de una bobina (por ejemplo, A+ en 1B y A− en 1A), el motor funciona igual pero gira al revés. No se daña nada.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Cable 19 · Bobina B, segundo cable',
      hacer: 'Con un cable <b>azul</b>, une el cable <b>B−</b> del motor con el pin <b>2B</b> del driver.',
      cable: ['j28', 'MOT:B-', AZUL],
      listo: () => { const a = parDe('B+'), b = parDe('B-'); return !!a && !!b && a !== b && a[0] === b[0]; },
      conceptos: [
        C('Nunca con la fuente encendida', 'En la vida real, <b>no conectes ni desconectes el motor con la fuente encendida</b>. Al cortar la corriente de una bobina se produce un pico de voltaje que puede quemar el A4988.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: 'Enciende la fuente a 12 V',
      hacer: 'Haz clic en la fuente: elige <b>12V</b> y pulsa el interruptor para <b>encenderla</b>.',
      accion: () => { M.psuSet(12); if (!S.psu.on) M.psuToggle(); },
      listo: () => S.psu.on && S.psu.v === 12,
      conceptos: [
        C('¿12 V para un motor de 4 V?', 'Un motor puede decir "4.25 V, 1 A" y aun así alimentarse con 12 V. El A4988 no entrega el voltaje directo: <b>limita la corriente</b>. Prende y apaga la corriente miles de veces por segundo para que nunca supere el límite.'),
        C('Vref: el límite de corriente', 'El límite se ajusta con el <b>trimpot</b> (un potenciómetro miniatura) del A4988, midiendo el voltaje <b>Vref</b> entre su tornillito y GND:<ul><li>A4988 genérico (resistencias R100): I ≈ Vref / 0.8</li><li>Pololu (R068): I ≈ Vref / 0.544</li></ul>Apunta a ~70 % de la corriente del motor. Para un motor de 1 A, un Vref de <b>0.45 V</b> es seguro con cualquier placa.'),
      ],
    },
    {
      fase: '5 · Motor', titulo: '¡Mira girar el motor!',
      hacer: 'Si todo está bien, el motor gira una vuelta en cada sentido. Mira también el <b>osciloscopio</b> (más abajo): D2 muestra los pulsos y D3 cambia de nivel con cada cambio de sentido.',
      listo: () => !!(S.mj && S.mj.motor.ok && S.tele && S.tele.half > 0),
      pendiente: 'Esperando a que el motor gire. Si no gira, revisa la lista de revisión bajo el montaje.',
      conceptos: [
        C('Osciloscopio', 'Es un instrumento que dibuja cómo cambia un voltaje en el tiempo. Aquí muestra la onda cuadrada de STEP: el tiempo en HIGH más el tiempo en LOW es el <b>periodo</b> de cada pulso. Con 1250 µs + 1250 µs = 2500 µs, salen 400 pulsos/s = 1 vuelta por segundo.'),
        C('Si en la vida real zumba y vibra', 'El motor está <b>perdiendo pasos</b>. Revisa primero que los 4 cables del motor hagan buen contacto (mide 1A–1B y 2A–2B directamente en los pines del driver: ≈ 4–5 Ω). Si están bien, sube un poco el Vref.'),
      ],
    },

    // ---------------- 6. Potenciómetro ----------------
    {
      fase: '6 · Potenciómetro', titulo: 'Carga el programa del paso 2',
      hacer: 'Elige el programa <b>pasos/paso2_potenciometro.cpp</b>. Ahora la perilla controla la velocidad. Ojo: el motor se moverá de forma rara hasta que conectes el potenciómetro, y eso es esperado.',
      programa: 'pasos/paso2_potenciometro.cpp', listo: () => yaCargado('pasos/paso2_potenciometro.cpp'),
      conceptos: [
        C('A0 flotando', 'Sin el potenciómetro, el pin A0 no está conectado a nada: queda <b>flotante</b> y la lectura salta sola, como una antena captando ruido. Por eso el motor cambia de velocidad al azar.'),
      ],
    },
    {
      fase: '6 · Potenciómetro', titulo: 'Cable 20 · Potenciómetro: GND',
      hacer: 'Con un cable <b>negro</b>, une la pata <b>izquierda (GND)</b> del potenciómetro con el <b>riel superior −</b>.',
      cable: ['d44', 'TN50', NEGRO], listo: () => con('POT:GND', 'NANO:GND'),
      conceptos: [
        C('Potenciómetro', 'Es una resistencia con una tercera pata (el <b>cursor</b>) que se desliza sobre ella al girar la perilla. Las patas de los extremos van a 3.3 V y GND, y la del medio entrega un voltaje intermedio.'),
      ],
    },
    {
      fase: '6 · Potenciómetro', titulo: 'Cable 21 · Potenciómetro: 3.3 V',
      hacer: 'Con un cable <b>rojo</b>, une la pata <b>derecha (VCC)</b> del potenciómetro con el <b>riel superior +</b> (3.3 V).',
      cable: ['d46', 'TP51', ROJO], listo: () => con('POT:VCC', 'NANO:3V3'),
      conceptos: [
        C('Siempre 3.3 V, nunca 5 V ni 12 V', 'El cursor puede llegar al voltaje del extremo, y ese voltaje entra al pin A0. El ADC del ESP32 solo acepta hasta 3.3 V: con más, el pin se daña.'),
      ],
    },
    {
      fase: '6 · Potenciómetro', titulo: 'Cable 22 · Cursor → A0',
      hacer: 'Con un cable <b>morado</b>, une la pata <b>del medio (cursor)</b> del potenciómetro con el pin <b>A0</b> del Nano.',
      cable: ['e45', 'j6', MORADO], listo: () => con('POT:SIG', 'NANO:A0'),
      conceptos: [
        C('Divisor de tensión', 'El potenciómetro divide los 3.3 V en dos partes. Con la perilla al centro, el cursor entrega ~1.65 V; en un extremo 0 V y en el otro 3.3 V.'),
        C('ADC (conversor analógico-digital)', '<code>analogRead(A0)</code> mide ese voltaje y lo convierte en un número. Con 12 bits: <b>0 V → 0</b> y <b>3.3 V → 4095</b> (2¹² − 1). Luego una regla de tres lo convierte en RPM:<pre class="tut-code">float rpm = -60.0 + (lectura / 4095.0) * 120.0;</pre>'),
      ],
    },
    {
      fase: '6 · Potenciómetro', titulo: 'Gira la perilla',
      hacer: 'Arrastra la perilla del potenciómetro (en el montaje o en el panel frontal) de un extremo al otro. Mira cómo cambian la velocidad, el sentido y la lectura en el <b>Monitor serie</b>.',
      entrar: st => { st.potInicio = S.pot; },
      accion: () => setPot(S.pot > 2048 ? 400 : 3700),
      listo: st => Math.abs(S.pot - (st.potInicio ?? S.pot)) > 1000,
      conceptos: [
        C('Zona muerta', 'Cerca del centro, el firmware trata cualquier velocidad menor a 1 RPM como 0. Sin esto sería casi imposible detener el motor, porque la lectura siempre "baila" un poco por el ruido.'),
        C('Ruido del ADC', 'Aunque nadie toque la perilla, la lectura varía unas pocas unidades. El programa principal promedia 4 lecturas e ignora cambios menores a 40 (<b>histéresis</b>).'),
      ],
    },

    // ---------------- 7. Display ----------------
    {
      fase: '7 · Display', titulo: 'Carga el programa del paso 3',
      hacer: 'Elige el programa <b>pasos/paso3_display.cpp</b>. Este programa muestra en el display la velocidad que marca la perilla, sin mover el motor.',
      programa: 'pasos/paso3_display.cpp', listo: () => yaCargado('pasos/paso3_display.cpp'),
      conceptos: [
        C('Probar el display aparte', 'El display necesita 12 cables y es fácil equivocarse. Probarlo solo (sin el motor) permite encontrar un cable mal puesto mirando qué segmento o dígito no enciende.'),
      ],
    },
    ...SEGMENTOS.map(([seg, pin, hoyo, pinDisplay, donde], i) => ({
      fase: '7 · Display', titulo: `Cable ${23 + i} · Segmento ${seg} ← ${pin}`,
      hacer: `Con un cable <b>verde</b>, une el pin <b>${pin}</b> del Nano con el segmento <b>${seg}</b> del display (${donde}). En un display real de 12 pines es el <b>pin ${pinDisplay}</b>.`,
      cable: [hoyo, 'DSP:' + seg, VERDE], listo: () => con('DSP:' + seg, 'NANO:' + pin),
      conceptos: conceptoSegmento[seg],
    })),
    ...DIGITOS.map(([dig, pin, hoyo, pinDisplay], i) => ({
      fase: '7 · Display', titulo: `Cable ${31 + i} · Dígito ${i + 1} ← ${pin}`,
      hacer: `Con un cable <b>morado</b>, une el pin <b>${pin}</b> del Nano con el común <b>${dig}</b> del display. En un display real de 12 pines es el <b>pin ${pinDisplay}</b>${i === 0 ? ' (arriba a la izquierda, mirándolo de frente con los puntos abajo)' : ''}.`,
      cable: [hoyo, 'DSP:' + dig, MORADO], listo: () => con('DSP:' + dig, 'NANO:' + pin),
      conceptos: conceptoDigito[dig],
    })),

    // ---------------- 8. Todo junto ----------------
    {
      fase: '8 · Todo junto', titulo: 'Carga el programa completo',
      hacer: 'Elige <b>main.cpp</b>: junta el motor, la perilla y el display, y agrega la rampa de aceleración y los comandos por el Monitor serie.',
      programa: 'main.cpp', listo: () => yaCargado('main.cpp'),
      conceptos: [
        C('Programa no bloqueante', 'En los pasos 1 y 3 se usó <code>delay()</code>, que congela todo el programa. Si el programa completo hiciera eso, el display se apagaría mientras el motor espera. Por eso <code>main.cpp</code> usa <code>micros()</code>: en cada vuelta de <code>loop()</code>, cada tarea revisa si ya le toca actuar y, si no, deja pasar a la siguiente.'),
        C('setup() y loop()', '<code>setup()</code> se ejecuta una sola vez al encender (o al apretar RESET). <code>loop()</code> se repite para siempre, miles de veces por segundo.'),
      ],
    },
    {
      fase: '8 · Todo junto', titulo: 'Prueba el signo menos',
      hacer: 'Gira la perilla hacia la <b>izquierda</b> y espera a que el motor acelere. El primer dígito del display debe mostrar el signo <b>−</b> y el motor debe girar al revés.',
      accion: () => setPot(300),
      listo: () => { const d = (S.mj && S.mj.disp) || []; return S.current === 'main.cpp' && d.slice(0, 8).join('') === '00000010'; },
      pendiente: 'Esperando el signo − en el primer dígito…',
      conceptos: [
        C('Rampa de aceleración', 'El motor no salta de una velocidad a otra: cambia <b>20 RPM por segundo</b> (de 0 a 60 en 3 s). Si saltara de golpe, perdería pasos y agitaría bruscamente los tubos. Para invertir el sentido, la velocidad baja hasta 0 y luego sube hacia el otro lado.'),
      ],
    },
    {
      fase: '8 · Todo junto', titulo: 'Usa el Monitor serie',
      hacer: 'En el <b>Monitor serie</b> (más abajo), escribe <code>30</code> y pulsa Enviar. El motor irá a 30 RPM aunque la perilla marque otra cosa. Escribe <code>0</code> para detenerlo. Si vuelves a mover la perilla, ella retoma el control.',
      listo: () => true,
      conceptos: [
        C('Comunicación serie', 'El Nano y el computador se mandan texto por el cable USB, letra por letra. Ambos deben usar la misma velocidad: <b>115200 baudios</b>. Al recibir un Enter, el firmware convierte el texto en número con <code>toFloat()</code>.'),
      ],
    },

    // ---------------- 9. Batería 3S ----------------
    {
      fase: '9 · Batería 3S', titulo: 'Conoce la batería',
      hacer: 'Hasta ahora el motor usó la fuente de laboratorio. Para que el rotador sea <b>portátil</b>, la reemplazarás por 3 celdas 18650, un BMS y un cargador USB-C. Abajo a la izquierda del montaje están las <b>3 celdas</b>, la <b>placa preperforada</b>, el <b>cargador</b>, el <b>BMS</b> y el <b>interruptor KCD1</b>. Pulsa <b>Siguiente</b>.',
      listo: () => true,
      conceptos: [
        C('Celda 18650', 'Es una pila de litio recargable de 18 mm × 65 mm. Su voltaje cambia con la carga: <b>4,2 V</b> llena, <b>3,7 V</b> a media carga y <b>3,0 V</b> vacía. Nunca debe bajar de ~2,5 V ni pasar de 4,2 V: por eso se usa un BMS.'),
        C('¿Por qué 3 en serie (3S)?', 'En serie, los voltajes se suman: 3 × 3,7 V = <b>11,1 V</b> (12,6 V llena, 9 V vacía). El A4988 necesita <b>al menos 8 V</b> en VMOT, así que 2 celdas (7,4 V) no alcanzan y 3 sí. Por la misma razón el cargador debe ser <b>3S</b>: entrega 12,6 V, el máximo del pack.'),
        C('Seguridad con litio', 'Una celda en cortocircuito entrega decenas de amperes: se calienta, se hincha y puede incendiarse. Arma todo con las celdas <b>fuera del portapilas</b> y conéctalas al final. El simulador te avisa si unes los dos bornes de una celda.'),
      ],
    },
    {
      fase: '9 · Batería 3S', titulo: 'Cable 35 · Celda 1 + → Celda 2 −',
      hacer: 'Con un cable <b>blanco</b> (en la vida real, una tira de níquel o el portapilas), une el borne <b>+</b> de la <b>celda 1</b> con el borne <b>−</b> de la <b>celda 2</b>.',
      cable: ['CEL1:+', 'CEL2:-', BLANCO], listo: () => con('CEL1:+', 'CEL2:-'),
      conceptos: [
        C('Conexión en serie', 'En serie, el + de una celda va al − de la siguiente. La corriente pasa por todas una tras otra y los voltajes se suman. Si unieras + con + (en paralelo), el voltaje seguiría siendo 3,7 V.'),
      ],
    },
    {
      fase: '9 · Batería 3S', titulo: 'Cable 36 · Celda 2 + → Celda 3 −',
      hacer: 'Con otro cable <b>blanco</b>, une el borne <b>+</b> de la <b>celda 2</b> con el borne <b>−</b> de la <b>celda 3</b>. Mira el voltaje del pack sobre las celdas.',
      cable: ['CEL2:+', 'CEL3:-', BLANCO], listo: () => con('CEL2:+', 'CEL3:-'),
      logro: 'Pack 3S armado: entre el − de la celda 1 y el + de la celda 3 hay ~11 V.',
      conceptos: [
        C('Celdas parejas', 'Usa celdas del mismo modelo y con carga parecida (mide cada una: no deberían diferir más de 0,1 V). En el prototipo se mezcló una celda de 2400 mAh con dos de 3600 mAh: funciona, pero la más chica se descarga primero y limita la autonomía.'),
      ],
    },
    {
      fase: '9 · Batería 3S', titulo: 'Desconecta la fuente de laboratorio',
      hacer: 'Apaga la fuente y <b>quita sus dos cables</b> (+ y −). Desde ahora los 12 V vendrán de la batería.',
      accion: () => { if (S.psu.on) M.psuToggle(); M.removeWiresAt('PSU:'); },
      listo: () => !S.psu.on && !S.wires.some(w => w.a.startsWith('PSU') || w.b.startsWith('PSU')),
      pendiente: 'Esperando que apagues la fuente y quites sus cables…',
      conceptos: [
        C('Una sola fuente a la vez', 'Nunca unas la salida de la fuente de laboratorio con la de la batería: si sus voltajes son distintos, una empuja corriente hacia la otra. El simulador lo marca como peligro.'),
      ],
    },

    // ---------------- 10. Placa de potencia (preperforada) ----------------
    {
      fase: '10 · Placa de potencia', titulo: 'Conoce la placa preperforada',
      hacer: 'Pasa el cursor sobre los pads de la placa verde: a diferencia de la protoboard, <b>cada agujero está aislado</b>. Los cuadros negros son <b>postes</b> (pines macho soldados) y tienen su nombre: B−, B1, B2, B+, P+ y P−. Pulsa <b>Siguiente</b>.',
      listo: () => true,
      conceptos: [
        C('Protoboard vs. placa preperforada', 'En la protoboard las conexiones son temporales y las hacen láminas internas. En la placa preperforada no hay láminas: cada pad es una isla de cobre, y las uniones se hacen <b>soldando</b>. Es la versión definitiva: no se suelta con las vibraciones del motor.'),
        C('Postes', 'En cada unión se suelda un <b>pin macho suelto</b> (un "poste"). Todos los cables de esa unión se sueldan juntos en la <b>base del pin</b>, por arriba de la placa y pegados al plástico. Así no hacen falta puentes de estaño ni jumpers, y cada unión se puede medir con el multímetro en la punta del pin.'),
        C('Soldar bien', 'Calienta el pin y el cable a la vez con la punta del cautín y acerca el estaño al <b>metal</b>, no a la punta. Una buena soldadura queda brillante y con forma de volcán. Si queda opaca o como una bolita, recalienta.'),
      ],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 37 · BMS B− → poste B−',
      hacer: 'Con un cable <b>negro</b>, une el pad <b>B−</b> del BMS con el <b>poste B−</b> de la placa.',
      cable: ['BMS:B-', 'PB:2-1', NEGRO], listo: () => llegaAPoste('BMS:B-'),
      conceptos: [
        C('BMS (Battery Management System)', 'Es la placa que <b>protege</b> la batería: corta la salida si una celda baja de ~2,5 V (sobredescarga), si sube de 4,25 V (sobrecarga) o si hay un cortocircuito. Para eso mide <b>cada celda por separado</b> con los cables B−, B1, B2 y B+.'),
      ],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 38 · Celda 1 − → poste B−',
      hacer: 'Con un cable <b>negro</b>, une el borne <b>−</b> de la <b>celda 1</b> con el <b>mismo poste B−</b>.',
      cable: ['CEL1:-', 'PB:2-1', NEGRO], listo: () => con('CEL1:-', 'BMS:B-'),
      conceptos: [
        C('El mismo poste', 'El cable del BMS y el de la celda se sueldan en la base del <b>mismo pin</b>. Así quedan unidos, y puedes medir la celda en la punta del pin sin tocar el BMS.'),
        C('Mide antes de soldar', 'Antes de soldar el cable de una celda, mide el voltaje de su punta suelta respecto del − de la celda 1. Deberías ver ~0 V (B−), ~3,7 V (B1), ~7,4 V (B2) y ~11,1 V (B+). Si un número no calza, ese cable va a otra celda.'),
      ],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 39 · BMS B1 → poste B1',
      hacer: 'Con un cable <b>amarillo</b>, une el pad <b>B1</b> del BMS con el <b>poste B1</b>.',
      cable: ['BMS:B1', 'PB:5-1', AMARILLO], listo: () => llegaAPoste('BMS:B1'),
      conceptos: [C('B1 = 4,2 V máx.', 'B1 mide la unión entre la celda 1 y la celda 2. En algunos BMS el pad dice "4,2V" en vez de B1: es el voltaje máximo de ese punto con la batería llena.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 40 · Celda 1 + / Celda 2 − → poste B1',
      hacer: 'Con un cable <b>amarillo</b>, une el borne <b>+</b> de la <b>celda 1</b> (que ya está unido al − de la celda 2) con el <b>poste B1</b>.',
      cable: ['CEL1:+', 'PB:5-1', AMARILLO], listo: () => con('CEL1:+', 'BMS:B1'),
      conceptos: [C('Balanceo', 'Con B1 y B2, el BMS conoce el voltaje de cada celda. Muchos BMS además <b>balancean</b>: descargan un poco la celda más llena para que las tres terminen la carga con el mismo voltaje.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 41 · BMS B2 → poste B2',
      hacer: 'Con un cable <b>amarillo</b>, une el pad <b>B2</b> del BMS con el <b>poste B2</b>.',
      cable: ['BMS:B2', 'PB:8-1', AMARILLO], listo: () => llegaAPoste('BMS:B2'),
      conceptos: [C('B2 = 8,4 V máx.', 'B2 mide la unión entre la celda 2 y la celda 3: dos celdas llenas, 8,4 V.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 42 · Celda 2 + / Celda 3 − → poste B2',
      hacer: 'Con un cable <b>amarillo</b>, une el borne <b>+</b> de la <b>celda 2</b> con el <b>poste B2</b>.',
      cable: ['CEL2:+', 'PB:8-1', AMARILLO], listo: () => con('CEL2:+', 'BMS:B2'),
      conceptos: [C('El orden importa', 'Conecta las celdas al BMS en orden: <b>B−, B1, B2 y B+</b>. Si un cable va a la celda equivocada, el BMS recibe un voltaje que no espera y puede dañarse. El simulador lo marca como peligro.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 43 · BMS B+ → poste B+',
      hacer: 'Con un cable <b>naranja</b>, une el pad <b>B+</b> del BMS con el <b>poste B+</b>.',
      cable: ['BMS:B+', 'PB:11-1', NARANJA], listo: () => llegaAPoste('BMS:B+'),
      conceptos: [C('B+ = 12,6 V máx.', 'B+ es el + de todo el pack. En este BMS, B+ y P+ son la misma pista: la protección actúa sobre el negativo (P−).')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 44 · Celda 3 + → poste B+',
      hacer: 'Con un cable <b>naranja</b>, une el borne <b>+</b> de la <b>celda 3</b> con el <b>poste B+</b>. Mira el LED del BMS.',
      cable: ['CEL3:+', 'PB:11-1', NARANJA], listo: () => con('CEL3:+', 'BMS:B+'),
      logro: 'El BMS ya ve las 3 celdas: su salida P+ / P− está activa.',
      conceptos: [C('Despertar el BMS', 'Algunos BMS arrancan con la salida cortada y "despiertan" solo al conectarles el cargador por primera vez. Si en la vida real mides 0 V entre P+ y P−, enchufa el cargador unos segundos.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 45 · BMS P+ → poste P+',
      hacer: 'Con un cable <b>rojo</b>, une el pad <b>P+</b> del BMS con el <b>poste P+</b>.',
      cable: ['BMS:P+', 'PB:14-4', ROJO], listo: () => llegaAPoste('BMS:P+'),
      conceptos: [C('B y P', 'Los pads <b>B</b> van a la <b>batería</b> (Battery) y los <b>P</b> a lo que usa o carga la batería (Pack). Todo lo que consume (el rotador) y el cargador se conectan en P+ y P−, nunca directo a las celdas: así el BMS los protege.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 46 · BMS P− → poste P−',
      hacer: 'Con un cable <b>negro</b>, une el pad <b>P−</b> del BMS con el <b>poste P−</b>.',
      cable: ['BMS:P-', 'PB:14-7', NEGRO], listo: () => llegaAPoste('BMS:P-'),
      conceptos: [C('El negativo protegido', 'P− pasa por los transistores (MOSFET) del BMS: cuando detecta un problema, los abre y P− queda desconectado de B−. Por eso el GND del circuito se toma de P−, no de B−.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 47 · Cargador BAT → poste P+',
      hacer: 'Con un cable <b>rojo</b>, une el pad <b>BAT (+)</b> del cargador con el <b>poste P+</b>.',
      cable: ['CHG:BAT', 'PB:14-4', ROJO], listo: () => con('CHG:BAT', 'BMS:P+'),
      conceptos: [
        C('Lección del armado real', 'En el prototipo, el cable rojo del cargador estaba soldado en el pad <b>GND</b> en vez de <b>BAT</b>. Hubo que desoldarlo y moverlo. Antes de soldar, lee la serigrafía de cada pad. Los pads VIN y GND junto al conector USB-C son la <b>entrada</b> de 5 V: no se usan.'),
      ],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Cable 48 · Cargador GND → poste P−',
      hacer: 'Con un cable <b>negro</b>, une el pad <b>GND (−)</b> del cargador con el <b>poste P−</b>.',
      cable: ['CHG:GND', 'PB:14-7', NEGRO], listo: () => con('CHG:GND', 'BMS:P-'),
      conceptos: [C('Prueba sin celdas', 'En la vida real, prueba el cargador antes de conectarlo a las celdas: con el USB-C enchufado, mide entre BAT y GND. Debe marcar <b>~12,6 V</b>. Si marca 4,2 V u 8,4 V, el cargador es de 1S o 2S y no sirve.')],
    },
    {
      fase: '10 · Placa de potencia', titulo: 'Carga la batería',
      hacer: 'Haz clic en <b>enchufar</b>, junto al conector USB-C del cargador. El LED se pone rojo mientras carga y verde cuando termina. En la simulación la carga dura ~90 s.',
      accion: () => { if (!M.bat().usb) M.usbToggle(); },
      listo: () => M.bat().usb && M.bat().chgToPack && M.bat().on,
      pendiente: 'Esperando que enchufes el cargador (y que BAT y GND lleguen a P+ y P−)…',
      conceptos: [
        C('Carga CC/CV', 'El cargador primero entrega <b>corriente constante</b> (CC, por ejemplo 1 A) mientras el voltaje sube. Al llegar a <b>12,6 V</b> mantiene ese voltaje (CV) y la corriente baja sola. Cuando casi no entra corriente, la batería está llena.'),
        C('Autonomía', 'Con 3 celdas de 3000 mAh, el pack guarda ~33 Wh. El rotador gasta ~2,6 W a 60 RPM (medido en el prototipo), así que dura unas <b>12 horas</b>.'),
      ],
    },

    // ---------------- 11. Interruptor y 12 V al circuito ----------------
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Cable 49 · Poste P+ → interruptor',
      hacer: 'Deja el interruptor en <b>O</b>. Con un cable <b>naranja</b>, une el <b>poste P+</b> con la <b>pata 1</b> del interruptor KCD1.',
      cable: ['PB:14-4', 'SW:1', NARANJA], listo: () => con('SW:1', 'BMS:P+') || con('SW:2', 'BMS:P+'),
      conceptos: [C('Interruptor en serie', 'El interruptor corta el <b>+</b> de la batería: en <b>O</b> sus dos patas quedan separadas y nada recibe energía; en <b>I</b> se unen. En el poste P+ quedan tres cables: el P+ del BMS, el BAT del cargador y el del interruptor. Así la batería se puede cargar con el rotador apagado.')],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Cable 50 · Interruptor → riel de 12 V (J4 +)',
      hacer: 'Con un cable <b>naranja</b>, une la <b>pata 2</b> del interruptor con el <b>riel inferior +</b> (el de 12 V, donde está VMOT).',
      cable: ['SW:2', 'BP55', NARANJA], listo: () => (con('SW:2', 'DRV:VMOT') && con('SW:1', 'BMS:P+')) || (con('SW:1', 'DRV:VMOT') && con('SW:2', 'BMS:P+')),
      conceptos: [C('J4 en la placa definitiva', 'En la placa electrónica soldada, este cable llega a la bornera <b>J4 +</b> (entrada de 12 V), y desde ahí una pista lleva los 12 V a VMOT del A4988 y a VIN del Nano.')],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Cable 51 · Poste P− → riel − (J4 −)',
      hacer: 'Con un cable <b>negro</b>, une el <b>poste P−</b> con el <b>riel inferior −</b>.',
      cable: ['PB:14-7', 'BN53', NEGRO], listo: () => con('BMS:P-', 'NANO:GND'),
      conceptos: [C('GND común con la batería', 'Igual que con la fuente: el − de la batería (P−) se une al GND del Nano y del driver. Sin esta unión, el driver no entiende los pulsos del Nano.')],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Cable 52 · VIN del Nano a 12 V',
      hacer: 'Con un cable <b>naranja</b>, une el pin <b>VIN</b> del Nano (fila de abajo, al lado de GND) con el <b>riel inferior +</b> (12 V).',
      cable: ['j17', 'BP17', NARANJA], listo: () => con('NANO:VIN', 'SW:2') || con('NANO:VIN', 'SW:1'),
      conceptos: [
        C('VIN: la entrada de 6 a 21 V', 'El Nano ESP32 tiene un regulador interno: por <b>VIN</b> acepta entre 6 y 21 V y los convierte en los 3,3 V que usa. Con este cable, el rotador funciona <b>sin el computador</b>. Mientras el USB siga conectado, el Nano elige solo la fuente.'),
        C('VIN sí, 3V3 y VBUS nunca', 'Los 12 V solo pueden entrar por <b>VIN</b>. Si llegan a 3V3, a VBUS o a cualquier pin D/A, el ESP32 se quema. El simulador lo marca como peligro.'),
      ],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Enciende el interruptor',
      hacer: 'Haz clic en el interruptor <b>KCD1</b> para pasarlo a <b>I</b>. El motor debe girar con la energía de la batería.',
      accion: () => { if (!S.sw) M.kcdToggle(); },
      listo: () => !!(S.sw && S.mj && S.mj.motor.ok && con('DRV:VMOT', 'BMS:P+')),
      pendiente: 'Esperando que el motor gire con la batería. Si no gira, revisa la lista de revisión bajo el montaje.',
      conceptos: [
        C('Lo que corta el interruptor', 'En <b>O</b> quedan sin energía el motor y el Nano (si no está el USB). El BMS y el cargador quedan antes del interruptor: la batería se puede cargar con el rotador apagado.'),
        C('Antes de cerrar la caja', 'Mide con el multímetro: P+ a P− ≈ 11–12,6 V; J4 + a J4 − igual con el interruptor en I y 0 V en O; VIN del Nano ≈ 12 V. Revisa que ningún cable pelado toque otro.'),
      ],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Desconecta el computador',
      hacer: 'El USB del computador solo se usó para <b>cargar el programa</b> y alimentar el Nano mientras armabas. Haz clic en <b>desconectar USB</b>, bajo el computador (o en el computador, en la vista 3D). El rotador debe seguir girando con la batería.',
      accion: () => { if (S.pcUsb !== false) M.pcUsbToggle(); },
      listo: () => !!(S.pcUsb === false && M.nanoOn() && S.mj && S.mj.motor.ok),
      pendiente: 'Esperando que desconectes el USB y que el rotador siga girando. Si el Nano se apaga, revisa el cable de VIN al riel de 12 V y el interruptor.',
      conceptos: [
        C('Para qué servía el USB', 'Por el USB se carga el firmware en el Nano y se usa el Monitor serie. Mientras armabas, también le daba 5 V al Nano. Una vez cargado, el programa queda guardado en la memoria del ESP32: no hace falta el computador para que funcione.'),
        C('Si quieres reprogramarlo', 'Vuelve a conectar el USB. Puede quedar conectado junto con la batería: el Nano toma la energía de la fuente que corresponda.'),
      ],
    },
    {
      fase: '11 · Interruptor y 12 V', titulo: 'Cargar después de usar: USB al cargador, no al Nano',
      hacer: 'Terminaste de usar el rotador y toca cargarlo. Pasa el interruptor <b>KCD1</b> a <b>O</b> y haz clic en <b>enchufar</b>, junto al USB-C del <b>cargador 3S</b>. El USB del Nano queda desconectado.',
      accion: () => { if (S.sw) M.kcdToggle(); if (S.pcUsb !== false) M.pcUsbToggle(); if (!M.bat().usb) M.usbToggle(); },
      listo: () => !!(!S.sw && S.pcUsb === false && M.bat().usb && !M.bat().chgRev && M.bat().chgToPack),
      pendiente: 'Esperando: interruptor en O, cargador enchufado y USB del Nano desconectado.',
      conceptos: [
        C('Dos USB-C, dos trabajos', '<ul><li><b>USB del Nano:</b> carga el programa (firmware) y abre el Monitor serie. Solo se usa al programar.</li><li><b>USB del cargador 3S:</b> recibe 5 V y los sube a 12,6 V para cargar la batería por P+ y P−. Es el que se usa en el día a día.</li></ul>Si confundes los cables, no pasa nada grave: el Nano no carga la batería y el cargador no programa el Nano.'),
        C('Cargar con el interruptor en O', 'El cargador y el BMS están <b>antes</b> del interruptor: la batería se carga aunque el rotador esté apagado. Así el motor no gasta energía mientras carga.'),
        C('Qué cargador usar', 'Usa un cargador de pared de <b>5 V y al menos 2 A</b> (de celular sirve). El puerto USB de un computador entrega menos corriente: la carga es más lenta o se puede cortar. Revisa en la ficha de tu módulo cuánta corriente pide a la entrada.'),
        C('El LED del cargador', 'Rojo mientras carga, verde cuando la batería llega a 12,6 V. Con celdas vacías, una carga completa toma varias horas. En el simulador está acelerada (~90 s).'),
      ],
    },
    {
      fase: '¡Terminaste!', titulo: 'Circuito completo',
      hacer: '<p>Armaste el BioTilt Rotator completo y portátil: 52 cables, 4 programas, la batería 3S con su BMS y cargador, y los conceptos clave de cada parte.</p><p><b>¿Y ahora?</b> Ármalo en la vida real siguiendo la guía del proyecto <b>BioTiltRotator_Replicate</b>. Antes de encender, revisa:</p><ul><li>GND común entre la batería (P−), el driver y el Nano.</li><li>VDD a 3.3 V y VMOT a 12 V (nunca al revés).</li><li>Los 12 V entran al Nano solo por VIN.</li><li>Condensador de 100 µF en VMOT.</li><li>Vref ajustado para tu motor.</li><li>Celdas al BMS en orden: B−, B1, B2, B+.</li><li>El cargador en P+ / P− (BAT a P+).</li><li>El motor se conecta y desconecta solo con el interruptor en O.</li><li>Con el firmware cargado, el rotador funciona sin el computador.</li><li>Para cargar: interruptor en O y USB-C en el cargador (5 V, 2 A), no en el Nano.</li></ul>',
      listo: () => true,
      conceptos: [
        C('Experimenta', 'Prueba cambiar cosas y mira qué pasa:<ul><li>Pon MS2 a 3.3 V: el eje gira más lento que lo que dice el display.</li><li>Quita el cable de A0: el motor se vuelve loco.</li><li>Cambia <code>ACELERACION_RPM_POR_SEGUNDO</code> en <code>main.cpp</code> y guarda: el simulador recompila solo.</li></ul>'),
      ],
    },
  ];

  // ------------------------------------------------------------------
  // Estado y dibujo
  // ------------------------------------------------------------------
  const CLAVE = 'biotilt-tutorial-paso';
  let i = 0, st = {};
  try { i = Math.min(PASOS.length - 1, Math.max(0, parseInt(localStorage.getItem(CLAVE) || '0', 10) || 0)); } catch (e) { /* sin almacenamiento */ }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const totalCables = PASOS.filter(p => p.cable).length;

  function ir(n) {
    i = Math.max(0, Math.min(PASOS.length - 1, n)); st = {};
    const p = PASOS[i];
    if (p.entrar) p.entrar(st);
    try { localStorage.setItem(CLAVE, String(i)); } catch (e) { /* sin almacenamiento */ }
    dibujar(); revisar(true);
  }

  function dibujar() {
    const p = PASOS[i];
    $('tutFase').textContent = p.fase;
    $('tutNum').textContent = `Paso ${i + 1} de ${PASOS.length}`;
    $('tutBar').style.width = (100 * i / (PASOS.length - 1)) + '%';
    $('tutTitulo').textContent = p.titulo;
    let hacer = p.hacer;
    if (p.cable && !p.cable[1].startsWith('PSU') && !p.cable[0].startsWith('PSU')) {
      const otro = p.cable.some(x => /^(CEL|BMS|CHG|SW|PB)/.test(x));
      hacer += `<p class="tut-sug">Sugerencia: de <b>${esc(M.label(p.cable[0]))}</b> a <b>${esc(M.label(p.cable[1]))}</b>. ${otro ? 'En la placa preperforada usa el poste indicado: los pads no están unidos entre sí.' : 'Cualquier agujero de la misma columna o riel también sirve.'}</p>`;
    }
    $('tutHacer').innerHTML = hacer;
    $('tutConceptos').innerHTML = (p.conceptos || []).map((c, k) =>
      `<details class="tut-concepto"${k === 0 ? ' open' : ''}><summary><span class="tut-chip">Concepto</span>${esc(c.t)}</summary><div>${c.d}</div></details>`).join('');
    $('tutAnt').disabled = i === 0;
    const auto = p.cable || p.programa || p.accion;
    $('tutAuto').hidden = !auto;
    $('tutAuto').textContent = p.programa ? 'Cargar programa' : p.cable ? 'Hazlo por mí' : 'Hacerlo por mí';
  }

  let ultimo = null;
  function revisar(forzar) {
    const p = PASOS[i];
    // Los pasos de acción quedan listos una vez cumplidos (el motor del paso 1
    // se detiene entre vueltas, y eso no debe "deshacer" el paso).
    if (!p.cable && p.listo(st)) st.hecho = true;
    const ok = !!p.listo(st) || !!st.hecho;
    const peligro = S.mj && S.mj.danger;
    const clave = ok + '|' + peligro + '|' + i;
    if (clave === ultimo && !forzar) return;
    ultimo = clave;
    const e = $('tutEstado');
    if (peligro) {
      e.className = 'tut-estado bad';
      e.innerHTML = '<b>¡Cuidado!</b> Hay una conexión peligrosa (mira la lista de revisión bajo el montaje). En la vida real esto quemaría algo: corrígela antes de seguir.';
    } else if (ok) {
      e.className = 'tut-estado ok';
      e.innerHTML = '<b>✓ Listo.</b> ' + (p.logro || (p.cable ? 'Conexión verificada.' : 'Puedes seguir.'));
    } else {
      e.className = 'tut-estado';
      e.textContent = p.pendiente || (p.cable ? 'Esperando el cable…' : p.programa ? 'Esperando que cargues el programa…' : 'Esperando…');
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
      if (!M.free(a) || !M.free(b)) { M.say(`El agujero sugerido ya está ocupado. Haz este cable tú: ${M.label(a)} → ${M.label(b)} (o un agujero equivalente).`, true); return; }
      M.addWire(a, b, color);
      M.say(`Cable conectado: ${M.label(a)} → ${M.label(b)}.`);
    }
  }

  function pendiente() {
    // Primer paso de cableado o programa que no esté listo (los informativos se saltan).
    const n = PASOS.findIndex(p => (p.cable || p.programa) && !p.listo({}));
    ir(n === -1 ? PASOS.length - 1 : n);
  }

  $('tutAnt').onclick = () => ir(i - 1);
  $('tutSig').onclick = () => ir(i + 1);
  $('tutAuto').onclick = hacerPorMi;
  $('tutPend').onclick = pendiente;
  $('tutReset').onclick = () => {
    const b = $('tutReset');
    if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = '¿Seguro? Borra todos los cables'; setTimeout(() => { delete b.dataset.confirm; b.textContent = 'Empezar de cero'; }, 3000); return; }
    delete b.dataset.confirm; b.textContent = 'Empezar de cero';
    M.clearWires(); if (S.psu.on) M.psuToggle(); if (S.sw) M.kcdToggle(); if (M.bat().usb) M.usbToggle(); if (S.pcUsb === false) M.pcUsbToggle();
    if (S.current !== 'main.cpp') { S.current = 'main.cpp'; post('/fw', 'main.cpp'); }
    ir(0);
  };
  $('tutTotal').textContent = `${totalCables} cables · ${PASOS.length} pasos`;

  M.onUpdate(() => revisar());
  setInterval(() => revisar(), 250);
  ir(i);
};
