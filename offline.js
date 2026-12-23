// Offline-Betrieb: lädt die Posenerkennung einmalig in einen eigenen Speicher, der App-Updates übersteht.
const STORE = 'bikefit-modell-1', U = f => new URL('./' + f, import.meta.url).href;
// Ältere iPhones (vor iOS 16.4) können kein SIMD und brauchen die langsamere Variante
const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } })();
const W = SIMD ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal';
export const FILES = { task: 'pose_full.task', wasm: W + '.wasm', js: W + '.js' }, TOTAL = 18.9;
export const simd = SIMD;
const open = async () => { try { return await caches.open(STORE); } catch { return null; } };
export async function ready() { const c = await open(); if (!c) return false; for (const f of Object.values(FILES)) if (!await c.match(U(f))) return false; return true; }
const listeners = new Set(); let running = null;
async function load() {
  const c = await open(); if (!c) return false; let n = 0; const say = () => listeners.forEach(l => l(n / 1e6));
  for (const f of Object.values(FILES)) {
    const have = await c.match(U(f)); if (have) { n += +have.headers.get('x-size') || 0; say(); continue; }
    const r = await fetch(U(f), { cache: 'no-cache' }); if (!r.ok) throw new Error('laden ' + r.status);
    const rd = r.body.getReader(), parts = []; let size = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); size += value.length; n += value.length; say(); }
    await c.put(U(f), new Response(new Blob(parts), { headers: { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', 'x-size': String(size) } }));
  }
  return true;
}
// Mehrere Aufrufer teilen sich denselben Download
export async function ensure(say) { if (say) listeners.add(say); try { return await (running ||= load()); } finally { running = null; if (say) listeners.delete(say); } }
export async function bytes(f) { const c = await open(), r = (c && await c.match(U(f))) || await fetch(U(f)); if (!r.ok) throw new Error('laden ' + r.status); return new Uint8Array(await r.arrayBuffer()); }
export async function version() { try { const v = (await caches.keys()).map(k => /^bikefit-(\d+)$/.exec(k)).filter(Boolean).map(m => +m[1]); return v.length ? Math.max(...v) : null; } catch { return null; } }
