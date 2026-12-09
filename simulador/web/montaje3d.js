// Vista 3D del montaje (three.js, MIT: ver vendor/LICENSE-three.txt).
// Comparte puntos, cables, redes y evaluación con montaje.js: aquí solo se
// dibuja y se traducen los clics 3D a las mismas acciones.
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

export function init3d({ S, M, setPot, host }) {
  const g = M.geo;
  const K = 0.1;                        // 1 px del plano 2D = 0.1 unidades 3D
  const MM = 3.78 * K;                  // 1 mm en unidades 3D
  const BB_H = 8.5 * MM;                // alto de la protoboard
  const to3 = (x, y, h = 0) => new THREE.Vector3((x - g.W / 2) * K, h, (y - g.H / 2) * K);
  const from3 = v => ({ x: v.x / K + g.W / 2, y: v.z / K + g.H / 2 });

  // ---------------- escena ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 2, 0.5, 800);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 20; controls.maxDistance = 260;
  const HOME = { pos: new THREE.Vector3(4, 92, 122), target: new THREE.Vector3(8, 10, -20) };
  function home() { camera.position.copy(HOME.pos); controls.target.copy(HOME.target); controls.update(); }
  home();

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9499, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-40, 90, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 60, bottom: -60, near: 10, far: 250 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });
  const box = (w, h, d, m, x = 0, y = 0, z = 0, parent = scene) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
    b.castShadow = true; b.receiveShadow = true; parent.add(b); return b;
  };
  const cyl = (r, h, m, parent = scene, seg = 24) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); c.castShadow = true; c.receiveShadow = true; parent.add(c); return c; };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    t.redraw = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
    t.redraw(); return t;
  };
  const topTextured = (w, h, d, tex, side, x, y, z) => {
    const s = mat(side), m = [s, s, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), s, s, s];
    return box(w, h, d, m, x, y, z);
  };
  const GOLD = mat(0xd4b04a, { metalness: 0.8, roughness: 0.35 });
  const dummy0 = new THREE.Object3D();
  const BLACK = mat(0x1d1f21, { roughness: 0.8 });

  // mesa
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1200), mat(0xcfd6d4, { roughness: 0.9 }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);
  function themeColors() {
    const cs = getComputedStyle(document.documentElement);
    const dark = cs.getPropertyValue('color-scheme').includes('dark');
    scene.background = new THREE.Color(dark ? 0x0d1518 : 0xe4eae9);
    table.material.color.set(dark ? 0x26343a : 0xcfd6d4);
  }
  themeColors();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeColors);

  // ---------------- protoboard ----------------
  const pts = M.points();
  const bbTex = canvasTex(Math.round(g.BW * 4), Math.round(g.BH * 4), (c, w, h) => {
    const s = 4, ox = g.BX, oy = g.BY;
    c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e1ddd1'; c.fillRect(6 * s, (g.rowY('e') + 0.9 * g.P - oy) * s, w - 12 * s, 1.2 * g.P * s);
    const line = (y, col) => { c.strokeStyle = col; c.lineWidth = 1.4 * s; c.beginPath(); c.moveTo(10 * s, (y - oy) * s); c.lineTo(w - 10 * s, (y - oy) * s); c.stroke(); };
    line(g.RAIL_Y.TP - 0.75 * g.P, '#d33'); line(g.RAIL_Y.TN + 0.75 * g.P, '#2563eb');
    line(g.RAIL_Y.BN - 0.75 * g.P, '#2563eb'); line(g.RAIL_Y.BP + 0.75 * g.P, '#d33');
    c.fillStyle = '#34332f';
    for (const p of pts.values()) if (!p.id.includes(':')) c.fillRect((p.x - ox - 2) * s, (p.y - oy - 2) * s, 4 * s, 4 * s);
    c.fillStyle = '#9a968a'; c.font = `${7 * s}px IBM Plex Mono, monospace`; c.textAlign = 'center';
    for (let col = 1; col <= g.NCOL; col++) if (col === 1 || col % 5 === 0) {
      c.fillText(col, (g.colX(col) - ox) * s, (g.rowY('a') - 6 - oy) * s);
      c.fillText(col, (g.colX(col) - ox) * s, (g.rowY('j') + 12 - oy) * s);
    }
    for (const r of 'abcdefghij') { c.fillText(r, 8 * s, (g.rowY(r) + 2.5 - oy) * s); c.fillText(r, w - 8 * s, (g.rowY(r) + 2.5 - oy) * s); }
    c.font = `bold ${10 * s}px IBM Plex Mono, monospace`;
    for (const [k, t, col] of [['TP', '+', '#d33'], ['TN', '−', '#2563eb'], ['BN', '−', '#2563eb'], ['BP', '+', '#d33']]) {
      c.fillStyle = col; c.fillText(t, 5 * s, (g.RAIL_Y[k] + 3.5 - oy) * s); c.fillText(t, w - 5 * s, (g.RAIL_Y[k] + 3.5 - oy) * s);
    }
  });
  const bbC = to3(g.BX + g.BW / 2, g.BY + g.BH / 2, BB_H / 2);
  topTextured(g.BW * K, BB_H, g.BH * K, bbTex, 0xe9e6dc, bbC.x, bbC.y, bbC.z);

  // ---------------- Nano ESP32 ----------------
  const pinRowTop = g.rowY('d'), pinRowBot = g.rowY('h');
  const nx0 = g.colX(3) - 2.2 * g.P, nx1 = g.colX(17) + 1.3 * g.P, nz0 = pinRowTop - 1.0 * g.P, nz1 = pinRowBot + 1.0 * g.P;
  const NANO_Y = BB_H + 2.5 * MM;
  const nanoTex = canvasTex(Math.round((nx1 - nx0) * 6), Math.round((nz1 - nz0) * 6), (c, w, h) => {
    const s = 6;
    c.fillStyle = '#00878f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8f4f5'; c.font = `bold ${5.2 * s}px Barlow, sans-serif`; c.textAlign = 'center';
    c.fillText('ARDUINO NANO ESP32', w * 0.6, h * 0.62);
    c.font = `${3.2 * s}px IBM Plex Mono, monospace`;
    for (const p of pts.values()) if (p.pin && p.pin.startsWith('NANO:')) {
      const lx = (p.x - nx0) * s, top = p.y < (pinRowTop + pinRowBot) / 2;
      c.fillStyle = '#d9b54a'; c.beginPath(); c.arc(lx, (p.y - nz0) * s, 2.3 * s, 0, 7); c.fill();
      c.fillStyle = '#e8f4f5'; c.fillText(p.pin.slice(5), lx, (p.y - nz0 + (top ? 7.5 : -5)) * s);
    }
  });
  const nc = to3((nx0 + nx1) / 2, (nz0 + nz1) / 2, NANO_Y + 0.8 * MM);
  topTextured((nx1 - nx0) * K, 1.6 * MM, (nz1 - nz0) * K, nanoTex, 0x006c73, nc.x, nc.y, nc.z);
  for (const zr of [pinRowTop, pinRowBot]) { const c = to3((g.colX(3) + g.colX(17)) / 2, zr, BB_H + 1.25 * MM); box(15 * g.P * K, 2.5 * MM, 2.4 * MM, BLACK, c.x, c.y, c.z); }
  const modC = to3(g.colX(12), (nz0 + nz1) / 2 - 2, NANO_Y + 1.6 * MM + 1.2 * MM);
  box(16 * MM, 2.4 * MM, 12 * MM, mat(0xc8cdd0, { metalness: 0.85, roughness: 0.3 }), modC.x, modC.y, modC.z);
  const usbC = to3(nx0 + 3, (nz0 + nz1) / 2, NANO_Y + 1.6 * MM + 1.6 * MM);
  box(7.5 * MM, 3.2 * MM, 9 * MM, mat(0xb9bec2, { metalness: 0.9, roughness: 0.25 }), usbC.x, usbC.y, usbC.z);

  // cable USB y computador
  const lapC = to3(76, 262, 0);
  const lapBase = box(14, 1, 10, mat(0x3b4449), lapC.x, 0.5, lapC.z);
  const scrTex = canvasTex(256, 160, c => { c.fillStyle = '#1b2b36'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#9fd3e6'; c.font = 'bold 26px IBM Plex Mono, monospace'; c.textAlign = 'center'; c.fillText('USB 5 V', 128, 70); c.font = '18px IBM Plex Mono, monospace'; c.fillText('computador', 128, 105); });
  const scr = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 0.4), [BLACK, BLACK, BLACK, BLACK, new THREE.MeshStandardMaterial({ map: scrTex, emissive: 0xffffff, emissiveMap: scrTex, emissiveIntensity: 0.5 }), BLACK]);
  scr.position.set(lapC.x, 5, lapC.z - 5.5); scr.rotation.x = -0.25; scr.castShadow = true; scene.add(scr);
  const usbCurve = new THREE.CubicBezierCurve3(new THREE.Vector3(usbC.x - 1.5, usbC.y, usbC.z), new THREE.Vector3(usbC.x - 10, usbC.y, usbC.z), new THREE.Vector3(lapC.x + 14, 0.6, lapC.z), new THREE.Vector3(lapC.x + 7, 0.6, lapC.z));
  const usbCable = new THREE.Mesh(new THREE.TubeGeometry(usbCurve, 40, 0.55, 10), mat(0x2f3438)); usbCable.castShadow = true; scene.add(usbCable);
  // clic en el computador o en su cable: conecta o desconecta el USB del Nano
  const pcParts = [lapBase, scr, usbCable];

  // ---------------- A4988 ----------------
  const dx0 = g.colX(g.DRV_COL0) - 0.75 * g.P, dx1 = g.colX(g.DRV_COL0 + 7) + 0.75 * g.P, dz0 = g.rowY('e') - 0.9 * g.P, dz1 = g.rowY('h') + 0.9 * g.P;
  const DRV_Y = BB_H + 3.5 * MM;
  const drvTex = canvasTex(Math.round((dx1 - dx0) * 8), Math.round((dz1 - dz0) * 8), (c, w, h) => {
    const s = 8;
    c.fillStyle = '#b8262b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `bold ${2.6 * s}px IBM Plex Mono, monospace`; c.textAlign = 'center';
    g.DRV_TOP.forEach((n, i) => { const x = (g.colX(g.DRV_COL0 + i) - dx0) * s; c.fillStyle = '#d9b54a'; c.beginPath(); c.arc(x, (g.rowY('e') - dz0) * s, 2 * s, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(n, x, (g.rowY('e') - dz0 + 6) * s); });
    g.DRV_BOT.forEach((n, i) => { const x = (g.colX(g.DRV_COL0 + i) - dx0) * s; c.fillStyle = '#d9b54a'; c.beginPath(); c.arc(x, (g.rowY('h') - dz0) * s, 2 * s, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(n, x, (g.rowY('h') - dz0 - 3.5) * s); });
    c.font = `bold ${3.4 * s}px Barlow, sans-serif`; c.textAlign = 'right'; c.fillText('A4988', w - 1.5 * s, h / 2 + 1.2 * s);
  });
  const dc = to3((dx0 + dx1) / 2, (dz0 + dz1) / 2, DRV_Y + 0.8 * MM);
  topTextured((dx1 - dx0) * K, 1.6 * MM, (dz1 - dz0) * K, drvTex, 0x8e1c20, dc.x, dc.y, dc.z);
  for (const zr of [g.rowY('e'), g.rowY('h')]) { const c = to3((g.colX(g.DRV_COL0) + g.colX(g.DRV_COL0 + 7)) / 2, zr, BB_H + 1.75 * MM); box(8 * g.P * K, 3.5 * MM, 2.4 * MM, BLACK, c.x, c.y, c.z); }
  const hsC = to3((dx0 + dx1) / 2 - 1, (dz0 + dz1) / 2, DRV_Y + 1.6 * MM + 1.2 * MM);
  const ALU = mat(0xc4ccd1, { metalness: 0.7, roughness: 0.35 });
  box(9 * MM, 2.4 * MM, 9 * MM, ALU, hsC.x, hsC.y, hsC.z);
  for (let i = 0; i < 5; i++) box(1 * MM, 3.5 * MM, 9 * MM, ALU, hsC.x - 3.6 * MM + i * 1.8 * MM, hsC.y + 2.8 * MM, hsC.z);
  const tp = cyl(1.6 * MM, 1.2 * MM, mat(0xe8e3d0)); const tpc = to3(dx0 + 8, (dz0 + dz1) / 2, DRV_Y + 2.2 * MM); tp.position.copy(tpc);

  // ---------------- potenciómetro ----------------
  const potC = to3(g.colX(g.POT_COL + 1), g.rowY('c') - 1.6 * g.P, 0);
  box(12.5 * MM, 6.5 * MM, 12.5 * MM, mat(0x1e5aa8), potC.x, BB_H + 3.25 * MM, potC.z);
  for (let i = 0; i < 3; i++) { const c = to3(g.colX(g.POT_COL + i), g.rowY('c'), BB_H + 1 * MM); box(0.9 * MM, 2 * MM, 0.5 * MM, GOLD, c.x, c.y, c.z); }
  const knob = new THREE.Group(); knob.position.set(potC.x, BB_H + 6.5 * MM, potC.z); scene.add(knob);
  const knobBody = cyl(5.5 * MM, 7 * MM, mat(0xd9dcde, { metalness: 0.2 }), knob, 32); knobBody.position.y = 3.5 * MM;
  const knobMark = box(0.9 * MM, 0.4 * MM, 4 * MM, mat(0x222222), 0, 7.1 * MM, -2.8 * MM, knob);
  knobBody.userData.knob = true; knobMark.userData.knob = true;

  // ---------------- display ----------------
  const DW = 190, DY0 = g.DSP_Y + 8, DY1 = g.DSP_Y + 79;
  let lastDisp = '';
  const dispTex = canvasTex(1024, 384, (c, w, h) => {
    c.fillStyle = '#141111'; c.fillRect(0, 0, w, h);
    const d = (S.mj && S.mj.disp) || [];
    const segs = { a: [[.18, .08], [.82, .08]], b: [[.86, .12], [.82, .47]], c: [[.82, .53], [.78, .88]], d: [[.16, .92], [.76, .92]], e: [[.2, .53], [.16, .88]], f: [[.24, .12], [.2, .47]], g: [[.2, .5], [.8, .5]] };
    const cw = w / 4;
    for (let i = 0; i < 4; i++) {
      Object.entries(segs).forEach(([k, [[x1, y1], [x2, y2]]], si) => {
        const on = d[i * 8 + si];
        c.strokeStyle = on ? '#ff3b2c' : '#3a2524'; c.lineWidth = 26; c.lineCap = 'round';
        c.shadowColor = on ? '#ff3b2c' : 'transparent'; c.shadowBlur = on ? 24 : 0;
        c.beginPath(); c.moveTo(i * cw + x1 * cw * .8 + cw * .08, y1 * h * .86 + h * .07); c.lineTo(i * cw + x2 * cw * .8 + cw * .08, y2 * h * .86 + h * .07); c.stroke();
      });
      const on = d[i * 8 + 7];
      c.fillStyle = on ? '#ff3b2c' : '#3a2524'; c.shadowBlur = on ? 24 : 0; c.beginPath(); c.arc(i * cw + cw * .9, h * .86, 14, 0, 7); c.fill();
    }
    c.shadowBlur = 0;
  });
  const dispC = to3(g.DSP_X + DW / 2, (DY0 + DY1) / 2, 4 * MM);
  const dispMesh = new THREE.Mesh(new THREE.BoxGeometry(DW * K, 8 * MM, (DY1 - DY0) * K),
    [BLACK, BLACK, new THREE.MeshStandardMaterial({ map: dispTex, emissive: 0xffffff, emissiveMap: dispTex, emissiveIntensity: 0.9, roughness: 0.3 }), BLACK, BLACK, BLACK]);
  dispMesh.position.copy(dispC); dispMesh.castShadow = true; scene.add(dispMesh);
  for (const p of pts.values()) if (p.id.startsWith('DSP:')) {
    const inner = p.y < (DY0 + DY1) / 2 ? DY0 + 3 : DY1 - 3;
    const a = to3(p.x, inner, 2 * MM), b = to3(p.x, p.y, 1.2);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, a.distanceTo(b), 6), GOLD);
    leg.position.copy(a).lerp(b, 0.5); leg.lookAt(b); leg.rotateX(Math.PI / 2); scene.add(leg);
  }

  // ---------------- fuente ----------------
  const PS = g.PSU, PS_H = 8;
  const psuTex = canvasTex(PS.w * 4, PS.h * 4, (c, w, h) => {
    const s = 4, on = S.psu.on;
    c.fillStyle = '#2b3236'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#aab4b8'; c.font = `${10 * s}px IBM Plex Mono, monospace`; c.fillText('Fuente DC · VMOT', 12 * s, 18 * s);
    c.fillStyle = on ? '#12301f' : '#1d2224'; c.fillRect(12 * s, 26 * s, 104 * s, 34 * s);
    c.fillStyle = on ? '#7cf0a6' : '#4a5357'; c.font = `bold ${18 * s}px IBM Plex Mono, monospace`; c.textAlign = 'right';
    c.fillText(on ? S.psu.v.toFixed(1) + ' V' : '--.- V', 110 * s, 50 * s); c.textAlign = 'center';
    [5, 9, 12, 24].forEach((v, i) => {
      c.fillStyle = S.psu.v === v ? '#f0913b' : '#46545a'; c.fillRect((12 + i * 27) * s, 70 * s, 24 * s, 18 * s);
      c.fillStyle = '#fff'; c.font = `${8.5 * s}px IBM Plex Mono, monospace`; c.fillText(v + 'V', (24 + i * 27) * s, 83 * s);
    });
    c.fillStyle = on ? '#2e7d4f' : '#46545a'; c.beginPath(); c.roundRect(134 * s, 28 * s, 60 * s, 26 * s, 13 * s); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc((on ? 181 : 147) * s, 41 * s, 10 * s, 0, 7); c.fill();
    c.fillStyle = on ? '#7cf0a6' : '#8a969b'; c.font = `bold ${8 * s}px IBM Plex Mono, monospace`; c.fillText(on ? 'ENCENDIDA' : 'APAGADA', 164 * s, 70 * s);
    c.fillStyle = '#fff'; c.font = `bold ${10 * s}px IBM Plex Mono, monospace`; c.fillText('+', 24 * s, 142 * s); c.fillText('−', 60 * s, 142 * s);
    c.fillStyle = '#aab4b8'; c.font = `${8.5 * s}px IBM Plex Mono, monospace`; c.textAlign = 'right'; c.fillText('A4988: 8–35 V', (PS.w - 12) * s, 122 * s);
  });
  const psC = to3(PS.x + PS.w / 2, PS.y + PS.h / 2, PS_H / 2);
  const psuMesh = topTextured(PS.w * K, PS_H, PS.h * K, psuTex, 0x2b3236, psC.x, psC.y, psC.z);
  psuMesh.userData.psu = true;
  for (const [id, col] of [['PSU:+', 0xc62828], ['PSU:-', 0x1f1f1f]]) {
    const p = pts.get(id), c = to3(p.x, p.y, PS_H + 0.8);
    const post = cyl(0.9, 1.6, mat(col, { roughness: 0.4 })); post.position.copy(c);
  }
  // ---------------- batería 3S, placa preperforada, cargador, BMS e interruptor ----------------
  const CELL_R3 = g.CELL.r * K, PB_H = 1.6, MOD_H = 1.4, KCD_H = 3;
  const cellLen = (g.CELL.x1 - g.CELL.x0) * K;
  for (const c of [1, 2, 3]) {
    const y = g.CELL.y[c], cc = to3((g.CELL.x0 + g.CELL.x1) / 2, y, CELL_R3);
    const body = cyl(CELL_R3, cellLen, mat(c === 3 ? 0x8e44ad : 0x3a8fd9, { roughness: 0.4 }), scene, 32);
    body.rotation.z = Math.PI / 2; body.position.copy(cc);
    const capC = to3(g.CELL.negLeft[c] ? g.CELL.x1 + 1 : g.CELL.x0 - 1, y, CELL_R3);
    const cap = cyl(CELL_R3 * 0.4, 0.5, mat(0xcfd3d8, { metalness: 0.9, roughness: 0.2 }), scene, 16); cap.rotation.z = Math.PI / 2; cap.position.copy(capC);
    for (const end of [g.CELL.x0 - 6, g.CELL.x1 + 6]) { const t = to3(end, y, 0.6); box(1.2, 1.2, 1.6, mat(0xbfc3c8, { metalness: 0.9, roughness: 0.25 }), t.x, 0.6, t.z); }
  }
  const batTex = canvasTex(512, 64, (c, w, h) => {
    const b = M.bat(); c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(20,28,32,.82)'; c.fillRect(0, 0, w, h);
    c.fillStyle = b.short ? '#ff6b5b' : '#e8f4f5'; c.font = 'bold 30px IBM Plex Mono, monospace';
    c.fillText('Pack 3S: ' + (b.short ? 'CORTOCIRCUITO' : b.on ? `${b.vp.toFixed(1)} V · ${Math.round(S.bat.soc * 100)} %` : b.series ? `${b.vp.toFixed(1)} V, BMS sin conectar` : 'celdas sueltas'), 14, 42);
  });
  const batLbl = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.5), new THREE.MeshBasicMaterial({ map: batTex, transparent: true }));
  const blc = to3(g.CELL.x0 + 100, g.CELL.y[3] - 30, 0.05); batLbl.position.set(blc.x, 0.05, blc.z); batLbl.rotation.x = -Math.PI / 2; scene.add(batLbl);
  // placa preperforada con pads aislados y postes
  const pbw = (g.PB.cols - 1) * g.P + 20, pbh = (g.PB.rows - 1) * g.P + 20;
  const pbc = to3(g.pbX(0) - 10 + pbw / 2, g.pbY(0) - 10 + pbh / 2, PB_H / 2);
  box(pbw * K, PB_H, pbh * K, mat(0x1f8a4c, { roughness: 0.7 }), pbc.x, pbc.y, pbc.z);
  {
    const padGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.1, 12);
    const pads = new THREE.InstancedMesh(padGeo, mat(0xd6d9de, { metalness: 0.8, roughness: 0.3 }), g.PB.cols * g.PB.rows);
    let i = 0;
    for (let c = 0; c < g.PB.cols; c++) for (let r = 0; r < g.PB.rows; r++) { dummy0.position.copy(to3(g.pbX(c), g.pbY(r), PB_H + 0.05)); dummy0.updateMatrix(); pads.setMatrixAt(i++, dummy0.matrix); }
    scene.add(pads);
    for (const id of Object.keys(g.POSTES)) {
      const p = pts.get(id), c = to3(p.x, p.y, 0);
      box(0.95, 0.9, 0.95, BLACK, c.x, PB_H + 0.45, c.z);
      box(0.2, 2.2, 0.2, GOLD, c.x, PB_H + 1.1, c.z);
    }
  }
  const postTex = canvasTex(Math.round(pbw * 4), Math.round(pbh * 4), (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 26px IBM Plex Mono, monospace'; c.textAlign = 'center';
    for (const [id, n] of Object.entries(g.POSTES)) { const p = pts.get(id); c.fillText(n, (p.x - g.pbX(0) + 10) * 4, (p.y - g.pbY(0) + 10 - 5) * 4); }
  });
  const postLbl = new THREE.Mesh(new THREE.PlaneGeometry(pbw * K, pbh * K), new THREE.MeshBasicMaterial({ map: postTex, transparent: true, depthWrite: false }));
  postLbl.position.set(pbc.x, PB_H + 0.12, pbc.z); postLbl.rotation.x = -Math.PI / 2; scene.add(postLbl);
  // módulos: cargador y BMS (texturas con sus pads)
  const modTex = (R, draw) => canvasTex(Math.round(R.w * 4), Math.round(R.h * 4), (c, w, h) => { c.fillStyle = '#2e8b57'; c.fillRect(0, 0, w, h); draw(c, w, h); });
  const padsOn = (c, R, ids) => { c.fillStyle = '#d4af37'; for (const id of ids) { const p = pts.get(id); c.fillRect((p.x - R.x - 3.5) * 4, (p.y - R.y - 3.5) * 4, 28, 28); } };
  const chgTex = modTex(g.CHG, (c, w, h) => {
    const b = M.bat(); padsOn(c, g.CHG, ['CHG:BAT', 'CHG:GND']);
    c.fillStyle = '#fff'; c.font = 'bold 30px IBM Plex Mono, monospace'; c.fillText('BAT +', 88, 76); c.fillText('GND −', 88, 172);
    c.textAlign = 'center'; c.font = 'bold 26px IBM Plex Mono, monospace'; c.fillText('USB-C 3S', 260, 50);
    c.fillStyle = b.chgRev ? '#ff3b30' : !b.usb ? '#16301f' : b.charging ? '#ff4d3a' : '#4cff7a'; c.beginPath(); c.arc(256, 144, 16, 0, 7); c.fill();
  });
  const chC = to3(g.CHG.x + g.CHG.w / 2, g.CHG.y + g.CHG.h / 2, MOD_H / 2);
  const chgMesh = topTextured(g.CHG.w * K, MOD_H, g.CHG.h * K, chgTex, 0x1d5e3a, chC.x, chC.y, chC.z); chgMesh.userData.usb = true;
  const usbPort = to3(g.CHG.x + g.CHG.w - 4, g.CHG.y + 26, 0);
  const usbMesh = box(1.6, 1, 1.2, mat(0xbfc3c8, { metalness: 0.9, roughness: 0.25 }), usbPort.x, MOD_H + 0.5, usbPort.z); usbMesh.userData.usb = true;
  const usbPlugCable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CubicBezierCurve3(
    new THREE.Vector3(usbPort.x + 0.8, MOD_H + 0.5, usbPort.z), new THREE.Vector3(usbPort.x + 6, MOD_H + 0.5, usbPort.z),
    new THREE.Vector3(usbPort.x + 6, 0.5, usbPort.z - 8), new THREE.Vector3(usbPort.x + 12, 0.5, usbPort.z - 9)), 30, 0.5, 8), mat(0x2f3438));
  scene.add(usbPlugCable); usbPlugCable.userData.usb = true;
  const bmsTex = modTex(g.BMS, (c) => {
    const b = M.bat(); padsOn(c, g.BMS, ['BMS:B-', 'BMS:B1', 'BMS:B2', 'BMS:B+', 'BMS:P+', 'BMS:P-']);
    c.fillStyle = '#fff'; c.font = 'bold 28px IBM Plex Mono, monospace'; c.textAlign = 'center';
    [['B−', 14], ['B1', 50], ['B2', 86], ['B+', 122]].forEach(([n, dx]) => c.fillText(n, dx * 4, 28 * 4 + 6));
    c.textAlign = 'right'; c.fillText('P+', (g.BMS.w - 24) * 4, 30 * 4); c.fillText('P−', (g.BMS.w - 24) * 4, 60 * 4);
    c.fillStyle = '#222'; c.fillRect(80, 152, 88, 72); c.fillRect(224, 152, 88, 72);
    c.fillStyle = '#e8f5ec'; c.textAlign = 'center'; c.fillText('BMS 3S', 440, 200);
    c.fillStyle = b.on ? '#4cff7a' : '#16301f'; c.beginPath(); c.arc(440, 240, 12, 0, 7); c.fill();
  });
  const bmC = to3(g.BMS.x + g.BMS.w / 2, g.BMS.y + g.BMS.h / 2, MOD_H / 2);
  topTextured(g.BMS.w * K, MOD_H, g.BMS.h * K, bmsTex, 0x1d5e3a, bmC.x, bmC.y, bmC.z);
  // interruptor KCD1
  const kc = to3(g.KCD.x, g.KCD.y, 0);
  const kcdBody = cyl(g.KCD.r * K, KCD_H, mat(0x1d1f21, { roughness: 0.7 }), scene, 32); kcdBody.position.set(kc.x, KCD_H / 2, kc.z); kcdBody.userData.kcd = true;
  const rocker = box(3, 0.9, 3.4, mat(0xc0392b), kc.x, KCD_H + 0.5, kc.z); rocker.userData.kcd = true;
  for (const id of ['SW:1', 'SW:2']) { const p = pts.get(id), t = to3(p.x, p.y, 0); box(0.3, 1, (p.y - g.KCD.y - g.KCD.r + 4) * K, mat(0xc9ccd1, { metalness: 0.8 }), t.x, 0.5, (t.z + kc.z + (g.KCD.r - 4) * K) / 2); }
  function syncPower() {
    const b = M.bat();
    batTex.redraw(); chgTex.redraw(); bmsTex.redraw();
    usbPlugCable.visible = b.usb;
    usbCable.visible = S.pcUsb !== false;
    rocker.rotation.z = S.sw ? 0.25 : -0.25; rocker.material.color.set(S.sw ? 0xe74c3c : 0x55595d);
  }

  const ptHeight = p => p.id.startsWith('PSU') ? PS_H + 1.6 : p.id.startsWith('DSP') ? 1.2 : p.id.startsWith('MOT') ? 2.4
    : p.id.startsWith('CEL') ? 1.2 : p.id.startsWith('PB') ? (g.POSTES[p.id] ? PB_H + 2.2 : PB_H + 0.1) : p.id.startsWith('BMS') || p.id.startsWith('CHG') ? MOD_H + 0.05 : p.id.startsWith('SW') ? 1 : BB_H;

  // ---------------- conector del motor y rotador ----------------
  // Los cables del driver llegan directo a los pines de la tapa trasera del NEMA 17
  // (sin conector intermedio). Su posición sigue la inclinación del rotador.
  const motPins = [...pts.values()].filter(p => p.id.startsWith('MOT:'));
  const motWorld = new Map();
  const pos3 = (p, dh = 0) => motWorld.has(p.id) ? motWorld.get(p.id).clone().add(new THREE.Vector3(0, dh * 0.3, 0)) : to3(p.x, p.y, ptHeight(p) + dh);

  // Rotador detrás de la protoboard: el tambor apunta hacia la derecha (+X)
  // para verlo de perfil desde la cámara inicial.
  const yaw = new THREE.Group(); scene.add(yaw);
  const tilt = new THREE.Group(); yaw.add(tilt);
  const rotC = to3(470, -170, 0);
  const PIV_H = 16;
  const STEEL = mat(0x8c999e, { metalness: 0.5, roughness: 0.4 });
  box(34, 1, 30, mat(0x7e8b90, { metalness: 0.5, roughness: 0.4 }), rotC.x + 4, 0.5, rotC.z);
  box(10, PIV_H, 3, STEEL, rotC.x, PIV_H / 2, rotC.z - 13);
  box(10, PIV_H, 3, STEEL, rotC.x, PIV_H / 2, rotC.z + 13);
  yaw.position.set(rotC.x, PIV_H, rotC.z); yaw.rotation.y = -Math.PI / 2;
  const NEMA = 42.3 * MM;
  const motor = new THREE.Group(); tilt.add(motor);
  box(NEMA, NEMA, 34 * MM, mat(0x2a2d30, { metalness: 0.4, roughness: 0.5 }), 0, 0, 20 * MM, motor);
  box(NEMA * 1.01, NEMA * 1.01, 5 * MM, mat(0x9ea7ab, { metalness: 0.8, roughness: 0.3 }), 0, 0, 2.5 * MM, motor);
  box(NEMA * 1.01, NEMA * 1.01, 5 * MM, mat(0x9ea7ab, { metalness: 0.8, roughness: 0.3 }), 0, 0, 37.5 * MM, motor);
  const lbl = canvasTex(256, 256, c => { c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#222'; c.font = 'bold 40px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('NEMA 17', 128, 110); c.font = '26px IBM Plex Mono, monospace'; c.fillText('1.8°/paso', 128, 160); });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(NEMA * 0.7, NEMA * 0.7), new THREE.MeshStandardMaterial({ map: lbl })); label.position.set(0, NEMA / 2 + 0.02, 20 * MM); label.rotation.x = -Math.PI / 2; motor.add(label);

  // tambor con tubos (gira con el eje)
  const drum = new THREE.Group(); tilt.add(drum);
  const DR = 30 * MM, DL = 150 * MM;
  const shaft = cyl(2.5 * MM, 24 * MM, mat(0xd0d5d8, { metalness: 0.9, roughness: 0.2 }), drum); shaft.rotation.x = Math.PI / 2; shaft.position.z = -10 * MM;
  const acrylic = new THREE.MeshPhysicalMaterial({ color: 0xdfeef2, transmission: 0.6, transparent: true, opacity: 0.55, roughness: 0.15 });
  for (const z of [-22 * MM, -22 * MM - DL]) { const pl = cyl(DR, 3 * MM, acrylic, drum, 48); pl.rotation.x = Math.PI / 2; pl.position.z = z; }
  for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + 0.5; const rod = cyl(1.5 * MM, DL, mat(0xb8c0c4, { metalness: 0.8, roughness: 0.3 }), drum, 12); rod.rotation.x = Math.PI / 2; rod.position.set(Math.cos(a) * DR * 0.9, Math.sin(a) * DR * 0.9, -22 * MM - DL / 2); }
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xeaf6f8, transmission: 0.85, transparent: true, opacity: 0.45, roughness: 0.05 });
  const broth = mat(0xd8a63a, { roughness: 0.3, transparent: true, opacity: 0.9 });
  const capMat = mat(0x3c7fb0, { roughness: 0.5 });
  const TL = 125 * MM, TR = 8 * MM;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.cos(a) * DR * 0.62, y = Math.sin(a) * DR * 0.62, z0 = -22 * MM - 8 * MM;
    const tube = cyl(TR, TL, glass, drum, 20); tube.rotation.x = Math.PI / 2; tube.position.set(x, y, z0 - TL / 2); tube.castShadow = false;
    const liq = cyl(TR * 0.85, TL * 0.42, broth, drum, 20); liq.rotation.x = Math.PI / 2; liq.position.set(x, y, z0 - TL * 0.21);
    const cap = cyl(TR * 1.15, 12 * MM, capMat, drum, 20); cap.rotation.x = Math.PI / 2; cap.position.set(x, y, z0 - TL - 4 * MM);
  }
  const mark = box(1.2 * MM, 1.2 * MM, DL, mat(0xf0913b, { emissive: 0xf0913b, emissiveIntensity: 0.3 }), 0, DR + 1.5 * MM, -22 * MM - DL / 2, drum);
  mark.castShadow = false;

  // pines del motor en la tapa trasera (A+, A−, B+, B−), con su rótulo
  const motLocal = new Map();
  const MOT_ORDER = ['A+', 'A-', 'B+', 'B-'];
  box(4 * 0.9 + 0.8, 1.6, 1.2, BLACK, 0, -NEMA / 2 + 1.4, 40 * MM + 0.6, motor);
  motPins.forEach(p => {
    const i = Math.max(0, MOT_ORDER.indexOf(p.id.slice(4)));
    const v = new THREE.Vector3((i - 1.5) * 0.9, -NEMA / 2 + 1.4, 40 * MM + 1.6);
    motLocal.set(p.id, v);
    const pin = box(0.25, 0.25, 0.9, GOLD, v.x, v.y, v.z - 0.3, motor); pin.castShadow = false;
  });
  const motLbl = canvasTex(256, 64, c => { c.fillStyle = '#1b1d1f'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#e8e8e8'; c.font = 'bold 30px IBM Plex Mono, monospace'; c.textAlign = 'center'; MOT_ORDER.forEach((n, i) => c.fillText(n.replace('-', '−'), 32 + i * 64, 44)); });
  const motLblM = new THREE.Mesh(new THREE.PlaneGeometry(4 * 0.9 + 0.6, 0.9), new THREE.MeshStandardMaterial({ map: motLbl }));
  motLblM.position.set(0, -NEMA / 2 + 2.9, 40 * MM + 0.05); motor.add(motLblM);
  function updateMotPins() {
    yaw.updateMatrixWorld(true);
    for (const [id, v] of motLocal) motWorld.set(id, tilt.localToWorld(v.clone()));
  }
  updateMotPins();
  let lastTilt = null;

  // ---------------- puntos de conexión (clic) ----------------
  const hitList = [...pts.values()].filter(p => !p.disabled);
  const hitGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10);
  const hits = new THREE.InstancedMesh(hitGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), hitList.length);
  const dummy = new THREE.Object3D();
  function placeHits() {
    hitList.forEach((p, i) => { dummy.position.copy(pos3(p, 0.12)); dummy.updateMatrix(); hits.setMatrixAt(i, dummy.matrix); });
    hits.instanceMatrix.needsUpdate = true; hits.computeBoundingSphere && hits.computeBoundingSphere();
  }
  placeHits();
  scene.add(hits);
  const ringGeo = new THREE.TorusGeometry(0.55, 0.12, 8, 20); ringGeo.rotateX(Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x2e9be6 }), hitList.length);
  rings.count = 0; rings.frustumCulled = false; scene.add(rings);
  const pendRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf0913b })); pendRing.scale.setScalar(1.4); pendRing.visible = false; scene.add(pendRing);

  // ---------------- cables ----------------
  const wireGroup = new THREE.Group(); scene.add(wireGroup);
  const pinMat = mat(0xbfc6ca, { metalness: 0.85, roughness: 0.3 });
  function wireCurve(a, b) {
    const A = pos3(a, 0.3), B = pos3(b, 0.3);
    const h = 1.5 + Math.min(14, A.distanceTo(B) * 0.22);
    return new THREE.CubicBezierCurve3(A, A.clone().add(new THREE.Vector3(0, h, 0)), B.clone().add(new THREE.Vector3(0, h, 0)), B);
  }
  let wireMeshes = [];
  function drawWires() {
    for (const m of wireGroup.children) m.geometry.dispose();
    wireGroup.clear(); wireMeshes = [];
    for (const w of M.wires()) {
      const a = pts.get(w.a), b = pts.get(w.b); if (!a || !b) continue;
      const sel = w.id === M.selected();
      const m = new THREE.Mesh(new THREE.TubeGeometry(wireCurve(a, b), 48, sel ? 0.36 : 0.28, 8),
        new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.45, emissive: sel ? 0xf0913b : 0x000000, emissiveIntensity: sel ? 0.6 : 0 }));
      m.castShadow = true; m.userData.wire = w.id; wireGroup.add(m); wireMeshes.push(m);
      for (const p of [a, b]) { const e = cyl(0.3, 1.1, pinMat, wireGroup, 8); e.position.copy(pos3(p, 0.1)); if (motWorld.has(p.id)) e.visible = false; }
    }
  }
  const rubberGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const rubber = new THREE.Line(rubberGeo, new THREE.LineDashedMaterial({ color: 0xf0913b, dashSize: 0.8, gapSize: 0.5 }));
  rubber.visible = false; scene.add(rubber);

  // ---------------- interacción ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BB_H);
  const tip = document.createElement('div'); tip.className = 'mj-tip'; tip.hidden = true; host.append(tip);
  let down = null, hoverId = null, potDrag = null;
  function setRay(e) { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
  function pickPoint() { const h = ray.intersectObject(hits)[0]; return h ? hitList[h.instanceId] : null; }
  renderer.domElement.addEventListener('pointerdown', e => {
    setRay(e);
    const k = ray.intersectObjects([knobBody, knobMark])[0];
    if (k) { potDrag = { x: e.clientX, v: S.pot }; controls.enabled = false; renderer.domElement.setPointerCapture(e.pointerId); return; }
    down = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (potDrag) { setPot(Math.max(0, Math.min(4095, potDrag.v + (e.clientX - potDrag.x) * 12))); return; }
    setRay(e);
    const p = pickPoint();
    const id = p ? p.id : null;
    if (id !== hoverId) { hoverId = id; showNet(); showTip(p, e); }
    else if (p) moveTip(e);
    renderer.domElement.style.cursor = p ? (p.pin ? 'not-allowed' : 'crosshair') : ray.intersectObjects([knobBody, knobMark]).length ? 'ew-resize' : ray.intersectObjects(wireMeshes).length || ray.intersectObjects([psuMesh, chgMesh, usbMesh, kcdBody, rocker, ...pcParts]).length ? 'pointer' : 'grab';
    if (M.pending()) {
      const hit = new THREE.Vector3(); if (ray.ray.intersectPlane(plane, hit)) {
        const a = pts.get(M.pending()); rubberGeo.setFromPoints([pos3(a, 0.3), hit]); rubber.computeLineDistances(); rubber.visible = true;
      }
    }
  });
  renderer.domElement.addEventListener('pointerup', e => {
    if (potDrag) { potDrag = null; controls.enabled = true; return; }
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
    down = null; setRay(e);
    const p = pickPoint();
    if (p) { M.click(p.id); return; }
    const w = ray.intersectObjects(wireMeshes)[0];
    if (w) { M.select(w.object.userData.wire); return; }
    const pc = ray.intersectObjects(pcParts.filter(m => m.visible))[0];
    if (pc) { M.pcUsbToggle(); return; }
    const pw = ray.intersectObjects([chgMesh, usbMesh, usbPlugCable, kcdBody, rocker])[0];
    if (pw) { if (pw.object.userData.kcd) M.kcdToggle(); else M.usbToggle(); return; }
    const ps = ray.intersectObject(psuMesh)[0];
    if (ps && ps.face && ps.face.normal.y > 0.9) {
      const q = from3(ps.point), lx = q.x - PS.x, ly = q.y - PS.y;
      if (lx > 134 && lx < 194 && ly > 28 && ly < 54) { M.psuToggle(); return; }
      [5, 9, 12, 24].forEach((v, i) => { if (lx > 12 + i * 27 && lx < 36 + i * 27 && ly > 70 && ly < 88) M.psuSet(v); });
      return;
    }
    if (M.pending()) M.cancel();
    else if (M.selected()) M.select(null);
  });
  renderer.domElement.addEventListener('pointerleave', () => { hoverId = null; showNet(); tip.hidden = true; });
  renderer.domElement.addEventListener('dblclick', e => { setRay(e); const w = ray.intersectObjects(wireMeshes)[0]; if (w) M.remove(w.object.userData.wire); });

  function showNet() {
    let n = 0;
    if (hoverId) {
      const root = M.netRoot(hoverId);
      hitList.forEach(p => { if (M.netRoot(p.id) === root) { dummy.position.copy(pos3(p, 0.15)); dummy.updateMatrix(); rings.setMatrixAt(n++, dummy.matrix); } });
    }
    rings.count = n; rings.instanceMatrix.needsUpdate = true;
  }
  function showTip(p, e) {
    if (!p) { tip.hidden = true; return; }
    const who = [...new Set(M.members(M.netRoot(p.id)).map(M.human))];
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = p.pin ? M.human(p.pin) + ' · ' + p.label : p.label;
    const s = document.createElement('span'); s.textContent = who.length ? 'Conectado a: ' + who.join(', ') : 'Sin conexión a ningún componente';
    tip.append(b, s); tip.hidden = false; moveTip(e);
  }
  function moveTip(e) { const r = host.getBoundingClientRect(); tip.style.left = Math.min(r.width - 260, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; }

  function sync() {
    drawWires(); showNet(); psuTex.redraw(); syncPower();
    const pnd = M.pending();
    pendRing.visible = !!pnd; rubber.visible = rubber.visible && !!pnd;
    if (pnd) { const p = pts.get(pnd); pendRing.position.copy(pos3(p, 0.2)); }
  }
  M.onUpdate(sync); sync();

  // ---------------- bucle ----------------
  let angle = 0, visible = true;
  function resize() {
    const w = host.clientWidth, h = Math.max(360, Math.round(w * 0.56));
    host.style.height = h + 'px'; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host); resize();
  const clock = new THREE.Clock();
  function loop() {
    requestAnimationFrame(loop);
    if (!visible || !host.offsetParent) return;
    const t = clock.getElapsedTime();
    controls.update();
    tilt.rotation.x = S.tilt * Math.PI / 180;
    if (lastTilt !== S.tilt) { lastTilt = S.tilt; updateMotPins(); placeHits(); drawWires(); showNet(); }
    drum.rotation.z = -angle * Math.PI / 180;                 // horario visto desde el tambor hacia el motor
    knob.rotation.y = -(-135 + S.pot / 4095 * 270) * Math.PI / 180;
    const key = ((S.mj && S.mj.disp) || []).join('');
    if (key !== lastDisp) { lastDisp = key; dispTex.redraw(); }
    const pulsing = S.tele && S.tele.half > 0;
    for (const m of wireMeshes) {
      const w = M.wires().find(x => x.id === m.userData.wire);
      const onStep = pulsing && w && (M.netRoot(w.a) === M.netRoot('NANO:D2'));
      if (w && w.id !== M.selected()) { m.material.emissive.set(onStep ? 0xfff2a8 : 0x000000); m.material.emissiveIntensity = onStep ? 0.25 + 0.25 * Math.sin(t * 20) : 0; }
    }
    renderer.render(scene, camera);
  }
  loop();

  return {
    setAngle(a) { angle = a; },
    home,
    setVisible(v) { visible = v; if (v) resize(); },
  };
}
