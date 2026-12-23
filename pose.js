// Auswertung der erkannten Gelenkpunkte (reine Funktionen, ohne Oberfläche)
export const IDX = { L: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
                     R: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 } };
export const JOINTS = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toe'];
export const JNAME = { shoulder: 'Schulter', elbow: 'Ellbogen', wrist: 'Handgelenk', hip: 'Hüfte', knee: 'Knie', ankle: 'Knöchel', toe: 'Fußballen', rear: 'Achse hinten', front: 'Achse vorn' };
const med = a => { const s = [...a].filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const D = 180 / Math.PI;
export const angle = (a, b, c) => { const u = Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x); let d = Math.abs(u * D) % 360; return d > 180 ? 360 - d : d; };

export function pickSide(frames) {
  const sum = s => frames.reduce((n, f) => n + JOINTS.reduce((m, j) => m + (f.lm[IDX[s][j]].visibility ?? 0), 0), 0);
  return sum('L') >= sum('R') ? 'L' : 'R';
}
// Rohpunkte -> Punkte der kamerazugewandten Seite in Bildpixeln
export function toPts(lm, side, w, h) { const o = {}; for (const [k, i] of Object.entries(IDX[side])) o[k] = { x: lm[i].x * w, y: lm[i].y * h, v: lm[i].visibility ?? 0 };
  o.toe = { ...o.toe, x: o.toe.x * .72 + o.heel.x * .28, y: o.toe.y * .72 + o.heel.y * .28 }; return o; } // Zehenspitze -> Fußballen

export function smooth(list) { // 3er-Median gegen Ausreißer
  return list.map((f, i) => { const n = list.slice(Math.max(0, i - 1), i + 2), p = {};
    for (const k in f.p) p[k] = { x: med(n.map(q => q.p[k].x)), y: med(n.map(q => q.p[k].y)), v: f.p[k].v }; return { ...f, p }; });
}
// Winkel eines Bildes. tilt = Neigung der Horizontalen im Bild (Grad), dir = +1 Fahrt nach rechts
export function measure(p, tilt = 0) {
  const dir = p.wrist.x >= p.hip.x ? 1 : -1, t = tilt / D, ro = q => ({ x: q.x * Math.cos(t) + q.y * Math.sin(t), y: q.y * Math.cos(t) - q.x * Math.sin(t) });
  const h = ro(p.hip), s = ro(p.shoulder), k = ro(p.knee), f = ro(p.toe);
  return { knee: 180 - angle(p.hip, p.knee, p.ankle), hipc: angle(p.shoulder, p.hip, p.knee), elbow: 180 - angle(p.shoulder, p.elbow, p.wrist),
    shoulder: angle(p.hip, p.shoulder, p.wrist), torso: Math.atan2(h.y - s.y, (s.x - h.x) * dir) * D,
    kopsPx: (k.x - f.x) * dir, thigh: Math.hypot(p.hip.x - p.knee.x, p.hip.y - p.knee.y), ankle: angle(p.knee, p.ankle, p.toe) };
}
function peaks(v, t, sign) { // lokale Extrema mit Mindestabstand 0,4 s
  const hi = Math.max(...v), lo = Math.min(...v), out = [], thr = sign > 0 ? lo + .7 * (hi - lo) : hi - .7 * (hi - lo);
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i] * sign; if (a < thr * sign || a < v[i - 1] * sign || a < v[i + 1] * sign) continue;
    const l = out.at(-1); if (l != null && t[i] - t[l] < .4) { if (a > v[l] * sign) out[out.length - 1] = i; } else out.push(i);
  }
  return out;
}
// frames: [{t, lm}] -> Kennwerte + Schlüsselbilder
export function analyse(raw, w, h) {
  const good = raw.filter(f => f.lm); if (good.length < 12) return { error: 'few' };
  const side = pickSide(good), fr = smooth(good.map(f => ({ t: f.t, p: toPts(f.lm, side, w, h) })));
  const dir = med(fr.map(f => f.p.wrist.x - f.p.hip.x)) >= 0 ? 1 : -1, t = fr.map(f => f.t);
  const fy = fr.map(f => (f.p.ankle.y + f.p.toe.y) / 2), fx = fr.map(f => (f.p.ankle.x + f.p.toe.x) / 2 * dir);
  const thigh = med(fr.map(f => measure(f.p).thigh)), amp = Math.max(...fy) - Math.min(...fy);
  const moving = amp > thigh * .35;
  const kn = fr.map(f => measure(f.p).knee), ext = i => { let b = i; for (let j = Math.max(0, i - 3); j <= Math.min(fr.length - 1, i + 3); j++) if (Math.abs(t[j] - t[i]) <= .16 && kn[j] < kn[b]) b = j; return b; }; // größte Streckung rund um den tiefsten Punkt
  const low = moving ? peaks(fy, t, 1).map(ext) : [], top = moving ? peaks(fy, t, -1) : [], fwd = moving ? peaks(fx, t, 1) : [];
  const typical = (ix, key) => { const vals = ix.map(i => measure(fr[i].p)[key]), m = med(vals); return { value: m, i: ix[vals.findIndex(v => v === m)], n: ix.length, spread: vals.length > 2 ? Math.max(...vals) - Math.min(...vals) : 0 }; };
  const all = k => med(fr.map(f => measure(f.p)[k])), warn = [];
  const vis = med(fr.flatMap(f => ['shoulder', 'hip', 'knee', 'ankle', 'wrist'].map(j => f.p[j].v)));
  const o = side === 'L' ? 'R' : 'L', skew = med(good.map(f => Math.abs(f.lm[IDX[side].hip].x - f.lm[IDX[o].hip].x) * w)) / Math.max(1, med(fr.map(f => Math.hypot(f.p.shoulder.x - f.p.hip.x, f.p.shoulder.y - f.p.hip.y))));
  if (!moving) warn.push('Keine Tretbewegung erkannt. Bitte im Video gleichmäßig pedalieren.');
  else if (low.length < 3) warn.push('Nur wenige Kurbelumdrehungen erkannt. Ein längeres Video wird genauer.');
  if (vis < .7) warn.push('Einige Gelenke sind schlecht zu sehen. Mehr Licht und enge Kleidung helfen.');
  if (skew > .28) warn.push('Die Kamera steht vermutlich schräg. Stelle sie genau im rechten Winkel auf.');
  if (good.length < raw.length * .7) warn.push('In mehreren Bildern wurde niemand erkannt.');
  const c = low.length > 1 ? 60 * (low.length - 1) / (t[low.at(-1)] - t[low[0]]) : null;
  const a = low.length ? typical(low, 'knee') : null, b = top.length ? typical(top, 'hipc') : null, d = fwd.length ? typical(fwd, 'kopsPx') : null;
  return { side, dir, frames: fr, w, h, cadence: c, cycles: low.length, warn,
    base: { kneeTop: top.length ? med(top.map(i => Math.max(...kn.slice(Math.max(0, i - 2), i + 3)))) : null, knee: a?.value, hipc: b?.value, kopsPx: d?.value, torso: all('torso'), elbow: all('elbow'), shoulder: all('shoulder'), thigh },
    key: { low: a?.i ?? 0, top: b?.i ?? 0, fwd: d?.i ?? 0 } };
}
// Beinlänge Hüfte–Knöchel aus Kniebeugung -> nötige Änderung der Sattelhöhe
export function saddleDelta(knee, goal, T, S) { const d = k => Math.sqrt(T * T + S * S + 2 * T * S * Math.cos(k / D)); return d(goal) - d(knee); }
