// Video laden, Gelenkpunkte erkennen, Schlüsselbilder zeigen und korrigieren
import * as A from './pose.js';
const $ = i => document.getElementById(i), U = f => new URL('./' + f, import.meta.url).href, wait = ms => new Promise(r => setTimeout(r, ms));
let lmk = null;
async function fetchBar(u, say) { // zeigt echten Ladefortschritt
  const r = await fetch(u); if (!r.ok) throw new Error('laden ' + r.status); const rd = r.body.getReader(), c = []; let n = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; c.push(value); n += value.length; say(n); } const o = new Uint8Array(n); let p = 0; for (const x of c) { o.set(x, p); p += x.length; } return o;
}
export async function loadModel(say) {
  if (lmk) return lmk; const lib = await import(U('vision_bundle.js')); let a = 0, b = 0; const s = () => say((a + b) / 1e6);
  const [m, w] = await Promise.all([fetchBar(U(FILES.task), n => { a = n; s(); }), fetchBar(U(FILES.wasm), n => { b = n; s(); })]);
  const url = URL.createObjectURL(new Blob([w], { type: 'application/wasm' }));
  lmk = await lib.PoseLandmarker.createFromOptions({ wasmLoaderPath: U('vision_wasm_internal.js'), wasmBinaryPath: url }, { baseOptions: { modelAssetBuffer: m, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: .5 });
  return lmk;
}
const FILES = { task: 'pose_full.task', wasm: 'vision_wasm_internal.wasm' };
const KEYS = [['low', 'Pedal unten'], ['top', 'Pedal oben'], ['fwd', 'Pedal vorn']];

export const seekTo = (v, t) => new Promise(res => { let d = 0; const ok = () => { if (!d) { d = 1; clearTimeout(z); v.removeEventListener('seeked', on); res(); } }, on = () => { v.requestVideoFrameCallback ? Promise.race([new Promise(r => v.requestVideoFrameCallback(r)), wait(70)]).then(ok) : wait(30).then(ok); }, z = setTimeout(ok, 1500); if (Math.abs(v.currentTime - t) < .001) return ok(); v.addEventListener('seeked', on); v.currentTime = t; });
export const openVideo = (v, url) => new Promise((ok, no) => { const z = setTimeout(() => no(new Error('zeit')), 20000); v.onloadeddata = () => { clearTimeout(z); ok(); }; v.onerror = () => { clearTimeout(z); no(new Error('format')); }; v.src = url; v.load(); });
export function initVideo(X) {
  const v = $('vid'), still = $('still'), over = $('over'); let R = null, url = null, busy = false, stopIt = false, sel = 'play', edit = {}, orig = {}, img = {}, ax = null, axOn = false, loop = 0, cur = null;
  const seek = t => seekTo(v, t);
  const grab = max => { const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; };
  const prog = (t, p) => { $('prog').hidden = t == null; if (t != null) { $('progt').textContent = t; $('progb').style.width = Math.round(p * 100) + '%'; } };

  async function open(file) {
    if (!file) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(file); R = null; edit = {}; orig = {}; img = {}; ax = null; axOn = false; $('axles').checked = false; sel = 'play';
    $('vstart').hidden = true; $('vwork').hidden = false; scrollTo(0, 0); draw(); prog('Video wird geöffnet', 0);
    try { await openVideo(v, url); }
    catch { prog(null); X.toast('Dieses Video lässt sich hier nicht öffnen'); return home(); }
    over.setAttribute('viewBox', `0 0 ${v.videoWidth} ${v.videoHeight}`); run();
  }
  async function run() {
    if (busy) return; busy = true; stopIt = false; v.pause(); select('play'); R = null; draw(); let m;
    try { m = await loadModel(mb => prog(`Erkennung wird geladen, ${mb.toFixed(0)} von 19 MB`, mb / 18.8)); } catch (e) { console.error(e); busy = false; prog(null); return manual('Die automatische Erkennung konnte nicht geladen werden. Du kannst die Punkte trotzdem selbst setzen.'); }
    const dur = isFinite(v.duration) ? v.duration : 10, len = Math.min(8, dur), a = Math.max(0, (dur - len) / 2), step = 1 / 20, N = Math.max(1, Math.floor(len / step)), raw = [];
    const t0 = performance.now(); // Einzelbilder statt Videomodus: dessen Glättung verfälscht schnelle Tretbewegungen
    for (let i = 0; i < N && !stopIt; i++) {
      await seek(Math.min(dur - .02, a + i * step));
      try { const o = m.detect(grab(720)); raw.push({ t: a + i * step, lm: o.landmarks?.[0] || null }); } catch (e) { console.error(e); raw.push({ t: a + i * step, lm: null }); }
      const left = (performance.now() - t0) / (i + 1) * (N - i - 1) / 1000; prog(`Bild ${i + 1} von ${N}` + (i > 8 ? `, noch etwa ${Math.max(1, Math.round(left))} s` : ''), (i + 1) / N);
      if (raw.at(-1).lm) { cur = A.toPts(raw.at(-1).lm, A.pickSide([raw.at(-1)]), v.videoWidth, v.videoHeight); skel(cur); } await wait(0);
    }
    busy = false; prog(null); if (stopIt) return manual('Auswertung abgebrochen. Du kannst neu starten oder die Punkte selbst setzen.');
    const r = A.analyse(raw, v.videoWidth, v.videoHeight); if (r.error) return manual('In diesem Video wurde kein Fahrer erkannt. Prüfe Licht und Bildausschnitt, oder setz die Punkte selbst.');
    R = r; for (const [k] of KEYS) { edit[k] = structuredClone(r.frames[r.key[k]].p); orig[k] = structuredClone(edit[k]); await seek(r.frames[r.key[k]].t); img[k] = grab(1280); }
    select('low');
  }
  function manual(msg) { R = R || { manual: true, frames: [], w: v.videoWidth, h: v.videoHeight, base: {}, warn: [], cycles: 0 }; R.warn = [msg]; select('play'); }
  function dummy() { const w = v.videoWidth, h = v.videoHeight, q = (x, y) => ({ x: x * w, y: y * h }); return { shoulder: q(.6, .3), elbow: q(.68, .42), wrist: q(.74, .5), hip: q(.42, .45), knee: q(.56, .6), ankle: q(.49, .8), toe: q(.55, .84) }; }

  const tilt = () => axOn && ax ? (([l, r]) => Math.atan2(r.y - l.y, r.x - l.x) * 180 / Math.PI)([ax.rear, ax.front].sort((a, b) => a.x - b.x)) : 0;
  function values() {
    if (!R) return null; const t = tilt(), o = {}, map = { knee: 'low', hipc: 'top', kopsPx: 'fwd', torso: 'low', elbow: 'low', shoulder: 'low' };
    for (const m in map) { const k = map[m]; if (!edit[k]) continue; const now = A.measure(edit[k], t)[m]; if (R.base[m] == null || !orig[k]) { o[m] = now; continue; } const d = now - A.measure(orig[k], 0)[m]; o[m] = R.base[m] + d; }
    const tg = X.F.target(X.S.body, X.S.cat), th = edit.fwd && A.measure(edit.fwd).thigh;
    const mm = axOn && ax ? X.frame().wb / Math.hypot(ax.rear.x - ax.front.x, ax.rear.y - ax.front.y) : th ? tg.T / th : null; o.kops = mm && o.kopsPx != null ? o.kopsPx * mm : null; return o;
  }
  function rows(o) {
    const c = X.S.cat, C = X.F.CATS[c], z = X.F.target(X.S.body, c).torsoAng, r = [], add = (id, name, val, unit, rg, tol, hint) => val != null && isFinite(val) && r.push({ id, name, v: val, unit, rg: rg.slice(0, 2), ideal: rg[2], tol, hint, lv: X.F.level(val, rg, tol) });
    add('knee', 'Kniebeugung unten', o.knee, '°', C.t.dyn, 4, x => x < C.t.dyn[0] ? 'Sattel zu hoch.' : 'Sattel zu tief.');
    if (R.base.kneeTop) add('kneeTop', 'Kniebeugung oben', R.base.kneeTop, '°', C.t.top, 6, x => x > C.t.top[1] ? 'Knie stark gebeugt: kürzere Kurbel oder Sattel höher.' : 'Knie wenig gebeugt, meist unkritisch.');
    add('hipc', 'Hüftwinkel oben', o.hipc, '°', C.t.hip, 5, x => x < C.t.hip[0] ? 'Hüfte ist eng.' : 'Hüfte ist weit offen.');
    add('torso', 'Oberkörper', o.torso, '°', [z - 6, z + 6, z], 5, x => x < z ? 'Flacher als dein Ziel.' : 'Aufrechter als dein Ziel.');
    add('shoulder', 'Schulterwinkel', o.shoulder, '°', C.t.shoulder, 6, x => x > C.t.shoulder[1] ? 'Zu gestreckt.' : 'Eher gestaucht.');
    add('elbow', 'Ellbogenbeugung', o.elbow, '°', C.t.elbow, 6, x => x < C.t.elbow[0] ? 'Arme fast durchgestreckt.' : 'Arme stark gebeugt.');
    add('kops', axOn ? 'Knie vor Fußballen' : 'Knie vor Fußballen, ungefähr', o.kops, 'mm', C.t.kops, 20, x => x > C.t.kops[1] ? 'Sattel etwas nach hinten.' : 'Sattel etwas nach vorn.'); return r;
  }
  let delta = 0;
  function tips(m) {
    const g = id => m.find(x => x.id === id), k = g('knee'), out = [], b = X.S.body; delta = 0;
    if (k && k.lv > 1) { delta = Math.round(A.saddleDelta(k.v, k.ideal, b.troch - b.knee, b.knee - 75)); if (k.v > k.ideal !== delta > 0) delta = 0; const d = Math.abs(delta); if (d > 40) { delta = 0; out.push('<b>Das Knie liegt weit außerhalb.</b> Prüf zuerst im Bild „Pedal unten“, ob Hüfte, Knie und Knöchel richtig markiert sind.'); } else if (d) out.push(`<b>Sattel ${delta > 0 ? 'höher' : 'tiefer'}, rechnerisch etwa ${d} mm.</b> Verstell ihn in Schritten von höchstens 5 mm und fahr jeweils ein paar Mal, bevor du weitermachst.`); }
    const h = g('hipc'), t = g('torso'), s = g('shoulder'), e = g('elbow'), kp = g('kops');
    if (h && h.lv > 1 && h.v < h.rg[0]) out.push('<b>Hüfte öffnen:</b> Lenker etwas höher oder eine kürzere Kurbel probieren.');
    if (t && t.lv > 1) out.push(t.v > t.rg[1] ? '<b>Du sitzt aufrechter als geplant.</b> Wenn es bequem ist, passt das. Sonst Spacer nach oben umlegen.' : '<b>Du sitzt flacher als geplant.</b> Mehr Spacer oder ein kürzerer Vorbau entlasten Nacken und Hände.');
    if (s && s.lv > 1) out.push(s.v > s.rg[1] ? '<b>Zu gestreckt:</b> Vorbau etwa 10 mm kürzer testen.' : '<b>Zu gestaucht:</b> Vorbau etwa 10 mm länger testen.');
    if (e && e.lv > 1 && e.v < e.rg[0]) out.push('<b>Ellbogen locker lassen.</b> Bleiben die Arme gestreckt, ist der Lenker vermutlich zu weit weg.');
    if (kp && kp.lv > 1) out.push(`<b>Sattel ${kp.v > kp.rg[1] ? 'etwas nach hinten' : 'etwas nach vorn'} schieben,</b> aber erst, wenn die Höhe stimmt.`);
    return out.length ? out : ['Alle gemessenen Winkel liegen im üblichen Bereich. Ändere nur etwas, wenn dich etwas stört.'];
  }
  function draw() {
    const has = R && Object.keys(edit).length; $('keys').innerHTML = R ? [['play', 'Video'], ...KEYS.filter(([k]) => edit[k])].map(([k, n]) => `<button data-k="${k}" aria-pressed="${sel === k}">${n}</button>`).join('') : '';
    $('scrubrow').hidden = !R || sel !== 'play'; $('vtitle').textContent = busy || !R ? 'Auswertung läuft' : has ? 'Deine Winkel' : 'Punkte selbst setzen';
    $('vsub').textContent = !R ? 'Lass die App geöffnet, bis die Auswertung fertig ist.' : R.manual ? '' : `${R.side === 'L' ? 'Linke' : 'Rechte'} Seite, ${R.cycles} Umdrehungen${R.cadence ? `, Trittfrequenz etwa ${Math.round(R.cadence)}` : ''}.${R.base.kneeTop ? ` Dein Knie bewegt sich zwischen ${Math.round(R.base.knee ?? 0)}° und ${Math.round(R.base.kneeTop)}°.` : ''} Zielwerte für ${X.F.CATS[X.S.cat].name}.`;
    $('vwarn').innerHTML = (R?.warn || []).map(w => `<p>${w}</p>`).join(''); const m = has ? rows(values()) : [];
    $('vres').innerHTML = m.map(x => X.metricRow(x)).join(''); $('vtips').innerHTML = has ? tips(m).map(t => `<li>${t}</li>`).join('') : ''; $('vtiph').hidden = !has; $('vsave').hidden = !has; const a = $('vapply'); a.hidden = !has || Math.abs(delta) < 3; a.textContent = `${delta > 0 ? '+' : '−'}${Math.abs(delta)} mm Sattelhöhe im Fitting ansehen`;
    $('manual').innerHTML = R && sel === 'play' ? KEYS.map(([k, n]) => `<button data-k="${k}">Dieses Bild als „${n}“</button>`).join('') : ''; $('vagain').disabled = busy;
  }
  function select(k) {
    sel = k; v.pause(); const on = k !== 'play' && img[k]; still.hidden = !on; v.style.visibility = on ? 'hidden' : '';
    if (on) { still.width = img[k].width; still.height = img[k].height; still.getContext('2d').drawImage(img[k], 0, 0); cur = edit[k]; skel(cur, true); } else { cur = null; skel(near(v.currentTime)); } draw();
  }
  const near = t => { if (!R?.frames?.length) return null; let b = R.frames[0]; for (const f of R.frames) if (Math.abs(f.t - t) < Math.abs(b.t - t)) b = f; return Math.abs(b.t - t) < .12 ? b.p : null; };
  function skel(p, ed) {
    if (!p) { over.innerHTML = ''; return; } const W = v.videoWidth, u = W / (over.clientWidth || 360), n = x => x.toFixed(1), chain = ['toe', 'ankle', 'knee', 'hip', 'shoulder', 'elbow', 'wrist'].map(j => p[j]); let h = `<polyline points="${chain.map(q => n(q.x) + ',' + n(q.y)).join(' ')}" fill="none" stroke="#fff" stroke-width="${5 * u}" stroke-linejoin="round" opacity=".55"/><polyline points="${chain.map(q => n(q.x) + ',' + n(q.y)).join(' ')}" fill="none" stroke="#ff4a3d" stroke-width="${2.5 * u}" stroke-linejoin="round"/>`;
    if (ed && axOn && ax) h += `<path d="M${n(ax.rear.x)} ${n(ax.rear.y)}L${n(ax.front.x)} ${n(ax.front.y)}" stroke="#7fd3c4" stroke-width="${2.5 * u}"/>` + ['rear', 'front'].map(k => `<circle cx="${n(ax[k].x)}" cy="${n(ax[k].y)}" r="${11 * u}" fill="#7fd3c444" stroke="#7fd3c4" stroke-width="${3 * u}"/>`).join('');
    h += chain.map(q => `<circle cx="${n(q.x)}" cy="${n(q.y)}" r="${(ed ? 9 : 4.5) * u}" fill="${ed ? '#ff4a3d55' : '#ff4a3d'}" stroke="#fff" stroke-width="${2 * u}"/>`).join('');
    const m = A.measure(p, tilt()), lab = (q, t, dx, dy) => { const w = (t.length * 7.4 + 12) * u, x = Math.min(W - w, Math.max(0, q.x + dx * u - w / 2)), y = Math.min(v.videoHeight - 8 * u, Math.max(19 * u, q.y + dy * u)); return `<rect x="${n(x)}" y="${n(y - 17 * u)}" width="${n(w)}" height="${24 * u}" rx="${6 * u}" fill="#fff"/><text x="${n(x + w / 2)}" y="${n(y)}" font-size="${15 * u}" text-anchor="middle" fill="#0f2f2d">${t}</text>`; }, d = p.wrist.x >= p.hip.x ? 1 : -1;
    h += lab(p.knee, `Knie ${Math.round(m.knee)}°`, 48 * d, -10) + lab(p.hip, `Hüfte ${Math.round(m.hipc)}°`, -44 * d, -14) + lab({ x: (p.hip.x + p.shoulder.x) / 2, y: (p.hip.y + p.shoulder.y) / 2 }, `Rücken ${Math.round(m.torso)}°`, -30 * d, -32); over.innerHTML = h;
  }
  // Punkte ziehen: relativ zum Finger, damit der Punkt sichtbar bleibt
  let drag = null; const loc = e => { const r = over.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * v.videoWidth, y: (e.clientY - r.top) / r.height * v.videoHeight }; };
  over.addEventListener('pointerdown', e => { if (sel === 'play' || !edit[sel]) return; const q = loc(e), u = v.videoWidth / over.clientWidth, c = A.JOINTS.map(j => edit[sel][j]); if (axOn && ax) c.push(ax.rear, ax.front); const b = c.map(p => ({ p, d: Math.hypot(p.x - q.x, p.y - q.y) })).sort((a, z) => a.d - z.d)[0]; if (b.d > 60 * u) return; e.preventDefault(); drag = { p: b.p, dx: b.p.x - q.x, dy: b.p.y - q.y }; try { over.setPointerCapture(e.pointerId); } catch { } });
  over.addEventListener('pointermove', e => { if (!drag) return; const q = loc(e); drag.p.x = Math.min(v.videoWidth, Math.max(0, q.x + drag.dx)); drag.p.y = Math.min(v.videoHeight, Math.max(0, q.y + drag.dy)); skel(edit[sel], true); });
  for (const n of ['pointerup', 'pointercancel']) over.addEventListener(n, () => { if (drag) { drag = null; draw(); } });

  $('keys').onclick = e => { const b = e.target.closest('button'); if (b) select(b.dataset.k); };
  $('manual').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; v.pause(); img[k] = grab(1280); let p = near(v.currentTime); if (!p && lmk) try { const o = lmk.detect(img[k]), l = o.landmarks?.[0]; if (l) p = A.toPts(l, A.pickSide([{ lm: l }]), v.videoWidth, v.videoHeight); } catch { } edit[k] = structuredClone(p || dummy()); delete orig[k]; const own = { low: ['knee', 'torso', 'elbow', 'shoulder'], top: ['hipc'], fwd: ['kopsPx'] }[k]; own.forEach(m => delete R.base[m]); if (R.manual && p) R.warn = []; select(k); };
  $('axles').onchange = e => { axOn = e.target.checked; if (axOn && !ax) { const q = edit[sel] || edit.low || dummy(), d = q.wrist.x >= q.hip.x ? 1 : -1, w = v.videoWidth, L = Math.hypot(q.hip.x - q.knee.x, q.hip.y - q.knee.y), y = Math.min(v.videoHeight * .95, q.toe.y - L * .1), cl = x => Math.min(w * .96, Math.max(w * .04, x)); ax = { rear: { x: cl(q.hip.x - d * L * .5), y }, front: { x: cl(q.wrist.x + d * L * .2), y } }; } if (sel === 'play' && edit.low) select('low'); else { if (edit[sel]) skel(edit[sel], true); draw(); } if (axOn) X.toast('Zieh die türkisen Kreise auf die Radachsen'); };
  const tick = () => { skel(near(v.currentTime)); $('scrub').value = v.currentTime / v.duration * 1000; loop = v.paused ? 0 : requestAnimationFrame(tick); };
  v.onplay = () => { $('vplay').textContent = 'Anhalten'; cancelAnimationFrame(loop); tick(); }; v.onpause = () => { $('vplay').textContent = 'Abspielen'; };
  $('vplay').onclick = () => v.paused ? v.play().catch(() => X.toast('Abspielen nicht möglich')) : v.pause();
  const go = async t => { v.pause(); await seek(Math.min(v.duration - .02, Math.max(0, t))); $('scrub').value = v.currentTime / v.duration * 1000; skel(near(v.currentTime)); }; let pend = null, going = false;
  $('scrub').oninput = async e => { pend = e.target.value / 1000 * v.duration; if (going) return; going = true; while (pend != null) { const t = pend; pend = null; v.pause(); await seek(Math.min(v.duration - .02, t)); skel(near(v.currentTime)); } going = false; };
  $('back1').onclick = () => go(v.currentTime - 1 / 20); $('fwd1').onclick = () => go(v.currentTime + 1 / 20); $('cancel').onclick = () => { stopIt = true; }; $('vagain').onclick = () => { edit = {}; orig = {}; img = {}; run(); };
  const home = () => { v.pause(); $('vwork').hidden = true; $('vstart').hidden = false; history(); }; $('vnew').onclick = () => { stopIt = true; home(); };
  for (const id of ['cam', 'pickv']) $(id).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; stopIt = true; while (busy) await wait(50); open(f); };
  $('vapply').onclick = () => X.applySaddle(delta);
  $('vsave').onclick = () => { const o = values(), d = new Date(); X.S.hist = [{ d: d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), bike: X.S.model, ...Object.fromEntries(['knee', 'hipc', 'torso', 'shoulder', 'elbow'].filter(k => isFinite(o[k])).map(k => [k, Math.round(o[k])])) }, ...X.S.hist].slice(0, 12); X.save(); X.toast('Messung gespeichert'); };
  function history() { const l = X.S.hist, e = $('hist'), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), N = { knee: 'Knie', hipc: 'Hüfte', torso: 'Rücken', shoulder: 'Schulter', elbow: 'Ellbogen' }; e.innerHTML = l.length ? '<h2>Gespeicherte Messungen</h2>' + l.map((h, i) => `<div class="h"><span><b>${esc(h.d)}</b>, ${esc(h.bike)}<br>${Object.keys(N).filter(k => h[k] != null).map(k => `${N[k]} ${+h[k]}°`).join(', ')}</span><button data-i="${i}" aria-label="Messung löschen">×</button></div>`).join('') : ''; }
  $('hist').onclick = e => { const b = e.target.closest('button'); if (b) { X.S.hist.splice(+b.dataset.i, 1); X.save(); history(); } };
  return { pause: () => v.pause(), history };
}
