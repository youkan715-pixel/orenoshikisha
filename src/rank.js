// みんなのスコアランキング。送り先はスプレッドシートに付けたスクリプト。電波がない時は送る分をためて、次につながった時に送る。
import { rank as st } from './store.js';
const q = new URLSearchParams(location.search), local = ['127.0.0.1', 'localhost'].includes(location.hostname);
export const API = (local && q.get('api')) || 'https://script.google.com/macros/s/AKfycbwTNf4EGxcWYIZNgZdJi8w0UFWViZHZeknAO12eKnuUMMN8OcD3MsIPFoQRUihJJaML/exec'; // 集め役（スプシ「俺の指揮者（ランキング）」のスクリプト）の住所。空にするとランキングを出さない
export const on = () => !!API;
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12);
const pid = () => { if (!st.pid) st.pid = crypto.randomUUID?.() ?? `p${Date.now()}${Math.random().toString(36).slice(2, 12)}`; return st.pid; };
async function call(body) { const c = new AbortController(), tm = setTimeout(() => c.abort(), 15000); try { const r = await fetch(API, { method: 'POST', body: JSON.stringify({ ...body, pid: pid() }), signal: c.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const j = await r.json(); if (!j.ok) throw new Error(j.error); return j; } finally { clearTimeout(tm); } }
// ためてある分を送る。送れた物から消す。最後の返事（その曲の順位表）を返す
export async function flush() { if (!on() || !st.name) return null; let last = null; for (const e of st.queue) { last = await call({ op: 'post', name: st.name, ...e }); st.queue = st.queue.filter(x => !(x.song === e.song && x.lv === e.lv && x.score === e.score && x.mark === e.mark)); } return last; }
// 1回の結果を載せる。同じ曲・難しさは、ためてある中のよい方だけ残す
export async function submit(song, lv, score, mark) { const old = st.queue.find(x => x.song === song && x.lv === lv), e = { song, lv, score: Math.max(score, old?.score ?? 0), mark: Math.max(mark, old?.mark ?? 0) }; st.queue = [...st.queue.filter(x => x !== old), e]; const r = await flush(); return r; }
export const top = song => call({ op: 'top', song });
