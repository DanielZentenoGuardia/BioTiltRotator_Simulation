// Montaje en protoboard: piezas, cables que arma el usuario y evaluación eléctrica.
// Las piezas Nano, potenciómetro, display y motor son de wokwi-elements (MIT,
// ver vendor/LICENSE-wokwi-elements.txt). La protoboard, el A4988, la fuente y
// la parte de batería (celdas, BMS, cargador, placa preperforada e interruptor)
// se dibujan aquí.
window.createMontaje = function (ctx) {
  'use strict';
  const { S, post, onChange } = ctx;
  const NS = 'http://www.w3.org/2000/svg';
  const P = 2.54 * 3.78; // paso de 0.1" en px (igual que wokwi-elements)
  const W = 1160, H = 640;

  // ---------------- geometría de la protoboard ----------------
  const BX = 240, BY = 150, NCOL = 63;
  const ROWS = 'abcdefghij';
  const colX = c => BX + 14 + (c - 1) * P;
  const YA = BY + 12 + 3.5 * P;
  const rowY = r => { const i = ROWS.indexOf(r); return i < 5 ? YA + i * P : YA + (i + 2) * P; };
  const RAIL_Y = { TP: BY + 12, TN: BY + 12 + P, BN: rowY('j') + 3 * P, BP: rowY('j') + 4 * P };
  const BH = RAIL_Y.BP + 12 - BY, BW = 28 + (NCOL - 1) * P;
  const railHas = c => c >= 2 && c <= NCOL - 1 && (c - 1) % 6 !== 5;
  const RAIL_NAME = { TP: 'riel superior +', TN: 'riel superior −', BN: 'riel inferior −', BP: 'riel inferior +' };

  // ---------------- nombres legibles ----------------
  const NANO_NAME = { '3.3V': '3V3', '5V': 'VBUS', 'AREF': 'B0', 'RESET': 'RST', 'RESET.2': 'RST', 'GND.1': 'GND', 'GND.2': 'GND', 'VIN': 'VIN' };
  const nanoName = n => NANO_NAME[n] || (/^\d+$/.test(n) ? 'D' + n : n);
  const NANO_IDX = {}; for (let i = 0; i <= 13; i++) NANO_IDX['D' + i] = i; for (let i = 0; i <= 7; i++) NANO_IDX['A' + i] = 20 + i;
  const DRV_TOP = ['EN', 'MS1', 'MS2', 'MS3', 'RST', 'SLP', 'STEP', 'DIR'];
  const DRV_BOT = ['VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND'];
  const DRV_COL0 = 26;
  function human(node) {
    const [p, n] = node.split(':');
    if (p === 'NANO') return 'Nano ' + n;
    if (p === 'DRV') return 'A4988 ' + n;
    if (p === 'POT') return 'Potenciómetro ' + ({ GND: 'GND', SIG: 'cursor', VCC: 'VCC' }[n] || n);
    if (p === 'DSP') return 'Display ' + (n.startsWith('DIG') ? 'dígito ' + n.slice(3) : n.length <= 2 ? 'seg. ' + n : n);
    if (p === 'MOT') return 'Motor ' + n;
    if (p === 'PSU') return 'Fuente ' + (n === '+' ? '+' : '−');
    if (p === 'CEL') return 'Celda ' + n[0] + ' ' + (n[2] === '+' ? '+' : '−');
    if (p === 'BMS') return 'BMS ' + n.replace('-', '−');
    if (p === 'CHG') return 'Cargador ' + (n === 'BAT' ? 'BAT (+)' : 'GND (−)');
    if (p === 'SW') return 'Interruptor pata ' + n;
    if (p === 'PB') return POSTES[node] ? 'poste ' + POSTES[node] : 'placa preperforada (' + n.replace('-', ',') + ')';
    return node;
  }

  // ---------------- DOM ----------------
  const host = document.getElementById('mjWork');
  const scaler = document.getElementById('mjScale');
  scaler.style.width = W + 'px'; scaler.style.height = H + 'px';
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const layer = (z, pe) => { const s = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }); s.style.cssText = `position:absolute;left:0;top:0;z-index:${z};pointer-events:${pe}`; scaler.append(s); return s; };
  const svgBoard = layer(1, 'none');
  const svgWires = layer(3, 'none');
  const svgHot = layer(4, 'none');
  const svgTop = layer(5, 'none'); // cable en curso

  function wokwi(tag, x, y, props = {}) {
    const e = document.createElement(tag);
    Object.assign(e, props);
    e.style.cssText = `position:absolute;left:${x}px;top:${y}px;z-index:2`;
    scaler.append(e);
    return e;
  }

  // ---------------- puntos de conexión y piezas ----------------
  const pts = new Map(); // id -> {id,x,y,label,cap,pin,disabled}
  const addPt = (id, x, y, label, cap = 1) => pts.set(id, { id, x, y, label, cap, pin: null, disabled: false });
  for (let c = 1; c <= NCOL; c++) {
    for (const r of ROWS) addPt(r + c, colX(c), rowY(r), `agujero ${r}${c}`);
    if (railHas(c)) for (const k in RAIL_Y) addPt(k + c, colX(c), RAIL_Y[k], `${RAIL_NAME[k]} (col. ${c})`);
  }
  const baseUnions = [];
  for (let c = 1; c <= NCOL; c++) {
    for (const r of 'abcde') baseUnions.push([r + c, 'STRIP_T' + c]);
    for (const r of 'fghij') baseUnions.push([r + c, 'STRIP_B' + c]);
    if (railHas(c)) for (const k in RAIL_Y) baseUnions.push([k + c, 'RAIL_' + k]);
  }
  const bodies = []; // rectángulos que tapan agujeros
  const plug = (node, hole) => { const p = pts.get(hole); p.pin = node; baseUnions.push([node, hole]); };

  // Nano (dibujo del Nano clásico: mismo formato y pinout que el Nano ESP32)
  let nanoEl, potEl, dispEl, motEl;
  const NANO_POS = { col: 3, x0: 19.7 };
  const POT_COL = 44, DSP_X = 330, DSP_Y = 22, MOT_X = 968, MOT_Y = 160;
  const PSU = { x: 930, y: 430, w: 210, h: 150 };

  // Parte de batería (abajo a la izquierda), igual que la placa de potencia del modelo 3D
  const CELL = { x0: 24, x1: 196, r: 15, y: { 3: 420, 2: 462, 1: 504 }, negLeft: { 1: true, 2: false, 3: true } };
  const PB = { x: 262, y: 404, cols: 18, rows: 11 };          // placa preperforada: pads aislados
  const pbX = c => PB.x + c * P, pbY = r => PB.y + r * P;
  const POSTES = { 'PB:2-1': 'B−', 'PB:5-1': 'B1', 'PB:8-1': 'B2', 'PB:11-1': 'B+', 'PB:14-4': 'P+', 'PB:14-7': 'P−' };
  const CHG = { x: 470, y: 400, w: 130, h: 52 };
  const BMS = { x: 470, y: 520, w: 180, h: 70 };
  const KCD = { x: 720, y: 440, r: 26 };

  async function buildParts() {
    await Promise.all(['wokwi-arduino-nano', 'wokwi-potentiometer', 'wokwi-7segment', 'wokwi-stepper-motor'].map(t => customElements.whenDefined(t)));
    // Nano: pin "12" en d3
    nanoEl = wokwi('wokwi-arduino-nano', colX(NANO_POS.col) - NANO_POS.x0, rowY('d') - 4.8);
    await nanoEl.updateComplete;
    const nx = colX(NANO_POS.col) - NANO_POS.x0, ny = rowY('d') - 4.8;
    for (const p of nanoEl.pinInfo) {
      if (p.noBreadboard) continue;
      const col = NANO_POS.col + Math.round((p.x - NANO_POS.x0) / P);
      plug('NANO:' + nanoName(p.name), (p.y < 30 ? 'd' : 'h') + col);
    }
    bodies.push({ x: nx, y: ny, w: nanoEl.offsetWidth, h: nanoEl.offsetHeight });
    const tag = document.createElement('div');
    tag.className = 'mj-tag'; tag.textContent = 'Nano ESP32';
    tag.style.cssText = `position:absolute;left:${nx + 58}px;top:${ny + 25}px;z-index:2`;
    scaler.append(tag);

    // Potenciómetro: GND en c44, cursor c45, VCC c46
    potEl = wokwi('wokwi-potentiometer', colX(POT_COL) - 29, rowY('c') - 68.5, { min: 0, max: 4095, value: S.pot });
    await potEl.updateComplete;
    for (const p of potEl.pinInfo) plug('POT:' + p.name, 'c' + (POT_COL + Math.round((p.x - 29) / P)));
    bodies.push({ x: colX(POT_COL) - 29, y: rowY('c') - 68.5, w: potEl.offsetWidth, h: potEl.offsetHeight - 10 });
    potEl.addEventListener('input', e => { ctx.setPot(Number(e.detail ?? potEl.value)); });

    // Display de 4 dígitos (fuera de la protoboard, con terminales en sus pines)
    dispEl = wokwi('wokwi-7segment', DSP_X, DSP_Y, { digits: 4, pins: 'extend', color: '#ff3b2c' });
    await dispEl.updateComplete;
    for (const p of dispEl.pinInfo) addPt('DSP:' + p.name, DSP_X + p.x, DSP_Y + p.y, human('DSP:' + p.name));

    // Motor NEMA 17
    motEl = wokwi('wokwi-stepper-motor', MOT_X, MOT_Y, { size: '17', arrow: '#f0913b' });
    await motEl.updateComplete;
    for (const p of motEl.pinInfo) addPt('MOT:' + p.name, MOT_X + p.x, MOT_Y + p.y, human('MOT:' + p.name));

    // Fuente
    addPt('PSU:+', PSU.x + 24, PSU.y + 118, 'borne + de la fuente', Infinity);
    addPt('PSU:-', PSU.x + 60, PSU.y + 118, 'borne − de la fuente', Infinity);

    // Celdas 18650: cada borne admite hasta 3 cables (tira de serie + cable al BMS)
    for (const c of [1, 2, 3]) {
      const y = CELL.y[c], nl = CELL.negLeft[c];
      addPt(`CEL${c}:-`, nl ? CELL.x0 - 6 : CELL.x1 + 6, y, `borne − de la celda ${c}`, 3);
      addPt(`CEL${c}:+`, nl ? CELL.x1 + 6 : CELL.x0 - 6, y, `borne + de la celda ${c}`, 3);
    }
    // Placa preperforada: cada pad es una isla (no hay láminas que unan agujeros).
    // Un pad con un pin macho soldado es un "poste": ahí se sueldan todos los cables de una unión.
    for (let c = 0; c < PB.cols; c++) for (let r = 0; r < PB.rows; r++) {
      const id = `PB:${c}-${r}`;
      addPt(id, pbX(c), pbY(r), POSTES[id] ? `poste ${POSTES[id]} (placa preperforada)` : `pad (${c},${r}) de la placa preperforada`, Infinity);
    }
    // Cargador USB-C 3S y BMS 3S
    addPt('CHG:BAT', CHG.x + 12, CHG.y + 14, 'pad BAT (+) del cargador', 2);
    addPt('CHG:GND', CHG.x + 12, CHG.y + 38, 'pad GND (−) del cargador', 2);
    [['B-', 14], ['B1', 50], ['B2', 86], ['B+', 122]].forEach(([n, dx]) => addPt('BMS:' + n, BMS.x + dx, BMS.y + 14, `pad ${n.replace('-', '−')} del BMS`, 2));
    addPt('BMS:P+', BMS.x + BMS.w - 14, BMS.y + 26, 'pad P+ (salida +) del BMS', 2);
    addPt('BMS:P-', BMS.x + BMS.w - 14, BMS.y + 56, 'pad P− (salida −) del BMS', 2);
    baseUnions.push(['BMS:B+', 'BMS:P+']); // en el BMS, B+ y P+ son la misma pista
    // Interruptor KCD1 (2 patas)
    addPt('SW:1', KCD.x - 14, KCD.y + 42, 'pata 1 del interruptor', 2);
    addPt('SW:2', KCD.x + 14, KCD.y + 42, 'pata 2 del interruptor', 2);

    // A4988 (dibujado): fila superior en e, inferior en h
    DRV_TOP.forEach((n, i) => plug('DRV:' + n, 'e' + (DRV_COL0 + i)));
    DRV_BOT.forEach((n, i) => plug('DRV:' + n, 'h' + (DRV_COL0 + i)));
    bodies.push({ x: colX(DRV_COL0) - 7, y: rowY('e') - 7, w: 7 * P + 14, h: rowY('h') - rowY('e') + 14 });

    // Agujeros tapados por el cuerpo de una pieza
    for (const p of pts.values()) {
      if (p.pin || p.id.includes(':')) continue;
      p.disabled = bodies.some(b => p.x > b.x + 2 && p.x < b.x + b.w - 2 && p.y > b.y + 2 && p.y < b.y + b.h - 2);
    }
    drawBoard();
    drawHotspots();
    await load();
  }

  // ---------------- dibujo estático ----------------
  let usbG = null, USB_GEO = null;
  // Cable USB del computador: se dibuja solo si está conectado; el botón lo conecta o desconecta.
  function renderPcUsb() {
    if (!usbG) return;
    usbG.innerHTML = '';
    const { ux, uy } = USB_GEO;
    if (S.pcUsb) el('path', { d: `M ${ux + 4} ${uy} C ${ux - 60} ${uy}, 170 ${uy + 10}, 132 ${uy + 10}`, stroke: '#3a3f44', 'stroke-width': 7, fill: 'none', 'stroke-linecap': 'round' }, usbG);
    const bg = el('g', { class: 'mj-btn', 'data-pcusb': 1 }, usbG);
    el('rect', { x: 26, y: uy + 56, width: 100, height: 20, rx: 4, fill: 'var(--mj-btn)', stroke: 'var(--line)' }, bg);
    txt(bg, 76, uy + 70, S.pcUsb ? 'desconectar USB' : 'conectar USB', 8, 'var(--ink)', 'middle');
  }
  function drawBoard() {
    const g = svgBoard;
    // cable USB al computador
    const ux = colX(NANO_POS.col) - NANO_POS.x0, uy = rowY('d') - 4.8 + 33;
    USB_GEO = { ux, uy };
    usbG = el('g', {}, g);
    el('rect', { x: 20, y: uy - 32, width: 112, height: 84, rx: 8, fill: 'var(--mj-case)', stroke: 'var(--line)' }, g);
    el('rect', { x: 30, y: uy - 24, width: 92, height: 50, rx: 3, fill: '#1b2b36' }, g);
    txt(g, 76, uy + 42, 'Computador', 10, 'var(--muted)', 'middle');
    txt(g, 76, uy + 4, 'USB 5 V', 10, '#9fd3e6', 'middle');

    // protoboard
    el('rect', { x: BX, y: BY, width: BW, height: BH, rx: 6, fill: 'var(--mj-bb)', stroke: 'var(--mj-bb-edge)' }, g);
    el('rect', { x: BX + 6, y: rowY('e') + 0.9 * P, width: BW - 12, height: 1.2 * P, fill: 'var(--mj-bb-channel)' }, g);
    const railLine = (y, col) => el('line', { x1: BX + 10, x2: BX + BW - 10, y1: y, y2: y, stroke: col, 'stroke-width': 1.4 }, g);
    railLine(RAIL_Y.TP - 0.75 * P, '#d33'); railLine(RAIL_Y.TN + 0.75 * P, '#2563eb');
    railLine(RAIL_Y.BN - 0.75 * P, '#2563eb'); railLine(RAIL_Y.BP + 0.75 * P, '#d33');
    [['TP', '+', '#d33'], ['TN', '−', '#2563eb'], ['BN', '−', '#2563eb'], ['BP', '+', '#d33']].forEach(([k, s, c]) => {
      txt(g, BX + 5, RAIL_Y[k] + 3.5, s, 10, c); txt(g, BX + BW - 11, RAIL_Y[k] + 3.5, s, 10, c);
    });
    for (let c = 1; c <= NCOL; c++) if (c === 1 || c % 5 === 0) {
      txt(g, colX(c), rowY('a') - 6, String(c), 6.5, 'var(--mj-bb-text)', 'middle');
      txt(g, colX(c), rowY('j') + 11, String(c), 6.5, 'var(--mj-bb-text)', 'middle');
    }
    for (const r of ROWS) { txt(g, BX + 6, rowY(r) + 2.5, r, 7, 'var(--mj-bb-text)'); txt(g, BX + BW - 10, rowY(r) + 2.5, r, 7, 'var(--mj-bb-text)'); }
    for (const p of pts.values()) {
      if (p.id.includes(':')) continue;
      el('rect', { x: p.x - 2.1, y: p.y - 2.1, width: 4.2, height: 4.2, rx: 0.8, fill: 'var(--mj-hole)' }, g);
    }
    drawDriver(g);
    drawPsu(g);
    drawPower(g);
    txt(g, MOT_X + 82, MOT_Y + 200, 'NEMA 17', 10, 'var(--muted)', 'middle');
    txt(g, DSP_X + 205, DSP_Y + 50, 'Display 4 dígitos', 10, 'var(--muted)');
    txt(g, DSP_X + 205, DSP_Y + 64, '(cátodo común)', 10, 'var(--muted)');
  }
  function txt(g, x, y, s, size, fill, anchor = 'start', weight = 500) {
    const t = el('text', { x, y, 'font-size': size, fill, 'text-anchor': anchor, 'font-family': 'IBM Plex Mono, ui-monospace, monospace', 'font-weight': weight }, g);
    t.textContent = s; return t;
  }
  function drawDriver(g) {
    const x0 = colX(DRV_COL0) - 7, y0 = rowY('e') - 7, w = 7 * P + 14, h = rowY('h') - rowY('e') + 14;
    const d = el('g', {}, g);
    el('rect', { x: x0, y: y0, width: w, height: h, rx: 2.5, fill: '#b8262b', stroke: '#7c1519' }, d);
    for (let i = 0; i < 8; i++) {
      for (const r of ['e', 'h']) el('rect', { x: colX(DRV_COL0 + i) - 2.4, y: rowY(r) - 2.4, width: 4.8, height: 4.8, fill: '#d9b54a', stroke: '#8a6d1d', 'stroke-width': 0.6 }, d);
      txt(d, colX(DRV_COL0 + i), rowY('e') + 9, DRV_TOP[i], 4.2, '#fff', 'middle');
      txt(d, colX(DRV_COL0 + i), rowY('h') - 5.5, DRV_BOT[i], 4.2, '#fff', 'middle');
    }
    const hx = x0 + w / 2 - 15, hy = y0 + h / 2 - 13;
    el('rect', { x: hx, y: hy, width: 30, height: 26, rx: 1.5, fill: '#c9d0d4', stroke: '#8a959b' }, d);
    for (let i = 1; i < 6; i++) el('line', { x1: hx + i * 5, x2: hx + i * 5, y1: hy + 2, y2: hy + 24, stroke: '#9aa4aa', 'stroke-width': 1.2 }, d);
    el('circle', { cx: x0 + 9, cy: y0 + h / 2, r: 4, fill: '#e8e3d0', stroke: '#8a8472' }, d);
    el('line', { x1: x0 + 7, x2: x0 + 11, y1: y0 + h / 2, y2: y0 + h / 2, stroke: '#6b6552', 'stroke-width': 1 }, d);
    txt(d, x0 + w - 4, y0 + h / 2 + 2, 'A4988', 5.5, '#fff', 'end', 600);
    const tg = el('title', {}, d); tg.textContent = 'Driver A4988 (placa HW-434)';
  }
  let psuG;
  function drawPsu(g) {
    psuG = el('g', { class: 'mj-psu' }, g);
    renderPsu();
  }
  function renderPsu() {
    if (!psuG) return;
    psuG.innerHTML = '';
    const { x, y, w, h } = PSU, on = S.psu.on;
    el('rect', { x, y, width: w, height: h, rx: 8, fill: 'var(--mj-case)', stroke: 'var(--line)' }, psuG);
    txt(psuG, x + 12, y + 18, 'Fuente DC · VMOT', 10, 'var(--muted)');
    el('rect', { x: x + 12, y: y + 26, width: 104, height: 34, rx: 3, fill: on ? '#12301f' : '#1d2224' }, psuG);
    txt(psuG, x + 110, y + 50, on ? S.psu.v.toFixed(1) + ' V' : '--.- V', 18, on ? '#7cf0a6' : '#4a5357', 'end', 600);
    // selector de voltaje
    [5, 9, 12, 24].forEach((v, i) => {
      const b = el('g', { class: 'mj-btn', 'data-v': v }, psuG);
      el('rect', { x: x + 12 + i * 27, y: y + 70, width: 24, height: 18, rx: 3, fill: S.psu.v === v ? 'var(--accent)' : 'var(--mj-btn)' }, b);
      txt(b, x + 24 + i * 27, y + 83, v + 'V', 8.5, S.psu.v === v ? '#fff' : 'var(--ink)', 'middle');
    });
    // interruptor
    const sw = el('g', { class: 'mj-btn', 'data-sw': 1 }, psuG);
    el('rect', { x: x + 134, y: y + 28, width: 60, height: 26, rx: 13, fill: on ? '#2e7d4f' : 'var(--mj-btn)', stroke: 'var(--line)' }, sw);
    el('circle', { cx: on ? x + 181 : x + 147, cy: y + 41, r: 10, fill: '#fff' }, sw);
    txt(psuG, x + 164, y + 70, on ? 'ENCENDIDA' : 'APAGADA', 8, on ? '#2e7d4f' : 'var(--muted)', 'middle', 600);
    // bornes
    el('circle', { cx: x + 24, cy: y + 118, r: 9, fill: '#c62828', stroke: '#7f1616' }, psuG);
    el('circle', { cx: x + 60, cy: y + 118, r: 9, fill: '#222', stroke: '#000' }, psuG);
    txt(psuG, x + 24, y + 142, '+', 10, 'var(--ink)', 'middle', 700);
    txt(psuG, x + 60, y + 142, '−', 10, 'var(--ink)', 'middle', 700);
    txt(psuG, x + w - 12, y + 122, 'A4988: 8–35 V', 8.5, 'var(--muted)', 'end');
  }
  // ---------------- batería, BMS, cargador, placa preperforada e interruptor ----------------
  let powerG;
  function drawPower(g) {
    // placa preperforada (estática)
    const pb = el('g', {}, g);
    el('rect', { x: pbX(0) - 10, y: pbY(0) - 10, width: (PB.cols - 1) * P + 20, height: (PB.rows - 1) * P + 20, rx: 3, fill: '#1f8a4c', stroke: '#13603a' }, pb);
    for (let c = 0; c < PB.cols; c++) for (let r = 0; r < PB.rows; r++) {
      el('circle', { cx: pbX(c), cy: pbY(r), r: 2.6, fill: '#d6d9de' }, pb);
      el('circle', { cx: pbX(c), cy: pbY(r), r: 1.1, fill: '#0b2b19' }, pb);
    }
    for (const [id, n] of Object.entries(POSTES)) {
      const p = pts.get(id);
      el('rect', { x: p.x - 3.4, y: p.y - 3.4, width: 6.8, height: 6.8, fill: '#111', opacity: 0.85 }, pb);
      el('rect', { x: p.x - 1, y: p.y - 1, width: 2, height: 2, fill: '#e8c24a' }, pb);
      txt(pb, p.x, p.y - 6, n, 6.5, '#fff', 'middle', 700);
    }
    txt(pb, pbX(0) - 8, pbY(PB.rows - 1) + 18, 'Placa preperforada (pads aislados)', 9, 'var(--muted)');
    // tiras de unión dibujadas como guía: ninguna (cada pad es independiente)
    powerG = el('g', { class: 'mj-psu' }, g);
    renderPower();
  }
  function renderPower() {
    if (!powerG) return;
    powerG.innerHTML = '';
    const b = bat, soc = S.bat.soc;
    // celdas
    for (const c of [3, 2, 1]) {
      const y = CELL.y[c], nl = CELL.negLeft[c], x0 = CELL.x0, x1 = CELL.x1, r = CELL.r;
      el('rect', { x: x0, y: y - r, width: x1 - x0, height: 2 * r, rx: 5, fill: c === 3 ? '#8e44ad' : '#3a8fd9', stroke: 'rgba(0,0,0,.35)' }, powerG);
      el('rect', { x: x0 + 8, y: y + r - 6, width: (x1 - x0 - 16) * soc, height: 3, fill: soc < 0.15 ? '#ff6b5b' : '#7cf0a6' }, powerG);
      const capX = nl ? x1 : x0 - 4;
      el('rect', { x: capX, y: y - 5, width: 4, height: 10, fill: '#cfd3d8' }, powerG);
      txt(powerG, (x0 + x1) / 2, y + 3, `Celda ${c} · 18650`, 9, '#fff', 'middle', 600);
      txt(powerG, x0 + 8, y - 3, nl ? '−' : '+', 11, '#fff', 'start', 700);
      txt(powerG, x1 - 8, y - 3, nl ? '+' : '−', 11, '#fff', 'end', 700);
    }
    const estado = b.short ? 'CORTOCIRCUITO' : b.on ? `${b.vp.toFixed(1)} V · ${Math.round(soc * 100)} %` : b.series ? `${b.vp.toFixed(1)} V (BMS sin conectar)` : 'celdas sueltas';
    txt(powerG, CELL.x0, CELL.y[3] - CELL.r - 8, 'Pack 3S: ' + estado, 9.5, b.short ? 'var(--bad)' : 'var(--ink)', 'start', 600);
    // cargador
    el('rect', { x: CHG.x, y: CHG.y, width: CHG.w, height: CHG.h, rx: 3, fill: '#2e8b57', stroke: '#1d5e3a' }, powerG);
    for (const id of ['CHG:BAT', 'CHG:GND']) { const p = pts.get(id); el('rect', { x: p.x - 3.5, y: p.y - 3.5, width: 7, height: 7, fill: '#d4af37' }, powerG); }
    txt(powerG, CHG.x + 22, CHG.y + 17, 'BAT +', 8, '#fff'); txt(powerG, CHG.x + 22, CHG.y + 41, 'GND −', 8, '#fff');
    txt(powerG, CHG.x, CHG.y - 6, 'Cargador USB-C 3S · 12,6 V', 9, 'var(--muted)');
    const led = b.chgRev ? '#ff3b30' : !b.usb ? '#16301f' : b.charging ? '#ff4d3a' : '#4cff7a';
    el('circle', { cx: CHG.x + 64, cy: CHG.y + 36, r: 4, fill: led, stroke: '#0c2716' }, powerG);
    txt(powerG, CHG.x + 64, CHG.y + 49, !b.usb ? 'sin USB' : b.chgRev ? 'invertido' : b.charging ? 'cargando' : b.chgToPack && b.on ? 'llena' : '12,6 V', 6.5, '#e8f5ec', 'middle');
    const usb = el('g', { class: 'mj-btn', 'data-usb': 1 }, powerG);
    el('rect', { x: CHG.x + CHG.w - 10, y: CHG.y + 18, width: 12, height: 16, rx: 2, fill: '#bfc3c8', stroke: '#7d8489' }, usb);
    if (b.usb) {
      el('path', { d: `M ${CHG.x + CHG.w + 2} ${CHG.y + 26} C ${CHG.x + CHG.w + 40} ${CHG.y + 26}, ${CHG.x + CHG.w + 30} ${CHG.y - 20}, ${CHG.x + CHG.w + 70} ${CHG.y - 22}`, stroke: '#3a3f44', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }, usb);
      txt(usb, CHG.x + CHG.w + 74, CHG.y - 19, 'USB-C 5 V', 8.5, 'var(--muted)');
    } else {
      el('rect', { x: CHG.x + CHG.w + 6, y: CHG.y + 14, width: 54, height: 24, rx: 4, fill: 'var(--mj-btn)', stroke: 'var(--line)' }, usb);
      txt(usb, CHG.x + CHG.w + 33, CHG.y + 30, 'enchufar', 8, 'var(--ink)', 'middle');
    }
    // BMS
    el('rect', { x: BMS.x, y: BMS.y, width: BMS.w, height: BMS.h, rx: 3, fill: '#2e8b57', stroke: '#1d5e3a' }, powerG);
    for (const n of ['B-', 'B1', 'B2', 'B+', 'P+', 'P-']) { const p = pts.get('BMS:' + n); el('rect', { x: p.x - 3.5, y: p.y - 3.5, width: 7, height: 7, fill: '#d4af37' }, powerG); }
    [['B−', 14], ['B1', 50], ['B2', 86], ['B+', 122]].forEach(([n, dx]) => txt(powerG, BMS.x + dx, BMS.y + 28, n, 7.5, '#fff', 'middle', 600));
    txt(powerG, BMS.x + BMS.w - 26, BMS.y + 29, 'P+', 7.5, '#fff', 'end', 600); txt(powerG, BMS.x + BMS.w - 26, BMS.y + 59, 'P−', 7.5, '#fff', 'end', 600);
    for (const k of [0, 1]) el('rect', { x: BMS.x + 20 + k * 36, y: BMS.y + 38, width: 22, height: 18, fill: '#222' }, powerG);
    txt(powerG, BMS.x + 110, BMS.y + 50, 'BMS 3S', 9, '#e8f5ec', 'middle', 600);
    el('circle', { cx: BMS.x + 110, cy: BMS.y + 60, r: 3, fill: b.on ? '#4cff7a' : '#16301f' }, powerG);
    // interruptor KCD1
    const on = S.sw;
    const kg = el('g', { class: 'mj-btn', 'data-kcd': 1 }, powerG);
    el('circle', { cx: KCD.x, cy: KCD.y, r: KCD.r, fill: '#1d1f21', stroke: '#000' }, kg);
    el('rect', { x: KCD.x - 15, y: KCD.y - 17, width: 30, height: 34, rx: 4, fill: on ? '#c0392b' : '#3a3d40' }, kg);
    el('rect', { x: KCD.x - 15, y: on ? KCD.y - 17 : KCD.y, width: 30, height: 17, rx: 4, fill: on ? '#e74c3c' : '#55595d' }, kg);
    txt(kg, KCD.x, KCD.y - 5, 'I', 10, '#fff', 'middle', 700); txt(kg, KCD.x, KCD.y + 13, 'O', 9, '#fff', 'middle', 700);
    for (const id of ['SW:1', 'SW:2']) { const p = pts.get(id); el('line', { x1: p.x, y1: KCD.y + KCD.r - 4, x2: p.x, y2: p.y, stroke: '#c9ccd1', 'stroke-width': 2.4 }, powerG); }
    txt(powerG, KCD.x, KCD.y - KCD.r - 7, 'Interruptor KCD1', 9, 'var(--muted)', 'middle');
    txt(powerG, KCD.x, KCD.y + KCD.r + 28, on ? 'I · ENCENDIDO' : 'O · APAGADO', 8, on ? '#2e7d4f' : 'var(--muted)', 'middle', 600);
  }
  svgBoard.addEventListener('click', e => {
    const b = e.target.closest('.mj-btn'); if (!b) return;
    if (b.dataset.pcusb) { pcUsbToggle(); return; }
    if (b.dataset.usb) { usbToggle(); return; }
    if (b.dataset.kcd) { kcdToggle(); return; }
    if (b.dataset.sw) S.psu.on = !S.psu.on; else S.psu.v = Number(b.dataset.v);
    renderPsu(); save(); onChange(); notify();
  });
  function usbToggle() { S.bat.usb = !S.bat.usb; refreshPower(); }
  function pcUsbToggle() { S.pcUsb = !S.pcUsb; renderPcUsb(); refreshPower(); }
  function kcdToggle() { S.sw = !S.sw; rebuildNets(); drawHotspots(); refreshPower(); }
  function refreshPower() { bat = battery(); buildSup(); renderPower(); save(); onChange(); notify(); }

  // ---------------- cables ----------------
  const COLORS = ['#e53935', '#212121', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#f5f5f5'];
  let color = COLORS[0];
  let pending = null, selected = null, hoverPt = null;
  S.wires = S.wires || [];
  const rubber = el('path', { fill: 'none', stroke: color, 'stroke-width': 3.2, 'stroke-dasharray': '5 4', 'stroke-linecap': 'round' }, svgTop);
  rubber.style.display = 'none';

  function wirePath(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len; if (ny > 0) { nx = -nx; ny = -ny; }
    const bow = Math.min(46, 0.2 * len) + 4;
    const cx = (a.x + b.x) / 2 + nx * bow, cy = (a.y + b.y) / 2 + ny * bow;
    return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
  }
  function drawWires() {
    svgWires.innerHTML = '';
    for (const w of S.wires) {
      const a = pts.get(w.a), b = pts.get(w.b); if (!a || !b) continue;
      const d = wirePath(a, b);
      const g = el('g', { class: 'mj-wire' + (w.id === selected ? ' sel' : ''), 'data-id': w.id }, svgWires);
      el('path', { d, class: 'hit', fill: 'none', stroke: 'transparent', 'stroke-width': 12 }, g);
      el('path', { d, fill: 'none', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
      el('path', { d, fill: 'none', stroke: w.color, 'stroke-width': 3.4, 'stroke-linecap': 'round' }, g);
      el('path', { d, class: 'mj-pulse', fill: 'none', stroke: '#fff', 'stroke-width': 1.4, 'stroke-dasharray': '3 9', 'stroke-linecap': 'round' }, g);
      for (const p of [a, b]) el('rect', { x: p.x - 2.6, y: p.y - 2.6, width: 5.2, height: 5.2, rx: 1, fill: '#bfc6ca', stroke: '#6d777c', 'stroke-width': 0.8 }, g);
      const t = el('title', {}, g); t.textContent = `${a.label} → ${b.label}  (clic para seleccionar, doble clic para quitar)`;
    }
    markPulses();
  }
  svgWires.addEventListener('click', e => {
    const g = e.target.closest('.mj-wire'); if (!g) return;
    e.stopPropagation(); selectWire(g.dataset.id);
  });
  function selectWire(id) { selected = id && id !== selected ? id : null; drawWires(); updateToolbar(); notify(); }
  svgWires.addEventListener('dblclick', e => { const g = e.target.closest('.mj-wire'); if (g) removeWire(g.dataset.id); });

  function uses(id) { return S.wires.reduce((n, w) => n + (w.a === id) + (w.b === id), 0); }
  function free(id) { const p = pts.get(id); return p && !p.disabled && !p.pin && uses(id) < p.cap; }
  function addWire(a, b, c = color) {
    S.wires.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), a, b, color: c });
    changed();
  }
  function removeWire(id) { S.wires = S.wires.filter(w => w.id !== id); if (selected === id) selected = null; changed(); }
  function changed() { rebuildNets(); bat = battery(); buildSup(); renderPower(); drawWires(); drawHotspots(); updateToolbar(); save(); onChange(); notify(); }
  const listeners = [];
  const notify = () => listeners.forEach(f => f());

  // ---------------- puntos interactivos ----------------
  function drawHotspots() {
    svgHot.innerHTML = '';
    for (const p of pts.values()) {
      if (p.disabled) continue;
      const big = p.id.includes(':');
      const c = el('circle', { cx: p.x, cy: p.y, r: big ? (p.id.startsWith('PSU') ? 9 : p.id.startsWith('PB') ? 3.4 : 4.6) : 4.2, class: 'mj-hot' + (p.pin ? ' pin' : '') + (uses(p.id) ? ' used' : ''), 'data-id': p.id }, svgHot);
      c.style.pointerEvents = 'all';
    }
    highlightNet(hoverPt);
  }
  const tip = document.getElementById('mjTip');
  const msg = document.getElementById('mjMsg');
  function say(s, bad) { msg.textContent = s; msg.className = 'mj-msg' + (bad ? ' bad' : ''); }
  svgHot.addEventListener('pointerover', e => {
    const c = e.target.closest('.mj-hot'); if (!c) return;
    hoverPt = c.dataset.id; highlightNet(hoverPt); showTip(hoverPt, c);
  });
  svgHot.addEventListener('pointerout', e => { if (e.target.closest('.mj-hot')) { hoverPt = null; highlightNet(null); tip.hidden = true; } });
  svgHot.addEventListener('click', e => {
    const c = e.target.closest('.mj-hot'); if (!c) return;
    e.stopPropagation();
    clickPoint(c.dataset.id);
  });
  // Un clic sobre un punto de conexión (lo usan la vista 2D y la 3D).
  function clickPoint(id) {
    const p = pts.get(id); if (!p || p.disabled) return;
    if (!pending) {
      if (p.pin) { say(`Ese agujero lo ocupa ${human(p.pin)}. Conecta el cable en otro agujero de la misma columna (quedan conectados).`, true); return; }
      if (!free(id)) { say(`${p.label} ya tiene un cable. Usa otro agujero conectado.`, true); return; }
      pending = id; rubber.style.display = ''; rubber.setAttribute('stroke', color);
      say(`Cable desde ${p.label}. Haz clic en el destino (Esc para cancelar).`);
    } else {
      if (id === pending) { cancel(); return; }
      if (p.pin) { say(`Ese agujero lo ocupa ${human(p.pin)}. Elige otro de la misma columna.`, true); return; }
      if (!free(id)) { say(`${p.label} ya tiene un cable.`, true); return; }
      const a = pending; cancel(); addWire(a, id);
      say(`Cable conectado: ${pts.get(a).label} → ${p.label}.`);
    }
    notify();
  }
  function cancel() { pending = null; rubber.style.display = 'none'; notify(); }
  scaler.addEventListener('pointermove', e => {
    if (!pending) return;
    const r = scaler.getBoundingClientRect(), s = r.width / W;
    const a = pts.get(pending), b = { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
    rubber.setAttribute('d', wirePath(a, b));
  });
  scaler.addEventListener('click', () => { if (pending) { cancel(); say('Cable cancelado.'); } if (selected) { selected = null; drawWires(); updateToolbar(); } });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,select,textarea')) return;
    if (e.key === 'Escape') { cancel(); selected = null; drawWires(); updateToolbar(); notify(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); removeWire(selected); }
  });
  function showTip(id, c) {
    const p = pts.get(id), root = find(id);
    const who = (members.get(root) || []).map(human);
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = p.pin ? human(p.pin) + ' · ' + p.label : p.label; tip.append(b);
    const s = document.createElement('span');
    s.textContent = who.length ? 'Conectado a: ' + [...new Set(who)].join(', ') : 'Sin conexión a ningún componente';
    tip.append(s);
    const r = c.getBoundingClientRect(), hr = host.getBoundingClientRect();
    tip.style.left = Math.min(hr.width - 250, Math.max(0, r.left - hr.left + 12)) + 'px';
    tip.style.top = (r.top - hr.top + host.scrollTop + 14) + 'px';
    tip.hidden = false;
  }
  function highlightNet(id) {
    const root = id ? find(id) : null;
    for (const c of svgHot.children) c.classList.toggle('net', !!root && find(c.dataset.id) === root);
  }

  // ---------------- barra de herramientas ----------------
  const sw = document.getElementById('mjColors');
  COLORS.forEach(c => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.title = 'Color del cable';
    b.setAttribute('aria-label', 'Color ' + c); b.onclick = () => { color = c; if (selected) { S.wires.find(w => w.id === selected).color = c; changed(); } updateToolbar(); };
    sw.append(b);
  });
  document.getElementById('mjDel').onclick = () => { if (selected) removeWire(selected); };
  document.getElementById('mjClear').onclick = () => {
    const b = document.getElementById('mjClear');
    if (b.dataset.confirm) { S.wires = []; selected = null; delete b.dataset.confirm; b.textContent = 'Quitar todos'; changed(); say('Se quitaron todos los cables.'); }
    else { b.dataset.confirm = 1; b.textContent = '¿Seguro? Clic otra vez'; setTimeout(() => { delete b.dataset.confirm; b.textContent = 'Quitar todos'; }, 3000); }
  };
  document.getElementById('mjRef').onclick = () => {
    S.wires = REFERENCIA.map(([a, b, c], i) => ({ id: 'r' + i, a, b, color: c }));
    // Montaje final: alimentado por la batería 3S, sin fuente de laboratorio, interruptor en I.
    S.psu.on = false; S.sw = true; S.pcUsb = false;
    // El montaje completo corre el programa final (main.cpp), no los programas de prueba.
    if (S.current !== 'main.cpp') { S.current = 'main.cpp'; const sel = document.getElementById('src'); if (sel) sel.value = 'main.cpp'; post('/fw', 'main.cpp'); }
    selected = null; rebuildNets(); renderPsu(); renderPcUsb(); changed();
    say('Montaje completo cargado: protoboard, batería 3S, BMS, cargador y placa de potencia, con el interruptor en I y el USB del computador desconectado. Puedes modificarlo.');
  };
  function updateToolbar() {
    [...sw.children].forEach((b, i) => { b.classList.toggle('on', COLORS[i] === color); b.setAttribute('aria-pressed', COLORS[i] === color); });
    document.getElementById('mjDel').disabled = !selected;
    document.getElementById('mjCount').textContent = S.wires.length + (S.wires.length === 1 ? ' cable' : ' cables');
  }

  // Cableado de referencia (el que describe main.cpp). MS1 a 3.3 V y MS2/MS3
  // libres = medio paso, igual que MICROPASOS = 2 en el firmware.
  const REFERENCIA = [
    ['i4', 'TP2', '#e53935'], ['a14', 'TN14', '#212121'], ['i16', 'BN16', '#212121'], ['TN62', 'BN62', '#212121'],
    ['i26', 'BP26', '#fb8c00'], ['i27', 'BN27', '#212121'], ['i33', 'BN33', '#212121'], ['i32', 'TP35', '#e53935'],
    ['a27', 'TP27', '#e53935'], ['b30', 'b31', '#e53935'], ['a31', 'TP31', '#e53935'],
    ['b13', 'b32', '#fdd835'], ['a12', 'b33', '#1e88e5'], ['c11', 'b26', '#43a047'],
    ['d44', 'TN50', '#212121'], ['d46', 'TP51', '#e53935'], ['e45', 'j6', '#8e24aa'],
    ['j30', 'MOT:A+', '#212121'], ['j31', 'MOT:A-', '#43a047'], ['j29', 'MOT:B+', '#e53935'], ['j28', 'MOT:B-', '#1e88e5'],
    ['a10', 'DSP:A', '#43a047'], ['a9', 'DSP:B', '#43a047'], ['a8', 'DSP:C', '#43a047'], ['a7', 'DSP:D', '#43a047'],
    ['a6', 'DSP:E', '#43a047'], ['a5', 'DSP:F', '#43a047'], ['a4', 'DSP:G', '#43a047'], ['a3', 'DSP:DP', '#43a047'],
    ['j3', 'DSP:DIG1', '#8e24aa'], ['j7', 'DSP:DIG2', '#8e24aa'], ['j8', 'DSP:DIG3', '#8e24aa'], ['j9', 'DSP:DIG4', '#8e24aa'],
    // Batería 3S, BMS, cargador y placa de potencia (etapas 9–11 del armado guiado)
    ['CEL1:+', 'CEL2:-', '#f5f5f5'], ['CEL2:+', 'CEL3:-', '#f5f5f5'],
    ['BMS:B-', 'PB:2-1', '#212121'], ['CEL1:-', 'PB:2-1', '#212121'],
    ['BMS:B1', 'PB:5-1', '#fdd835'], ['CEL1:+', 'PB:5-1', '#fdd835'],
    ['BMS:B2', 'PB:8-1', '#fdd835'], ['CEL2:+', 'PB:8-1', '#fdd835'],
    ['BMS:B+', 'PB:11-1', '#fb8c00'], ['CEL3:+', 'PB:11-1', '#fb8c00'],
    ['BMS:P+', 'PB:14-4', '#e53935'], ['BMS:P-', 'PB:14-7', '#212121'],
    ['CHG:BAT', 'PB:14-4', '#e53935'], ['CHG:GND', 'PB:14-7', '#212121'],
    ['PB:14-4', 'SW:1', '#fb8c00'], ['SW:2', 'BP55', '#fb8c00'], ['PB:14-7', 'BN53', '#212121'],
    ['j17', 'BP17', '#fb8c00'],
  ];

  // ---------------- redes (union-find) ----------------
  let parent = new Map(), members = new Map();
  function find(x) { if (!parent.has(x)) parent.set(x, x); let r = x; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; } return r; }
  function union(a, b) { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); }
  function rebuildNets() {
    parent = new Map();
    for (const [a, b] of baseUnions) union(a, b);
    for (const w of S.wires) union(w.a, w.b);
    if (S.sw) union('SW:1', 'SW:2');   // interruptor en I: sus dos patas quedan unidas
    members = new Map();
    const nodes = new Set(baseUnions.map(u => u[0]).filter(n => n.includes(':')));
    for (const id of pts.keys()) if (id.includes(':')) nodes.add(id);
    for (const n of nodes) { const r = find(n); if (!members.has(r)) members.set(r, []); if (!members.get(r).includes(n)) members.get(r).push(n); }
  }
  const net = n => members.get(find(n)) || [n];
  const inNet = (a, b) => find(a) === find(b);

  // ---------------- evaluación eléctrica ----------------
  // ---------------- batería 3S, BMS y cargador ----------------
  S.bat = S.bat || { soc: 0.6, usb: false };
  S.sw = !!S.sw;
  S.pcUsb = S.pcUsb !== false;   // cable USB del computador al Nano (solo para programar y alimentar al inicio)
  let nanoOn = true;            // el Nano tiene energía por USB o por VIN (6–21 V)
  const CELL_NODES = ['CEL1:-', 'CEL1:+', 'CEL2:-', 'CEL2:+', 'CEL3:-', 'CEL3:+'];
  const SENSE = { 'BMS:B-': 'CEL1:-', 'BMS:B1': 'CEL1:+', 'BMS:B2': 'CEL2:+', 'BMS:B+': 'CEL3:+' };
  let bat = { soc: S.bat.soc, vc: 3.7, vp: 11.1, series: false, sense: false, senseWrong: [], missing: [], on: false, usb: false, chgToPack: false, chgRev: false, charging: false, short: 0 };
  // Voltaje de cada celda según su carga (3,0 V vacía, 4,2 V llena) y estado del BMS.
  function battery() {
    const soc = Math.max(0, Math.min(1, S.bat.soc)), vc = 3.0 + 1.2 * soc;
    // Potencial de cada borne siguiendo las uniones: si dos bornes con potencial
    // distinto quedan en la misma red, hay un cortocircuito.
    const pot = new Map(); let short = 0;
    pot.set(find('CEL1:-'), 0);
    for (let k = 0; k < 4; k++) for (const c of [1, 2, 3]) {
      const a = find(`CEL${c}:-`), b = find(`CEL${c}:+`);
      if (a === b) { short = short || c; continue; }
      const pa = pot.get(a), pb = pot.get(b);
      if (pa !== undefined && pb === undefined) pot.set(b, pa + vc);
      else if (pb !== undefined && pa === undefined) pot.set(a, pb - vc);
      else if (pa !== undefined && Math.abs(pb - pa - vc) > 0.01) short = short || c;
    }
    const series = inNet('CEL1:+', 'CEL2:-') && inNet('CEL2:+', 'CEL3:-');
    const missing = [], senseWrong = [];
    for (const [pad, want] of Object.entries(SENSE)) {
      if (inNet(pad, want)) continue;
      if (CELL_NODES.some(n => inNet(pad, n))) senseWrong.push(pad); else missing.push(pad);
    }
    const sense = series && !short && !missing.length && !senseWrong.length;
    const usb = !!S.bat.usb;
    const chgToPack = inNet('CHG:BAT', 'BMS:P+') && inNet('CHG:GND', 'BMS:P-');
    const chgRev = inNet('CHG:BAT', 'BMS:P-') || inNet('CHG:GND', 'BMS:P+') || inNet('CHG:BAT', 'CHG:GND');
    const on = sense && (soc > 0.003 || (usb && chgToPack && !chgRev));   // el BMS corta si la batería se vacía
    const charging = usb && on && chgToPack && !chgRev && soc < 1;
    return { soc, vc, vp: 3 * vc, series, sense, senseWrong, missing, on, usb, chgToPack, chgRev, charging, short };
  }
  // Fuentes de energía activas: nodo -> voltaje respecto de GND.
  let SUP = new Map([['PSU:-', 0]]);
  function buildSup() {
    SUP = new Map([['PSU:-', 0]]);
    if (S.psu.on) SUP.set('PSU:+', S.psu.v);
    if (bat.on) { SUP.set('BMS:P+', bat.vp); SUP.set('BMS:P-', 0); }
    if (bat.usb && !bat.chgRev) { SUP.set('CHG:BAT', bat.on && bat.chgToPack ? bat.vp : 12.6); SUP.set('CHG:GND', 0); }
    updateNanoOn();
  }
  // ¿Tiene energía el Nano? Por USB del computador o por VIN (6–21 V desde la fuente o la batería).
  function updateNanoOn() {
    const vin = Math.max(0, ...net('NANO:VIN').map(m => SUP.get(m) || 0));
    nanoOn = S.pcUsb || vin >= 6;
  }
  const SUP_NAME = { 'PSU:+': 'la fuente', 'BMS:P+': 'la batería', 'CHG:BAT': 'el cargador' };

  // Fuentes de una red: alimentación del Nano, salidas del firmware, la fuente y la batería.
  function sources(node, out, mask) {
    const vs = [];
    for (const m of net(node)) {
      if (m === 'NANO:3V3') { if (nanoOn) vs.push(3.3); }
      else if (m === 'NANO:VBUS') { if (S.pcUsb) vs.push(5); }
      else if (m === 'NANO:GND') vs.push(0);
      else if (SUP.has(m)) vs.push(SUP.get(m));
      else if (m.startsWith('NANO:')) { const i = NANO_IDX[m.slice(5)]; if (i !== undefined && (out >>> i) & 1) vs.push((mask >>> i) & 1 ? 3.3 : 0); }
    }
    return vs;
  }
  function volt(node, out, mask) { const vs = sources(node, out, mask); if (!vs.length) return null; return vs.every(v => v === vs[0]) ? vs[0] : NaN; }
  const logic = v => v === null || Number.isNaN(v) ? null : v >= 1.65 ? 1 : 0;

  // Al volver a esta pestaña, reenvía su perilla para que el firmware use este valor.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lastAdcSent = -1; });
  let floatAdc = 2048, lastAdcSent = -1, lastAdcAt = 0, cargado = false, lastBatT = performance.now(), lastPct = '';
  S.mj = { checks: [], motor: { ok: false, sign: 1, micro: 16 }, disp: new Array(32).fill(0), danger: false };

  function evaluate(t) {
    if (t && !nanoOn) t = { ...t, out: 0, lv: 0, fr: [], half: 0, pul: 0, hz: 0 };   // Nano sin energía: no hay salidas
    const out = t ? t.out : 0, lv = t ? t.lv : 0;
    const checks = [];
    const add = (state, text) => checks.push({ state, text });
    const apagadoPorSw = !S.sw && S.wires.some(w => /^SW:/.test(w.a) || /^SW:/.test(w.b));
    if (!nanoOn) add(apagadoPorSw ? 'warn' : 'bad', apagadoPorSw ? 'Rotador apagado: el interruptor está en O y el Nano queda sin energía.' : 'El Nano no tiene energía: conecta el USB del computador o lleva 6–21 V a VIN.');
    const has = (node, what) => net(node).includes(what);
    let danger = false;

    // Batería: carga (acelerada en la simulación) y estado del BMS
    const nowT = performance.now(), dt = Math.min(1000, nowT - lastBatT); lastBatT = nowT;
    bat = battery();
    if (bat.charging) S.bat.soc = Math.min(1, S.bat.soc + dt / 90000);   // 0 → 100 % en 90 s
    buildSup();
    const pct = Math.round(S.bat.soc * 100) + '|' + bat.on + bat.charging + bat.short + bat.series + bat.usb + bat.chgRev;
    if (pct !== lastPct) { lastPct = pct; renderPower(); save(); setTimeout(notify, 0); }
    if (bat.short) { add('bad', `Cortocircuito en la celda ${bat.short}: sus dos bornes quedaron unidos. En la vida real la celda se calienta y puede incendiarse.`); danger = true; }

    // Cortos y sobretensión
    const POS = m => (SUP.get(m) || 0) > 0 || (m === 'NANO:3V3' && nanoOn) || (m === 'NANO:VBUS' && S.pcUsb);
    const NEG = m => SUP.get(m) === 0 || m === 'NANO:GND';
    const LOGICA = ['DRV:VDD', 'DRV:EN', 'DRV:MS1', 'DRV:MS2', 'DRV:MS3', 'DRV:RST', 'DRV:SLP', 'DRV:STEP', 'DRV:DIR'];
    const seen = new Set();
    for (const [root, ms] of members) {
      if (seen.has(root)) continue; seen.add(root);
      const vs = sources(ms[0], out, lv).filter(v => v > 0), gnd = sources(ms[0], out, lv).includes(0);
      const supply = ms.some(POS);
      if (supply && ms.some(NEG)) { add('bad', `Cortocircuito: ${ms.filter(m => POS(m) || NEG(m)).map(human).join(' con ')}.`); danger = true; }
      const hv = Math.max(0, ...ms.map(m => SUP.get(m) || 0));
      if (hv > 5.5) {
        const from = SUP_NAME[ms.find(m => SUP.get(m) === hv)] || 'la fuente';
        const victims = ms.filter(m => (m.startsWith('NANO:') && m !== 'NANO:VIN') || m.startsWith('POT:') || m.startsWith('DSP:') || LOGICA.includes(m));
        if (victims.length) { add('bad', `Peligro: ${hv.toFixed(1)} V de ${from} llegan a ${victims.map(human).join(', ')}. En la vida real eso quema el ESP32 o el driver.`); danger = true; }
        if (ms.includes('NANO:VIN') && hv > 21) { add('bad', `Peligro: VIN del Nano recibe ${hv.toFixed(1)} V; acepta entre 6 y 21 V.`); danger = true; }
      }
      const distintos = [...new Set(ms.filter(m => (SUP.get(m) || 0) > 0).map(m => SUP.get(m).toFixed(1)))];
      if (distintos.length > 1) { add('bad', `Dos fuentes con distinto voltaje unidas (${distintos.join(' V y ')} V): ${ms.filter(m => SUP.get(m) > 0).map(human).join(' con ')}.`); danger = true; }
      if (!supply && vs.length && gnd && ms.some(m => m.startsWith('NANO:D') || m.startsWith('NANO:A'))) add('warn', `Salida en corto: ${ms.filter(m => m.startsWith('NANO:')).map(human).join(', ')} choca con otra señal o con GND.`);
      if (ms.includes('NANO:VBUS') && ms.some(m => /^NANO:(D|A)\d/.test(m))) add('warn', `${ms.filter(m => /^NANO:(D|A)\d/.test(m)).map(human).join(', ')} recibe 5 V: los pines del ESP32 son de 3.3 V.`);
    }

    // Driver A4988
    const logicPower = [3.3, 5].includes(volt('DRV:VDD', out, lv)) && has('DRV:GND', 'NANO:GND');
    add(logicPower ? 'ok' : 'bad', logicPower ? 'A4988 con lógica alimentada (VDD a 3.3 V y GND al Nano).' : 'A4988 sin lógica: conecta VDD al 3.3 V del Nano y un GND del driver al GND del Nano.');
    const vn = net('DRV:VMOT');
    const viaPsu = vn.includes('PSU:+'), viaBat = vn.some(m => m === 'BMS:P+' || m === 'CHG:BAT'), viaSw = vn.includes('SW:1') || vn.includes('SW:2');
    const vmotRaw = volt('DRV:VMOT', out, lv), vmotV = vmotRaw === null || Number.isNaN(vmotRaw) ? 0 : vmotRaw;
    const gndOk = net('DRV:GND').some(m => SUP.get(m) === 0);
    const powerOk = (viaPsu || viaBat) && gndOk && vmotV >= 8 && vmotV <= 35;
    add(powerOk ? 'ok' : viaSw && !viaPsu && !viaBat && !S.sw ? 'warn' : 'bad', !(viaPsu || viaBat || viaSw) ? 'Motor sin energía: conecta VMOT al + de la fuente (o de la batería) y GND del driver al −.'
      : viaSw && !viaPsu && !viaBat ? (S.sw ? 'El interruptor no recibe energía: conecta su otra pata al poste P+.' : 'El interruptor está en O: el motor no recibe los 12 V de la batería.')
        : Number.isNaN(vmotRaw) ? 'VMOT recibe dos voltajes distintos a la vez.'
          : viaPsu && !viaBat && !S.psu.on ? 'La fuente está apagada: enciéndela con el interruptor.'
            : viaBat && !bat.on && !SUP.has('CHG:BAT') ? 'La batería no entrega energía: revisa las celdas y el BMS (B−, B1, B2 y B+).'
              : !gndOk ? 'Falta el − de la fuente o de la batería en el GND del driver.'
                : vmotV < 8 ? `VMOT = ${vmotV.toFixed(1)} V: el A4988 necesita al menos 8 V para mover el motor.` : `VMOT = ${vmotV.toFixed(1)} V desde ${viaBat ? 'la batería' : 'la fuente'}.`);
    const commonGnd = has('DRV:GND', 'NANO:GND') && gndOk;
    add(commonGnd ? 'ok' : 'bad', commonGnd ? `GND común entre Nano, driver y ${net('DRV:GND').includes('BMS:P-') ? 'batería' : 'fuente'}.` : 'Falta GND común: el − de la fuente (o el P− de la batería) y el GND del Nano deben estar unidos (a través del GND del driver o de un riel).');

    const lvl = n => logic(volt(n, out, lv));
    const slp = lvl('DRV:SLP') ?? 1; // pull-up en la placa
    let rst = lvl('DRV:RST'); if (rst === null && inNet('DRV:RST', 'DRV:SLP')) rst = slp;
    const awake = rst === 1 && slp === 1;
    add(awake ? 'ok' : 'bad', awake ? 'RESET y SLEEP en alto: el driver está activo.' : rst === null ? 'RESET quedó al aire: únelo a SLEEP o a 3.3 V.' : 'RESET o SLEEP en bajo: el driver está dormido.');
    const en = lvl('DRV:EN') ?? 0; // pull-down en la placa
    const enFrom = net('DRV:EN').filter(m => m.startsWith('NANO:')).map(human).join(', ');
    add(en === 0 ? 'ok' : 'bad', en === 0 ? `EN en bajo (${enFrom || 'pull-down interno'}): bobinas habilitadas.` : 'EN en alto: el driver está deshabilitado.');
    const stepOk = has('DRV:STEP', 'NANO:D2') && ((out >>> 2) & 1);
    const stepOther = net('DRV:STEP').filter(m => m.startsWith('NANO:') && m !== 'NANO:D2').map(human);
    add(stepOk ? 'ok' : 'bad', stepOk ? 'STEP recibe los pulsos de D2.' : stepOther.length ? `STEP está en ${stepOther.join(', ')}, pero el firmware genera los pulsos en D2.` : 'STEP sin conectar: únelo a D2 del Nano.');
    let dir = lvl('DRV:DIR');
    const dirD3 = has('DRV:DIR', 'NANO:D3');
    add(dir === null ? 'warn' : dirD3 ? 'ok' : 'warn', dir === null ? 'DIR al aire: el sentido de giro queda indefinido. Únelo a D3.' : dirD3 ? 'DIR recibe el sentido desde D3.' : 'DIR no está en D3: el firmware no podrá cambiar el sentido.');
    if (dir === null) dir = 0;
    const ms = ['DRV:MS1', 'DRV:MS2', 'DRV:MS3'].map(n => lvl(n) ?? 0);
    S.ms = ms;
    const micro = ({ '000': 1, '100': 2, '010': 4, '110': 8, '111': 16 })[ms.join('')] || null;
    add(micro ? (micro === (S.fwMicro || micro) ? 'ok' : 'warn') : 'bad',
      micro ? `MS1–MS3 = ${ms.map(b => b ? 'H' : 'L').join('')}: ${micro === 1 ? 'paso completo' : '1/' + micro + ' paso'}${S.fwMicro && micro !== S.fwMicro ? ` (el firmware asume 1/${S.fwMicro})` : ''}.` : 'Combinación MS1–MS3 no válida.');

    // Bobinas del motor
    const outs = ['1A', '1B', '2A', '2B'], mots = ['A+', 'A-', 'B+', 'B-'];
    const map = {}; let open = false, bad = false;
    for (const m of mots) {
      const d = net('MOT:' + m).filter(x => x.startsWith('DRV:') && outs.includes(x.slice(4)));
      if (d.length === 0) open = true; else if (d.length > 1) bad = true; else map[m] = d[0].slice(4);
      if (net('MOT:' + m).some(x => /NANO|PSU|POT|DSP/.test(x))) bad = true;
    }
    let coilSign = 1;
    if (!open && !bad) {
      const coilOf = o => o[0];
      if (coilOf(map['A+']) !== coilOf(map['A-']) || coilOf(map['B+']) !== coilOf(map['B-'])) bad = true;
      else {
        const sA = map['A+'].endsWith('A') ? 1 : -1, sB = map['B+'].endsWith('A') ? 1 : -1;
        coilSign = coilOf(map['A+']) === '1' ? sA * sB : -sA * sB;
      }
    }
    add(open ? 'bad' : bad ? 'bad' : 'ok', open ? 'Bobinas incompletas: conecta A+, A−, B+ y B− del motor a 1A, 1B, 2A y 2B.'
      : bad ? 'Bobinas cruzadas: cada bobina del motor (A± o B±) debe ir a un mismo par del driver (1A/1B o 2A/2B). Así el motor vibra y no gira.'
        : `Bobinas bien conectadas${coilSign < 0 ? ' (con el sentido invertido respecto de DIR)' : ''}.`);

    const motorOk = logicPower && powerOk && commonGnd && awake && en === 0 && stepOk && !open && !bad && !danger && !!micro;
    S.mj.motor = { ok: motorOk, sign: (dir ? 1 : -1) * coilSign, micro: micro || 16, vibrate: bad && !open && stepOk && powerOk };

    // Potenciómetro -> A0
    let v = null;
    if (has('NANO:A0', 'POT:SIG')) {
      const hi = volt('POT:VCC', out, lv), lo = volt('POT:GND', out, lv), pos = S.pot / 4095;
      if (hi !== null && lo !== null && !Number.isNaN(hi) && !Number.isNaN(lo)) v = lo + (hi - lo) * pos;
      else if (hi !== null && !Number.isNaN(hi)) v = hi; else if (lo !== null && !Number.isNaN(lo)) v = lo;
      const okPot = inNet('POT:VCC', 'NANO:3V3') && inNet('POT:GND', 'NANO:GND');
      const rev = inNet('POT:VCC', 'NANO:GND') && inNet('POT:GND', 'NANO:3V3');
      add(okPot ? 'ok' : rev ? 'warn' : 'warn', okPot ? 'Potenciómetro: 3.3 V, cursor en A0 y GND.' : rev ? 'Potenciómetro invertido (3.3 V y GND cruzados): funciona al revés.' : 'Al potenciómetro le falta 3.3 V o GND: A0 no recorre todo el rango.');
    } else {
      const direct = volt('NANO:A0', out, lv);
      if (direct !== null && !Number.isNaN(direct)) v = direct;
      add('warn', v === null ? 'A0 flotando: el cursor del potenciómetro no llega a A0 y la lectura cambia sola.' : 'A0 está unido directo a una tensión fija, no al potenciómetro.');
    }
    let adc;
    if (v === null) { floatAdc = Math.max(0, Math.min(4095, floatAdc + (Math.random() - 0.5) * 220)); adc = Math.round(floatAdc); }
    else adc = Math.round(Math.max(0, Math.min(3.3, v)) / 3.3 * 4095);
    const now = performance.now();
    // Solo la pestaña visible manda la perilla: con varias pestañas abiertas, cada una
    // mandaría su propia posición y el motor cambiaría de sentido sin parar.
    const visible = document.visibilityState === 'visible';
    if (cargado && visible && adc !== lastAdcSent && now - lastAdcAt > (v === null ? 250 : 40)) { lastAdcSent = adc; lastAdcAt = now; post('/pot', adc); }

    // Display: combina las combinaciones de niveles con el cableado
    const segs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'];
    const acc = new Array(32).fill(0); let total = 0;
    const segNets = segs.map(s => 'DSP:' + s), digNets = [1, 2, 3, 4].map(d => 'DSP:DIG' + d);
    if (t && t.fr) for (const [mask, us] of t.fr) {
      total += us;
      const segOn = segNets.map(n => logic(volt(n, out, mask)) === 1);
      digNets.forEach((dn, d) => {
        if (logic(volt(dn, out, mask)) !== 0) return;
        segOn.forEach((on, s) => { if (on) acc[d * 8 + s] += us; });
      });
    }
    S.mj.disp = acc.map(a => total && a / total > 0.03 ? 1 : 0);
    const segWired = segNets.filter(n => net(n).some(m => m.startsWith('NANO:'))).length, digWired = digNets.filter(n => net(n).some(m => m.startsWith('NANO:'))).length;
    add(segWired === 8 && digWired === 4 ? 'ok' : 'warn', `Display: ${segWired}/8 segmentos y ${digWired}/4 dígitos conectados al Nano.`);

    // Batería, BMS, cargador y VIN (solo cuando ya se usan)
    const usaBat = S.wires.some(w => /^(CEL|BMS|CHG|SW|PB)/.test(w.a) || /^(CEL|BMS|CHG|SW|PB)/.test(w.b));
    if (usaBat) {
      if (!bat.short) add(bat.series ? 'ok' : 'warn', bat.series ? `Celdas en serie: ${bat.vp.toFixed(1)} V (3 × ${bat.vc.toFixed(2)} V).` : 'Celdas sin unir en serie: une Celda 1 + con Celda 2 − y Celda 2 + con Celda 3 −.');
      if (bat.senseWrong.length) { add('bad', `BMS: ${bat.senseWrong.map(human).join(', ')} va a la celda equivocada. El orden es B− (celda 1 −), B1 (celda 1 +), B2 (celda 2 +), B+ (celda 3 +); un error daña el BMS.`); danger = true; }
      else add(bat.sense ? 'ok' : 'warn', bat.sense ? `BMS conectado en orden: salida P+ / P− ${bat.on ? 'activa' : 'cortada (batería vacía)'}.` : `BMS: falta conectar ${bat.missing.map(human).join(', ')}.`);
      if (bat.usb) add(bat.chgRev ? 'bad' : bat.charging ? 'ok' : bat.chgToPack && bat.on ? 'ok' : 'warn',
        bat.chgRev ? 'Cargador invertido: BAT va a P+ y GND a P−.' : bat.charging ? `Cargando: ${Math.round(S.bat.soc * 100)} % (carga acelerada en la simulación).` : bat.chgToPack && bat.on ? 'Batería llena: el cargador deja de cargar a 12,6 V.' : 'Cargador enchufado, pero BAT y GND no llegan a P+ y P−.');
      if (bat.usb && bat.chgRev) danger = true;
      const vin = volt('NANO:VIN', out, lv);
      if (vin !== null && !Number.isNaN(vin)) add(vin >= 6 && vin <= 21 ? 'ok' : 'warn', vin >= 6 && vin <= 21 ? `Nano alimentado por VIN (${vin.toFixed(1)} V)${S.pcUsb ? ': ya puedes desconectar el USB del computador.' : ', sin el computador.'}` : `VIN = ${vin.toFixed(1)} V: el Nano ESP32 necesita entre 6 y 21 V en VIN.`);
    }

    // Con el Nano apagado, los avisos de lógica (VDD, STEP, DIR) son consecuencia, no causa: se ocultan.
    if (!nanoOn) for (let i = checks.length - 1; i >= 0; i--) if (/^(A4988 sin lógica|STEP sin conectar|STEP está en|DIR al aire|RESET o SLEEP en bajo|RESET quedó al aire|Potenciómetro)/.test(checks[i].text) && checks[i].state !== 'ok') checks.splice(i, 1);
    S.mj.checks = checks; S.mj.danger = danger;
    renderChecks();
    if (dispEl) dispEl.values = S.mj.disp;
    markPulses(t);
    return S.mj;
  }

  let lastPulse = false;
  function markPulses(t) {
    const pulsing = t ? t.half > 0 : lastPulse; lastPulse = pulsing;
    for (const g of svgWires.children) {
      const w = S.wires.find(x => x.id === g.dataset.id); if (!w) continue;
      g.classList.toggle('pulse', pulsing && (inNet(w.a, 'NANO:D2') || inNet(w.b, 'NANO:D2')));
    }
  }

  const checksEl = document.getElementById('mjChecks');
  let lastChecks = '';
  function renderChecks() {
    const html = S.mj.checks.map(c => `<li class="${c.state}"><span aria-hidden="true">${c.state === 'ok' ? '✓' : c.state === 'bad' ? '✕' : '!'}</span>${escapeHtml(c.text)}</li>`).join('');
    if (html !== lastChecks) { checksEl.innerHTML = html; lastChecks = html; }
  }
  const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- persistencia ----------------
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const data = JSON.stringify({ version: 2, wires: S.wires, psu: S.psu, pot: S.pot, bat: S.bat, sw: S.sw, pcUsb: S.pcUsb });
      try { localStorage.setItem('biotilt-montaje', data); } catch (e) { /* sin almacenamiento local */ }
      post('/montaje', data);
    }, 300);
  }
  async function load() {
    let data = null;
    try { const r = await fetch('/montaje'); if (r.status === 200) data = await r.json(); } catch (e) { /* servidor sin archivo */ }
    if (!data) { try { data = JSON.parse(localStorage.getItem('biotilt-montaje') || 'null'); } catch (e) { data = null; } }
    if (data) {
      S.wires = (data.wires || []).filter(w => pts.has(w.a) && pts.has(w.b));
      if (data.psu) S.psu = data.psu;
      if (typeof data.pot === 'number') { S.pot = data.pot; if (potEl) potEl.value = S.pot; }
      if (data.bat) S.bat = { soc: Number(data.bat.soc) || 0, usb: !!data.bat.usb };
      S.sw = !!data.sw;
      S.pcUsb = data.pcUsb !== false;
    }
    cargado = true;
    renderPsu(); renderPcUsb(); rebuildNets(); bat = battery(); buildSup(); renderPower(); drawWires(); drawHotspots(); updateToolbar(); evaluate(S.tele); onChange(); notify();
    say(S.wires.length ? `Montaje cargado: ${S.wires.length} cables.` : 'Haz clic en un agujero y luego en otro para tender un cable. Pasa el cursor sobre un agujero para ver con qué está conectado.');
  }

  // ---------------- escala ----------------
  function fit() { const s = Math.min(1.25, host.clientWidth / W); scaler.style.transform = `scale(${s})`; host.style.height = H * s + 'px'; }
  new ResizeObserver(fit).observe(host); fit();

  rebuildNets();
  buildParts().catch(err => say('No pude cargar las piezas: ' + err.message, true));

  const ready = new Promise(res => listeners.push(function once() { listeners.splice(listeners.indexOf(once), 1); res(); }));
  return {
    evaluate, ready,
    // Para la vista 3D: comparte puntos, cables, redes y acciones con la 2D.
    geo: { W, H, BX, BY, BW, BH, P, colX, rowY, RAIL_Y, NCOL, railHas, DRV_COL0, DRV_TOP, DRV_BOT, POT_COL, DSP_X, DSP_Y, MOT_X, MOT_Y, PSU, NANO_POS, CELL, PB, pbX, pbY, POSTES, CHG, BMS, KCD },
    points: () => pts, wires: () => S.wires, bodies: () => bodies,
    netRoot: id => find(id), members: root => members.get(root) || [], human,
    click: clickPoint, cancel, pending: () => pending, selected: () => selected, select: selectWire, remove: removeWire,
    color: () => color, say, onUpdate: f => listeners.push(f),
    psuToggle() { S.psu.on = !S.psu.on; renderPsu(); save(); onChange(); notify(); },
    psuSet(v) { S.psu.v = v; renderPsu(); save(); onChange(); notify(); },
    setMotorAngle(a) { if (motEl) motEl.angle = ((a % 360) + 360) % 360; },
    // Para el armado guiado (tutorial.js)
    addWire(a, b, c) { addWire(a, b, c); }, free,
    clearWires() { S.wires = []; selected = null; cancel(); changed(); },
    inNet: (a, b) => inNet(a, b), label: id => (pts.get(id) || { label: id }).label,
    setPotKnob(v) { if (potEl && Math.abs(potEl.value - v) > 0.5) potEl.value = v; save(); },
    // Batería e interruptor
    bat: () => bat, usbToggle, kcdToggle, pcUsbToggle, nanoOn: () => nanoOn,
    removeWiresAt(prefix) { S.wires = S.wires.filter(w => !w.a.startsWith(prefix) && !w.b.startsWith(prefix)); selected = null; changed(); },
  };
};
