import './compat.js';
import { MODELS } from './data.js';
import * as F from './fit.js';
import { scene, setupArt, wave, moveArt, figureArt, cherry } from './draw.js';
import { initVideo } from './video.js';
import { initScan } from './scan.js';
import * as O from './offline.js';
import { initLock } from './lock.js';
const $ = i => document.getElementById(i), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), r0 = v => Math.round(v), sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(r0(v));
const de = v => String(Math.round(v * 10) / 10).replace('.', ',').replace('-', '−');

/* ---------- Zustand und Speichern ---------- */
const fresh = () => ({ v: 1, at: 0, view: 'body', body: structuredClone(F.BODY0), cat: 'road', model: 'Cube Agree C:62 Pro (2027)', size: '60', geo: {}, setup: null, hands: 'grip', own: [], hist: [], last: {} });
let S = fresh(), ghost = null, ang = 100, raf = 0, undo = [];
const KEY = 'bikefit-v1';
// Erlaubte Bereiche in mm für das jetzige Rad und die eigene Überhöhung. Zentimeter werden umgerechnet, wo sie eindeutig sind.
const LIM = { sh: [450, 1000], nose: [50, 400], reach: [350, 950], drop: [-150, 250] };
const fitIn = (v, [lo, hi]) => v == null ? null : v >= lo && v <= hi ? v : lo > 0 && v * 10 >= lo && v * 10 <= hi ? Math.round(v * 10) : undefined; // undefined = unmöglich
let refit = false;
const load = o => {
  if (o?.v !== 1) return; S = { ...fresh(), ...o, body: { ...F.BODY0, ...o.body } }; const b = S.body, ref = { ...F.BODY0.ref, ...b.ref }; // früher gespeicherte unmögliche Werte reparieren
  for (const k in LIM) { const v = fitIn(ref[k], LIM[k]) ?? null; if (v !== ref[k]) { ref[k] = v; refit = true; } } b.ref = ref;
  if (b.dropMan != null && fitIn(b.dropMan, LIM.drop) === undefined) { b.dropMan = null; refit = true; }
};
try { load(JSON.parse(localStorage.getItem(KEY))); } catch { }
let remote = null, tm = 0;
export function save() {
  S.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { }
  clearTimeout(tm); if (remote) tm = setTimeout(() => remote.set({ json: JSON.stringify(S) }).catch(() => { }), 900);
}
(async () => { // privater Speicher im Claude-Konto, damit Maße auf iPhone und iPad gleich sind
  try {
    const db = await window.claude?.use?.('db'), user = db && await window.claude.use('user'), id = user && await user.id(); if (!id) return;
    const doc = db.doc(`data/users/${id}/bikefit`), snap = await doc.get(), o = snap.exists ? JSON.parse(snap.data().json) : null;
    if (snap.metadata?.fromCache && !o) return;
    remote = doc; if (o && o.at > S.at) { load(o); boot(); } else if (S.at) save();
  } catch { }
})();
export function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }

/* ---------- Rahmen ---------- */
const all = () => [...MODELS, ...S.own], model = (n = S.model) => all().find(m => m.model === n) || MODELS.find(m => m.cat === S.cat);
const base = () => { const m = model(); return F.toFrame(m, m.sizes.find(r => r[0] === S.size) || m.sizes[m.sizes.length >> 1]); };
const frame = () => ({ ...base(), ...S.geo });
function best(m) { const t = F.target(S.body, m.cat); return m.sizes.map(r => { const f = F.toFrame(m, r); return { f, ...F.score(f, t) }; }).sort((a, b) => a.score - b.score); }
const snap = () => JSON.stringify({ cat: S.cat, model: S.model, size: S.size, geo: S.geo, setup: S.setup, body: S.body });
const push = () => { undo.push(snap()); if (undo.length > 40) undo.shift(); $('undo').disabled = false; };
function choose(m, size, auto = true) { S.cat = m.cat; S.model = m.model; S.size = size; S.geo = {}; const f = base(); S.setup = F.defaults(f, S.body); if (auto) S.setup = F.autoFit(f, S.body, S.setup); S.last[S.cat] = [S.model, S.size]; }
const opts = (e, a, v) => { e.innerHTML = a.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join(''); e.value = v; };
const groups = (e, cat, v) => { const b = {}; all().filter(m => m.cat === cat).forEach(m => (b[m.brand] ??= []).push(m)); e.innerHTML = Object.keys(b).map(k => `<optgroup label="${esc(k)}">${b[k].map(m => `<option value="${esc(m.model)}">${esc(m.model)}</option>`).join('')}</optgroup>`).join(''); e.value = v; };

/* ---------- Regler ---------- */
const slot = {};
let due = 0; const soon = () => { due = due || requestAnimationFrame(() => { due = 0; update(); }); }; // höchstens einmal pro Bild rechnen
function slider(box, id, label, unit, min, max, step, get, set) {
  const d = document.createElement('div'); d.className = 's';
  d.innerHTML = `<label for="r-${id}">${label}</label><output for="r-${id}"></output><small id="h-${id}" hidden></small><div><button aria-label="${label} verringern">−</button><span class="tr"><em class="ok" hidden></em><em class="lo" hidden></em><em class="hi" hidden></em><em class="op" hidden></em><input type="range" id="r-${id}" min="${min}" max="${max}" step="${step}"></span><button aria-label="${label} erhöhen">+</button></div>`;
  const i = d.querySelector('input'), [a, b] = d.querySelectorAll('button'), put = v => { set(Math.min(+i.max, Math.max(+i.min, Math.round(v / step) * step))); soon(); };
  i.addEventListener('pointerdown', push); i.addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End)/.test(e.key)) push(); }); i.oninput = () => put(+i.value); a.onclick = () => { push(); put(get() - step); }; b.onclick = () => { push(); put(get() + step); };
  box.append(d); slot[id] = { i, o: d.querySelector('output'), get, unit, d };
}
const sset = k => v => { S.setup[k] = v; }, gset = k => v => { S.geo[k] = v; if (base()[k] === v) delete S.geo[k]; };
function buildSliders() {
  for (const k in slot) delete slot[k]; const c = F.CATS[S.cat], f = base(), a = $('s-setup'), b = $('s-rider'), g = $('s-geo'); a.innerHTML = b.innerHTML = g.innerHTML = '';
  const s = (id, l, u, lo, hi, st) => slider(a, id, l, u, lo, hi, st, () => S.setup[id], sset(id));
  s('sh', 'Sattelhöhe', 'mm', 550, 950, 1); s('off', 'Sattel nach hinten', 'mm', -40, 40, 1); s('stem', 'Vorbaulänge', 'mm', 30, 150, 5); s('angle', 'Vorbauwinkel', '°', -17, 17, 1); s('spacer', 'Spacer unter dem Vorbau', 'mm', 0, 60, 1);
  if (c.drop) { s('barReach', 'Lenker-Reach', 'mm', 60, 100, 1); s('barDrop', 'Lenker-Drop', 'mm', 100, 150, 1); } else { s('rise', 'Lenker-Rise', 'mm', 0, 60, 1); s('barReach', 'Griffe vor (+) / hinter (−) der Klemmung', 'mm', -50, 20, 1); }
  s('crank', 'Kurbellänge', 'mm', 155, 180, 2.5);
  slider(b, 'elbow', 'Ellbogenbeugung', '°', 5, 70, 1, () => F.elbowOf(S.body, S.cat), v => { S.body.elbow = { ...S.body.elbow, [S.cat]: v }; });
  slider(b, 'ang', 'Kurbelstellung', '°', 0, 359, 1, () => ang, v => { stop(); ang = v; });
  const q = (id, l, u, lo, hi, st) => slider(g, id, l, u, lo, hi, st, () => frame()[id], gset(id));
  q('stack', 'Stack', 'mm', 480, 720, 1); q('reach', 'Reach', 'mm', 340, 560, 1); q('sta', 'Sitzwinkel', '°', 70, 80, .1); q('hta', 'Lenkwinkel', '°', 62, 75, .1); q('ht', 'Steuerrohr', 'mm', 80, 260, 1); q('st', 'Sitzrohr', 'mm', 340, 630, 1); q('cs', 'Kettenstrebe', 'mm', 400, 470, 1); q('wb', 'Radstand', 'mm', 950, 1350, 1); q('bbd', 'Tretlagerabsenkung', 'mm', 20, 90, 1);
}

/* ---------- Anzeige ---------- */
const TAG = ['', 'passt', 'prüfen', 'anpassen'];
export function metricRow(m, ref) {
  const pad = Math.max(m.tol * 3, (m.rg[1] - m.rg[0]) * .6), lo = m.rg[0] - pad, w = m.rg[1] + pad - lo, x = v => Math.min(100, Math.max(0, (v - lo) / w * 100));
  const d = ref != null && m.v != null && Math.abs(m.v - ref) >= .5 ? `<i>${sg(m.v - ref)}</i>` : '';
  return `<div class="m"><b>${m.name}</b><strong>${m.v == null || !isFinite(m.v) ? '–' : r0(m.v).toString().replace('-', '−') + (m.unit === '°' ? '°' : ' ' + m.unit)}${d}</strong><div class="g"><i style="left:${x(m.rg[0])}%;right:${100 - x(m.rg[1])}%"></i>${m.v == null || !isFinite(m.v) ? '' : `<u style="left:${x(m.v)}%"></u>`}${m.ideal == null ? '' : `<s style="left:${x(m.ideal)}%"></s>`}</div><small>${m.lv === 1 ? '' : m.hint(m.v) + ' '}${m.ideal == null ? '' : `Ideal ${r0(m.ideal)}${m.unit === '°' ? '°' : ' ' + m.unit}, `}Bereich ${r0(m.rg[0]).toString().replace('-', '−')} bis ${r0(m.rg[1]).toString().replace('-', '−')}${m.unit === '°' ? '°' : ' ' + m.unit}</small><span class="tag t${m.lv}">${TAG[m.lv]}</span></div>`;
}
let last = null;
function paint(mm) { // beim Treten werden Kennwerte und Kurve nicht neu berechnet
  const f = frame(); if (mm || !last) last = { mm: mm || F.metrics(f, S.setup, S.body, S.hands), sw: F.sweep(f, S.setup, S.body, S.hands) };
  scene($('bike'), f, S.setup, S.body, ang, S.hands, ghost, last.mm, last.sw); const n = F.live(f, S.setup, S.body, ang, S.hands), w = last.sw; wave($('wave'), w, ang, n.knee, [25, 35]);
  $('wavet').innerHTML = `Knie jetzt <b>${r0(n.knee)}°</b>, über die Umdrehung <b>${r0(w.kMin)}° bis ${r0(w.kMax)}°</b>. Hüfte jetzt ${r0(n.hip)}°, insgesamt ${r0(w.hMin)}° bis ${r0(w.hMax)}°.`;
}
let ideal = null, marks = {};
function mark(k) { // Strich = optimal, Klammern und grünes Band = sinnvoller Bereich
  const { i, d, get } = slot[k], m = marks[k] || [], lo = +i.min, w = +i.max - lo, at = v => Math.min(1, Math.max(0, (v - lo) / w)), x = v => `calc(14px + (100% - 28px) * ${at(v).toFixed(4)})`, el = c => d.querySelector('em.' + c);
  const put = (e, v) => { e.hidden = v == null; if (v != null) e.style.left = x(v); }; put(el('op'), m[0]); put(el('lo'), m[1]); put(el('hi'), m[2]); put(el('ok'), m[1]);
  if (m[1] != null) el('ok').style.width = `calc((100% - 28px) * ${(at(m[2]) - at(m[1])).toFixed(4)})`;
  d.classList.toggle('best', m[0] != null && Math.abs(get() - m[0]) <= +i.step / 2);
}
function idealCard(f) { // Idealwerte für diesen Fahrer auf diesem Rad
  const i = ideal = F.autoFit(f, S.body, S.setup), sd = F.idealSaddle(f, S.body, S.setup), c = F.CATS[S.cat], t = F.target(S.body, S.cat), hint = { sh: `Ideal ${sd.sh} mm, sinnvoll ${sd.lo} bis ${sd.hi} mm`, off: `Ideal ${de(i.off)} mm`, stem: `Ideal ${i.stem} mm`, angle: `Ideal ${sg(i.angle)}°`, spacer: `Ideal ${i.spacer} mm`, rise: `Ideal ${i.rise} mm`, crank: `Faustregel 20 % der Schrittlänge: ${de(t.crank)} mm` };
  if (slot.sh) { slot.sh.i.min = Math.min(sd.lo - 40, S.setup.sh); slot.sh.i.max = Math.max(sd.hi + 40, S.setup.sh); } // Ausschnitt um den sinnvollen Bereich, damit er gut sichtbar ist
  marks = { sh: [sd.sh, sd.lo, sd.hi], off: [i.off], stem: [i.stem], angle: [i.angle], spacer: [i.spacer], rise: [i.rise], crank: [t.crank] };
  for (const k in slot) { const e = $('h-' + k); if (e) { e.hidden = !hint[k]; e.textContent = hint[k] || ''; } }
  $('ideal').innerHTML = [['Sattelhöhe', `${sd.sh} mm`, `${sd.lo} bis ${sd.hi} mm, Formel 0,883: ${sd.formula} mm`], ['Knie, Pedal unten', '30°', `25 bis 35°, im Video ${c.t.dyn[0]} bis ${c.t.dyn[1]}°`], ['Knie, Pedal oben', c.t.top[2] ? `${c.t.top[2]}°` : 'unter 115°', `${c.t.top[0]} bis ${c.t.top[1]}°`], ['Hüfte, Pedal oben', `${c.t.hip[2]}°`, `${c.t.hip[0]} bis ${c.t.hip[1]}°`], ['Oberkörper', `${r0(t.torsoAng)}°`, c.drop ? 'sportlich 30 bis 45°, Freizeit 45 bis 55°' : 'Mountainbike 50 bis 65°'], ['Ellbogen', c.drop ? '20 bis 30°' : 'locker gebeugt', c.drop ? 'Hände am Griff' : 'keine belegten Richtwerte'], ['Lenkerbreite', c.drop ? `${t.width} mm` : `${f.width || 740} mm`, c.drop ? 'entspricht deiner Schulterbreite' : 'Serienbreite dieser Größe']].map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd><small>${r[2]}</small></div>`).join('');
}
let sheet = [];
export function update(persist = true) {
  const f = frame(), s = S.setup, mm = F.metrics(f, s, S.body, S.hands), P = F.pose(f, s, S.body, 180, S.hands).m, g = ghost && Object.fromEntries(F.metrics(ghost.f, ghost.s, ghost.body, S.hands).map(m => [m.id, m.v]));
  paint(mm); idealCard(f);
  for (const k in slot) { const o = slot[k], v = o.get(); if (+o.i.value !== v) { if (v > +o.i.max) o.i.max = v; if (v < +o.i.min) o.i.min = v; o.i.value = v; } mark(k);
    const old = ghost && (ghost.s[k] ?? (k === 'elbow' || k === 'ang' ? null : ghost.f[k])); o.o.innerHTML = `${de(v)}${o.unit === '°' ? '°' : ' ' + o.unit}${old != null && Math.abs(old - v) > .04 ? `<i>${v > old ? '+' : '−'}${de(Math.abs(v - old))}</i>` : ''}`; }
  $('metrics').innerHTML = mm.map(m => metricRow(m, g?.[m.id])).join('');
  const bad = mm.filter(m => m.lv === 3), mid = mm.filter(m => m.lv === 2);
  $('verdict').textContent = bad.length ? `${bad[0].name}: ${bad[0].hint(bad[0].v)}` + (bad.length > 1 ? ` Dazu ${bad.length - 1} weitere ${bad.length === 2 ? 'Stelle' : 'Stellen'} unten.` : '') : mid.length ? `Fast passend. ${mid[0].name}: ${mid[0].hint(mid[0].v)}` : 'Alles im Zielbereich.';
  sheet = [['Sattelhöhe (Tretlagermitte bis Satteloberkante)', de(s.sh) + ' mm'], ['Sattelmitte zur Mitte der Sattelstütze', Math.abs(s.off) < 3 ? 'mittig' : Math.abs(s.off) + (s.off > 0 ? ' mm dahinter' : ' mm davor')],
    ['Überhöhung Sattel zu Griff', `${r0(P.drop).toString().replace('-', '−')} mm (${F.dropClass(P.drop)})`], ['Sattelmitte bis Lenkermitte, waagerecht', r0(P.saddleBar) + ' mm'], ['Vorbau', `${s.stem} mm / ${sg(s.angle)}°${f.integrated ? ' (integriertes Cockpit)' : ''}`], ['Spacer unter dem Vorbau', s.spacer + ' mm'],
    ...(F.CATS[S.cat].drop ? [['Lenkerbreite nach Schulterbreite', F.target(S.body, S.cat).width + ' mm']] : [['Lenker-Rise', s.rise + ' mm']]), ['Kurbellänge', de(s.crank) + ' mm'], ['Sattelstützen-Auszug, ungefähr', r0(P.post) + ' mm']];
  $('sheet').innerHTML = sheet.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const own = S.own.some(m => m.model === S.model);
  $('src').textContent = own ? 'Eigener Rahmen.' : f.q === 'r' ? 'Rahmenmaße: Richtwert aus deiner Excel-Liste. Vor einem Kauf beim Hersteller prüfen.' : `Rahmenmaße laut ${f.src || 'bikeinsights.com'}.` + (f.typ ? ' Vorbau und Lenker sind typische Werte für diese Größe.' : '');
  $('owndel').hidden = !own; $('geonote').textContent = Object.keys(S.geo).length ? 'Du hast den Rahmen verändert. „Serie“ stellt die Originalwerte wieder her.' : 'Probier aus, wie Stack, Reach und Winkel deine Haltung verändern, oder trag dein eigenes Rad ein.';
  opts($('fstyle'), F.STYLES.map((x, i) => [i, x]), S.body.style); const fix = S.body.dropMan != null ? 'Es gilt deine eigene Überhöhung aus „Körper“' : F.target(S.body, S.cat).ref ? 'Es gilt die Position von deinem jetzigen Rad aus „Körper“' : ''; $('fstyle').disabled = !!fix; $('fstylen').textContent = fix ? fix + '.' : `Ziel: Sattel ${F.target(S.body, S.cat).drop} mm über dem Griff`.replace(/Sattel -(\d+) mm über/, 'Sattel $1 mm unter').replace('Sattel 0 mm über dem', 'Sattel auf Höhe vom');
  $('hands').hidden = !F.CATS[S.cat].drop; $('hands').textContent = S.hands === 'drops' ? 'Zum Griff' : 'Unterlenker'; $('mark').setAttribute('aria-pressed', !!ghost); $('mark').textContent = ghost ? 'Vergleich aus' : 'Vorher merken';
  if (persist) save();
}
function selects() { opts($('cat'), Object.entries(F.CATS).map(([k, c]) => [k, c.name]), S.cat); groups($('model'), S.cat, model().model); const m = model(); opts($('size'), m.sizes.map(r => [r[0], r[0]]), base().size); }
function refresh() { selects(); buildSliders(); update(); }
const changed = () => { ghost = null; refresh(); };

$('cat').onchange = e => { push(); const c = e.target.value, l = S.last[c], m = (l && all().find(x => x.model === l[0])) || all().filter(x => x.cat === c).map(x => best(x)[0]).sort((a, b) => a.score - b.score).map(x => all().find(y => y.model === x.f.model))[0]; if (!F.CATS[c].drop) S.hands = 'grip'; choose(m, l && m.model === l[0] ? l[1] : best(m)[0].f.size); changed(); };
$('model').onchange = e => { push(); const m = model(e.target.value); choose(m, best(m)[0].f.size); refresh(); toast('Größe ' + S.size + ' passt dir am besten'); };
$('size').onchange = e => { push(); choose(model(), e.target.value, false); refresh(); };
$('auto').onclick = () => { push(); S.setup = F.autoFit(frame(), S.body, S.setup); update(); };
$('fstyle').onchange = e => { push(); S.body = { ...S.body, style: +e.target.value }; S.setup = F.autoFit(frame(), S.body, S.setup); update(); };
$('reset').onclick = () => { push(); S.geo = {}; S.setup = F.defaults(base(), S.body); update(); toast('Serienausstattung geladen'); };
$('undo').onclick = () => { const now = snap(); let o = undo.pop(); while (o === now) o = undo.pop(); /* Schritte ohne Änderung überspringen */ if (o) Object.assign(S, JSON.parse(o)); $('undo').disabled = !undo.length; refresh(); };
$('mark').onclick = () => { ghost = ghost ? null : structuredClone({ f: frame(), s: S.setup, body: S.body }); update(false); };
$('hands').onclick = () => { S.hands = S.hands === 'drops' ? 'grip' : 'drops'; update(); };
function stop() { cancelAnimationFrame(raf); raf = 0; $('play').textContent = 'Treten'; $('play').setAttribute('aria-pressed', false); }
$('play').onclick = () => { if (raf) { stop(); return update(false); } let l = performance.now(), mm = null; $('play').textContent = 'Anhalten'; $('play').setAttribute('aria-pressed', true);
  const step = n => { raf = requestAnimationFrame(step); if (n - l < 30) return; ang = (ang + Math.min(50, n - l) * .3) % 360; l = n; paint(); slot.ang.i.value = ang; slot.ang.o.textContent = r0(ang) + '°'; }; raf = requestAnimationFrame(step); };
$('copy').onclick = async () => { const t = `Bikefit: ${S.model}, Größe ${S.size}\n` + sheet.map(r => r.join(': ')).join('\n'); try { await navigator.clipboard.writeText(t); toast('Maße kopiert'); } catch { toast('Kopieren ist hier nicht erlaubt'); } };
$('ownsave').onclick = () => { const f = frame(), nm = $('ownname').value.trim(); if (!nm) { $('ownname').focus(); return toast('Gib deinem Rad einen Namen'); } if (MODELS.some(m => m.model === nm)) return toast('Dieser Name ist schon vergeben');
  S.own = S.own.filter(m => m.model !== nm); S.own.push({ cat: S.cat, brand: 'Eigene Räder', model: nm, sub: 'Eigener Rahmen', q: 'o', sizes: [[f.size, f.stack, f.reach, f.sta, f.hta, f.ht, f.ett, f.st, f.cs, f.wb, f.bbd, S.setup.stem, f.width, S.setup.crank, 0, S.setup.angle]] }); S.model = nm; S.size = f.size; S.geo = {}; S.last[S.cat] = [nm, f.size]; $('ownname').value = ''; refresh(); toast('Gespeichert'); };
$('owndel').onclick = () => { S.own = S.own.filter(m => m.model !== S.model); delete S.last[S.cat]; undo = []; $('undo').disabled = true; const m = MODELS.find(x => x.cat === S.cat); choose(m, best(m)[0].f.size); changed(); toast('Eigenes Rad gelöscht'); };

/* ---------- Rahmenfinder ---------- */
const LV = { 'Sehr gut': 1, Gut: 1, Grenzwertig: 2, 'Passt nicht': 3 };
const frow = (x, name) => `<button class="f" data-m="${esc(x.f.model)}" data-s="${esc(x.f.size)}"><b>${name}</b><span class="tag t${LV[x.rating]}">${x.rating}</span><span>${x.f.sub}${x.f.q === 'r' ? ' · Richtwert' : ''}, Vorbau ${r0(x.stem / 5) * 5} mm, ${x.spacer < -2 ? `Lenker ${r0(-x.spacer)} mm zu hoch` : `Spacer ${Math.max(0, r0(x.spacer / 5) * 5)} mm`}${F.CATS[x.f.cat].drop ? '' : `, Rise ${x.rise} mm`}</span><span>Score ${de(x.score)}</span></button>`;
let fc = null, fb = '';
function finder() {
  fc ??= S.cat; const t = F.target(S.body, fc), ms = all().filter(m => m.cat === fc), brands = [...new Set(ms.map(m => m.brand))]; if (!brands.includes(fb)) fb = '';
  opts($('fcat'), Object.entries(F.CATS).map(([k, c]) => [k, c.name]), fc); opts($('fbrand'), [['', 'Alle Marken'], ...brands.map(b => [b, b])], fb);
  $('findlead').textContent = `Für ${de(S.body.height / 10)} cm Körpergröße, Sitzposition „${F.STYLES[S.body.style]}“. Die besten stehen oben. Tippe auf einen Rahmen, um ihn im Fitting zu öffnen.`;
  $('flist').innerHTML = ms.filter(m => !fb || m.brand === fb).map(m => best(m)[0]).sort((a, b) => a.score - b.score).slice(0, 12).map(x => frow(x, `${esc(x.f.model)}, Größe ${esc(x.f.size)}`)).join('');
  const v = $('fmodel').value; groups($('fmodel'), fc, ms.some(m => m.model === v) ? v : ms.some(m => m.model === S.model) ? S.model : ms[0].model); sizes();
}
function sizes() { const b = best(model($('fmodel').value)); $('fsizes').innerHTML = model($('fmodel').value).sizes.map(r => b.find(x => x.f.size === r[0])).map(x => frow(x, `Größe ${esc(x.f.size)}, Stack ${de(x.f.stack)}, Reach ${de(x.f.reach)}`)).join(''); }
$('fcat').onchange = e => { fc = e.target.value; finder(); }; $('fbrand').onchange = e => { fb = e.target.value; finder(); }; $('fmodel').onchange = sizes;
for (const id of ['flist', 'fsizes']) $(id).onclick = e => { const b = e.target.closest('.f'); if (!b) return; push(); choose(model(b.dataset.m), b.dataset.s); if (!F.CATS[S.cat].drop) S.hands = 'grip'; changed(); show('fit'); };

/* ---------- Körpermaße ---------- */
const BF = [['height', 'Körpergröße', 'An der Wand messen.', 1300, 2200], ['inseam', 'Schrittlänge', 'Wasserwaage oder Buch fest in den Schritt ziehen, Oberkante bis Boden. Das wichtigste Maß.', 550, 1100], ['troch', 'Hüftgelenk bis Boden', 'Seitlicher Hüftknochen (Trochanter), der sich beim Beinschwingen bewegt.', 600, 1250], ['knee', 'Kniegelenkspalt bis Boden', 'Außen am Knie, in der Mitte des Gelenks.', 330, 750], ['torso', 'Hüftgelenk bis Schulterdach', 'Aufrecht stehend bis zum äußeren Knochenpunkt der Schulter.', 350, 800], ['arm', 'Schulterdach bis Faustmitte', 'Arm gestreckt, Stift in der Faust.', 450, 950], ['shoulder', 'Schulterbreite', 'Abstand der beiden Knochenpunkte oben auf der Schulter, nicht der Muskeln.', 280, 560], ['sternum', 'Brustbeinhöhe', 'Kuhle zwischen den Schlüsselbeinen bis Boden. Verfeinert die Rumpflänge.', 1000, 1850]];
const RF = [['sh', 'Sattelhöhe (Tretlagermitte bis Satteloberkante)'], ['nose', 'Mitte Sattelstütze hinter Tretlagermitte (optional)'], ['reach', 'Mitte Sattelstütze bis Lenkermitte, waagerecht'], ['drop', 'Sattelüberhöhung (Lenker höher = negativ)']];
const num = t => { const v = parseFloat(String(t).replace(',', '.').replace('−', '-')); return isFinite(v) ? v : null; };
const SRC = { video: 'aus Video', est: 'geschätzt' };
function applyBody(o, src) { S.prev = structuredClone(S.body); S.body = { ...S.body, ...o, src: { ...S.body.src, ...Object.fromEntries(Object.keys(o).filter(k => F.ANTHRO.m[k]).map(k => [k, src])) } }; bodyForm(); bodyChanged(); toast('Maße übernommen'); }
function bodyForm() {
  document.querySelectorAll('#sex button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === (S.body.sex || 'm'))); $('bundo').hidden = !S.prev; $('shMode').value = S.body.shMode || 'knee';
  $('b-height0').innerHTML = `<div class="field"><label for="b-height">Körpergröße</label><span class="unit"><input id="b-height" inputmode="decimal" autocomplete="off" value="${S.body.height}"><em>mm</em></span><small>Barfuß gemessen. Zentimeter gehen auch.</small></div>`;
  $('bform').innerHTML = BF.slice(1).map(([k, l, h], i) => `<div class="field"><label for="b-${k}">${i + 2}. ${l}${SRC[S.body.src?.[k]] ? ` <i class="src">${SRC[S.body.src[k]]}</i>` : ''}</label><span class="unit"><input id="b-${k}" inputmode="decimal" autocomplete="off" value="${S.body[k] ?? ''}"><em>mm</em></span><small id="c-${k}"></small><small>${h}</small></div>`).join('');
  $('rform').innerHTML = RF.map(([k, l]) => `<div class="field"><label for="x-${k}">${l}</label><span class="unit"><input id="x-${k}" inputmode="${k === 'drop' ? 'text' : 'decimal'}" value="${S.body.ref[k] ?? ''}"><em>mm</em></span><small>${k === 'drop' ? 'Bitte in Millimetern, zum Beispiel 60 für 6 cm.' : 'Zentimeter gehen auch.'}</small></div>`).join('');
  opts($('style'), F.STYLES.map((s, i) => [i, s]), S.body.style); $('dropMan').value = S.body.dropMan ?? ''; $('refon').checked = !!S.body.ref.on;
  BF.forEach(([k, l, h, lo, hi]) => { $('b-' + k).onchange = e => { let v = num(e.target.value); if (v && v < lo / 5) v *= 10; if (v == null || v < lo || v > hi) { e.target.value = S.body[k]; return toast(`${l}: bitte ${lo} bis ${hi} mm`); } e.target.value = S.body[k] = v; if (k === 'height') follow(); else { S.body.src = { ...S.body.src, [k]: 'hand' }; e.target.closest('.field').querySelector('.src')?.remove(); } bodyChanged(); }; });
  RF.forEach(([k]) => { $('x-' + k).onchange = e => { const v = fitIn(num(e.target.value), LIM[k]); if (v === undefined) { e.target.value = S.body.ref[k] ?? ''; return toast(`Bitte ${LIM[k].join(' bis ').replace('-', '−')} mm eingeben`); } e.target.value = v ?? ''; S.body.ref = { ...S.body.ref, [k]: v }; bodyChanged(); }; }); check();
}
function check() {
  const c = F.checks(S.body); for (const k in c) { const e = $('c-' + k); e.className = c[k].ok ? '' : 'bad'; e.textContent = c[k].ok ? `Plausibel, üblich bei deiner Größe: ${c[k].ref} mm` : `Bitte nachmessen: ${c[k].msg || `üblich wären etwa ${c[k].ref} mm`}`; }
  const bad = Object.values(c).filter(x => !x.ok).length; $('masss').className = bad ? 'bad' : 'okay'; $('masss').textContent = bad ? `${bad} prüfen` : 'plausibel';
  const d = F.CATS[S.cat].drops[S.body.style]; $('stylenote').textContent = `Überhöhung für ${F.CATS[S.cat].name}: ${d} mm. Rennrad ${F.CATS.road.drops[S.body.style]} mm, Gravel ${F.CATS.gravel.drops[S.body.style]} mm, XC ${F.CATS.xc.drops[S.body.style]} mm, Trail ${F.CATS.trail.drops[S.body.style]} mm.`.replace(/-/g, '−'); figure();
}
function follow() { // geschätzte Maße folgen Körpergröße und Geschlecht, gemessene bleiben
  const e = F.estimate(S.body.height, S.body.sex || 'm'); for (const k in e) if (S.body.src?.[k] === 'est') { S.body[k] = e[k]; const i = $('b-' + k); if (i) i.value = e[k]; }
}
function bodyChanged() { S.setup = F.autoFit(frame(), S.body, S.setup); undo = []; $('undo').disabled = true; ghost = null; check(); update(); }
$('sex').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.body = { ...S.body, sex: b.dataset.s }; follow(); bodyForm(); bodyChanged(); };
$('est').onclick = () => applyBody(F.estimate(S.body.height, S.body.sex || 'm'), 'est');
$('bundo').onclick = () => { if (S.prev) { S.body = S.prev; S.prev = null; bodyForm(); bodyChanged(); toast('Vorherige Maße sind zurück'); } };
$('shMode').onchange = e => { S.body.shMode = e.target.value; bodyChanged(); };
$('style').onchange = e => { S.body.style = +e.target.value; bodyChanged(); }; $('dropMan').onchange = e => { const v = fitIn(num(e.target.value), LIM.drop); if (v === undefined) { e.target.value = S.body.dropMan ?? ''; return toast(`Überhöhung: bitte ${LIM.drop.join(' bis ').replace('-', '−')} mm`); } S.body.dropMan = v; bodyChanged(); };
$('refon').onchange = e => { S.body.ref = { ...S.body.ref, on: e.target.checked }; bodyChanged(); if (e.target.checked && !F.target(S.body, S.cat).ref) toast('Bitte Sattelhöhe, Lenkerabstand und Überhöhung ausfüllen'); };
$('bdefault').onclick = () => { S.prev = structuredClone(S.body); S.body = structuredClone(F.BODY0); bodyForm(); bodyChanged(); toast('Startwerte geladen'); };
function figure() {
  for (const i of ['figure', 'figure2']) { $(i).innerHTML = figureArt(S.body, F.torsoLen(S.body), i); $(i).setAttribute('aria-label', `Messpunkte am Körper, ${S.body.sex === 'w' ? 'Frau' : 'Mann'}`); }
}
document.querySelectorAll('#sex button').forEach(b => { const x = { ...F.BODY0, ...F.estimate(1750, b.dataset.s), height: 1750, sex: b.dataset.s }; b.insertAdjacentHTML('afterbegin', `<svg viewBox="50 36 280 580" aria-hidden="true">${figureArt(x, F.torsoLen(x), 'sx' + b.dataset.s, true)}</svg>`); });
$('cherry').innerHTML = cherry(12, 12, 24);

/* ---------- Navigation ---------- */
const VS = ['body', 'find', 'fit', 'video', 'help'];
function show(v) { if (!VS.includes(v)) v = 'body'; stop(); S.view = v; try { sessionStorage.setItem('bikefit-view', v); } catch { } VS.forEach(k => $('v-' + k).hidden = k !== v); document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); scrollTo(0, 0); if (v === 'fit') update(false); if (v === 'find') { fc = S.cat; finder(); } if (v === 'body') bodyForm(); if (v === 'help') status(); if (v !== 'video') video.pause(); save(); }
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); };
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => show(b.dataset.go); });
const video = initVideo({ get S() { return S; }, F, frame, save, toast, metricRow, applySaddle: d => { push(); S.setup.sh = Math.round(S.setup.sh + d); show('fit'); update(); toast('Sattelhöhe übernommen'); } });
initScan({ get S() { return S; }, F, apply: applyBody });
$('moves').innerHTML = [['front', 'Gerade stehen, Arme locker'], ['tee', 'Arme waagerecht zur Seite'], ['side', 'Zur Seite drehen'], ['bend', 'Mit geraden Beinen vorbeugen']].map(([k, t]) => `<li data-k="${k}">${moveArt(k)}<span>${t}</span></li>`).join('');
function boot() { if (!S.setup) choose(model(), S.size); if (!all().some(m => m.model === S.model)) { const m = MODELS.find(x => x.cat === S.cat); choose(m, best(m)[0].f.size); } if (refit) { refit = false; S.setup = F.autoFit(frame(), S.body, F.defaults(frame(), S.body)); } selects(); buildSliders(); video.history(); const at = S.at; let v = 'body'; try { v = sessionStorage.getItem('bikefit-view') || v; } catch { } show(v); // Start immer bei Körper, nach einem Neuladen am selben Ort
  S.at = at; }
setupArt($('setupart')); boot();
let free; const opened = new Promise(r => { free = r; }); initLock(() => { show(S.view); free(); });
const ro = new ResizeObserver(() => S.view === 'fit' && !raf && paint()); ro.observe($('bike'));
window.bikefitOk = true; $('oldios').hidden = true;

/* ---------- Offline und Updates ---------- */
let loading = false;
async function status() {
  const v = await O.version(), ok = await O.ready();
  if (!loading) { $('offl').textContent = v && ok ? 'Alles geladen. Die App läuft komplett ohne Internet.' : v ? 'Die App läuft ohne Internet, nur die Videoauswertung ist noch nicht geladen (19 MB).' : 'Noch nicht für offline gespeichert. Öffne die App einmal mit Internet.'; $('offbtn').hidden = !v || ok; }
  const ios = /OS (\d+)_(\d+)/.exec(navigator.userAgent); $('appinfo').textContent = `Version ${v || 'unbekannt'}${ios ? `, iOS ${ios[1]}.${ios[2]}` : ''}, Videoauswertung ${O.simd ? 'schnell' : 'langsam (ältere iOS-Version)'}`;
}
async function offline() {
  if (loading || await O.ready()) return status(); loading = true; $('offbtn').hidden = true;
  try { await O.ensure(mb => { $('offl').textContent = `Videoauswertung wird geladen, ${Math.round(mb)} von 19 MB`; }); } catch { } loading = false; status();
}
$('offbtn').onclick = offline;
if (document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let used = false; addEventListener('pointerdown', () => { used = true; }, { once: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; if (used) $('fresh').hidden = false; else location.reload(); }); // unbenutzt: gleich neue Version zeigen
  $('freshb').onclick = () => location.reload();
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { navigator.storage?.persist?.().catch(() => { }); opened.then(() => setTimeout(offline, 1500)); }).catch(() => { });
}
