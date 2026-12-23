// Einfache Zugangssperre. Hält Neugierige ab, ist aber kein echter Schutz: der Code der Seite ist öffentlich.
const $ = i => document.getElementById(i), KEY = 'bikefit-frei';
const hash = t => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of 'bikefit:' + t.trim().toLowerCase()) { a = Math.imul(a ^ c.charCodeAt(0), 2654435761); b = Math.imul(b ^ c.charCodeAt(0), 1597334677); } a >>>= 0; b >>>= 0; const h = v => (v >>> 0).toString(16).padStart(8, '0'); return h(a ^ (b >>> 13)) + h(b ^ (a >>> 16)); };
const locked = () => document.body.classList.contains('locked');
export function initLock(open) { // open läuft, sobald die App frei ist
  if (!locked()) return open();
  $('lockf').querySelector('button').onclick = e => { // auch bei Enter; onsubmit wird in abgeschotteten Vorschauen blockiert
    e.preventDefault(); const want = $('lock').dataset.h, ok = hash($('lockp').value) === want; $('locke').hidden = ok; if (!ok) { $('lockp').select(); return; }
    try { localStorage.setItem(KEY, want); } catch { } $('lockp').value = ''; $('lockp').blur(); document.body.classList.remove('locked'); open();
  };
}
