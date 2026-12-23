// Rechenkern: portiert aus "Bikefitting_Rahmenfinder.xlsx" (Rennrad = identische Formeln),
// erweitert um Profile für Gravel, MTB XC und MTB Trail. Alle Längen in mm, Winkel in Grad.
export const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const STYLES = ['Race', 'Sportlich', 'Sportlich-moderat', 'Moderat-komfortabel', 'Komfortabel'];

// drops: Ziel-Überhöhung Sattel–Griff je Sitzposition · bar: Lenkervorgaben
export const CATS = {
  road:   { name: 'Rennrad', drops: [100, 75, 60, 45, 25], sta: 73.5, shoulder: 80, elbow: 20, drop: true,
            bar: { reach: 80, drop: 125, rise: 0 }, stem: [80, 130], angles: [-6, 6, -17], postMax: 280, wheel: 340,
            t: { shoulder: [75, 95], kops: [-30, 15], elbow: [15, 30], hip: [50, 70, 60], top: [95, 115], dyn: [30, 40, 35] } },
  gravel: { name: 'Gravel', drops: [80, 60, 45, 30, 10], sta: 73.5, shoulder: 78, elbow: 20, drop: true,
            bar: { reach: 70, drop: 115, rise: 0 }, stem: [60, 120], angles: [-6, 6, -17], postMax: 320, wheel: 356,
            t: { shoulder: [73, 93], kops: [-30, 15], elbow: [15, 35], hip: [50, 72, 61], top: [95, 115], dyn: [30, 40, 35] } },
  xc:     { name: 'MTB XC', drops: [40, 25, 10, 0, -15], sta: 75.5, shoulder: 71, elbow: 38, drop: false,
            bar: { reach: -20, drop: 0, rise: 10 }, stem: [50, 90], angles: [-6, 6, -17], postMax: 400, wheel: 370,
            t: { shoulder: [60, 80, 70], kops: [-35, 20], elbow: [20, 50], hip: [61, 81, 71], top: [97, 118, 110], dyn: [32, 42, 37] } },
  trail:  { name: 'MTB Trail', drops: [10, 0, -10, -20, -35], sta: 77, shoulder: 69, elbow: 40, drop: false,
            bar: { reach: -20, drop: 0, rise: 25 }, stem: [35, 65], angles: [0, 6, -6], postMax: 430, wheel: 372,
            t: { shoulder: [60, 80, 70], kops: [-35, 45], elbow: [25, 60], hip: [61, 81, 71], top: [97, 118, 110], dyn: [32, 42, 37] } },
};

export const BODY0 = { sex: 'm', src: {}, height: 1800, inseam: 871, troch: 928, knee: 506, torso: 552, arm: 689, shoulder: 422,
  sternum: 1477, shoe: 12, style: 1, lemond: 0.883, shMode: 'knee', dropMan: null, elbow: {}, ref: { on: false, sh: null, nose: null, reach: null, drop: null } };

const HALF = 20, SADDLE_H = 55, SP = [0, 40], SP_IDEAL = 20, OFF_MAX = 25;

// Regression Maß = a + b * Körpergröße, sd = Reststreuung (mm). Berechnet aus ANSUR II (4.082 Männer, 1.986 Frauen).
export const ANTHRO = {
  m: { inseam: [-176.3, .5821, 23.9], troch: [-169.9, .6098, 25.9], knee: [-93.1, .3330, 13.6], torso: [43, .2829, 27.2], arm: [34.6, .3636, 17.6], shoulder: [154.6, .1486, 16.2], sternum: [-101.4, .8769, 11.7] },
  w: { inseam: [-179.1, .5904, 23.6], troch: [-126.9, .5970, 23], knee: [-84.4, .3379, 16.3], torso: [30, .2823, 23.1], arm: [11.5, .3752, 17.5], shoulder: [102.8, .1612, 15.1], sternum: [-93.6, .8740, 11] },
};
export const expected = (k, h, sex) => { const [a, b] = ANTHRO[sex][k]; return a + b * h; };
export const estimate = (h, sex) => Object.fromEntries(Object.keys(ANTHRO.m).map(k => [k, Math.round(expected(k, h, sex))]));
export function checks(b) { // plausibel = innerhalb von 2,5 Standardabweichungen
  const c = {}; for (const k in ANTHRO.m) { const e = Math.round(expected(k, b.height, b.sex || 'm')); c[k] = { ref: e, ok: b[k] == null || Math.abs(b[k] - e) <= 2.5 * ANTHRO[b.sex || 'm'][k][2] }; }
  if (b.troch < b.inseam + 40) { c.troch.ok = false; c.troch.msg = 'muss mindestens 4 cm über der Schrittlänge liegen'; }
  if (b.sternum && b.torso && Math.abs(b.torso - (b.sternum - b.troch + 10)) > 30) {
    c.torso.ok = false; c.torso.msg = `passt nicht zur Brustbeinhöhe (dort ≈ ${b.sternum - b.troch + 10} mm)`; }
  return c;
}
export const torsoLen = b => b.torso && b.sternum ? Math.round((b.torso + (b.sternum - b.troch + 10)) / 2)
  : b.torso || (b.sternum ? b.sternum - b.troch + 10 : Math.round(.3 * b.height));
export const elbowOf = (b, cat) => b.elbow?.[cat] ?? CATS[cat].elbow;

export function target(b, cat) {
  const c = CATS[cat], ref = b.ref?.on && b.ref.sh && b.ref.reach != null && b.ref.drop != null ? b.ref : null;
  const drop = b.dropMan ?? (ref ? ref.drop : c.drops[b.style]);
  const crank = clamp(Math.round(b.inseam * .2 / 2.5) * 2.5, 160, 175), T = b.troch - b.knee, L = b.knee + b.shoe, torso = torsoLen(b), elbow = elbowOf(b, cat), Ae = b.arm * Math.cos(rad(elbow / 2));
  // Sattelhöhe: so, dass das Knie unten 30 Grad gebeugt bleibt (Mitte von 25-35), oder Formel wie in der Excel
  const D2 = T * T + L * L + 2 * T * L * Math.cos(rad(30)), si = Math.sin(rad(c.sta)), co = Math.cos(rad(c.sta));
  const sh = ref ? ref.sh : b.shMode === 'lemond' ? Math.round(b.lemond * b.inseam) : Math.round(-crank * si + Math.sqrt(D2 - (crank * co) ** 2));
  const sitX = ref && ref.nose != null ? -ref.nose - 15 : -sh * Math.cos(rad(c.sta)), sitY = sh * Math.sin(rad(c.sta));
  const a = torso + Ae * Math.cos(rad(180 + c.shoulder)), q = Ae * Math.sin(rad(180 + c.shoulder));
  const R = Math.hypot(a, q), torsoAng = deg(Math.asin(clamp(-drop / R, -1, 1)) - Math.atan2(q, a));
  const shX = sitX + torso * Math.cos(rad(torsoAng)), shY = sitY + torso * Math.sin(rad(torsoAng)), ad = torsoAng + 180 + c.shoulder;
  const gx = shX + Ae * Math.cos(rad(ad)), gy = shY + Ae * Math.sin(rad(ad));
  return { sh, drop, T, L, torso, Ae, elbow, sitX, sitY, torsoAng, gx, gy,
    barX: ref ? sitX + 15 + ref.reach : gx - c.bar.reach, barY: gy - c.bar.rise,
    crank, width: Math.round(b.shoulder / 20) * 20, ref: !!ref };
}

const KEYS = ['size', 'stack', 'reach', 'sta', 'hta', 'ht', 'ett', 'st', 'cs', 'wb', 'bbd', 'stem', 'width', 'crank', 'integrated', 'stemAngle'];
export const toFrame = (m, row) => { const f = { cat: m.cat, brand: m.brand, model: m.model, sub: m.sub, q: m.q, src: m.src, typ: m.typ }; KEYS.forEach((k, i) => f[k] = row[i]); return f; };

// Welcher Vorbau / Spacer erreicht (X,Y)?
function solve(f, X, Y, va) {
  const th = rad(90 - f.hta + va), dx = X - f.reach, dy = Y - f.stack, c = Math.cos(rad(va));
  return { stem: (Math.cos(rad(f.hta)) * dy + Math.sin(rad(f.hta)) * dx) / c, spacer: (dy * Math.cos(th) - dx * Math.sin(th)) / c - HALF };
}
export function score(f, t) {
  const c = CATS[f.cat], va = f.integrated ? f.stemAngle : -6;
  let rise = c.bar.rise, miss = 0, { stem, spacer } = solve(f, t.barX, t.barY, va);
  if (!c.drop) for (const r of [0, 10, 20, 30, 40]) { // Lenker-Rise gleicht die Höhe mit aus
    const n = solve(f, t.barX, t.barY + c.bar.rise - r, va);
    if (Math.abs(n.spacer - SP_IDEAL) < Math.abs(spacer - SP_IDEAL)) { ({ stem, spacer } = n); rise = r; }
  }
  if (f.integrated) {
    stem = f.stem; const s = Math.sin(rad(f.hta)), th = rad(90 - f.hta + va);
    spacer = (t.barY - f.stack - stem * Math.sin(th)) / s - HALF;
    miss = f.reach - (clamp(spacer, ...SP) + HALF) * Math.cos(rad(f.hta)) + stem * Math.cos(th) - t.barX;
  }
  const off = -t.sitX - t.sh * Math.cos(rad(f.sta)), post = t.sh - f.st - SADDLE_H, over = v => Math.max(0, v);
  const pen = .5 * (over(SP[0] - spacer) + over(spacer - SP[1]) + over(c.stem[0] - stem) + over(stem - Math.max(c.stem[1], f.stem + 10))
    + over(Math.abs(off) - OFF_MAX) + over(80 - post) + over(post - (c.postMax - 30)) * .2) + Math.abs(miss) / 2;
  const sc = Math.abs(spacer - SP_IDEAL) / 10 + Math.abs(stem - f.stem) / 10 + Math.abs(off) / 20 + pen;
  return { stem, spacer, rise, off, post, pen, score: sc, rating: pen === 0 ? (sc < 3 ? 'Sehr gut' : 'Gut') : pen < 10 ? 'Grenzwertig' : 'Passt nicht' };
}

export function defaults(f, b) {
  const t = target(b, f.cat), c = CATS[f.cat];
  return { spacer: 20, stem: f.stem, angle: f.stemAngle, barReach: c.bar.reach, barDrop: c.bar.drop, rise: c.bar.rise,
    sh: t.sh, off: 0, crank: c.drop ? t.crank : f.crank };
}
// Bestes erreichbares Cockpit für die Zielposition
// Sattelhöhe für 30 Grad Kniebeugung unten, dazu der Bereich 25-35 Grad auf genau diesem Rad
export function idealSaddle(f, b, s) {
  const t = target(b, f.cat), at = k => { let lo = 400, hi = 1200; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, v = pose(f, { ...s, sh: m }, b).m.knee; v != null && v > k ? lo = m : hi = m; } return (lo + hi) / 2; };
  const lo = Math.round(at(35)), hi = Math.round(at(25)); return { sh: t.ref || b.shMode === 'lemond' ? t.sh : Math.round(at(30)), lo, hi, formula: Math.round(b.lemond * b.inseam) };
}
export function sweep(f, s, b, hands) { // Knie- und Hüftwinkel über eine ganze Umdrehung
  const k = [], h = []; for (let a = 0; a <= 360; a += 5) { const l = live(f, s, b, a, hands); k.push(l.knee); h.push(l.hip); }
  return { k, h, kMin: Math.min(...k), kMax: Math.max(...k), hMin: Math.min(...h), hMax: Math.max(...h) };
}
export function live(f, s, b, a, hands) { const q = pose(f, s, b, a, hands), t = q.t; return { knee: q.knee.ok ? flex(q.knee.d, t.T, t.L) : 0, hip: deg((hands === 'drops' ? q.shoulder.ang : q.shoulder.ang) - q.knee.ang) }; }
export function autoFit(f, b, s0) {
  const t = target(b, f.cat), c = CATS[f.cat], cand = [];
  for (const rise of c.drop ? [0] : [0, 10, 20, 30, 40]) for (const an of f.integrated ? [f.stemAngle] : c.angles) {
    const X = t.gx - s0.barReach, Y = t.gy - rise, n = solve(f, X, Y, an);
    const stem = f.integrated ? f.stem : clamp(Math.round(n.stem / 5) * 5, c.stem[0], Math.max(c.stem[1], f.stem + 10));
    for (let sp = SP[0]; sp <= SP[1]; sp += 5) {
      const p = bar(f, { ...s0, stem, angle: an, spacer: sp, rise });
      cand.push({ stem, angle: an, spacer: sp, rise, e: Math.hypot(p.gx - t.gx, p.gy - t.gy) + (an === c.angles[0] ? 0 : 4) + Math.abs(sp - 15) * .03 });
    }
  }
  const { stem, angle, spacer, rise } = cand.sort((a, d) => a.e - d.e)[0];
  const off = clamp(Math.round(-t.sitX - t.sh * Math.cos(rad(f.sta))), -OFF_MAX, OFF_MAX);
  return { ...s0, stem, angle, spacer, rise, sh: idealSaddle(f, b, { ...s0, stem, angle, spacer, rise, off }).sh, off, crank: c.drop ? t.crank : s0.crank };
}

function bar(f, s) {
  const h = s.spacer + HALF, sx = f.reach - h * Math.cos(rad(f.hta)), sy = f.stack + h * Math.sin(rad(f.hta)), th = rad(90 - f.hta + s.angle);
  const x = sx + s.stem * Math.cos(th), y = sy + s.stem * Math.sin(th);
  return { sx, sy, x, y, gx: x + s.barReach, gy: y + s.rise, dx: x + .5 * s.barReach, dy: y - s.barDrop };
}
// dritter Punkt eines Dreiecks a–c mit Schenkeln r1 (an a) und r2; side = +1/-1
function joint(a, c, r1, r2, side) {
  const d = Math.hypot(c.x - a.x, c.y - a.y), ok = d <= r1 + r2 && d >= Math.abs(r1 - r2);
  const ang = Math.atan2(c.y - a.y, c.x - a.x) + side * Math.acos(clamp((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d), -1, 1));
  return { x: a.x + r1 * Math.cos(ang), y: a.y + r1 * Math.sin(ang), ang, d, ok };
}
const flex = (d, a, b) => 180 - deg(Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)));

// Vollständige Haltung. crankDeg: 0 = oben, 90 = vorn, 180 = unten. hands: 'grip' | 'drops'
export function pose(f, s, b, crankDeg = 180, hands = 'grip') {
  const t = target(b, f.cat), p = bar(f, s), hip = { x: -s.sh * Math.cos(rad(f.sta)) - s.off, y: s.sh * Math.sin(rad(f.sta)) };
  const pedalAt = a => ({ x: s.crank * Math.sin(rad(a)), y: s.crank * Math.cos(rad(a)) });
  const kneeAt = a => joint(hip, pedalAt(a), t.T, t.L, 1);
  const arm = g => joint(hip, g, t.torso, t.Ae, 1);
  const G = { x: p.gx, y: p.gy }, D = { x: p.dx, y: p.dy }, g1 = arm(G), g2 = arm(D), sel = hands === 'drops' ? g2 : g1, hand = hands === 'drops' ? D : G;
  const k6 = kneeAt(180), k12 = kneeAt(0), k3 = kneeAt(90);
  const half = b.arm / 2, el = joint({ x: sel.x, y: sel.y }, hand, half, half, -1);
  const rear = { x: -Math.sqrt(f.cs ** 2 - f.bbd ** 2), y: f.bbd };
  return {
    t, bar: p, hip, shoulder: sel, elbow: el, hand, pedal: pedalAt(crankDeg), knee: kneeAt(crankDeg), pedal2: pedalAt(crankDeg + 180), knee2: kneeAt(crankDeg + 180),
    rear, front: { x: rear.x + f.wb, y: f.bbd },
    m: {
      dx: p.gx - t.gx, dy: p.gy - t.gy, dsh: s.sh - t.sh, post: s.sh - f.st - SADDLE_H,
      knee: k6.ok ? flex(k6.d, t.T, t.L) : null, kneeTop: k12.ok ? flex(k12.d, t.T, t.L) : null, hipc: g1.ok ? deg((hands === 'drops' ? g2 : g1).ang - k12.ang) : null,
      torso: g1.ok ? deg(g1.ang) : null, torsoD: g2.ok ? deg(g2.ang) : null,
      shoulder: g1.ok ? 180 - flex(g1.d, t.torso, t.Ae) : null, kops: k3.x - s.crank,
      drop: hip.y - p.gy, saddleBar: p.x - hip.x, saddleGrip: p.gx - hip.x, setback: s.sh * Math.cos(rad(f.sta)),
    },
  };
}

export const level = (v, [a, b], tol) => v == null || !isFinite(v) ? 3 : v >= a && v <= b ? 1 : v >= a - tol && v <= b + tol ? 2 : 3;

export function metrics(f, s, b, hands) {
  const P = pose(f, s, b, 180, hands), m = P.m, c = CATS[f.cat], z = P.t.torsoAng, r = [];
  const add = (id, name, v, unit, rg, tol, hint) => r.push({ id, name, v, unit, rg: rg.slice(0, 2), ideal: rg[2], tol, hint, lv: level(v, rg, tol) }), sad = idealSaddle(f, b, s);
  add('sh', 'Sattelhöhe', s.sh, 'mm', [sad.lo, sad.hi, sad.sh], 6, v => v > sad.hi ? 'Zu hoch für deine Beine.' : 'Zu tief für deine Beine.');
  add('knee', 'Kniebeugung unten', m.knee, '°', [25, 35, 30], 5, v => v == null ? 'Bein überstreckt: Sattel deutlich tiefer.' : v < 25 ? 'Sattel zu hoch.' : 'Sattel zu tief.');
  add('kneeTop', 'Kniebeugung oben', m.kneeTop, '°', c.t.top, 6, v => v > c.t.top[1] ? 'Knie stark gebeugt: kürzere Kurbel oder Sattel höher.' : 'Knie wenig gebeugt, meist unkritisch.');
  add('hipc', 'Hüftwinkel oben', m.hipc, '°', c.t.hip, 5, v => v < c.t.hip[0] ? 'Hüfte ist eng: Lenker höher oder näher, kürzere Kurbel.' : 'Sehr offen: Lenker darf tiefer oder weiter weg.');
  add('torso', 'Oberkörper am Griff', m.torso, '°', [z - 5, z + 5, z], 5, v => v == null ? 'Griff nicht erreichbar.' : v < z ? 'Flacher als dein Ziel.' : 'Aufrechter als dein Ziel.');
  if (c.drop) add('torsoD', 'Oberkörper im Unterlenker', m.torsoD, '°', [z - 15, z - 3], 5, v => v == null ? 'Unterlenker nicht erreichbar.' : v < z - 15 ? 'Sehr flach: weniger Lenker-Drop.' : 'Kaum tiefer als am Griff.');
  add('shoulder', 'Schulterwinkel', m.shoulder, '°', c.t.shoulder, 5, v => v > c.t.shoulder[1] ? 'Zu gestreckt: kürzerer Vorbau.' : 'Eher gestaucht: längerer Vorbau.');
  add('dx', 'Griff zum Ziel, waagerecht', m.dx, 'mm', [-10, 10, 0], 10, v => v > 0 ? 'Zu weit vorn: kürzerer Vorbau.' : 'Zu weit hinten: längerer Vorbau.');
  add('dy', 'Griff zum Ziel, senkrecht', m.dy, 'mm', [-10, 10, 0], 10, v => v > 0 ? 'Zu hoch: Spacer raus oder Vorbau flacher.' : 'Zu tief: mehr Spacer oder mehr Rise.');
  add('kops', 'Knie vor Pedalachse', m.kops, 'mm', c.t.kops, 15, v => v > c.t.kops[1] ? 'Sattel etwas nach hinten.' : 'Sattel etwas nach vorn.');
  add('post', 'Sattelstützen-Auszug', m.post, 'mm', [80, c.postMax], 20, v => v < 80 ? 'Rahmen eher zu groß.' : 'Rahmen eher zu klein, Mindesteinstecktiefe prüfen.');
  return r;
}
export const dropClass = d => d < 0 ? 'Lenker über Sattelhöhe' : d <= 40 ? 'komfortabel' : d <= 80 ? 'sportlich-moderat' : d <= 120 ? 'Race' : 'Profi / Zeitfahren';
