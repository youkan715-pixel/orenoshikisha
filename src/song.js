// 曲ファイルを確かめて読む。中身はデータだけで、プログラムは入らない。
export const STEMS = ['T1', 'T2', 'Bar', 'Bs', 'Acc'];
const PARTS = ['T1', 'T2', 'Bar', 'Bs', 'P'];
const num = x => typeof x === 'number' && Number.isFinite(x);
export function parseSong(text) {
  let s; try { s = JSON.parse(text); } catch { throw new Error('曲ファイルとして読めません。ファイルが壊れているか、別の種類のファイルです。'); }
  if (s?.format !== 'shikisha-song') throw new Error('このゲームの曲ファイルではありません。');
  if (s.version !== 1) throw new Error(`曲ファイルの版（${s.version}）に対応していません。アプリか曲ファイルを新しくしてください。`);
  const lack = STEMS.filter(k => typeof s.stems?.[k] !== 'string' || !s.stems[k]); if (lack.length) throw new Error(`曲ファイルに音が足りません（${lack.join('・')}）。`);
  const okNote = n => num(n.t) && n.t >= 0 && Number.isInteger(n.dir) && n.dir >= 0 && n.dir < 8 && PARTS.includes(n.part) && (n.kind === 'tap' || n.kind === 'hold') && num(n.dur) && n.dur >= 0;
  const okText = typeof s.id === 'string' && s.id && typeof s.title === 'string' && typeof s.author === 'string' && num(s.length) && Array.isArray(s.beats) && s.beats.every(b => num(b.t) && num(b.of)) && Array.isArray(s.lyrics) && s.lyrics.every(l => num(l.t) && typeof l.text === 'string');
  const okChart = c => Array.isArray(c) && c.length && c.every(okNote);
  if (!okText || !['easy', 'hard'].every(k => okChart(s.charts?.[k])) || (s.charts.expert !== undefined && !okChart(s.charts.expert))) throw new Error('曲ファイルの中身に抜けや誤りがあります。作り直したファイルを使ってください。');
  if (s.scenes !== undefined && !(Array.isArray(s.scenes) && s.scenes.every((c, i, l) => num(c.t) && typeof c.bg === 'string' && (!i || c.t >= l[i - 1].t) && (c.cue === undefined || (Array.isArray(c.cue) && c.cue.every(num)))))) throw new Error('曲ファイルの背景の表に誤りがあります。作り直したファイルを使ってください。');
  if (s.who !== undefined && !(Array.isArray(s.who) && s.who.every(w => Array.isArray(w) && num(w[0]) && [-1, 0, 1, 2].includes(w[1])))) throw new Error('曲ファイルの掛け合いの表に誤りがあります。作り直したファイルを使ってください。');
  if (s.moments !== undefined && !(Array.isArray(s.moments) && s.moments.every(m => Array.isArray(m) && num(m[0]) && typeof m[1] === 'string'))) throw new Error('曲ファイルの山場の表に誤りがあります。作り直したファイルを使ってください。');
  return s;
}
