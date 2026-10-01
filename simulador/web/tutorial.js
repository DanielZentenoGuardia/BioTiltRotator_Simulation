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

  const ROJO = '#e53935', NEGRO = '#212121', NARANJA = '#fb8c00', AMARILLO = '#fdd835', VERDE = '#43a047', AZUL = '#1e88e5', MORADO = '#8e24aa';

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
      cable: ['PSU:-', 'BN59', NEGRO], listo: () => con('PSU:-', 'NANO:GND'),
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
      cable: ['PSU:+', 'BP61', ROJO], listo: () => con('PSU:+', 'DRV:VMOT'),
      conceptos: [
        C('Interruptor (vida real)', 'En el prototipo real se puso un interruptor basculante (I/O) <b>en serie</b> en este cable: el + de la fuente va a una pata del interruptor y la otra pata va al riel. En "O" el motor queda sin energía, aunque el Nano siga encendido por USB.'),
        C('Leer un interruptor con el multímetro', 'Para saber qué patas usa, pon el multímetro en continuidad (el símbolo ·)))): el par que <b>pita solo en la posición I</b> es el interruptor. Si dos patas pitan siempre, están unidas por dentro.'),
      ],
    },

    // ---------------- 5. Motor ----------------
    {
      fase: '5 · Motor', titulo: 'Carga el programa del paso 1',
      hacer: 'Elige el programa <b>pasos/paso1_motor.cpp</b> con el botón de abajo (o en el selector de arriba a la derecha). Este programa da una vuelta en cada sentido, una y otra vez.',
      programa: 'pasos/paso1_motor.cpp', listo: () => S.current === 'pasos/paso1_motor.cpp',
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
      programa: 'pasos/paso2_potenciometro.cpp', listo: () => S.current === 'pasos/paso2_potenciometro.cpp',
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
      programa: 'pasos/paso3_display.cpp', listo: () => S.current === 'pasos/paso3_display.cpp',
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
      programa: 'main.cpp', listo: () => S.current === 'main.cpp',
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
    {
      fase: '¡Terminaste!', titulo: 'Circuito completo',
      hacer: '<p>Armaste el BioTilt Rotator completo: 34 cables, 4 programas y los conceptos clave de cada parte.</p><p><b>¿Y ahora?</b> Ármalo en la vida real siguiendo la guía del proyecto <b>BioTiltRotator_Replicate</b>. Antes de encender, revisa:</p><ul><li>GND común entre la fuente, el driver y el Nano.</li><li>VDD a 3.3 V y VMOT a 12 V (nunca al revés).</li><li>Condensador de 100 µF en VMOT.</li><li>Vref ajustado para tu motor.</li><li>El motor se conecta y desconecta solo con la fuente apagada.</li></ul>',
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
      hacer += `<p class="tut-sug">Sugerencia: de <b>${esc(M.label(p.cable[0]))}</b> a <b>${esc(M.label(p.cable[1]))}</b>. Cualquier agujero de la misma columna o riel también sirve.</p>`;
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
    M.clearWires(); if (S.psu.on) M.psuToggle();
    if (S.current !== 'main.cpp') { S.current = 'main.cpp'; post('/fw', 'main.cpp'); }
    ir(0);
  };
  $('tutTotal').textContent = `${totalCables} cables · ${PASOS.length} pasos`;

  M.onUpdate(() => revisar());
  setInterval(() => revisar(), 250);
  ir(i);
};
