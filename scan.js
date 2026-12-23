// Körpermaße aus Körpergröße und Video. Die Kamera liefert Gelenkhöhen, die Statistik (ANSUR II) das Erwartbare;
// beides wird nach Messgenauigkeit gemischt.
import { expected, ANTHRO } from './fit.js';
import { loadModel, seekTo, openVideo } from './video.js';
const $ = i => document.getElementById(i), med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; }, wait = ms => new Promise(r => setTimeout(r, ms));
// Mittlere Lage der erkannten Punkte als Anteil der Körpergröße (kalibriert an stehenden Personen) und Gewicht der Kamera
const CAL = { shoulder: [.7866, .6], hip: [.4884, .5], knee: [.2756, .25], arm: [.2952, .4], width: [.199, .3] };

export function frameInfo(lm, W, H) { // Kennwerte eines Bildes; Maße als Anteil der Körpergröße
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * H }), d = (a, b) => Math.hypot(P(a).x - P(b).x, P(a).y - P(b).y), m = (a, b) => ({ x: (P(a).x + P(b).x) / 2, y: (P(a).y + P(b).y) / 2 });
  const S = m(11, 12), K = m(23, 24), N = m(25, 26), A = m(27, 28), eye = m(2, 5), ft = (m(29, 30).y + m(31, 32).y) / 2, vis = Math.min(...[11, 12, 23, 24].map(i => lm[i].visibility ?? 0)), legs = Math.max(Math.min(lm[25].visibility, lm[27].visibility), Math.min(lm[26].visibility, lm[28].visibility));
  const lean = Math.atan2(Math.abs(S.x - K.x), K.y - S.y) * 180 / Math.PI, leg = Math.hypot(K.x - A.x, K.y - A.y), h = (ft - eye.y) / .886, fl = ft + .044 * h, inside = Math.max(lm[29].y, lm[30].y, lm[31].y, lm[32].y) < .995 && Math.min(lm[2].y, lm[5].y) > .02;
  const o = { lean, vis, legs, inside, h, leg, handY: Math.max(P(19).y, P(20).y), floor: ft + .012 * leg / .4, type: null };
  const straight = leg > 0 && (d(23, 25) + d(25, 27)) / Math.max(1, d(23, 27)) < 1.06;
  if (vis < .6 || legs < .6 || !inside) return o;
  if (lean > 45) { if (straight) o.type = 'bend'; return o; }
  if (lean > 12 || !straight || S.y > K.y || N.y < K.y) return o;
  o.sw = d(11, 12) / h; o.shoulder = (fl - S.y) / h; o.hip = (fl - K.y) / h; o.knee = (fl - N.y) / h; o.arm = (d(11, 13) + d(13, 15) + d(12, 14) + d(14, 16)) / 2 / h;
  const wr = Math.abs(m(15, 16).y - S.y) / h, span = d(15, 16) / h;
  if (o.sw > .15) o.type = wr < .1 && span > .6 ? 'tee' : 'front'; else if (o.sw < .11) o.type = 'side'; return o;
}
export function combine(infos, height, sex) {
  const g = t => infos.filter(i => i.type === t), f = [...g('front'), ...g('tee')], st = [...f, ...g('side')], b = {}, seen = { front: g('front').length, tee: g('tee').length, side: g('side').length, bend: g('bend').length };
  if (f.length < 3) return { error: 'front', seen };
  const dev = (k, v) => v == null ? 0 : Math.max(-.045, Math.min(.045, v - CAL[k][0])) * CAL[k][1] * height, E = k => expected(k, height, sex), lim = (k, v) => { const s = ANTHRO[sex][k][2] * 2.2, e = E(k); return Math.round(Math.max(e - s, Math.min(e + s, v))); };
  const dh = dev('hip', med(st.map(i => i.hip))), ds = dev('shoulder', med(st.map(i => i.shoulder))), dk = dev('knee', med(st.map(i => i.knee)));
  const tee = g('tee'), da = dev('arm', med((tee.length > 2 ? tee : f).map(i => i.arm))), dw = dev('width', med(f.map(i => i.sw)));
  b.troch = lim('troch', E('troch') + dh); b.inseam = lim('inseam', E('inseam') + dh * (sex === 'w' ? .78 : .65)); b.knee = lim('knee', E('knee') + dk); b.sternum = lim('sternum', E('sternum') + ds * .39);
  b.torso = lim('torso', E('torso') + ds - dh); b.arm = lim('arm', E('arm') + da); b.shoulder = lim('shoulder', E('shoulder') + dw);
  let flex = null; const be = g('bend'), hh = med(st.map(i => i.h)); if (be.length > 1 && hh) { const low = be.map(i => (i.floor - i.handY) / hh * height / 10).sort((x, y) => x - y); flex = Math.round(Math.max(-15, Math.min(60, low[Math.floor(low.length * .15)]))); }
  return { b, seen, flex };
}
export const styleFor = cm => cm == null ? null : cm <= 3 ? 1 : cm <= 12 ? 2 : cm <= 22 ? 3 : 4;

export function initScan(X) {
  let busy = false, stop = false, res = null; const v = $('svid'), prog = (t, p) => { $('sprog').hidden = t == null; if (t != null) { $('sprogt').textContent = t; $('sprogb').style.width = Math.round(p * 100) + '%'; } };
  const NAMES = { inseam: 'Schrittlänge', troch: 'Hüftgelenk bis Boden', knee: 'Kniegelenkspalt bis Boden', torso: 'Hüftgelenk bis Schulterdach', arm: 'Schulterdach bis Faustmitte', shoulder: 'Schulterbreite', sternum: 'Brustbeinhöhe' };
  async function run(file) {
    if (!file || busy) return; busy = true; stop = false; res = null; $('sres').hidden = true; $('scanbox').hidden = false; prog('Video wird geöffnet', 0); const url = URL.createObjectURL(file);
    try {
      await openVideo(v, url); const m = await loadModel(mb => prog(`Erkennung wird geladen, ${mb.toFixed(0)} von 19 MB`, mb / 18.8)), dur = isFinite(v.duration) ? v.duration : 15, end = Math.min(45, dur), N = Math.min(140, Math.max(1, Math.floor(end * 4))), info = [], cv = $('scv'), k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k); const g = cv.getContext('2d');
      for (let i = 0; i < N && !stop; i++) {
        await seekTo(v, Math.min(dur - .02, (i + .5) * end / N)); g.drawImage(v, 0, 0, cv.width, cv.height); const lm = m.detect(cv).landmarks?.[0];
        if (lm) { const f = frameInfo(lm, cv.width, cv.height); info.push(f); mark(g, lm, cv.width, cv.height); } const c = t => info.filter(x => x.type === t).length;
        prog(`Bild ${i + 1} von ${N}`, (i + 1) / N); steps({ front: c('front'), tee: c('tee'), side: c('side'), bend: c('bend') }); await wait(0);
      }
      if (stop) { $('scanbox').hidden = true; return; } const h = X.S.body.height, r = combine(info, h, X.S.body.sex || 'm');
      if (r.error) { $('sres').hidden = false; $('sres').innerHTML = '<p class="bad">Ich habe dich nicht lange genug aufrecht und ganz im Bild gesehen. Kopf und Füße müssen sichtbar sein, das Handy steht senkrecht auf Hüfthöhe.</p>'; return; }
      res = r; show();
    } catch (e) { console.error(e); $('sres').hidden = false; $('sres').innerHTML = '<p class="bad">Das Video konnte nicht ausgewertet werden. Nutze „Nur aus Körpergröße schätzen“ oder trag die Maße selbst ein.</p>'; }
    finally { busy = false; prog(null); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  const mark = (g, lm, W, H) => { g.strokeStyle = '#ff4a3d'; g.lineWidth = Math.max(2, H / 180); g.beginPath(); for (const [a, b] of [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]]) { g.moveTo(lm[a].x * W, lm[a].y * H); g.lineTo(lm[b].x * W, lm[b].y * H); } g.stroke(); };
  const steps = s => { for (const k in s) { const e = document.querySelector(`#moves [data-k=${k}]`); e.classList.toggle('done', s[k] >= (k === 'bend' ? 2 : 3)); } };
  function show() {
    const b = X.S.body, f = res.flex, st = styleFor(f), miss = Object.entries({ tee: 'Arme zur Seite', side: 'Seitenansicht', bend: 'Vorbeugen' }).filter(([k]) => res.seen[k] < (k === 'bend' ? 2 : 3)).map(x => x[1]);
    $('sres').hidden = false; $('sres').innerHTML = `<h3>Vorschlag aus deinem Video</h3>${miss.length ? `<p class="note">Nicht erkannt: ${miss.join(', ')}. Das Ergebnis stützt sich dort stärker auf die Statistik.</p>` : ''}<dl class="cmp">${Object.keys(NAMES).map(k => { const d = res.b[k] - b[k]; return `<div><dt>${NAMES[k]}</dt><dd>${res.b[k]} mm<i>${d ? (d > 0 ? '+' : '−') + Math.abs(d) + ' zu bisher' : 'wie bisher'}</i></dd></div>`; }).join('')}</dl>
    ${f == null ? '' : `<p>Beim Vorbeugen ${f <= 1 ? 'erreichst du den Boden' : `fehlen dir etwa ${f} cm bis zum Boden`}. Dazu passt als Startpunkt die Sitzposition „${X.F.STYLES[st]}“.</p>`}<p class="note">Die Werte sind Schätzungen, meist auf 2 bis 3 cm genau. Miss die Schrittlänge möglichst von Hand nach, sie zählt am meisten.</p>
    <div class="row"><button id="stake" class="main">Maße übernehmen</button>${f == null ? '' : '<button id="stakes">Maße und Sitzposition übernehmen</button>'}<button id="sdrop">Verwerfen</button></div>`;
    const take = p => { X.apply({ ...res.b, ...(p ? { style: st, dropMan: null } : {}) }, 'video'); $('scanbox').hidden = true; }; $('stake').onclick = () => take(false); if (f != null) $('stakes').onclick = () => take(true); $('sdrop').onclick = () => { $('scanbox').hidden = true; };
  }
  for (const id of ['scam', 'spick']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; run(f); }; $('scancel').onclick = () => { stop = true; };
}
