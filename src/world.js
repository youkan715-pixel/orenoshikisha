// 背景の世界。Blender で光まで描いた絵を奥行きごとの板に貼り、かけら・灯り・影・ページだけをその場で動かす。
// どの場面をいつ出すかは曲ファイルの scenes が決める。ここには曲名も歌詞も書かない。すべて曲の時刻 t から計算するので、途中から始めても同じ絵になる。
import * as T from 'three';
const BASE = new URL('../bg/', import.meta.url).href, INFO = await fetch(BASE + 'cards.json').then(r => r.json());
export const NAMES = ['gather', 'isles', 'planet', 'still', 'sunset', 'shadows', 'door', 'elders', 'dawn', 'road', 'run', 'palace', 'hostage', 'wedding', 'rain', 'flood', 'akane', 'lastsun', 'hero'];
const ART = { run: 'road' }; // 同じ絵を別の動きで使う場面
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, out = x => 1 - (1 - clamp(x)) ** 3;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? .15 : 1, IN = 1.2, LEN = 2.4; // 場面の IN 秒前から LEN 秒かけて切り替える
let seed = 11; const R = (a = 0, b = 1) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const picture = async (f, mip = false) => {
  const r = await fetch(BASE + f); if (!r.ok) throw new Error(`背景の絵を読めませんでした（${f}）`);
  const t = new T.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply', imageOrientation: 'flipY', colorSpaceConversion: 'none' })); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.needsUpdate = true; return t;
};
const PRE = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
// 層：描く順、カメラからの距離、上下の揺れ、横の流れ、現れる時にどこから来るか（上下）
const LAYER = { sky: [0, 130, 0, 0, 0], clouds: [3, 60, 0, .5, 0], upper: [4, 36, .10, 0, 9], planet: [5, 28, .06, 0, -13], back: [5, 30, .03, 0, 0], far: [6, 22, .05, .12, 0], road: [7, 21, 0, 0, -2], plaza: [7, 21.1, .04, 0, -6], door: [7, 21, .03, 0, -4], step: [7.4, 20, .08, 0, -3], folk: [8, 20.5, 0, 0, 0], side: [8.2, 21.6, .04, 0, -5], left: [9, 15.9, .05, 0, -5], right: [9.1, 15.9, .05, 0, -5], choir: [10, 18.4, 0, 0, 0], stop: [12, 16, 0, 0, -3], near: [14, 11, .04, .10, 0], front: [15, 9.1, 0, 0, 0] };
const VH = 2 * Math.tan(Math.PI / 6), PIVOT = { planet: [0, 9.95, -20], left: [-3.6, -.9, -8], right: [3.7, -1.1, -9.5] };

// 小さな絵をまとめて1回で描く
class Batch {
  constructor(par, map, cap, order, cols, rows, w = 1, h = 1, foot = false) {
    const g = new T.PlaneGeometry(w, h); if (foot) g.translate(0, h / 2, 0); this.col = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.cell = new T.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute('col', this.col); g.setAttribute('cell', this.cell);
    this.mat = new T.ShaderMaterial({ ...PRE, side: T.DoubleSide, uniforms: { map: { value: map }, grid: { value: new T.Vector2(1 / cols, 1 / rows) } }, vertexShader: 'attribute vec4 col;attribute vec2 cell;uniform vec2 grid;varying vec2 u;varying vec4 c;void main(){u=(uv+cell)*grid;c=col;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D map;varying vec2 u;varying vec4 c;void main(){gl_FragColor=texture2D(map,u)*c;}' });
    this.m = new T.InstancedMesh(g, this.mat, cap); this.m.frustumCulled = false; this.m.renderOrder = order; this.cap = cap; this.cols = cols; this.rows = rows; this.n = 0; par.add(this.m);
  }
  start() { this.n = 0; }
  // a が不透明さ。add を付けると光として足す
  put(x, y, z, sx, sy, rot, cell, r, g, b, a, add) { if (this.n >= this.cap || a < .004) return; const c = Math.cos(rot), s = Math.sin(rot), e = this.m.instanceMatrix.array, i = this.n * 16; e[i] = c * sx; e[i + 1] = s * sx; e[i + 2] = e[i + 3] = 0; e[i + 4] = -s * sy; e[i + 5] = c * sy; e[i + 6] = e[i + 7] = 0; e[i + 8] = e[i + 9] = 0; e[i + 10] = 1; e[i + 11] = 0; e[i + 12] = x; e[i + 13] = y; e[i + 14] = z; e[i + 15] = 1; this.tail(cell, r, g, b, a, add); }
  // 地面に寝かせる。上端が手前を向く
  lay(x, y, z, w, l, cell, a) { if (this.n >= this.cap || a < .004) return; const e = this.m.instanceMatrix.array, i = this.n * 16; e.fill(0, i, i + 16); e[i] = w; e[i + 6] = l; e[i + 9] = 1; e[i + 12] = x; e[i + 13] = y; e[i + 14] = z; e[i + 15] = 1; this.tail(cell, 0, 0, 0, a); }
  tail(cell, r, g, b, a, add) { const n = this.n++, k = this.col.array; k[n * 4] = r * a; k[n * 4 + 1] = g * a; k[n * 4 + 2] = b * a; k[n * 4 + 3] = add ? 0 : a; this.cell.array[n * 2] = cell % this.cols; this.cell.array[n * 2 + 1] = this.rows - 1 - Math.floor(cell / this.cols); }
  end() { this.m.count = this.n; this.m.visible = this.n > 0 && !!this.mat.uniforms.map.value; if (this.n) this.m.instanceMatrix.needsUpdate = this.col.needsUpdate = this.cell.needsUpdate = true; }
}
// 光の粒・円い太陽・三日月・尾
const GLOW = 0, DISC = 1, MOON = 2, TAIL = 3;
function lightTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 127); g.addColorStop(0, '#fff'); g.addColorStop(.10, '#fffd'); g.addColorStop(.22, '#fff5'); g.addColorStop(.5, '#fff1'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(384, 128, 120, 0, 7); x.fill(); x.beginPath(); x.arc(640, 128, 120, 0, 7); x.fill(); x.fillStyle = '#7e8083'; x.beginPath(); x.arc(640, 128, 121, 0, 7); x.arc(596, 150, 104, 0, 7, true); x.fill('evenodd'); x.globalCompositeOperation = 'source-over';
  const l = x.createLinearGradient(768, 0, 1024, 0); l.addColorStop(0, '#fff0'); l.addColorStop(.85, '#fffb'); l.addColorStop(1, '#ffff'); x.fillStyle = l; x.beginPath(); x.moveTo(772, 128); x.lineTo(1000, 104); x.arc(1000, 128, 23, -1.5, 1.5); x.closePath(); x.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.premultiplyAlpha = true; return t;
}

export function createWorld(sc, rd, PART_COLOR) {
  const rig = new T.Group(); sc.add(rig); const lt = lightTex(), back = new Batch(sc, lt, 260, 2, 4, 1), mid = new Batch(sc, lt, 260, 13.5, 4, 1), props = new Batch(sc, null, 90, 13, 8, 2), folk = new Batch(sc, null, 24, 8.5, 8, 2, 1, 1.25, true), batches = [back, mid, props, folk];
  const common = Promise.all([picture('props.webp', true), picture('dancers.webp', true)]).then(([a, b]) => { props.mat.uniforms.map.value = a; folk.mat.uniforms.map.value = b; });
  const plane = new T.PlaneGeometry(1, 1), uni = { mapA: { value: null }, mapB: { value: null }, w: { value: 0 }, k: { value: new T.Vector3(1, 1, 1) } }; // uni は指揮者の絵にも使う
  const PART = ['T1', 'T2', 'Bar', 'Bs'], spot = PART.map((_, k) => { const a = (k - 1.5) * .225; return [Math.sin(a) * 9, 5.4 - Math.abs(k - 1.5) * .3, -Math.cos(a) * 9 - .5]; });
  const edge = PART.map((n, k) => { const e = new T.Mesh(new T.TorusGeometry(1, .022, 6, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: PART_COLOR[n], transparent: true, depthWrite: false })); e.position.set(spot[k][0], spot[k][1] - .02, spot[k][2]); e.scale.z = .75; e.renderOrder = 10.8; sc.add(e); return e; });

  // ---------- 場面の絵の出し入れ ----------
  const store = new Map();
  function load(name) {
    if (store.has(name)) return store.get(name); const art = ART[name] || name, inf = INFO[art], s = { name, cards: {}, ready: false, tex: [] }; store.set(name, s);
    s.done = (async () => {
      const get = async (f, m) => { const t = await picture(`${art}/${f}.webp`, m); s.tex.push(t); return t; };
      const [man, men] = await Promise.all([get('man', true), inf.men ? get('men', true) : null, common, ...Object.entries(inf.layers).map(async ([n, [x0, y0, x1, y1]]) => {
        const key = n.replace(/\d$/, ''), [order, D, amp, dx, from] = LAYER[key], H = VH * D, W = H * inf.aspect, map = await get(n), mat = new T.ShaderMaterial({ ...PRE, uniforms: { map: { value: map }, k: { value: new T.Vector3(1, 1, 1) }, a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D map;uniform vec3 k;uniform float a;varying vec2 u;void main(){vec4 c=texture2D(map,u);gl_FragColor=vec4(c.rgb*k,c.a)*a;}' });
        const m = new T.Mesh(plane, mat), g = new T.Group(); m.scale.set((x1 - x0) * W, (y1 - y0) * H, 1); let px = ((x0 + x1) / 2 - .5) * W, py = (.5 - (y0 + y1) / 2) * H; const cx = px, cy = py; if (PIVOT[key]) { const v = new T.Vector3(...PIVOT[key]).applyMatrix4(rig.matrixWorld.clone().invert()); px = v.x / -v.z * D; py = v.y / -v.z * D; m.position.set(cx - px, cy - py, 0); }
        m.renderOrder = order; g.position.set(px, py, -D); g.visible = false; g.add(m); rig.add(g); s.cards[n] = { g, m, mat, x: px, y: py, order, amp, dx, from, ph: order * 1.7 + (key === 'right' ? 2 : 0) };
      })]);
      s.man = man; if (men) s.crowd = new Batch(sc, men, 30, 11, 4, inf.men === 4 ? 4 : 2, inf.men === 4 ? .66 : .62, 1.2);
      for (const t of s.tex) { if (store.get(name) !== s) return; rd.initTexture(t); await new Promise(r => setTimeout(r, 12)); } s.ready = true; // 1枚ずつ送って、コマ落ちを防ぐ
    })(); s.done.catch(() => { if (store.get(name) === s) store.delete(name); drop(s); }); return s;
  }
  function drop(s) { for (const o of Object.values(s.cards)) { rig.remove(o.g); o.mat.dispose(); } if (s.crowd) { sc.remove(s.crowd.m); s.crowd.m.geometry.dispose(); s.crowd.mat.dispose(); s.crowd.m.dispose(); } for (const t of s.tex) { t.dispose(); t.image?.close?.(); } }
  const keep = names => { for (const [n, s] of store) if (!names.includes(n) && s.ready) { store.delete(n); drop(s); } };

  // ---------- めくれる空のページ ----------
  const page = new T.Mesh(new T.PlaneGeometry(76, 92, 90, 90), new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, uniforms: { s0: { value: 60 }, a: { value: 1 } }, vertexShader: `uniform float s0;varying float g,h;varying vec2 q;void main(){vec2 p=position.xy;q=p;h=p.y;float s=(p.x+p.y)*.7071,t=(p.x-p.y)*.7071,d=s-s0,z=0.;g=0.;const float r=3.8;if(d>0.){g=d/r;if(g<3.1416){s=s0+r*sin(g);z=r*(1.-cos(g));}else{s=s0-(d-3.1416*r);z=2.*r+.06*(d-3.1416*r);g=3.1416;}}gl_Position=projectionMatrix*modelViewMatrix*vec4((s+t)*.7071,(s-t)*.7071,z,1.);}`, fragmentShader: `uniform float a,s0;varying float g,h;varying vec2 q;float inside(vec2 p,float w){vec2 e=vec2(38.,46.)-abs(p);return smoothstep(-w,w,min(e.x,e.y));}void main(){float y=clamp((h+2.)/42.,0.,1.);vec3 f=mix(mix(vec3(.87,.69,.57),vec3(.90,.60,.49),smoothstep(0.,.42,y)),vec3(.56,.31,.51),smoothstep(.40,1.,y));vec3 b=vec3(.89,.77,.66)*(.80+.20*smoothstep(1.6,3.1,g));b=mix(vec3(.98,.92,.84),b,inside(q+sign(q)*.45,.12));float s=(q.x+q.y)*.7071,t=(q.x-q.y)*.7071,m=2.*s0+11.94-s;f*=1.-.34*inside(vec2(m+t,m-t)*.7071+vec2(1.2,1.2),2.6);gl_FragColor=vec4(g>1.5708?b:f*(1.-.22*g),a);}` })); page.position.set(0, 0, -70); page.renderOrder = 1; page.visible = false; rig.add(page);
  // ---------- 光る五線の道 ----------
  const roadAt = u => [mix(-5.2, 5.2, u), 2.15 + .95 * Math.sin(u * Math.PI * 2 - .5), -7.2 - 1.6 * Math.sin(u * Math.PI)], staff = (() => { const p = [], uu = [], ix = [], n = 90; for (let l = 0; l < 5; l++) for (let i = 0; i <= n; i++) { const u = i / n, [x, y, z] = roadAt(u), o = (l - 2) * .11, b = p.length / 3; p.push(x, y + o - .014, z, x, y + o + .014, z); uu.push(u, u); if (i < n) ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('q', new T.Float32BufferAttribute(uu, 1)); g.setIndex(ix); const m = new T.Mesh(g, new T.ShaderMaterial({ ...PRE, side: T.DoubleSide, uniforms: { h: { value: 0 }, a: { value: 1 } }, vertexShader: 'attribute float q;varying float v;void main(){v=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float h,a;varying float v;void main(){float b=smoothstep(h+.10,h,v)*(.45+.55*smoothstep(h-.5,h,v))*a;gl_FragColor=vec4(vec3(1.,.90,.62)*b,b*.35);}' })); m.renderOrder = 12.8; m.visible = false; m.frustumCulled = false; sc.add(m); return m; })();

  // ---------- 動く物の持ち場 ----------
  const ISLE = [[-3.3, .2, -8.5, 1.9, 2.6], [3.4, .5, -9.5, 1.9, 2.5], [.6, 10.6, -24, 3.2, 4.2]];
  const shards = many(84, i => { const [x, y, z, r, h] = ISLE[i % 3], f = R() ** 1.4, a = R(0, 6.28), q = r * (1 - f) * R(.3, 1); return { to: [x + Math.cos(a) * q, y - f * h, z + .4], a: R(0, 6.28), r: R(3, 7), dy: R(-3, 4), at: (i % 3) * 1.15 + Math.floor(R(0, 4)) * .5, s: (i % 3 === 2 ? 1.5 : .75) * R(.6, 1.1), c: Math.floor(R(0, 8)), w: R(-3, 3) }; });
  const birds = many(12, () => ({ y: R(7.5, 12.5), z: R(-24, -12), v: R(.5, .9), p: R(0, 30), s: R(.5, .85), f: R(5, 8) })), spark = many(70, () => ({ x: R(-1, 1), y: R(), z: R(-20, -6), p: R(), v: R(.05, .13), s: R(.10, .22) }));
  const FOLK = [[-.6, -6.6], [.55, -8.2], [-.35, -10.6], [.7, -13], [-.7, -15.5], [.2, -18], [-.5, -21], [.6, -24]], rise = many(110, i => { const [x, z] = FOLK[i % 8]; return { x, z, tx: x + R(-4.6, 4.6), y: R(8, 17), at: R(), s: R(.16, .30), p: R(0, 6) }; }), night = many(120, () => ({ x: R(-.31, .31), y: R(.03, .56), p: R(0, 6), s: R(1.2, 2.6), at: R() }));
  const walls = [-1, 1].flatMap(s => [[-.95, -.07, .05, 1.7, 3], [-.30, -.07, .3, 1.25, 7], [.95, .23, .05, 1.45, 11]].map(([x, y, z, k, c]) => [s * (5 + x), .57 + z, -13.44 - y, k, c + (s > 0 ? 2 : 0)])), meteors = many(44, i => ({ at: i < 6 ? 0 : (i - 6) * .19, a: R(.42, 2.72), v: R(9, 13), s: R(.7, 1.2) })), ember = many(34, () => ({ p: R(), x: R(-1, 1), v: R(.12, .25), s: R(.10, .2) }));
  const motes = many(40, () => ({ x: R(-1, 1), y: R(), p: R(), v: R(.02, .05), s: R(.08, .16) })), drift = many(26, i => { const z = -R(3, 26); return { x: (i % 2 ? 1 : -1) * R(.07, .25) * (8 - z), z, p: R(0, 6), s: R(.22, .38), at: R(.15, .85) }; });
  // 曲ごとの場面の動き（雨・花びら・太陽・走る線など）
  const rain = many(110, () => ({ x: R(-1, 1), z: R(-15, -2), p: R(), v: R(1.2, 1.9), s: R(.7, 1.3) })), petal = many(70, () => ({ x: R(-1, 1), z: R(-16, -3), p: R(), v: R(.05, .11), s: R(.10, .19), w: R(0, 6), c: Math.floor(R(0, 3)) })), streak = many(46, () => ({ a: R(0, 6.283), p: R(), v: R(.7, 1.3), s: R(.6, 1.3) })), foam = many(50, () => ({ z: R(-20, -2), p: R(), v: R(.10, .22), s: R(.6, 1.4), y: R(0, .1) }));
  const sunAt = (x, y, r, c, a, glow = 2.3) => { back.put(x, y, -95, r * glow, r * glow, 0, GLOW, c[0], c[1] * .8, c[2] * .7, a * .5, true); back.put(x, y, -95, r, r, 0, DISC, c[0], c[1], c[2], a); };
  const starsFx = (t, al) => { if (al > .01) for (const o of night) back.put(o.x * 188, 2.9 + o.y * 188, -180, o.s, o.s, 0, GLOW, 1, .95, .85, al * (.6 + .4 * Math.sin(t * 1.7 + o.p)), true); };
  const birdsFx = (t, a, n) => { for (let i = 0; i < n; i++) { const b = birds[i], u = (t * b.v * .06 + b.p) % 1, d = i % 2 ? 1 : -1; props.put(d * mix(-9, 9, u), b.y + Math.sin(t * .7 + b.p) * .3, b.z, b.s * d, b.s, 0, 8 + (Math.sin(t * b.f + b.p) > 0 ? 0 : 1), 1, .97, .92, a * smooth(u * 8) * smooth((1 - u) * 8)); } };
  const rainFx = (t, a, n, slant, c = [.8, .88, 1]) => { for (let i = 0; i < n; i++) { const o = rain[i], u = (o.p + t * o.v) % 1; mid.put(o.x * 7.5 - slant * u * 4, 11 - u * 13, o.z, 1.0 * o.s, .045, -Math.PI / 2 - slant * .3, TAIL, c[0], c[1], c[2], a * .42); } };
  const sparkFx = (t, a, n, c, wide = 4.6) => { for (let i = 0; i < n; i++) { const o = spark[i], u = (o.p + t * o.v) % 1; mid.put(o.x * wide, u * 9 - .5, o.z, o.s, o.s, 0, GLOW, c[0], c[1], c[2], a * Math.sin(u * Math.PI) * .7, true); } };
  const streakFx = (t, a, n, c) => { for (let i = 0; i < n; i++) { const o = streak[i], u = (o.p + t * o.v) % 1, r = 1.5 + u * u * 9, l = (1 + u * 4) * o.s; mid.put(Math.cos(o.a) * r * .75, 3.4 + Math.sin(o.a) * r, -6, l, .05 + .05 * u, o.a, TAIL, c[0], c[1], c[2], a * Math.sin(u * Math.PI) * .5 * calm, true); } };
  const PETAL = [[1, .72, .78], [1, .95, .9], [1, .86, .6]];
  const petalFx = (t, a, n, cols = PETAL) => { for (let i = 0; i < n; i++) { const o = petal[i], u = (o.p + t * o.v) % 1, c = cols[o.c % cols.length]; mid.put(o.x * 5.5 + Math.sin(t * .9 + o.w) * .5, 10 - u * 11.5, o.z, o.s, o.s * (.55 + .45 * Math.sin(t * 3 + o.w)), t * .7 + o.w, DISC, c[0], c[1], c[2], a * smooth(u * 10) * smooth((1 - u) * 6) * .9); } };
  const white = [1, 1, 1], tint = (s, r, g, b) => { s.k[0] = r; s.k[1] = g; s.k[2] = b; };
  const FX = {
    gather(c) { // 石のかけらが、1音ごとに島へ集まる
      const { s, a, card } = c; [['left', .4], ['right', 1.5], ['upper', 2.6]].forEach(([n, d]) => card(n, smooth((s - d) / 2.2))); for (const o of shards) { const q = clamp((s - o.at + .9) / 1.9), e = q * q * (3 - 2 * q), w = 1 - e, an = o.a + w * 2.6, f = Math.min(1, q * 5) * (1 - smooth((s - o.at - 1.8) / 1.2)); props.put(o.to[0] + Math.cos(an) * o.r * w, o.to[1] + (o.dy + Math.sin(an) * 1.6) * w, o.to[2] + w * 2, o.s, o.s, o.w * w, o.c, 1, 1, 1, f * a); }
    },
    isles(c) { const { t, a, cue, power } = c; const n = 4 + Math.round(power * 8);
      for (let i = 0; i < n; i++) { const b = birds[i], u = (t * b.v * .06 + b.p) % 1, d = i % 2 ? 1 : -1; props.put(d * mix(-9, 9, u), b.y + Math.sin(t * .7 + b.p) * .3, b.z, b.s * d, b.s, 0, 8 + (Math.sin(t * b.f + b.p) > 0 ? 0 : 1), 1, .97, .92, a * smooth(u * 8) * smooth((1 - u) * 8)); }
      for (let i = 0; i < 12 + power * 34; i++) { const o = spark[i], u = (o.p + t * o.v) % 1; mid.put(o.x * 4.6, u * 9 - .5, o.z, o.s, o.s, 0, GLOW, 1, .82, .5, a * Math.sin(u * Math.PI) * .7, true); }
      const [c0, c1 = c0 + 8] = cue; if (c0 !== undefined && t > c0 - .8 && t < c1 + 1.6) { const u = clamp((t - c0) / (c1 - c0) * 1.04 - .02), al = a * smooth((t - c0 + .8) / .8) * (1 - smooth((t - c1) / 1.4)), [x, y, z] = roadAt(u), [x2, y2] = roadAt(Math.min(1, u + .01)), sl = Math.atan2(y2 - y, x2 - x); staff.visible = al > .01; staff.material.uniforms.h.value = u; staff.material.uniforms.a.value = al; props.put(x, y + .52 + .05 * Math.abs(Math.sin(t * Math.PI * 1.5)), z + .1, 1.25, 1.25, sl, 10, 1, 1, 1, al); for (let i = 1; i < 14; i++) { const v = u - i * .035; if (v < 0) break; const [px, py, pz] = roadAt(v); mid.put(px, py + ((i * 37) % 5 - 2) * .11, pz, .42, .42, 0, GLOW, 1, .86, .5, al * (1 - i / 14), true); } } },
    planet(c) { // 逆さまでも踊る丸い星。空のページがめくれて夜になる
      const { t, s, a, S, cue, beat, power } = c, o = S.cards.planet; if (o) { o.g.rotation.z = -s * .05 * calm; o.g.scale.setScalar(1 + .012 * calm * Math.sin(beat.phase * Math.PI)); }
      const q = clamp((t - (cue[0] ?? c.t0 + 6)) / 3.4), e = q * q * (3 - 2 * q); page.visible = q < 1; page.material.uniforms.s0.value = mix(61, -62, e); page.material.uniforms.a.value = calm < 1 ? a * (1 - q) : a; page.material.depthWrite = true;
      for (let i = 0; i < 10 + power * 40; i++) { const b = spark[i], an = b.x * 3.14 + t * .12, r = 4.6 + b.y * 2.2; mid.put(Math.cos(an) * r, 9.95 + Math.sin(an) * r, -18, b.s * 1.5, b.s * 1.5, 0, GLOW, 1, .8, .45, a * (.35 + .65 * Math.abs(Math.sin(t * 2 + b.p * 20))) * .8, true); } },
    still(c) { // すべて止まり、太陽と月だけが拍ごとに空を回る
      const { s, a, S } = c, n = Math.floor(s) + smooth((s - Math.floor(s)) / .35), st = S.cards.stop; if (st) st.g.position.y -= (1 - out((s + .6) / 1.6)) * 3;
      for (let i = 0; i < 20; i++) { const u = ((i / 20 + n * .05) % 1) * Math.PI * 2, al = smooth((Math.sin(u) + .12) / .14) * a; if (al < .01) continue; const x = -Math.cos(u) * 21, y = 14 + Math.sin(u) * 31; if (i % 2) back.put(x, y, -90, 5.6, 5.6, -.5, MOON, .86, .88, .91, al); else { back.put(x, y, -90, 14, 14, 0, GLOW, 1, .74, .4, al * .35, true); back.put(x, y, -90, 7, 7, 0, DISC, .95, .77, .55, al); } }
      for (let i = 0; i <= 40; i++) { const u = i / 40 * Math.PI; back.put(-Math.cos(u) * 21, 14 + Math.sin(u) * 31, -91, .7, .7, 0, GLOW, 1, .86, .6, a * .6, true); } },
    sunset(c) { // 日が沈み、影が歩き去り、人は灯りになって星へ昇る
      const { t, p, a, S, power, beat } = c, y = mix(7.5, -13, smooth(p * 1.05)), dusk = smooth((p - .35) / .6); back.put(0, y, -95, 60, 60, 0, GLOW, 1, .45, .25, a * .55 * (1 - dusk * .8), true); back.put(0, y, -95, 28, 28, 0, DISC, 1, mix(.70, .48, dusk), mix(.54, .34, dusk), a); tint(S, mix(1, .50, dusk), mix(1, .46, dusk), mix(1, .72, dusk));
      for (const o of night) { const al = a * dusk * smooth((mix(.35, 1, power) * 1.25 - o.at) / .25) * (.6 + .4 * Math.sin(t * 1.7 + o.p)); back.put(o.x * 188, 2.9 + o.y * 188, -180, o.s, o.s, 0, GLOW, 1, .95, .85, al, true); }
      if (S.cards.folk) S.cards.folk.al = 1 - smooth((p - .38) / .3); // 影：太陽を背に手前へのび、足元を離れて歩く
      for (let i = 0; i < 8; i++) { const [x, z] = FOLK[i], q = clamp((p - .10 - i * .045) / .5), w = Math.floor(t * 1.0 + i) % 2 ? 1 : -1; folk.lay(clamp(x * 1.25, -.74, .74), -.40 + i * .002, z + .1 + q * (-3.2 - z), .82 * w, mix(1.6, 2.7, q), (i * 3 + Math.floor(t)) % 16, a * .85 * smooth(p * 12) * (1 - smooth((q - .8) / .2))); }
      for (const o of rise) { const q = clamp((p - .22 - o.at * .5) / .34), e = 1 - (1 - q) ** 2; if (q <= 0) continue; mid.put(mix(o.x, o.tx, e) + Math.sin(t * .8 + o.p) * .15, -.1 + o.y * e, o.z, o.s, o.s, 0, GLOW, 1, mix(.62, .9, e), mix(.28, .75, e), a * smooth(q * 6) * mix(1, .55 + .45 * Math.sin(t * 2 + o.p), e) * mix(.6, 1, power), true); } },
    shadows(c) { // 踊るのは影だけ。たいまつが流れ星になる
      const { t, s, a, cue, beat, power } = c, hop = Math.abs(Math.sin(beat.phase * Math.PI)), n = Math.floor(s), fl = .85 + .15 * Math.sin(t * 9) * Math.sin(t * 5.3); const ring = many(13, i => ({ an: i / 13 * 6.283 + .15 - s * .22, i })).sort((x, y) => Math.sin(y.an) - Math.sin(x.an));
      for (const { an, i } of ring) folk.put(Math.cos(an) * 1.95, -.27 + hop * (i % 2 ? .16 : .05), -13 - Math.sin(an) * 1.65, (n + i) % 2 ? 1.3 : -1.3, 1.3, 0, (i * 5 + (n >> 1)) % 16, 0, 0, 0, a);
      for (const [x, y, z, k, ce] of walls) folk.put(x, y + hop * .06, z, ((n + ce) % 2 ? 1 : -1) * k, k * (.96 + .06 * fl), 0, (ce + (n >> 1)) % 16, 0, 0, 0, a * .88);
      mid.put(0, .55, -12.9, 7 * fl, 6 * fl, 0, GLOW, 1, .48, .16, a * .55, true); mid.put(0, .3, -12.9, 1.7 * fl, 2.6 * fl, 0, GLOW, 1, .75, .35, a, true); for (const o of ember) { const u = (o.p + t * o.v) % 1; mid.put(o.x * u * 2.6, .4 + u * 7, -12.8, o.s, o.s, 0, GLOW, 1, .55, .2, a * (1 - u) * smooth(u * 8), true); }
      const c0 = cue[0]; if (c0 !== undefined) for (const o of meteors) { const q = (t - c0 - o.at) / 1.7; if (q <= 0 || q >= 1) continue; const d = o.v * (1 - (1 - q) ** 1.6) * 1.15, x = Math.cos(o.a) * d * .72, y = .9 + Math.sin(o.a) * d * 1.05, al = a * smooth(q * 8) * (1 - smooth((q - .6) / .4)) * mix(.55, 1, power), l = 4.2 * o.s * (1 - q * .4), an = Math.atan2(Math.sin(o.a) * 1.05, Math.cos(o.a) * .72); back.put(x - Math.cos(an) * l * .47, y - Math.sin(an) * l * .47, -14, l, .5 * o.s, an, TAIL, 1, .62, .38, al, true); back.put(x, y, -14, 1.3 * o.s, 1.3 * o.s, 0, GLOW, 1, .82, .55, al, true); } },
    door(c) { // 闇の扉が、拍ごとに少しずつ閉まる
      const { t, s, p, a, S, T1 } = c, n = Math.max(2, Math.round((T1 - c.t0) * .93)), g = clamp((Math.floor(s) + smooth((s - Math.floor(s)) / .4)) / n) * 5, i = Math.min(4, Math.floor(g)), op = 1 - g / 5; for (let k = 0; k < 6; k++) { const o = S.cards['door' + k]; if (o) o.al = k === i ? 1 : k === i + 1 ? smooth(g - i) : 0; }
      const l = mix(.30, 1.12, op); tint(S, l, l, l); if (S.cards.near) S.cards.near.dim = .32; mid.put(0, 7.2, -12.4, 13 * (.5 + op * .5), 15 * (.5 + op * .5), 0, GLOW, .45, .62, .95, a * (.12 + .5 * op), true); mid.put(0, 4.4, -12.2, 12 * op, 3.4, 0, GLOW, .7, .82, 1, a * op * .6, true);
      for (const o of motes) { const u = (o.p + t * o.v) % 1; mid.put(o.x * (1.2 + (1 - o.y) * 2.4), 1 + u * 9, -10, o.s, o.s, 0, GLOW, .75, .86, 1, a * Math.sin(u * Math.PI) * op * .8, true); } },
    elders(c) { // 街が沈み、灯りが1つずつ消え、最後は指揮棒の先だけが残る
      const { t, p, a, S, power } = c, d = 1 - smooth((p - .84) / .11); for (const [n, r, y] of [['left', .10, .9], ['right', -.12, 1.0], ['back', 0, .5]]) { const o = S.cards[n]; if (!o) continue; o.g.position.y -= y * smooth(p); o.g.rotation.z = r * smooth(p); o.al = 1 - smooth((p - .62) / .3); } const w = mix(1, .55, smooth(p)) * d; tint(S, w, w, w); S.dark = d;
      for (const o of drift) { const al = a * d * (1 - smooth((p - o.at) / .06)) * mix(.45, 1, power), y = -1.45 + Math.sin(t * .9 + o.p) * .02, x = o.x + Math.sin(t * .2 + o.p) * .2; mid.put(x, y, o.z, o.s, o.s, 0, GLOW, 1, .62, .26, al, true); mid.put(x, y - .22, o.z, o.s * .55, o.s * 2.4, 0, GLOW, 1, .45, .16, al * .4, true); } },
  };
  Object.assign(FX, {
    dawn(c) { // 夜明け前。星が消え、月が沈み、日がのぼる
      const { t, p, a, S, power } = c, k = smooth(p * 1.2); tint(S, mix(.40, 1, k), mix(.45, 1, k), mix(.74, 1, k)); starsFx(t, a * (1 - k)); back.put(-8, mix(17, 3, p), -90, 5.5, 5.5, -.5, MOON, .9, .92, 1, a * (1 - k * .85));
      const r = smooth((p - .45) / .5); sunAt(7, mix(-9, 3.5, r), 9, [1, .78, .52], a * r); sparkFx(t, a * (1 - k * .7), 14 + power * 20, [.8, .9, 1]); if (p > .55) birdsFx(t, a * smooth((p - .55) / .1), 6); },
    road(c) { const { t, a, power } = c; back.put(-13, 27, -95, 46, 46, 0, GLOW, 1, .95, .8, a * .35, true); birdsFx(t, a, 5 + Math.round(power * 7)); sparkFx(t, a, 10 + power * 26, [1, .9, .6]); }, // 朝の大路。鳥と光の粒
    run(c) { const { t, a, S, power } = c; tint(S, .56, .63, .74); rainFx(t, a, 110, .9); streakFx(t, a * mix(.5, 1, power), 30, [.8, .9, 1]); }, // 雨の中を矢のように走る
    palace(c) { // 暴君の広間。かがり火がゆれ、言い争うほど赤くなる
      const { t, p, a, S, beat, power, who: [me, king], duet } = c, heat = duet ? king * (.75 + .25 * Math.sin(t * 1.7)) : smooth(p * 1.3) * (.5 + .5 * Math.sin(t * .35)), fl = .9 + .1 * Math.sin(t * 9) * Math.sin(t * 5.3); tint(S, fl * (1 + .14 * heat + .05 * me), fl * (1 - .18 * heat + .07 * me), fl * (1 - .16 * heat + .12 * me));
      if (me > .01) { mid.put(0, 7.5, -8, 13, 13, 0, GLOW, 1, .96, .82, a * me * .16, true); for (let i = 0; i < 5; i++) back.put((i - 2) * 2.6, 9, -40, 1.6, 30, (i - 2) * .07, TAIL, 1, .95, .8, a * me * .06, true); } /* メロスが歌う間は、正面から白い光が差す。王が歌う間は、かがり火が赤く大きくなる */
      back.put(0, 15.5, -52, 16, 16, 0, GLOW, .6, .7, 1, a * .3 * (.7 + .3 * Math.sin(t * .8)), true); for (const n of ['near', 'far']) if (S.cards[n]) S.cards[n].dim = .45; /* 足元の雲は暗いもやに */
      for (let i = 0; i < 34; i++) { const o = ember[i], u = (o.p + t * o.v) % 1, sx = i % 2 ? 1 : -1, z = -5.3 - (i % 4 >> 1) * 8.8; mid.put(sx * 2.45 + o.x * u * .6, .4 + u * 5, z, o.s, o.s, 0, GLOW, 1, .55, .2, a * (1 - u) * smooth(u * 8) * mix(.5, 1, power), true); }
      for (const [x, z] of [[-2.45, -5.3], [2.45, -5.3], [-2.65, -14.1], [2.65, -14.1]]) { const r = 3.2 * fl * (1 + .7 * heat); mid.put(x, .4, z, r, r, 0, GLOW, 1, .5 - .15 * heat, .18 - .08 * heat, a * (.35 + .25 * heat), true); } },
    hostage(c) { // 約束の3日。日が3度めぐり、残りの日を数える灯りが消えていく
      const { t, p, a, S, who: [me, nun] } = c, day = clamp(p, 0, .9999) * 3, u = day % 1, li = Math.sin(u * Math.PI), dk = smooth(li / .5); tint(S, mix(.42, 1, dk), mix(.42, .96, dk), mix(.62, .94, dk));
      sunAt(-Math.cos(u * Math.PI) * 19, 1 + li * 24, 6, [1, .62, .34], a * smooth(li / .25)); starsFx(t, a * (1 - dk));
      for (let i = 0; i < 3; i++) { const on = 1 - smooth((day - i - .82) / .16); mid.put((i - 1) * 1.1, 13.2, -24, 1.5, 1.5, 0, GLOW, 1, .7, .35, a * on * (.7 + .3 * Math.sin(t * 2.2 + i)), true); }
      { const r = 3.2 * (1 + .9 * nun); mid.put(0, 5.3, -22.4, r, r, 0, GLOW, 1, .72, .4, a * (.28 + .4 * nun) * (.6 + .4 * Math.abs(Math.sin(t * 1.3))), true); } /* セリヌンティウスが歌う間は、塔の窓の灯りが大きくなる */
      if (me > .01) { sparkFx(t, a * me, 16, [1, .82, .5]); back.put(0, 20, -90, 60, 60, 0, GLOW, 1, .8, .55, a * me * .14, true); } }, /* メロスが歌う間は、空が明るみ光の粒が舞う */
    wedding(c) { // 婚礼。花びらが舞い、鐘が光り、終わりに灯りがのぼる
      const { t, p, a, S, beat, power } = c, k = smooth((p - .72) / .26); tint(S, 1, mix(1, .80, k), mix(1, .76, k)); back.put(-12, 24, -95, 44, 44, 0, GLOW, 1, .86, .6, a * .35 * (1 - k), true);
      petalFx(t, a, 26 + Math.round(power * 44)); mid.put(-1.9, 4.5, -15, 3, 3, 0, GLOW, 1, .85, .45, a * .4 * (1 - beat.phase), true);
      for (const o of rise) { const q = clamp((k - o.at * .6) / .4), e = 1 - (1 - q) ** 2; if (q <= 0) continue; mid.put(mix(o.x, o.tx, e) + Math.sin(t * .8 + o.p) * .15, .4 + o.y * e, o.z * .6 - 4, o.s, o.s, 0, GLOW, 1, .78, .42, a * smooth(q * 6) * (.6 + .4 * Math.sin(t * 2 + o.p)) * mix(.6, 1, power), true); } },
    rain(c) { const { t, p, a, S } = c, k = smooth((p - .72) / .28); tint(S, mix(.92, 1.12, k), mix(.92, 1.1, k), mix(.96, 1.04, k)); rainFx(t, a * (1 - k * .75), 90, .25); back.put(0, 14, -95, 40, 40, 0, GLOW, 1, .92, .75, a * .45 * k, true); }, // 雨の朝の別れ。終わりに雨が上がる
    flood(c) { // 濁流。横なぐりの雨、流れる白波、いなびかり
      const { t, a, S } = c, n = Math.floor(t / 6.3), tk = n * 6.3 + 1.2 + (n * 37 % 10) * .3, fl = (t > tk ? Math.exp(-(t - tk) * 7) : 0) * calm; tint(S, 1 + fl * 1.3, 1 + fl * 1.4, 1 + fl * 1.5); rainFx(t, a, 110, 1.2, [.75, .9, .9]);
      for (const o of foam) { const u = (o.p + t * o.v) % 1; mid.put(mix(-9, 9, u), -1.42 + o.y, o.z, 1.6 * o.s, .07, 0, TAIL, .85, .95, .9, a * Math.sin(u * Math.PI) * .5); } },
    akane(c) { // 茜の空の峠。大きな夕日が少しずつ沈み、走るほど線が流れる
      const { t, p, a, S, cue, power } = c, run = cue[0] === undefined ? .45 : .25 + .75 * smooth((t - cue[0]) / 4); const g = end < 1e8 ? clamp(t / end) : p; /* 夕日は曲全体でゆっくり沈む（同じ曲でこの場面に戻っても続きから） */ sunAt(3, mix(9.5, -1.5, g), 17, [1, .5, .26], a); tint(S, 1, mix(1, .84, g), mix(1, .88, g));
      streakFx(t, a * run * mix(.5, 1, power), 46, [1, .8, .55]); sparkFx(t, a, 10 + power * 24, [1, .6, .3]); },
    lastsun(c) { // 沈みかけの太陽。街の後ろで、沈みきらずに光りつづける
      const { t, p, a, S, beat, power, who: [stop, me], duet } = c, y = mix(6.5, 1.2, smooth(p)), pu = 1 + .03 * Math.sin(beat.phase * Math.PI) * calm, cool = duet ? stop * (1 - me) : 0, hot = duet ? me : 0; sunAt(1.2, y, 40 * pu * (1 + .1 * hot), [1, .62, .28], a, 2); tint(S, mix(1, .8, cool), mix(1, .86, p) * mix(1, .84, cool), mix(1, .82, p) * mix(1, .96, cool) + .04 * cool); /* 止める声の間は景色が冷め、メロスが歌う間は太陽の光が強まる */
      for (let i = 0; i < 12; i++) { const an = i / 12 * 6.283 + t * .04; back.put(1.2 + Math.cos(an) * 26, y + Math.sin(an) * 26, -94, 52, 3.4, an, TAIL, 1, .7, .35, a * (.10 + .12 * hot) * (1 - .6 * cool) * mix(.5, 1, power), true); }
      for (const o of motes) { const u = (o.p + t * o.v) % 1; mid.put(o.x * 5, 1 + u * 9, -9, o.s, o.s, 0, GLOW, 1, .7, .35, a * Math.sin(u * Math.PI) * .7, true); } },
    hero(c) { // 歓喜の広場。夕暮れの色から晴れた空へ。紙吹雪と鳩
      const { t, p, a, S, cue, power } = c, k = cue[0] === undefined ? smooth((p - .5) / .15) : smooth((t - cue[0] + 1) / 6); tint(S, mix(.92, 1.05, k), mix(.56, 1.03, k), mix(.50, 1, k));
      sunAt(-6, mix(1.5, 30, k), 12, [1, mix(.55, .95, k), mix(.3, .8, k)], a * (1 - k * .6)); petalFx(t, a * mix(.35, 1, k), 30 + Math.round(power * 40), [[1, .84, .4], [1, .97, .92], [1, .7, .74]]); birdsFx(t, a * k, 12);
      for (let i = 0; i < 9; i++) { const an = -1.9 + i * .1 + Math.sin(t * .1 + i) * .03; back.put(-6 + Math.cos(an) * -30, 30 + Math.sin(an) * 30, -94, 70, 5, an, TAIL, 1, .95, .75, a * k * .07, true); }
      const e = smooth((p - .86) / .12); if (e > 0) for (const o of rise) { const q = clamp((e - o.at * .5) / .5), g = 1 - (1 - q) ** 2; if (q > 0) mid.put(mix(o.x, o.tx, g), .4 + o.y * g, o.z * .6 - 4, o.s, o.s, 0, GLOW, 1, .85, .5, a * smooth(q * 6) * mix(.6, 1, power), true); } },
  });
  const OUT_AT = [.46, .64, .78, .30]; // 老人の灯りが消える順
  function crowd(c, voice) { const { S, a, p, beat } = c, B = S.crowd; if (!B) return; B.start(); const old = S.name === 'elders', kk = old ? (S.dark ?? 1) : 1, [r, g, b] = old ? [kk, kk, kk] : S.k.map(x => mix(1, x, .8));
    PART.forEach((n, k) => { const v = voice[n], j = clamp(1 - v.act / .4), y = Math.sin(Math.PI * j) * .16 + Math.sin(beat.phase * Math.PI) * .03 - (v.low ? .06 : 0), open = v.act < .45, d = v.low ? .5 : 1, [cx, cy, cz] = spot[k];
      if (old) { const lit = 1 - smooth((p - OUT_AT[k]) / .035), put = (row, al) => B.put(cx, cy - .13 + .70 * 1.42 + y, cz + .1, 1.42, 1.42, 0, row * 4 + k, r * d, g * d, b * d, al); put(open ? 3 : 2, a); if (lit > 0) { put(open ? 1 : 0, a * lit); mid.put(cx + .18, cy + .82 + y, cz + .5, 1.5, 1.5, 0, GLOW, 1, .6, .25, a * lit * kk * (.5 + .08 * Math.sin(c.t * 7 + k)), true); } return; }
      for (const i of [4, 5, 6, 0, 1, 2, 3]) { const bk = i > 3; B.put(cx + (bk ? (i - 5) * .46 : (i - 1.5) * .42), cy + (bk ? .26 : .03) + .48 + y, cz + (bk ? -.33 : .24), 1, 1, 0, (open ? 0 : 4) + k, r * d, g * d, b * d, a); } }); B.end(); }

  // ---------- 時刻から場面を決めて描く ----------
  let list = [{ t: 0, bg: 'isles', cue: [] }], end = 1e9, shown = null, duet = null, moments = [], kicks = [];
  /* 歌詞の山場で背景が動く。場面の色（S.k）を動かし、光を足す */
  const SPRAY = many(44, i => ({ an: i / 44 * 6.283 + R() * .2, v: R(.5, 1.25), s: R(.5, 1.1), c: i % 3 }));
  function momentFx(S, t, a) { for (const [mt, kind] of [...moments, ...kicks]) { const u = t - mt; if (u < 0 || u > 2.8) continue; const q = u / 2.8, bell = Math.sin(Math.PI * q);
    if (kind === 'flash') { const e = Math.exp(-u * 4) * calm; S.k = S.k.map(x => x * (1 + .7 * e)); mid.put(0, 4, -7, 16, 16, 0, GLOW, 1, .97, .9, a * e * .35, true); }
    else if (kind === 'dark') S.k = S.k.map((x, i) => x * (1 - (i === 2 ? .22 : .38) * bell));
    else if (kind === 'rays') for (let i = 0; i < 14; i++) { const an = i / 14 * 6.283 + u * .12; back.put(Math.cos(an) * 30, 8 + Math.sin(an) * 30, -93, 60, 3.2, an, TAIL, 1, .92, .7, a * bell * .2, true); }
    else if (kind === 'bell') { const r = 4 + u * 16; back.put(-1.9, 6, -60, r, r, 0, GLOW, 1, .9, .6, a * (1 - q) * .3, true); mid.put(-1.9, 4.5, -15, 2 + u * 3, 2 + u * 3, 0, GLOW, 1, .88, .5, a * Math.exp(-u * 2.5) * .6, true); }
    else { const e = Math.exp(-u * 3); mid.put(0, 3.6, -6.5, 5 + u * 5, 5 + u * 5, 0, GLOW, 1, .95, .8, a * e * .5, true); S.k = S.k.map(x => x * (1 + .18 * e * calm)); for (const o of SPRAY) { const g = 1 - (1 - Math.min(1, u / 1.8)) ** 2, r = (1 + g * 7.5) * o.v; mid.put(Math.cos(o.an) * r * .75, 3.6 + Math.sin(o.an) * r - 1.6 * q * q, -6, o.s, o.s, 0, GLOW, 1, [.9, .97, .75][o.c], [.5, .9, .7][o.c], a * (1 - q), true); mid.put(Math.cos(o.an) * r * .75, 3.6 + Math.sin(o.an) * r - 1.6 * q * q, -6, o.s * .35, o.s * .35, 0, DISC, 1, 1, .95, a * (1 - q) * .9); } } } }
  /* 掛け合いの曲で、いま役A・役Bがどれだけ歌っているか（0〜1）。切り替わりは1.2秒かけてなめらかに */
  const LV = { '-1': [0, 0], 0: [1, 0], 1: [0, 1], 2: [1, 1] }, whoAt = t => { if (!duet) return null; let i = -1; while (i + 1 < duet.length && duet[i + 1][0] <= t) i++; if (i < 0) return [0, 0]; const to = LV[duet[i][1]], from = i ? LV[duet[i - 1][1]] : [0, 0], k = smooth((t - duet[i][0]) / 1.2); return [mix(from[0], to[0], k), mix(from[1], to[1], k)]; };
  const at = t => { let i = 0; while (i + 1 < list.length && list[i + 1].t - IN <= t) i++; return i; };
  function draw(S, i, t, a, off, down, ctx, voice, isOld) {
    const e = list[i], t0 = e.t, T1 = list[i + 1]?.t ?? end, s = t - t0, p = clamp(s / (T1 - t0)); S.k = [1, 1, 1]; S.dark = 1; const still = S.name === 'still' ? 0 : 1;
    for (const [n, o] of Object.entries(S.cards)) { o.al = 1; o.g.position.y = o.y + (Math.sin(t * .6 + o.ph) - 1.2) * o.amp * still; o.g.position.x = o.x + Math.sin(t * .13 + o.ph) * o.dx * 3 * still; o.g.rotation.z = 0; }
    const drive = ctx.drive ?? .6, who = whoAt(t) || [0, 0], c = { ...ctx, t, s, p, a, S, t0, T1, drive, who, duet: !!duet, power: clamp((ctx.power ?? .6) * (.55 + .6 * drive)), cue: e.cue || [], card: (n, v) => { if (S.cards[n]) S.cards[n].al = v; } }; FX[S.name](c);
    momentFx(S, t, a); { const pu = 1 + .045 * drive * (1 - ctx.beat.phase) ** 2 * calm; S.k = S.k.map(x => x * pu); } /* 盛り上がる所ほど、拍に合わせて景色がわずかに明るく打つ */ crowd(c, voice);
    for (const [n, o] of Object.entries(S.cards)) { const twin = ctx.other?.cards[n], al = o.al * (n === 'sky' && isOld ? 1 : twin ? a : a), mv = twin ? 0 : (isOld ? -Math.abs(o.from) * down : o.from * off); o.g.position.y += mv * calm; o.g.visible = al > .004; o.mat.uniforms.a.value = al; o.mat.uniforms.k.value.set(...S.k).multiplyScalar(o.dim ?? 1); o.m.renderOrder = o.order + (isOld ? 0 : .3); }
  }
  return {
    rig, uni, end: () => end, kick: t => { kicks = [...kicks.slice(-3), [t, 'burst']]; },
    // 曲の場面の表を渡し、最初の2つを読み終えるまで待つ
    async prepare(scenes, length, who, mom) { duet = Array.isArray(who) && who.length ? who : null; moments = Array.isArray(mom) ? mom : []; kicks = []; list = (scenes || []).filter(s => NAMES.includes(s.bg)); if (!list.length) list = [{ t: 0, bg: 'isles', cue: [] }]; end = length || 1e9; shown = null; const a = [load(list[0].bg)]; if (list[1]) a.push(load(list[1].bg)); await Promise.all(a.map(s => s.done)); },
    render(t, ctx, voice) {
      const i = at(t), S = load(list[i].bg), next = list[i + 1] && load(list[i + 1].bg), prev = i && list[i - 1].bg !== list[i].bg ? store.get(list[i - 1].bg) : null, q = i ? clamp((t - list[i].t + IN) / LEN) : 1; for (const b of batches) b.start(); page.visible = staff.visible = false; for (const s of store.values()) { for (const o of Object.values(s.cards)) o.g.visible = false; if (s.crowd) s.crowd.m.visible = false; }
      let choir = 0; const has = s => s.crowd && s.name !== 'elders' ? 1 : 0;
      if (S.ready) { const both = q < 1 && prev?.ready; if (both) draw(prev, i - 1, t, 1 - smooth((q - .42) / .58), 0, smooth(q), { ...ctx, other: S }, voice, true); const a = both || q < 1 ? smooth(q / .6) : 1; draw(S, i, t, a, 1 - out(q), 0, { ...ctx, other: both ? prev : null }, voice, false); shown = S; choir = has(S) * a + (both ? has(prev) * (1 - a) : 0);
        uni.mapA.value = both ? prev.man : S.man; uni.mapB.value = S.man; uni.w.value = both ? smooth(q) : 1; uni.k.value.set(...S.k.map(x => mix(x, 1, .15 * S.dark))); if (q >= 1) keep([list[i].bg, next?.name]); }
      else if (shown && store.get(shown.name) === shown) { const j = list.findIndex(x => x.bg === shown.name); if (j >= 0) draw(shown, j, t, 1, 0, 0, ctx, voice, false); } // まだ読めていない時は前の場面を続ける
      edge.forEach((e, k) => { const v = voice[PART[k]]; e.material.opacity = choir; e.visible = choir > .01; e.material.color.setHex(PART_COLOR[PART[k]]).multiplyScalar(v.low ? .35 : 1); }); for (const b of batches) b.end();
    }, get now() { return shown?.name; }, has: n => !!store.get(n)?.ready,
  };
}
