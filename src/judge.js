// 判定と点数。画面や音を知らない。時刻は曲の頭からの秒。
export const PERFECT = .05, GOOD = .1, EPS = 1e-6;
export function createJudge(notes) {
  const st = notes.map(note => ({ note, done: false, hold: false })), lanes = Array.from({ length: 8 }, (_, d) => st.filter(s => s.note.dir === d));
  const count = { perfect: 0, good: 0, miss: 0 }, byPart = {}; let combo = 0, maxCombo = 0, pts = 0;
  const part = p => byPart[p] ??= { total: 0, miss: 0, delta: 0, hit: 0 }; for (const n of notes) part(n.part).total++;
  const miss = s => { s.done = true; count.miss++; combo = 0; part(s.note.part).miss++; return { type: 'miss', note: s.note, delta: null }; };
  const endHold = (s, ok) => { s.hold = false; if (ok) pts += .5 * s.value; return { type: 'holdEnd', note: s.note, ok, delta: null }; };
  return {
    press(dir, t) {
      const s = lanes[dir].find(s => !s.done && Math.abs(t - s.note.t) <= GOOD + EPS); if (!s) return [];
      const delta = t - s.note.t, type = Math.abs(delta) <= PERFECT + EPS ? 'perfect' : 'good'; s.done = true; s.value = type === 'perfect' ? 1 : .6; count[type]++; maxCombo = Math.max(maxCombo, ++combo);
      const p = part(s.note.part); p.hit++; p.delta += delta; if (s.note.kind === 'hold') { s.hold = true; pts += .5 * s.value; } else pts += s.value;
      return [{ type, note: s.note, delta }];
    },
    release(dir, t) { return lanes[dir].filter(s => s.hold).map(s => endHold(s, t >= s.note.t + s.note.dur - GOOD - EPS)); },
    advance(t) { const ev = []; for (const s of st) { if (s.note.t > t + 1) break; if (!s.done && t > s.note.t + GOOD + EPS) ev.push(miss(s)); if (s.hold && t >= s.note.t + s.note.dur) ev.push(endHold(s, true)); } return ev; },
    settleHolds() { return st.filter(s => s.hold).map(s => endHold(s, true)); }, // 一時停止で指が離れても不利にしない
    isHeld: note => !!st[notes.indexOf(note)]?.hold,
    get combo() { return combo; },
    result() { return { score: Math.round(pts / notes.length * 1e6), ...count, maxCombo, total: notes.length, byPart }; },
  };
}
const NAME = { T1: 'トップテナー', T2: 'セカンドテナー', Bar: 'バリトン', Bs: 'バス' };
export function comment(r) {
  const v = Object.entries(NAME).map(([k, name]) => ({ name, ...r.byPart[k] })).filter(p => p.total);
  if (!r.miss && !r.good) return '全パートの息がぴったりそろいました。';
  const worst = [...v].sort((a, b) => b.miss / b.total - a.miss / a.total)[0];
  if (worst && worst.miss / worst.total > .15) return `${worst.name}への合図をよく外しています。`;
  const off = v.filter(p => p.hit).map(p => ({ ...p, m: p.delta / p.hit })).sort((a, b) => Math.abs(b.m) - Math.abs(a.m))[0];
  if (off && Math.abs(off.m) > .02) return `${off.name}への合図が${off.m > 0 ? '遅れ' : '早め'}気味です。`;
  return 'どのパートにも合図が届いています。';
}
