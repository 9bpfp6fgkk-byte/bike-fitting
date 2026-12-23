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
// Glied mit runden Enden, das sich von ra auf rb verjüngt
const limb = (a, b, ra, rb, c) => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / d, y = (b.x - a.x) / d;
  return `<path d="${P({ x: a.x + x * ra, y: a.y + y * ra }, { x: b.x + x * rb, y: b.y + y * rb })}A${rb} ${rb} 0 0 1 ${n(b.x - x * rb)} ${n(-b.y + y * rb)}L${n(a.x - x * ra)} ${n(-a.y + y * ra)}A${ra} ${ra} 0 0 1 ${n(a.x + x * ra)} ${n(-a.y - y * ra)}Z" fill="${c}"/>`; };
function rider(q, o) { // ruhig gehalten: die Messpunkte sollen im Vordergrund stehen
  const f = foot(q.pedal, q.knee), f2 = foot(q.pedal2, q.knee2), h = q.hip, s = q.shoulder;
  const ta = Math.atan2(s.y - h.y, s.x - h.x), ha = ta * .5 + rad(38), head = { x: s.x + 184 * Math.cos(ha), y: s.y + 184 * Math.sin(ha) };
  const hip = { x: h.x, y: h.y + 34 };
  if (o.ghost) return ST(P(f.ball, f.an, q.knee, h, s, q.elbow, q.hand), 14, 'var(--frame)', 'stroke-dasharray="4 34" opacity=".75"') + `<circle cx="${n(head.x)}" cy="${n(-head.y)}" r="96" fill="none" stroke="var(--frame)" stroke-width="12" stroke-dasharray="4 32" opacity=".75"/>`;
  const shoe = (g, c) => { const a = Math.atan2(g.toe.y - g.heel.y, g.toe.x - g.heel.x), l = Math.hypot(g.toe.x - g.heel.x, g.toe.y - g.heel.y), p = (x, y) => [g.heel.x + x * Math.cos(a) - y * Math.sin(a), -(g.heel.y + x * Math.sin(a) + y * Math.cos(a))]; return `<path d="${soft([p(-22, -16), p(l * .5, -18), p(l + 18, -20), p(l + 34, -4), p(l + 6, 22), p(l * .62, 36), p(56, 66), p(4, 62), p(-20, 24)])}" fill="${c}"/>`; };
  const leg = (k, g, c, sh, pants) => limb(k, at(k, g.an, .34), 45, 48, c) + limb(at(k, g.an, .34), g.an, 48, 27, c) + limb(hip, k, 72, 46, c) + limb(hip, at(hip, k, .56), 74, 60, pants) + shoe(g, sh);
  const L = Math.hypot(s.x - h.x, s.y - h.y), t = (a, b) => [h.x + Math.cos(ta) * L * a - Math.sin(ta) * b, -(h.y + Math.sin(ta) * L * a + Math.cos(ta) * b)]; // a = entlang des Rückens, b = nach hinten
  const torso = soft([t(-.12, 20), t(-.04, 84), t(.2, 108), t(.5, 118), t(.78, 108), t(.98, 84), t(1.1, 40), t(1.12, -10), t(1.03, -52), t(.86, -72), t(.55, -64), t(.25, -52), t(0, -50), t(-.12, -30)]);
  const hr = 'var(--frame)', J = 'var(--skin2)', K = 'var(--skin)', mid = at(s, q.elbow, .55), turn = n(26 - ta * 26);
  const nb = t(.98, 26), sk = { x: head.x - 24, y: head.y - 30 }, neck = limb({ x: nb[0], y: -nb[1] }, sk, 60, 47, K); // Hals wächst aus dem oberen Rücken, nicht aus dem Schultergelenk
  const face = `<g transform="translate(${n(head.x)} ${n(-head.y)}) rotate(${turn})">` + (o.w ? `<path d="M-66 -44C-122 -40 -146 18 -128 84C-118 60 -96 34 -62 14Z" fill="${hr}"/>` : '') + `<path d="M-70 -20C-70 -118 74 -118 76 -26C76 -14 90 4 88 12C86 20 76 18 75 24C73 62 52 92 22 94C-30 96 -70 50 -70 -20Z" fill="${K}"/>`
    + `<path d="M72 -46C70 -122 -78 -128 -80 -18C-80 10 -70 34 -56 46C-46 30 -42 18 -40 2C-20 4 -16 -22 -14 -40C14 -46 46 -48 72 -46Z" fill="${hr}"/></g>`;
  return { back: leg(q.knee2, f2, 'var(--skin2)', 'var(--frame2)', 'var(--ground)'),
    front: neck + `<path d="${torso}" fill="${J}"/>` + face + leg(q.knee, f, K, 'var(--frame)', 'var(--frame2)')
      + limb(q.elbow, q.hand, 31, 20, K) + limb(s, q.elbow, 42, 31, K) + limb(s, mid, 45, 38, J) + `<circle cx="${n(q.hand.x)}" cy="${n(-q.hand.y)}" r="27" fill="${K}"/>`, f };
}
// Kirsche als kleines Markenzeichen, s = Höhe
export function cherry(x, y, s, stem = 'var(--frame)', leaf = 'var(--ok)') {
  return `<g transform="translate(${n(x - s / 2)} ${n(y - s / 2)}) scale(${n(s) / 24})" aria-hidden="true"><path d="M7 16C8 10 11 5 16 2.500C16 8 17 12 18 15" fill="none" stroke="${stem}" stroke-width="1.800" stroke-linecap="round"/><path d="M15.500 3C11 .5 6.500 1.500 4.500 5C9 6.500 13 5.800 15.500 3Z" fill="${leaf}"/><circle cx="6.500" cy="18" r="5" fill="var(--red)"/><circle cx="17.500" cy="17.500" r="5" fill="var(--red)"/></g>`;
}
const tube = (a, b, wa, wb, c) => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = { x: -(b.y - a.y) / d, y: (b.x - a.x) / d }, q = (p, w) => ({ x: p.x + u.x * w, y: p.y + u.y * w }), j = 8; // konisches Rohr
  return `<path d="${P(q(a, wa / 2 - j / 2), q(b, wb / 2 - j / 2), q(b, j / 2 - wb / 2), q(a, j / 2 - wa / 2))}Z" fill="${c}" stroke="${c}" stroke-width="${j}" stroke-linejoin="round"/>`; };
export function bike(f, s, q) {
  const c = CATS[f.cat], K = 'var(--frame)', G = 'var(--frame2)', R = c.wheel, b = q.bar, ax = { x: Math.cos(rad(f.hta)), y: -Math.sin(rad(f.hta)) }, top = { x: f.reach, y: f.stack }, mtb = !c.drop, full = mtb && /Fully|Trail/.test(f.sub || '');
  const hb = { x: top.x + ax.x * (f.ht || 110), y: top.y + ax.y * (f.ht || 110) }, bb = { x: 0, y: 0 };
  const seat = { x: q.hip.x + s.off * .6, y: q.hip.y - 50 }, L = Math.hypot(seat.x, seat.y), st = at(bb, seat, Math.min(.92, f.st / L)), tt = at(top, hb, .2), dt = at(top, hb, .8);
  const tw = mtb ? 54 : f.cat === 'gravel' ? 42 : 28, rim = mtb ? 24 : f.cat === 'gravel' ? 34 : 50, ri = R - tw - rim;
  const ring = (w, r, sw, col, x = '') => `<circle cx="${n(w.x)}" cy="${n(-w.y)}" r="${n(r)}" fill="none" stroke="${col}" stroke-width="${sw}" ${x}/>`;
  const wheel = w => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const a = rad(i * 40), h = rad(i * 40 + 62), g = rad(i * 40 - 62), e = { x: w.x + ri * Math.cos(a), y: w.y + ri * Math.sin(a) }; return ST(P({ x: w.x + 20 * Math.cos(h), y: w.y + 20 * Math.sin(h) }, e, { x: w.x + 20 * Math.cos(g), y: w.y + 20 * Math.sin(g) }), 3, K, 'opacity=".45"'); }).join('')
    + ring(w, ri + rim / 2, rim + 2, G) + ring(w, R - tw / 2, tw, K) + (mtb ? ring(w, R - 2, 10, K, 'stroke-dasharray="17 13"') : '') + ring(w, 74, 9, G) + `<circle cx="${n(w.x)}" cy="${n(-w.y)}" r="24" fill="${K}"/>`;
  const cas = mtb || f.cat === 'gravel' ? 74 : 56, cr = mtb ? 66 : f.cat === 'gravel' ? 82 : 98, join = at(bb, st, full ? .62 : .74), pv = full ? { x: 6, y: 62 } : bb; // tief angesetzte Sitzstreben, Drehpunkt bei Fullys
  let g = wheel(q.rear) + wheel(q.front) + `<circle cx="${n(q.rear.x)}" cy="${n(-q.rear.y)}" r="${cas}" fill="${G}"/>`;
  g += ST(P({ x: q.rear.x, y: q.rear.y + cas }, { x: 0, y: cr }), 6, K) + ST(P({ x: 0, y: -cr }, { x: q.rear.x + 34, y: q.rear.y - 142 }), 6, K) + ST(P({ x: q.rear.x + 6, y: q.rear.y - 20 }, { x: q.rear.x + 20, y: q.rear.y - 78 }, { x: q.rear.x + 34, y: q.rear.y - 128 }), 20, K); // Kette und Schaltwerk
  g += tube(pv, q.rear, 38, 22, K) + tube(join, q.rear, 24, 18, K) + tube(tt, st, 44, 30, K) + tube(dt, bb, mtb ? 64 : 62, 66, K) + tube(bb, st, 48, 36, K) + tube(top, hb, 48, 60, K) + `<circle r="44" fill="${K}"/>`;
  if (full) { const m = at(bb, dt, .5), r = { x: join.x + 62, y: join.y + 6 }; g += ST(P(join, r), 26, K) + ST(P(r, m), 18, G) + ST(P(at(r, m, .3), at(r, m, .95)), 34, K); }
  const drop = { x: seat.x, y: seat.y };
  g += mtb ? tube(st, at(st, drop, .45), 34, 34, K) + tube(at(st, drop, .4), drop, 24, 24, G) : tube(st, drop, 30, 28, K);
  const crown = { x: hb.x + ax.x * 10, y: hb.y + ax.y * 10 };
  if (mtb) g += ST(P(crown, at(crown, q.front, .5)), 32, G) + tube(at(crown, q.front, .36), q.front, 50, 44, K) + ST(P(hb, crown), 58, K);
  else { const k = at(crown, q.front, .55), z = { x: k.x - 12, y: k.y - 4 }; g += tube(crown, z, 52, 34, K) + tube(z, q.front, 34, 20, K); }
  const h = q.hip, X = v => n(h.x + v), Y = v => n(-h.y + v); // kurzer, moderner Sattel
  g += `<path d="M${X(-122)} ${Y(4)}Q${X(-60)} ${Y(14)} ${X(0)} ${Y(12)}T${X(122)} ${Y(14)}Q${X(142)} ${Y(18)} ${X(126)} ${Y(32)}Q${X(40)} ${Y(32)} ${X(-30)} ${Y(44)}T${X(-116)} ${Y(38)}Q${X(-134)} ${Y(20)} ${X(-122)} ${Y(4)}Z" fill="${K}"/>` + ST(P({ x: h.x - 60, y: h.y - 48 }, { x: h.x + 50, y: h.y - 46 }), 9, K);
  g += tube(top, { x: b.sx, y: b.sy }, 48, 42, K) + tube({ x: b.sx, y: b.sy }, { x: b.x, y: b.y }, 44, 34, K);
  if (c.drop) { const r = s.barReach, d = s.barDrop, x = b.x, y = -b.y; // Lenker, Griff und Bremshebel
    g += ST(`M${n(x)} ${n(y)}H${n(x + r * .5)}Q${n(x + r + 6)} ${n(y)} ${n(x + r + 4)} ${n(y + d * .42)}Q${n(x + r)} ${n(y + d)} ${n(x + r * .3)} ${n(y + d)}H${n(x - 45)}`, 25, K) + `<path d="M${n(x + r * .4)} ${n(y - 13)}L${n(x + r + 12)} ${n(y - 20)}Q${n(x + r + 22)} ${n(y - 52)} ${n(x + r + 40)} ${n(y - 48)}Q${n(x + r + 54)} ${n(y - 38)} ${n(x + r + 42)} ${n(y + 2)}Q${n(x + r + 20)} ${n(y + 22)} ${n(x + r * .5)} ${n(y + 14)}Z" fill="${K}"/>` + ST(`M${n(x + r + 38)} ${n(y - 4)}Q${n(x + r + 48)} ${n(y + 48)} ${n(x + r + 26)} ${n(y + 92)}`, 10, K); }
  else g += tube({ x: b.x, y: b.y }, { x: b.gx, y: b.gy }, 36, 34, K) + `<circle cx="${n(b.gx)}" cy="${n(-b.gy)}" r="24" fill="${K}"/>` + ST(P({ x: b.gx + 12, y: b.gy - 8 }, { x: b.gx + 66, y: b.gy - 44 }), 11, K);
  return g;
}
const crank = q => { const l = Math.hypot(q.pedal.x, q.pedal.y); return `<circle r="84" fill="none" stroke="var(--frame)" stroke-width="13"/>` + [36, 108, 180, 252, 324].map(a => ST(P({ x: 0, y: 0 }, { x: 80 * Math.cos(rad(a)), y: 80 * Math.sin(rad(a)) }), 14, 'var(--frame)')).join('') + tube(q.pedal2, q.pedal, 26, 26, 'var(--frame)') + `<circle r="26" fill="var(--frame)"/><circle r="10" fill="var(--frame2)"/>` + ST(P({ x: q.pedal.x - 44, y: q.pedal.y }, { x: q.pedal.x + 44, y: q.pedal.y }), 18, 'var(--frame)'); };

// Weiche geschlossene Form durch Punkte (Catmull-Rom); dritter Wert 1 = Ecke
const soft = p => { const N = p.length, g = i => p[(i + N) % N]; let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < N; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2), t = 1 / 6, u = b[2] ? 0 : t, w = c[2] ? 0 : t; d += `C${n(b[0] + (c[0] - a[0]) * u)} ${n(b[1] + (c[1] - a[1]) * u)} ${n(c[0] - (e[0] - b[0]) * w)} ${n(c[1] - (e[1] - b[1]) * w)} ${n(c[0])} ${n(c[1])}`; } return d + 'Z'; };
// Figur von vorn aus den Körpermaßen. id muss je SVG eindeutig sein; plain = ohne Maßlinien
export function figureArt(b, torso, id, plain) {
  const W = b.sex === 'w', k = 560 / b.height, y = v => 610 - v * k, c = 190, sw = b.shoulder * k / 2, sy = y(b.troch + torso), hy = y(b.troch), cy = y(b.inseam), ky = y(b.knee), H = y(b.height);
  const wa = sw * (W ? .71 : .74), hi = sw * (W ? .95 : .8), ch = sw * (W ? .8 : .88), wy = sy + (hy - sy) * (W ? .56 : .64), kx = sw * (W ? .43 : .42), an = kx - 1, sh = 610 - ky, T = cy - ky;
  const right = [[15, H + 62], [W ? 14 : 18, sy - 14], [W ? 24 : 30, sy - 7], [sw * .72, sy - 4], [sw + 2, sy + 2], [sw + 1, sy + 20], [ch, sy + 46], [ch - 1, sy + 66], [wa, wy], [hi * .93, hy - 24], [hi, hy + 6], [hi * .97, cy + 26], [kx + (W ? 18 : 20), ky + T * .35], [kx + 14, ky], [kx + 16, ky + sh * .27], [an + 9, ky + sh * .7], [an + 8, 592], [an + 17, 604], [an + 14, 610], [an - 8, 610], [an - 9, 600], [an - 7, ky + sh * .7], [kx - 14, ky + sh * .27], [kx - 12, ky], [5, cy + 24]];
  const body = soft([...right.map(p => [c + p[0], p[1]]), [c, cy + 2], ...right.slice().reverse().map(p => [c - p[0], p[1]])]);
  const dx = 46, al = Math.sqrt(Math.max(0, (b.arm * k) ** 2 - dx * dx)), l = b.arm * k, u = [dx / l, al / l], w = W ? .84 : 1;
  const armAt = s => { const q = (t, o) => [c + s * (sw - 6 + u[0] * l * t + u[1] * o + 6 * t), sy + 4 + u[1] * l * t - u[0] * o]; // entlang der Armlinie, o = nach außen
    return soft([q(-.03, 3), q(.05, 14 * w), q(.2, 16 * w), q(.45, 11.5 * w), q(.58, 12.5 * w), q(.88, 7.5 * w), q(.95, 9 * w), q(1.02, 9.5 * w), q(1.07, 5), q(1.07, -4), q(1, -9 * w), q(.94, -8 * w), q(.88, -7 * w), q(.58, -10 * w), q(.45, -10 * w), q(.2, -13 * w), q(.06, -14)]); };
  const arms = armAt(1) + armAt(-1), hx = 25, hr = 34, hc = H + 37, hair = 'var(--frame)', top = 'var(--skin2)', q = 'stroke="var(--field)" stroke-width="2.500"';
  const back = W ? `<path d="M${c - 30} ${hc - 8}C${c - 36} ${hc - 48} ${c + 36} ${hc - 48} ${c + 30} ${hc - 8}C${c + 32} ${hc + 18} ${c + 40} ${hc + 36} ${c + 30} ${sy - 8}Q${c} ${sy + 4} ${c - 30} ${sy - 8}C${c - 40} ${hc + 36} ${c - 32} ${hc + 18} ${c - 30} ${hc - 8}Z" fill="${hair}"/>` : '';
  const front = W ? `<path d="M${c - 26} ${hc + 6}C${c - 36} ${hc - 53} ${c + 36} ${hc - 53} ${c + 26} ${hc + 6}C${c + 24} ${hc - 10} ${c + 12} ${hc - 18} ${c - 6} ${hc - 23}C${c - 12} ${hc - 14} ${c - 24} ${hc - 10} ${c - 26} ${hc + 6}Z" fill="${hair}"/>`
    : `<path d="M${c - 26} ${hc - 2}C${c - 33} ${hc - 48} ${c + 33} ${hc - 48} ${c + 26} ${hc - 2}L${c + 22} ${hc - 13}Q${c} ${hc - 22} ${c - 22} ${hc - 13}Z" fill="${hair}"/>`;
  const neck = W ? 24 : 17, cut = cy + T * -.42;
  let g = back + `<defs><clipPath id="${id}b"><path d="${body}"/></clipPath><clipPath id="${id}a"><path d="${arms}"/></clipPath></defs>`
    + `<path d="${body}" fill="var(--skin)"/><g clip-path="url(#${id}b)"><path d="M0 ${n(sy - 20)}H${c - neck - 6}Q${c} ${n(sy + neck)} ${c + neck + 6} ${n(sy - 20)}H420V${n(hy - 22)}H0Z" fill="${top}"/><path d="M0 ${n(hy - 24)}H420V${n(cut)}H0Z" fill="var(--frame)"/></g>`
    + `<path d="${arms}" fill="var(--skin)"/><g clip-path="url(#${id}a)"><path d="M0 0H420V${n(sy + l * .3)}H0Z" fill="${top}"/></g>`
    + (W ? '' : `<path d="M${c - 27} ${hc}q-5 0 -3 9q2 6 5 5zM${c + 27} ${hc}q5 0 3 9q-2 6 -5 5z" fill="var(--skin)"/>`) + `<path d="M${c - hx} ${hc - 8}C${c - hx} ${hc - 46} ${c + hx} ${hc - 46} ${c + hx} ${hc - 8}C${c + hx} ${hc + 16} ${c + 13} ${hc + hr} ${c} ${hc + hr}C${c - 13} ${hc + hr} ${c - hx} ${hc + 16} ${c - hx} ${hc - 8}Z" fill="var(--skin)"/>` + front;
  if (plain) return g;
  const L = (x, a, z, t) => `<path d="M${n(x)} ${n(a)}V${n(z)}M${n(x - 6)} ${n(a)}h12M${n(x - 6)} ${n(z)}h12" stroke="var(--red)" stroke-width="2.500" fill="none"/>` + num(x, (a + z) / 2, t), num = (x, v, t) => `<circle cx="${n(x)}" cy="${n(v)}" r="13" fill="var(--red)"/><text x="${n(x)}" y="${n(v + 5.5)}" text-anchor="middle" font-size="16" font-weight="700" fill="var(--on)">${t}</text>`;
  const lead = (x0, x1, v) => `<path d="M${n(x0)} ${n(v)}H${n(x1)}" stroke="var(--ink)" stroke-width="1.500" stroke-dasharray="2 5" stroke-linecap="round" opacity=".55"/>`, ny = y(b.sternum), jx = hi * .72, ax = c - sw - dx - 34;
  return `<rect y="610" width="420" height="30" fill="var(--ground)"/>` + g + lead(c + kx, 290, ky) + lead(c + jx, 334, hy) + lead(ax, c - sw, sy) + lead(c + sw, 334, sy)
    + `<path d="M${n(c - sw)} ${n(sy)}H${n(c + sw)}" stroke="var(--red)" stroke-width="2.500"/>` + [[c + jx, hy], [c + kx, ky], [c + sw, sy], [c - sw, sy], [c, ny]].map(p => `<circle cx="${n(p[0])}" cy="${n(p[1])}" r="6" fill="var(--red)" stroke="var(--skin)" stroke-width="2"/>`).join('')
    + L(20, H, 610, 1) + L(c, cy, 610, 2) + L(334, hy, 610, 3) + L(290, ky, 610, 4) + L(334, sy, hy, 5) + L(ax, sy, sy + al, 6) + num(c - sw * .5, sy, 7) + lead(c, 385, ny - .01) + L(385, ny, 610, 8);
}

export function scene(svg, f, s, body, ang, hands, ghost, mm, sw) {
  const q = pose(f, s, body, ang, hands), W = svg.clientWidth || 390, H = svg.clientHeight || 330;
  const x0 = -835, x1 = Math.max(CATS[f.cat].drop ? 1000 : 1200, q.front.x + CATS[f.cat].wheel + 20), y0 = Math.max(1420, q.shoulder.y + 330), y1 = CATS[f.cat].wheel - Math.min(75, f.bbd) + 14;
  const sc = Math.max((x1 - x0) / W, (y0 + y1) / H), vw = sc * W, vh = sc * H; // mm je Pixel
  svg.setAttribute('viewBox', `${n((x0 + x1) / 2 - vw / 2)} ${n(y1 - vh)} ${n(vw)} ${n(vh)}`);
  const r = rider(q, { w: body.sex === 'w' }), dot = p => `<circle cx="${n(p.x)}" cy="${n(-p.y)}" r="${n(5.5 * sc)}" fill="var(--red)" stroke="var(--skin)" stroke-width="${n(1.5 * sc)}"/>`;
  const pts = [r.f.ball, r.f.an, q.knee, q.hip, q.shoulder, q.elbow, q.hand], line = ST(P(...pts), 5 * sc, 'var(--skin)', 'opacity=".7"') + ST(P(r.f.ball, r.f.an, q.knee, q.hip, q.shoulder, q.elbow, q.hand), 2.6 * sc, 'var(--red)');
  const lab = (p, dx, dy, t, lv, an = 'start') => { const w = (t.length * 6.9 + 14) * sc, h = 24 * sc, mid = (x0 + x1) / 2, room = vw / 2 - 4 * sc, x = Math.max(mid - room, Math.min(mid + room - w, p.x + dx * sc - (an === 'end' ? w : 0))), y = -p.y + dy * sc - h / 2;
    return `<g><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(6 * sc)}" fill="var(--bg)"/><text x="${n(x + w / 2)}" y="${n(y + h * .72)}" font-size="${n(15 * sc)}" text-anchor="middle" fill="${['var(--ink)', 'var(--ok)', 'var(--mid)', 'var(--red)'][lv]}">${t}</text></g>`; };
  const v = id => mm.find(m => m.id === id), tx = (l, m) => l + ' ' + (m.v == null ? '–' : Math.round(m.v) + '°'), now = live(f, s, body, ang, hands), r1 = Math.round, near = (a, b) => Math.abs((a - b + 540) % 360 - 180) < 18;
  const k = v('knee'), hc = v('hipc'), to = hands === 'drops' ? v('torsoD') : v('torso'), sh = v('shoulder');
  const g = ghost && pose(ghost.f, ghost.s, ghost.body, ang, hands);
  svg.innerHTML = `<rect x="-9000" y="${n(y1 - 14)}" width="18000" height="2000" fill="var(--ground)"/>` + r.back + bike(f, s, q) + crank(q) + r.front + (g ? rider(g, { ghost: 1 }) : '') + line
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
  g.innerHTML = `<rect y="392" width="760" height="78" fill="var(--ground)"/><g transform="translate(500 330) scale(.23)">${r.back + bike(f, s, q) + crank(q) + r.front}</g>
  <g stroke="var(--frame)" stroke-width="7" stroke-linecap="round" fill="none"><path d="M78 250V320M78 320 44 404M78 320l34 84M78 320v78"/></g><rect x="62" y="166" width="32" height="82" rx="6" fill="var(--frame)"/><circle cx="90" cy="180" r="5" fill="var(--red)"/>
  <path d="M100 182 300 60M100 182 300 392" stroke="var(--skin)" stroke-width="3" stroke-dasharray="3 9" stroke-linecap="round"/><path d="M102 182H440" stroke="var(--red)" stroke-width="3"/>
  <path d="M78 432H500M78 422v20M500 422v20" stroke="var(--ink)" stroke-width="3"/><g font-family="Barlow Semi Condensed,Barlow,sans-serif" font-weight="700" font-size="25" fill="var(--ink)"><text x="289" y="460" text-anchor="middle">3 bis 4 Meter</text><text x="330" y="170" text-anchor="middle">Hüfthöhe</text><text x="16" y="146">Handy quer</text></g>`;
}
