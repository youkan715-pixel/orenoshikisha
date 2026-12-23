import { parseSong } from './song.js'; import { createJudge, comment } from './judge.js'; import { Player } from './audio.js'; import { createStage } from './stage.js'; import { listSongs, hasSong, saveSong, removeSong, REMOVED, settings, best, saveBest, bundled, mark, saveMark, rank } from './store.js'; import * as board from './rank.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), stage = createStage($('cv')), leadOf = s => 1.6 * 1.2 ** (5 - s), LV = { easy: 'やさしい', hard: 'むずかしい', expert: '超むずかしい' }; // ノーツが見えてから届くまでの秒。速さ5が1.6秒、1が約3.3秒、10が約0.64秒
let player = null, G = null; // G: 演奏中の状態
const show = id => { for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id; $('hud').hidden = !!id; };
const say = (t, err) => { $('msg').textContent = t; $('msg').className = err ? 'err' : ''; };
const MARK = { 1: ['fc', 'フルコンボ'], 2: ['ap', '全部ぴったり'] }, mk = m => { const e = el('span', '', `mk ${MARK[m][0]}`); e.setAttribute('role', 'img'); e.setAttribute('aria-label', MARK[m][1]); e.title = MARK[m][1]; return e; }; /* 金＝フルコンボ、虹＝全部ぴったり（2026-12-24 ユーザー） */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
async function getPlayer() { player ??= new Player(); player.cal = settings.cal; await player.wake(); return player; }

// ---------- 曲の一覧 ----------
async function home() {
  G = null; player?.stop(); stage.prepare().catch(() => {}); show('p-list'); showSpeed(); 
  const songs = (await listSongs()).sort((a, b) => (a.no ?? 99) - (b.no ?? 99)) /* 劇の中の順（M0, M1, …） */, box = $('songs'); box.replaceChildren();
  if (!songs.length && !loading) { const b = el('button', '曲を読み込む', 'main'); b.onclick = () => addBundled(true); box.append(b); }
  for (const s of songs) { const d = el('div', '', 'song'); d.append(el('h2', s.title, 'serif'), el('p', s.author, 'small')); const r = el('div', '', 'row'); for (const lv of Object.keys(LV).filter(k => s.charts[k])) { const b = el('button', '', lv === 'easy' ? 'main' : ''); b.append(LV[lv], document.createElement('br'), el('span', `最高 ${best(s.id, lv).toLocaleString()}`)); b.lastChild.style.cssText = 'font-size:13px;font-weight:400'; if (mark(s.id, lv)) b.append(mk(mark(s.id, lv))); b.onclick = () => begin(s, lv); r.append(b); } const x = el('button', 'この曲を消す', 'plain'); x.onclick = async () => { if (confirm(`「${s.title}」をこの端末から消しますか？元の曲ファイルは消えません。`)) { await removeSong(s.id); bundled.set(s.id, REMOVED); say('消しました。'); home(); } }; d.append(r); if (board.on()) { const k = el('button', 'ランキング', 'plain'); k.onclick = () => openRank(s); d.append(k); } d.append(x); box.append(d); } showWho(); }
async function addSong(text) { const s = parseSong(text), kept = await saveSong(s); say(`「${s.title}」を追加しました。${kept ? '' : NOKEEP}`); return s; }
// アプリに付けた曲。版が変わった時と、端末から消えていた時に読む。電波がない時は、端末に入っている曲で遊ぶ
const NOKEEP = 'この開き方では端末に保存できないので、次に開いた時にもう一度読み込みます。';
let loading = true;
async function download(url, size, onPart) {
  const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const rd = r.body.getReader(), dec = new TextDecoder(); let text = '', n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) return text + dec.decode(); n += value.length; text += dec.decode(value, { stream: true }); onPart(Math.min(99, Math.floor(n / size * 100))); }
}
async function addBundled(again) {
  loading = true; let failed = false, note = ''; if (again) { say('曲を読み込んでいます…'); $('songs').replaceChildren(); }
  try {
    const r = await fetch('songs/list.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const list = await r.json(); let i = 0;
    for (const { id, file, v, size } of list) {
      i++; const had = bundled.get(id); if (!again && (had === REMOVED || (had === v && await hasSong(id)))) continue;
      const head = `曲を読み込んでいます…（${i}/${list.length}曲目）`; say(head); const song = parseSong(await download(`${file}?v=${v}`, size, p => say(`${head} ${p}%`)));
      if (await saveSong(song)) bundled.set(id, v); else note = NOKEEP;
      if (!G && !starting && !$('p-list').hidden) { await home(); say(head); } /* 読めた曲から、すぐ遊べる */
    }
  } catch { failed = true; }
  loading = false; const none = !(await listSongs()).length;
  if (!G && !$('p-list').hidden) await home();
  say(failed && none ? '曲を読み込めませんでした。電波のよい所で、下のボタンを押してください。' : note, failed && none);
}
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; say('読み込んでいます…'); try { await addSong(await f.text()); await home(); } catch (err) { say(err.message || '曲を追加できませんでした。', true); } };
const showSpeed = () => { $('speed').value = settings.speed; $('speedv').textContent = settings.speed; $('dim').value = settings.dim; $('dimv').textContent = settings.dim; stage.dim(settings.dim / 10); }; $('dim').oninput = e => { settings.dim = +e.target.value; showSpeed(); }; $('speed').oninput = e => { settings.speed = +e.target.value; showSpeed(); };

// ---------- 名前とランキング ----------
const showWho = () => { $('who').hidden = !board.on(); $('whoname').textContent = rank.name ? `名前：${rank.name}` : 'ランキングに載せる名前が、まだありません。'; $('b-name').textContent = rank.name ? '変える' : '名前を登録'; };
function askName() { const v = prompt('ランキングに出す名前（12文字まで）。みんなに見えるので、本名でなくてもかまいません。', rank.name); if (v === null) return false; const n = board.cleanName(v); if (!n) return false; rank.name = n; showWho(); return true; }
$('b-name').onclick = () => { if (askName()) board.flush().catch(() => {}); };
let rk = null;
async function openRank(song, lv) { rk = { song, lv: lv || Object.keys(LV).find(k => song.charts[k]), data: null }; show('p-rank'); $('rk-title').textContent = `${song.title} ランキング`; drawRank(); $('rk-msg').textContent = '読み込んでいます…'; const me = rk; try { await board.flush().catch(() => {}); const d = await board.top(song.id); if (rk !== me) return; rk.data = d; $('rk-msg').textContent = ''; } catch { if (rk === me) $('rk-msg').textContent = 'ランキングを読み込めませんでした。電波のよい所で、もう一度開いてください。'; } drawRank(); }
function drawRank() { const { song, lv, data } = rk; $('rk-lv').replaceChildren(...Object.keys(LV).filter(k => song.charts[k]).map(k => { const b = el('button', LV[k], k === lv ? 'on' : ''); b.setAttribute('aria-pressed', k === lv); b.onclick = () => { rk.lv = k; drawRank(); }; return b; })); const rows = data?.top[lv] || [], me = data?.me[lv];
  $('rk-rows').replaceChildren(...rows.map((r, i) => { const tr = el('tr', '', r.me ? 'me' : ''), n = el('td', r.n); if (r.m) n.append(mk(r.m)); tr.append(el('td', `${i + 1}`), n, el('td', r.s.toLocaleString())); return tr; }));
  if (data) $('rk-msg').textContent = !rows.length ? 'まだ誰も載っていません。' : me ? `あなたは ${me.of}人中 ${me.rank}位です。` : rank.name ? 'この難しさは、まだ遊んでいません。' : '名前を登録すると、遊んだ結果が載ります。'; }
$('rk-back').onclick = () => { rk = null; home(); };

// ---------- タイミング調整 ----------
let cal = null, afterCal = null;
function openCal(next) { afterCal = next || null; cal = null; show('p-cal'); $('pad').textContent = 'たたいて始める'; $('calmsg').textContent = settings.cal === null ? '' : `いまの調整値：${Math.round(settings.cal * 1000)}ミリ秒`; }
$('b-cal').onclick = () => openCal(); $('calback').onclick = () => { cal = null; home(); };
$('pad').addEventListener('pointerdown', async e => {
  const stamp = e.timeStamp; if (cal?.done) { cal = null; const n = afterCal; afterCal = null; return n ? n() : home(); }
  if (!cal) { const p = await getPlayer(); cal = { t0: p.ctx.currentTime + .7, taps: [] }; for (let i = 0; i < 12; i++) p.click(cal.t0 + i * .6, i % 4 === 0); $('pad').textContent = '聞いて…'; const me = cal; setTimeout(() => { if (cal === me) $('pad').textContent = '音に合わせてたたく'; }, 700 + 3.4 * 600); setTimeout(() => finishCal(me), 700 + 12.2 * 600); return; }
  const t = player.now(stamp) - cal.t0, i = Math.round((t - .08) / .6); if (i >= 4 && i < 12) { cal.taps.push(t - i * .6); $('calmsg').textContent = `${cal.taps.length}回`; }
});
function finishCal(me) { if (cal !== me) return; const a = me.taps.sort((x, y) => x - y), m = a[a.length >> 1], spread = a.length > 2 ? a[Math.floor(a.length * .8)] - a[Math.floor(a.length * .2)] : 9; if (a.length < 5 || spread > .12) { cal = null; $('calmsg').textContent = 'うまく測れませんでした。もう一度、音をよく聞いてたたいてください。'; $('pad').textContent = 'たたいて始める'; return; } settings.cal = Math.min(.5, Math.max(-.05, m)); player.cal = settings.cal; me.done = true; $('calmsg').textContent = `調整できました（${Math.round(settings.cal * 1000)}ミリ秒）。`; $('pad').textContent = '次へ'; }

// ---------- 演奏 ----------
let starting = false, driveAt = () => .6; // 曲の準備中。この間は、曲の読み込みが一覧を描き直さない（背景が元に戻ってしまうため）
async function begin(song, lv) {
  if (settings.cal === null && !q.has('auto')) return openCal(() => begin(song, lv));
  if (starting) return; starting = true; try { await begin2(song, lv); } finally { starting = false; }
}
async function begin2(song, lv) {
  show('p-list'); say('曲を準備しています…'); try { const p = await getPlayer(); if (p.song !== song) { await p.load(song); p.song = song; } } catch { return say('曲の音を読み込めませんでした。曲ファイルを追加し直してください。', true); }
  try { await stage.prepare(song.scenes, song.length, song.who, song.moments); } catch (e) { stage.prepare().catch(() => {}); return say(e.message || '背景の絵を読み込めませんでした。', true); } say('');
  const notes = song.charts[lv]; { /* 盛り上がり: 前後3秒のノーツの多さを、その曲の中での割合にしたもの。背景の強さに使う */ const N = Math.ceil(song.length) + 1, c = new Float32Array(N); for (const n of notes) c[Math.min(N - 1, n.t | 0)]++; const w = Array.from(c, (_, i) => { let x = 0; for (let j = -3; j <= 3; j++) x += c[i + j] || 0; return x; }), top = [...w].sort((a, b) => a - b)[Math.floor(N * .9)] || 1; driveAt = t => { const i = Math.max(0, Math.min(N - 2, t | 0)), u = Math.min(1, Math.max(0, t - i)); return Math.min(1, (w[i] * (1 - u) + w[i + 1] * u) / top); }; }
  G = { song, lv, notes, judge: createJudge(notes), state: new Map(), from: 0, bi: 0, li: -1, fingers: new Map(), auto: q.has('auto'), skip: q.get('skip'), ai: 0, recent: [], power: .7 }; stage.reset(); player.resetParts(); $('lyric').textContent = $('judge').textContent = ''; $('score').textContent = '0'; show(null); { const at = +q.get('at') || 0; /* ?at=秒 で途中から（確かめる時用） */ while (G.ai < notes.length && notes[G.ai].t < at) G.ai++; play(at, 2.2); }
}
function play(pos, lead, count) { G.paused = false; G.pos = pos; player.start(pos, lead); G.count = count ? { n: count, step: lead / count } : null; if (count) for (let i = 0; i < count; i++) player.click(player.ctx.currentTime + i * lead / count, i === 0); }
function apply(evs) { for (const e of evs) { if (e.type === 'holdEnd') { stage.hold(e.note.dir, false); G.state.set(e.note, 'done'); continue; } const ok = e.type !== 'miss'; G.recent = [...G.recent, { perfect: 1, good: .6, miss: 0 }[e.type]].slice(-8); G.state.set(e.note, ok && e.note.kind === 'hold' ? 'held' : ok ? 'done' : 'miss'); if (ok) { stage.good(e.note); if (e.note.kind === 'hold') stage.hold(e.note.dir, true); } else stage.bad(e.note); if (e.note.part !== 'P') player.setPart(e.note.part, ok); $('judge').textContent = { perfect: 'ぴったり', good: e.delta > 0 ? 'よい（遅い）' : 'よい（早い）', miss: '外し' }[e.type]; $('judge').style.color = { perfect: '#ffe2a0', good: '#fff', miss: '#ffb4a4' }[e.type]; G.jt = performance.now(); if (ok && G.judge.combo && G.judge.combo % 50 === 0) stage.world.kick(player.time()); /* 50つなぎごとに背景で光がはじける */ $('score').textContent = G.judge.combo > 4 ? `${G.judge.combo} つなぎ` : ''; } }
const press = (dir, stamp) => { if (!G || G.paused || dir < 0) return; stage.tap(dir); const evs = G.judge.press(dir, player.time(stamp)); player.tap(evs.length > 0); apply(evs); }, release = (dir, stamp) => { if (G && !G.paused && dir >= 0) apply(G.judge.release(dir, player.time(stamp))); };
const cv = $('cv'); cv.addEventListener('pointerdown', e => { if (!G) return; e.preventDefault(); const b = cv.getBoundingClientRect(), d = stage.dirAt(e.clientX - b.left, e.clientY - b.top); G.fingers.set(e.pointerId, d); press(d, e.timeStamp); });
const lift = e => { if (!G?.fingers.has(e.pointerId)) return; const d = G.fingers.get(e.pointerId); G.fingers.delete(e.pointerId); if (![...G.fingers.values()].includes(d)) release(d, e.timeStamp); }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault());
const KEYS = { Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7, KeyW: 0, KeyE: 1, KeyD: 2, KeyC: 3, KeyX: 4, KeyZ: 5, KeyA: 6, KeyQ: 7 };
addEventListener('keydown', e => { if (e.repeat || !G) return; if (e.code === 'Escape') return pause(); if (e.code in KEYS) press(KEYS[e.code], e.timeStamp); }); addEventListener('keyup', e => { if (e.code in KEYS) release(KEYS[e.code], e.timeStamp); });
function pause() { if (!G || G.paused) return; G.resumeAt = Math.max(0, G.pos, player.time()); G.paused = true; player.stop(); G.fingers.clear(); apply(G.judge.settleHolds()); $('count').textContent = ''; show('p-pause'); $('resume').focus(); }
$('pause').onclick = pause; document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('resume').onclick = async () => { await player.wake(); show(null); const b = beatAt(G.resumeAt); play(G.resumeAt, b.len * 3, 3); };
$('retry').onclick = $('again').onclick = () => { const { song, lv } = G; begin(song, lv); }; $('quit').onclick = $('tolist').onclick = home;
function beatAt(t) { const b = G.song.beats; if (!b.length) return { i: 0, of: 2, phase: 0, len: 1 }; let i = G.bi; if (b[i]?.t > t) i = 0; while (i + 1 < b.length && b[i + 1].t <= t) i++; G.bi = i; const len = (b[i + 1]?.t ?? b[i].t + 1) - b[i].t; let ph = (t - b[i].t) / len, k = b[i].i; if (t < b[0].t) { const n = Math.floor(t); k = ((n % 2) + 2) % 2; ph = t - n; } return { i: k, of: b[i].of, phase: Math.min(1, Math.max(0, ph)), len }; }
function finish() { player.stop(); const r = G.judge.result(), newBest = !G.auto && saveBest(G.song.id, G.lv, r.score); G.paused = true; $('r-title').textContent = `${G.song.title}（${LV[G.lv]}）`; $('r-score').textContent = r.score.toLocaleString(); $('r-best').textContent = newBest ? '自己最高です' : `自己最高 ${best(G.song.id, G.lv).toLocaleString()}`; $('r-comment').textContent = comment(r); { const m = r.miss ? 0 : r.good ? 1 : 2, { song, lv } = G; if (!G.auto) saveMark(song.id, lv, m); $('r-mark').replaceChildren(...(m ? [MARK[m][1], mk(m)] : [])); $('r-rank').textContent = '';
    if (board.on() && !G.auto && r.score > 0) { const send = () => { $('r-rank').textContent = 'ランキングに送っています…'; board.submit(song.id, lv, r.score, m).then(d => { if (G?.song !== song || G.lv !== lv) return; const me = d?.me[lv]; $('r-rank').textContent = me ? `みんなの中で ${me.of}人中 ${me.rank}位（最高 ${me.s.toLocaleString()}）` : ''; }).catch(() => { $('r-rank').textContent = 'いまは送れませんでした。次につながった時に送ります。'; }); };
      if (rank.name) send(); else { const b = el('button', '名前を登録してランキングに載せる', 'plain'); b.onclick = () => { if (askName()) send(); }; $('r-rank').replaceChildren(b); } } } $('r-count').replaceChildren(...[`ぴったり ${r.perfect}`, `よい ${r.good}`, `外し ${r.miss}`, `最大 ${r.maxCombo} つなぎ`].flatMap(x => [el('span', x), ' '])); $('r-parts').replaceChildren(...[['T1', 'トップテナー'], ['T2', 'セカンドテナー'], ['Bar', 'バリトン'], ['Bs', 'バス'], ['P', 'ピアノ']].filter(([k]) => r.byPart[k]).map(([k, n]) => { const p = r.byPart[k], tr = el('tr'), ms = p.hit ? Math.round(p.delta / p.hit * 1000) : null; tr.append(el('td', n), el('td', `${p.hit} / ${p.total}`), el('td', ms === null ? '' : ms === 0 ? 'なし' : `${Math.abs(ms)}ミリ秒 ${ms > 0 ? '遅い' : '早い'}`)); return tr; })); show('p-result'); }


let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!G) return stage.render(now / 1000, dt, { beat: { i: Math.floor(now / 1000) % 2, of: 2, phase: now / 1000 % 1 } });
  if (G.paused) return G.view && stage.render(G.view[0], 0, G.view[1]); const t = player.time(), lead = leadOf(settings.speed);
  if (G.auto) while (G.ai < G.notes.length && G.notes[G.ai].t <= t) { const n = G.notes[G.ai++]; if (n.part !== G.skip) { stage.tap(n.dir); player.tap(true); apply(G.judge.press(n.dir, n.t)); } }
  apply(G.judge.advance(t)); while (G.from < G.notes.length && G.notes[G.from].t + G.notes[G.from].dur < t - .3) G.from++;
  const vis = []; for (let i = G.from; i < G.notes.length && G.notes[i].t < t + lead; i++) { const n = G.notes[i], s = G.state.get(n); if (!s || s === 'held') vis.push({ note: n, held: s === 'held' }); }
  const L = G.song.lyrics; let li = G.li; while (li + 1 < L.length && L[li + 1].t <= t) li++; if (li !== G.li) { G.li = li; $('lyric').textContent = L[li].text; }
  $('judge').style.opacity = Math.max(0, 1 - (now - (G.jt || 0)) / 500); if (G.count) { const n = Math.ceil((G.pos - t) / G.count.step); $('count').textContent = n > 0 && n <= G.count.n ? n : ''; if (n <= 0) G.count = null; }
  const aim = (G.recent.reduce((a, b) => a + b, 0) + .7 * (8 - G.recent.length)) / 8; G.power += (aim - G.power) * Math.min(1, dt * 1.5); // 響き：直前8個の出来
  if (G.auto) window.__t = t; /* 自動プレイで確かめる時に、いまの時刻を外から読めるように */ G.view = [t, { notes: vis, lead, beat: beatAt(t), power: G.power, drive: driveAt(t) }]; stage.render(t, dt, G.view[1]); if (t > G.song.length - .5) finish();
}
const place = () => { $('judge').style.top = `${innerWidth > innerHeight ? stage.center()[1] - 15 : stage.slotAt(0)[1] - 74}px`; }; /* 判定の文字は輪の上。中はノーツの通り道 */ addEventListener('resize', place); place(); requestAnimationFrame(frame);
say('曲を読み込んでいます…'); await home(); await addBundled(); board.flush().catch(() => {}); navigator.serviceWorker?.register('sw.js').catch(() => {}); /* 絵の保存は、曲を読み終えてから */ if (q.has('song')) { try { await addSong(await (await fetch(q.get('song'))).text()); await home(); } catch (e) { say(e.message, true); } }
window.game = { get G() { return G; }, get player() { return player; }, stage };
