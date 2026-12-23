// Zeichnet Rad und Fahrer als SVG. Weltkoordinaten: x nach vorn, y nach oben, Ursprung Tretlager.
import { CATS, rad, pose, live } from './fit.js';
const n = v => Math.round(v * 10) / 10, P = (...p) => 'M' + p.map(q => n(q.x) + ' ' + n(-q.y)).join('L');
const at = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const ST = (d, w, c, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;

export function foot(pedal, knee) { // Knöchel und Schuh aus der Linie Knie–Pedal
  const d = Math.hypot(knee.x - pedal.x, knee.y - pedal.y), u = { x: (knee.x - pedal.x) / d, y: (knee.y - pedal.y) / d };
  const an = { x: pedal.x + u.x * 95 - 85, y: pedal.y + u.y * 95 + 10 };
  return { an, heel: { x: an.x - 38, y: an.y - 62 }, toe: { x: pedal.x + 72, y: pedal.y + 14 }, ball: { x: pedal.x, y: pedal.y + 14 } };
}
function rider(q, o) {
  const f = foot(q.pedal, q.knee), f2 = foot(q.pedal2, q.knee2), h = q.hip, s = q.shoulder;
  const ta = Math.atan2(s.y - h.y, s.x - h.x), ha = ta * .55 + rad(34), head = { x: s.x + 215 * Math.cos(ha), y: s.y + 215 * Math.sin(ha) };
  const hip = { x: h.x, y: h.y + 40 };
  if (o.ghost) return ST(P(f.ball, f.an, q.knee, h, s, q.elbow, q.hand), 14, 'var(--frame)', 'stroke-dasharray="4 34" opacity=".75"') + `<circle cx="${n(head.x)}" cy="${n(-head.y)}" r="96" fill="none" stroke="var(--frame)" stroke-width="12" stroke-dasharray="4 32" opacity=".75"/>`;
  const leg = (k, g, c, sh) => ST(P(hip, k), 128, c) + ST(P(k, g.an), 92, c) + ST(P(g.heel, g.toe), 46, sh);
  return { back: leg(q.knee2, f2, 'color-mix(in srgb,var(--skin) 62%,var(--field))', 'color-mix(in srgb,var(--frame) 55%,var(--field))'),
    front: `<path d="M${n(hip.x)} ${n(-hip.y)}Q${n(at(hip, s, .5).x - 62 * Math.sin(ta))} ${n(-at(hip, s, .5).y - 62 * Math.cos(ta))} ${n(s.x)} ${n(-s.y)}" fill="none" stroke="var(--skin)" stroke-width="172" stroke-linecap="round"/>` + ST(P(s, at(s, head, .75)), 88, 'var(--skin)')
      + `<ellipse cx="${n(head.x)}" cy="${n(-head.y)}" rx="98" ry="116" fill="var(--skin)" transform="rotate(${n(20 - ta * 20)} ${n(head.x)} ${n(-head.y)})"/><path d="M${n(head.x - 118)} ${n(-head.y - 4)}a118 120 0 0 1 236 -18q-116 -14 -236 18z" fill="var(--frame)" transform="rotate(${n(8 - ta * 16)} ${n(head.x)} ${n(-head.y)})"/>`
      + leg(q.knee, f, 'var(--skin)', 'var(--frame)') + ST(P(s, q.elbow), 78, 'var(--skin)') + ST(P(q.elbow, q.hand), 62, 'var(--skin)'), f };
}
export function bike(f, s, q) {
  const c = CATS[f.cat], K = 'var(--frame)', R = c.wheel, b = q.bar, ax = { x: Math.cos(rad(f.hta)), y: -Math.sin(rad(f.hta)) }, top = { x: f.reach, y: f.stack };
  const hb = { x: top.x + ax.x * (f.ht || 110), y: top.y + ax.y * (f.ht || 110) }, bb = { x: 0, y: 0 };
  const seat = { x: q.hip.x + s.off * .6, y: q.hip.y - 55 }, L = Math.hypot(seat.x, seat.y), st = at(bb, seat, Math.min(.92, f.st / L)), tt = at(top, hb, .22), dt = at(top, hb, .82), mtb = !c.drop;
  const wheel = w => `<circle cx="${n(w.x)}" cy="${n(-w.y)}" r="${R - (mtb ? 28 : f.cat === 'gravel' ? 21 : 14)}" fill="none" stroke="${K}" stroke-width="${mtb ? 56 : f.cat === 'gravel' ? 42 : 28}"/><circle cx="${n(w.x)}" cy="${n(-w.y)}" r="22" fill="${K}"/>` + [0, 30, 60, 90, 120, 150].map(a => ST(P({ x: w.x - (R - 40) * Math.cos(rad(a)), y: w.y - (R - 40) * Math.sin(rad(a)) }, { x: w.x + (R - 40) * Math.cos(rad(a)), y: w.y + (R - 40) * Math.sin(rad(a)) }), 3, K, 'opacity=".4"')).join('');
  let g = wheel(q.rear) + wheel(q.front) + ST(P(q.rear, bb, st, q.rear), 24, K) + ST(P(st, tt), 32, K) + ST(P(bb, dt), 46, K) + ST(P(bb, st), 36, K) + ST(P(top, hb), 50, K) + ST(P(st, seat), 24, K);
  const crown = { x: hb.x + ax.x * 14, y: hb.y + ax.y * 14 };
  g += mtb ? ST(P(crown, at(crown, q.front, .45)), 30, K) + ST(P(at(crown, q.front, .4), q.front), 48, K) : ST(P(crown, at(crown, q.front, .6), q.front), 30, K);
  g += ST(P({ x: q.hip.x - 105, y: q.hip.y - 14 }, { x: q.hip.x - 10, y: q.hip.y - 24 }, { x: q.hip.x + 150, y: q.hip.y - 24 }), 30, K);
  g += ST(P(top, { x: b.sx, y: b.sy }), 44, K) + ST(P({ x: b.sx, y: b.sy }, { x: b.x, y: b.y }), 34, K);
  if (c.drop) { const r = s.barReach, d = s.barDrop, x = b.x, y = -b.y;
    g += ST(`M${n(x)} ${n(y)}H${n(x + r * .55)}Q${n(x + r + 6)} ${n(y)} ${n(x + r + 4)} ${n(y + d * .42)}Q${n(x + r)} ${n(y + d)} ${n(x + r * .3)} ${n(y + d)}H${n(x - 45)}`, 26, K) + ST(`M${n(x + r * .55)} ${n(y - 6)}L${n(x + r + 24)} ${n(y - 34)}`, 34, K); }
  else g += ST(P({ x: b.x, y: b.y }, { x: b.gx, y: b.gy }), 36, K) + `<circle cx="${n(b.gx)}" cy="${n(-b.gy)}" r="26" fill="${K}"/>`;
  return g;
}
const crank = q => ST(P(q.pedal2, q.pedal), 26, 'var(--frame)') + `<circle r="82" fill="none" stroke="var(--frame)" stroke-width="14"/>` + ST(P({ x: q.pedal.x - 48, y: q.pedal.y }, { x: q.pedal.x + 48, y: q.pedal.y }), 20, 'var(--frame)');

export function scene(svg, f, s, body, ang, hands, ghost, mm, sw) {
  const q = pose(f, s, body, ang, hands), W = svg.clientWidth || 390, H = svg.clientHeight || 330;
  const x0 = -835, x1 = Math.max(CATS[f.cat].drop ? 1000 : 1200, q.front.x + CATS[f.cat].wheel + 20), y0 = Math.max(1420, q.shoulder.y + 330), y1 = CATS[f.cat].wheel - Math.min(75, f.bbd) + 14;
  const sc = Math.max((x1 - x0) / W, (y0 + y1) / H), vw = sc * W, vh = sc * H; // mm je Pixel
  svg.setAttribute('viewBox', `${n((x0 + x1) / 2 - vw / 2)} ${n(y1 - vh)} ${n(vw)} ${n(vh)}`);
  const r = rider(q, {}), dot = p => `<circle cx="${n(p.x)}" cy="${n(-p.y)}" r="${n(5.5 * sc)}" fill="var(--red)" stroke="var(--skin)" stroke-width="${n(1.5 * sc)}"/>`;
  const line = ST(P(r.f.ball, r.f.an, q.knee, q.hip, q.shoulder, q.elbow, q.hand), 2.6 * sc, 'var(--red)');
  const lab = (p, dx, dy, t, lv, an = 'start') => { const w = (t.length * 6.9 + 14) * sc, h = 24 * sc, x = p.x + dx * sc - (an === 'end' ? w : 0), y = -p.y + dy * sc - h / 2;
    return `<g><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(6 * sc)}" fill="var(--bg)"/><text x="${n(x + w / 2)}" y="${n(y + h * .72)}" font-size="${n(15 * sc)}" text-anchor="middle" fill="${['var(--ink)', 'var(--ok)', 'var(--mid)', 'var(--red)'][lv]}">${t}</text></g>`; };
  const v = id => mm.find(m => m.id === id), tx = (l, m) => l + ' ' + (m.v == null ? '–' : Math.round(m.v) + '°'), now = live(f, s, body, ang, hands), r1 = Math.round, near = (a, b) => Math.abs((a - b + 540) % 360 - 180) < 18;
  const k = v('knee'), hc = v('hipc'), to = hands === 'drops' ? v('torsoD') : v('torso'), sh = v('shoulder');
  const g = ghost && pose(ghost.f, ghost.s, ghost.body, ang, hands);
  svg.innerHTML = `<rect x="-9000" y="${n(y1 - 14)}" width="18000" height="2000" fill="color-mix(in srgb,var(--field) 78%,var(--frame))"/>` + r.back + bike(f, s, q) + crank(q) + r.front + (g ? rider(g, { ghost: 1 }) : '') + line
    + [r.f.an, q.knee, q.hip, q.shoulder, q.elbow, q.hand].map(dot).join('')
    + lab(q.knee, 16, 4, `Knie ${r1(now.knee)}°${sw ? ` (${r1(sw.kMin)}–${r1(sw.kMax)}°)` : ''}`, near(ang, 180) ? k.lv : near(ang, 0) ? v('kneeTop').lv : 0) + lab(q.hip, -18, -4, `Hüfte ${r1(now.hip)}°`, near(ang, 0) ? hc.lv : 0, 'end') + lab({ x: (q.hip.x + q.shoulder.x) / 2, y: (q.hip.y + q.shoulder.y) / 2 }, -34, -22, tx('Rücken', to), to.lv, 'end') + lab(q.shoulder, 22, 34, tx('Schulter', sh), sh.lv);
}
export function wave(svg, sw, ang, now, rg, top) { // Kniewinkel über eine Umdrehung
  const W = 360, H = 132, x = a => 8 + a / 360 * (W - 16), lo = 15, hi = 125, y = v => 8 + (hi - v) / (hi - lo) * (H - 34), P = sw.k.map((v, i) => (i ? 'L' : 'M') + n(x(i * 5)) + ' ' + n(y(v))).join('');
  svg.innerHTML = `<rect x="8" y="${n(y(rg[1]))}" width="${W - 16}" height="${n(y(rg[0]) - y(rg[1]))}" fill="var(--field)" opacity=".75"/><text x="14" y="${n(y(rg[1]) - 5)}">Ziel ${rg[0]}–${rg[1]}°</text><path d="${P}" fill="none" stroke="var(--ink)" stroke-width="3"/><path d="M${n(x(ang))} 8V${H - 24}" stroke="var(--red)" stroke-width="1.5"/><circle cx="${n(x(ang))}" cy="${n(y(now))}" r="7" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/>` + [['oben', 0, 'start'], ['vorn', 90, 'middle'], ['unten', 180, 'middle'], ['hinten', 270, 'middle'], ['oben', 360, 'end']].map(([t, a, an]) => `<text x="${n(x(a))}" y="${H - 6}" text-anchor="${an}">${t}</text>`).join('');
}
export function moveArt(k) { // kleine Figuren für den Körperscan
  const L = (d, w = 9) => `<path d="${d}" stroke="var(--skin)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`, h = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="var(--skin)"/>`;
  return `<svg viewBox="0 0 80 104" aria-hidden="true">${{ front: h(40, 14) + L('M40 32V56', 18) + L('M34 60 31 94M46 60 49 94', 9) + L('M31 30 20 60M49 30 60 60', 6), tee: h(40, 14) + L('M40 32V56', 18) + L('M34 60 31 94M46 60 49 94', 9) + L('M31 29H7M49 29H73', 6), side: h(42, 14) + L('M40 32V56', 13) + L('M40 58 40 93H48', 10) + L('M40 32 39 60', 6), bend: h(66, 66) + L('M32 50Q44 38 60 52', 13) + L('M32 52V93H40', 10) + L('M58 56 56 84', 6) }[k]}</svg>`;
}
export function setupArt(g) { // Kameraaufbau
  const f = { cat: 'road', stack: 565, reach: 390, sta: 73.5, hta: 73, ht: 150, st: 505, cs: 410, wb: 990, bbd: 71 }, s = { spacer: 20, stem: 100, angle: -6, barReach: 80, barDrop: 125, rise: 0, sh: 740, off: 0, crank: 172 };
  const b = { height: 1800, inseam: 838, troch: 936, knee: 513, torso: 540, sternum: 1467, arm: 666, shoulder: 405, shoe: 12, style: 1, lemond: .883, elbow: {} };
  const q = pose(f, s, b, 100), r = rider(q, {});
  g.innerHTML = `<rect y="392" width="760" height="78" fill="color-mix(in srgb,var(--field) 78%,var(--frame))"/><g transform="translate(500 330) scale(.23)">${r.back + bike(f, s, q) + crank(q) + r.front}</g>
  <g stroke="var(--frame)" stroke-width="7" stroke-linecap="round" fill="none"><path d="M78 250V320M78 320 44 404M78 320l34 84M78 320v78"/></g><rect x="62" y="166" width="32" height="82" rx="6" fill="var(--frame)"/><circle cx="90" cy="180" r="5" fill="var(--red)"/>
  <path d="M100 182 300 60M100 182 300 392" stroke="var(--skin)" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/><path d="M102 182H440" stroke="var(--red)" stroke-width="3"/>
  <path d="M78 432H500M78 422v20M500 422v20" stroke="var(--ink)" stroke-width="3"/><g font-family="Barlow Semi Condensed,Barlow,sans-serif" font-weight="700" font-size="25" fill="var(--ink)"><text x="289" y="460" text-anchor="middle">3 bis 4 Meter</text><text x="330" y="170" text-anchor="middle">Hüfthöhe</text><text x="16" y="146">Handy quer</text></g>`;
}
