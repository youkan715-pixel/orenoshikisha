// 曲と記録は端末の中だけに置く。
const open = () => new Promise((ok, ng) => { const r = indexedDB.open('shikisha', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
const act = async (mode, fn) => { const db = await open(); try { return await new Promise((ok, ng) => { const tx = db.transaction('songs', mode), r = fn(tx.objectStore('songs')); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => ng(tx.error); }); } finally { db.close(); } };
export const listSongs = () => act('readonly', s => s.getAll());
export const saveSong = song => { navigator.storage?.persist?.(); return act('readwrite', s => s.put(song)); };
export const removeSong = id => act('readwrite', s => s.delete(id));
const KEY = 'shikisha.', get = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } }, set = (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v));
export const settings = { get cal() { return get('cal', null); }, set cal(v) { set('cal', v); }, get speed() { return get('speed', 1); }, set speed(v) { set('speed', v); } };
// アプリに付けた曲を、どの版まで入れたか。自分で消した曲を勝手に戻さないために覚えておく
export const bundled = { get: id => get(`bundled.${id}`, ''), set: (id, v) => set(`bundled.${id}`, v) };
export const best = (id, lv) => get(`best.${id}.${lv}`, 0);
export const saveBest = (id, lv, n) => { const b = best(id, lv); if (n > b) set(`best.${id}.${lv}`, n); return n > b; };
