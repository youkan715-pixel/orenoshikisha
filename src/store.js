// 曲と記録は端末の中だけに置く。
const open = () => new Promise((ok, ng) => { const r = indexedDB.open('shikisha', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
const act = async (mode, fn) => { const db = await open(); try { return await new Promise((ok, ng) => { const tx = db.transaction('songs', mode), r = fn(tx.objectStore('songs')); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => ng(tx.error); }); } finally { db.close(); } };
// 端末に保存できない開き方（シークレットモードなど）でも遊べるように、その時は開いている間だけ mem に持つ
const mem = new Map();
export const listSongs = async () => [...await act('readonly', s => s.getAll()).catch(() => []), ...mem.values()];
export const hasSong = async id => mem.has(id) || (await act('readonly', s => s.count(id)).catch(() => 0)) > 0;
// 端末に保存できたら true
export const saveSong = async song => { navigator.storage?.persist?.().catch(() => {}); try { await act('readwrite', s => s.put(song)); mem.delete(song.id); return true; } catch { mem.set(song.id, song); return false; } };
export const removeSong = async id => { if (!mem.delete(id)) await act('readwrite', s => s.delete(id)); };
const KEY = 'shikisha.', get = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } }, set = (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v));
export const settings = { get cal() { return get('cal', null); }, set cal(v) { set('cal', v); }, get dim() { return get('dim', 0); }, set dim(v) { set('dim', v); }, get speed() { return get('speed10', [3, 5, 7][get('speed', 1)] ?? 5); }, set speed(v) { set('speed10', v); } /* 1〜10。前の3段階から引き継ぐ */ };
// アプリに付けた曲を、どの版まで入れたか。自分で消した曲は REMOVED にして、勝手に戻さない
export const REMOVED = 'removed';
export const bundled = { get: id => get(`bundled.${id}`, ''), set: (id, v) => set(`bundled.${id}`, v) };
export const best = (id, lv) => get(`best.${id}.${lv}`, 0);
export const saveBest = (id, lv, n) => { const b = best(id, lv); if (n > b) set(`best.${id}.${lv}`, n); return n > b; };
// 曲と難しさごとのマーク。1 フルコンボ（外しなし）、2 全部ぴったり
export const mark = (id, lv) => get(`mark.${id}.${lv}`, 0);
export const saveMark = (id, lv, m) => { if (m > mark(id, lv)) set(`mark.${id}.${lv}`, m); };
// ランキング用：名前、端末の番号、まだ送れていない結果
export const rank = { get name() { return get('name', ''); }, set name(v) { set('name', v); }, get pid() { return get('pid', ''); }, set pid(v) { set('pid', v); }, get queue() { return get('queue', []); }, set queue(v) { set('queue', v); } };
