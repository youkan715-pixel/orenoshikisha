// 音の再生と時計。曲の時刻はすべてここから出す。
import { STEMS } from './song.js';
const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export class Player {
  constructor() { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.master = this.ctx.createDynamicsCompressor(); this.master.connect(this.ctx.destination); this.gain = {}; for (const k of STEMS) { const g = this.gain[k] = this.ctx.createGain(); g.connect(this.master); } this.sync = null; this.cal = null; this.src = []; }
  async wake() { if (this.ctx.state !== 'running') await this.ctx.resume(); }
  async load(song) { const list = await Promise.all(STEMS.map(async k => [k, await this.ctx.decodeAudioData(b64(song.stems[k]))])); this.buf = Object.fromEntries(list); this.length = song.length; }
  // ctx.currentTime は粗く進むので、なめらかな時計との差をならして使う
  now(stamp = performance.now()) { const d = this.ctx.currentTime - performance.now() / 1000; if (this.sync === null || Math.abs(d - this.sync) > .06) this.sync = d; else this.sync += (d - this.sync) * .04; return stamp / 1000 + this.sync; }
  get delay() { return this.cal ?? (this.ctx.outputLatency || this.ctx.baseLatency || 0); }
  start(pos, lead) { this.stop(); this.t0 = this.ctx.currentTime + lead - pos; for (const k of STEMS) { const s = this.ctx.createBufferSource(); s.buffer = this.buf[k]; s.connect(this.gain[k]); s.start(this.t0 + pos, pos); this.src.push(s); } }
  stop() { for (const s of this.src) { try { s.stop(); } catch { } s.disconnect(); } this.src = []; }
  time(stamp) { return this.now(stamp) - this.t0 - this.delay; } // 耳に届いている曲の時刻
  setPart(k, on) { const g = this.gain[k]?.gain; if (!g) return; const c = this.ctx.currentTime; g.cancelAndHoldAtTime ? g.cancelAndHoldAtTime(c) : g.cancelScheduledValues(c); g.linearRampToValueAtTime(on ? 1 : .3, c + .1); }
  resetParts() { for (const k of STEMS) { this.gain[k].gain.cancelScheduledValues(0); this.gain[k].gain.setValueAtTime(1, this.ctx.currentTime); } }
  click(at, high) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = high ? 1320 : 880; g.gain.setValueAtTime(.35, at); g.gain.exponentialRampToValueAtTime(.001, at + .07); o.connect(g).connect(this.master); o.start(at); o.stop(at + .08); }
}
