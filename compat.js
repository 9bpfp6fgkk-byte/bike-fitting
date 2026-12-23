// Ersatz für Funktionen, die ältere iPhones (vor iOS 15.4) noch nicht kennen. Muss als Erstes geladen werden.
if (typeof structuredClone !== 'function') globalThis.structuredClone = o => o === undefined ? o : JSON.parse(JSON.stringify(o));
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', { value(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }, writable: true, configurable: true });
