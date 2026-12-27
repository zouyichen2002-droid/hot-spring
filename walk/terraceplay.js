// 石灰华台阶上才有的东西：木签、松果、敲石头、碰碎薄冰、气泡拽起来的绿柱子、埋了半截的枯树，还有泉眼换地方时说的话
import { BASE, SKY, SHADE, hex } from './glsl.js';
import { Shape, rand } from './props.js';
import { v3, m4 } from './gl.js';
import { land, clamp, smooth, fbm, EW, EH, OX, OZ, X0, Z0, CELL } from './land.js';
import { terraceScope, kind } from './terracescope.js';
import { W, H, DX } from './terrace.js';

/* ── 绿柱子 ── 从池底立到水面，顶上一小圈白石头 */
const COL_VS = BASE + `in vec4 pos; in vec4 i0, i1; uniform mat4 vp; uniform float show; out vec3 P, N; out vec4 M;
void main(){ float t = pos.y, a = pos.x, r = i1.x * mix(1.9, .62, smoothstep(0., .22, t)) * mix(1., 1.55, smoothstep(.72, .93, t)) * (1. + .16 * sin(a * 3. + i1.y) + .10 * sin(t * 13. + i1.y * 2.)); vec2 d = vec2(cos(a), sin(a)), lean = vec2(cos(i1.y), sin(i1.y)) * (.0045 * t * t + .0010 * sin(time * 1.3 + i1.y * 3.) * t); float y = t * i0.w;
  if (pos.w > .5) { r = (i1.x * 1.35 + .0008 * pos.z * (.7 + .6 * sin(a * 2. + i1.y * 5.))) * i1.w; y = i0.w + .0004 * (1. - pos.z * pos.z); } // 顶上那圈白石头：大小不一，不到水面的没有
  P = i0.xyz + vec3(d.x * r + lean.x, y, d.y * r + lean.y) * vec3(show, 1., show); N = pos.w > .5 ? normalize(vec3(d.x * pos.z * .6, 1., d.y * pos.z * .6)) : normalize(vec3(d.x, .15, d.y)); M = vec4(t, i1.z, pos.w, a); gl_Position = vp * vec4(P, 1.); }`;
const COL_FS = BASE + SKY + SHADE + `uniform vec3 eye; in vec3 P, N; in vec4 M; out vec4 o; void main(){ vec3 n = normalize(N), V = normalize(eye - P), c; float g = texture(tG, vec2(M.w * .11, M.x * .5 + M.y * 3.)).r; if (M.z > .5) c = mix(${hex('cfd2cb')}, ${hex('f2f2ec')}, g); else { c = mix(${hex('4a4c26')}, ${hex('86894a')}, g * .8 + .3 * M.x); c = mix(c, ${hex('8b8f5e')}, smoothstep(.80, .95, M.x) * .7); } o = vec4(lit(c, P, n, V, shadow(P, n), .5 + .5 * M.x, M.z > .5 ? .1 : .35, .75), 1.); }`;

/* ── 松果 ── 泡得越久裹得越厚 */
const CONE_VS = BASE + `in vec3 pos, nor; in vec4 uv; uniform mat4 vp, model; uniform float coat; out vec3 P, N; out vec4 M; void main(){ float k = texture(tG, pos.xz * 7. + pos.y * 3.).r; P = (model * vec4(pos + nor * coat * .0032 * (.5 + k), 1.)).xyz; N = mat3(model) * nor; M = vec4(uv.xyz, k); gl_Position = vp * vec4(P, 1.); }`;
const CONE_FS = BASE + SKY + SHADE + `uniform vec3 eye; uniform float coat; in vec3 P, N; in vec4 M; out vec4 o; void main(){ vec3 n = normalize(N), V = normalize(eye - P); if (dot(n, V) < 0.) n = -n; float g = texture(tG, P.xz * 23.).r, w = smoothstep(.0, .22, coat * 1.25 - .35 * M.w - .20 * (1. - M.x) - .12 * g); vec3 c = mix(${hex('4d3522')}, ${hex('9a7650')}, M.x * .7 + g * .35); c = mix(c, mix(${hex('cfcfc8')}, ${hex('f1f1ec')}, g), w); n = normalize(n + (vec3(g, texture(tG, P.zx * 31.).a, g) - .5) * .5 * w); o = vec4(lit(c, P, n, V, shadow(P, n), .42 + .58 * M.x, .25, .3 * w), 1.); }`;
function cone() { // 一片片鳞，绕着轴转着排
  const s = new Shape(), n = 84; s.tube([[0, 0, 0], [0, .03, 0], [0, .062, 0]], [.010, .014, .004], 9, 0); for (let i = 0; i < n; i++) { const t = (i + .5) / n, a = i * 2.39996, y = .002 + t * .064, R = .0215 * Math.pow(Math.sin(Math.PI * clamp(t * .84 + .12)), .75), c = Math.cos(a), d = Math.sin(a), w = .0085 * (1 - t * .55), k = s.p.length / 3, up = .004 + .006 * t; for (const [r, h, q, e] of [[.004, 0, 0, 0], [R * .75, up * .3, -w, .5], [R * .75, up * .3, w, .5], [R * 1.12, up, 0, 1], [R * .78, up * .3 - .0022, 0, .2]]) { s.p.push(c * r - d * q, y + h, d * r + c * q); s.n.push(...v3.unit([c * .5, 1, d * .5])); s.u.push(e, 0, 0, 0); } s.i.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 1, k + 4, k + 3, k + 4, k + 2, k + 3); } return s;
}

const near = (o, d, c, bt, w) => { const q = v3.sub(c, o), t = v3.dot(q, d), r = Math.hypot(...v3.sub(v3.add(o, d, t), c)); return t > 0 && t < bt + .1 && r < Math.max(w, t * .018) ? t : 0; };
export const TOP = 3; // 木签最多三根

// me：主程序里的那几样（水、画面、手记、日子……），随用随取
export function terracePlay(me) {
  const { view, props, notes } = me, { G, place } = view, s = me.s, sticks = [], K = { sticks, cone: null, chip: null, moved: 0, from: null, left: null };
  const cellOf = (x, z) => clamp(z / DX | 0, 0, H - 1) * W + clamp(x / DX | 0, 0, W - 1), grew = (x, z) => s.grew[cellOf(x, z)] * 1000, idle = (x, z) => s.edge[cellOf(x, z)] < .35, // idle：栈道边的浅沟和两头，模型里不长石头
    inside = (x, z) => x > .06 && x < 5.94 && z > .06 && z < 2.56, days = q => me.day - q.day, up = q => Math.max(0, grew(q.x, q.z) - q.g0);

  // 埋了半截的枯树：石头涨上来，把根埋掉了
  { const t = new Shape(), r = rand(61); for (const [x, z, h, w, a] of [[-1.35, .72, 2.9, .085, .5], [-2.75, 1.55, 1.7, .07, 3.6], [5.35, -.55, 2.3, .075, 1.9]]) { const y = land(x, z) - .1, p = [], q = [], n = 9, seed = r(); for (let i = 0; i <= n; i++) { const k = i / n; p.push([x + Math.cos(a) * .05 * h * k + .03 * Math.sin(k * 6 + seed * 9), y + h * k, z + Math.sin(a) * .05 * h * k]); q.push(w * (i ? i === n ? .35 : 1 - k * .35 : 1.06)); } t.tube(p, q, 11, 1, { seed: r(), lump: .06 }); for (let i = 0; i < 5; i++) { const k = .35 + .55 * r(), b = r() * 6.28, j = Math.min(n - 1, k * n | 0), c = p[j], l = .18 + .4 * r(); t.tube([c, [c[0] + Math.cos(b) * l * .5, c[1] + .03, c[2] + Math.sin(b) * l * .5], [c[0] + Math.cos(b) * l, c[1] - .03, c[2] + Math.sin(b) * l]], [.018, .012, .005], 6, 1, { seed: -.3 - r() }); } } props.add(t.mesh(G)); }

  // 木签：一头削尖，画了红线。插下去的时候红线和石面一样平
  const wood = new Shape(); wood.tube([[0, -.08, 0], [0, .0, 0], [0, .115, 0]], [.0022, .0024, .0024], 7, 2, { seed: .4 }); wood.tube([[0, .0008, 0], [0, .0042, 0]], [.0029, .0029], 8, 5, { cap: false }); wood.tube([[0, .098, 0], [0, .116, 0]], [.0031, .0031], 8, 5); const wm = wood.mesh(G), parts = Array.from({ length: TOP }, () => props.add(wm, m4.place([0, -9, 0]), { on: false, shade: 2 }));
  const conem = cone().mesh(G), CP = G.prog('cone', CONE_VS, CONE_FS), CD = G.prog('coneD', CONE_VS, 'void main(){}'); view.things.push({ shade: 2, draw(U, dark) { const c = K.cone; if (!c) return; (dark ? CD : CP).use(U, { model: c.model, coat: c.coat || 0 }); conem.draw(); } });
  const stand = () => { parts.forEach((p, i) => { const q = sticks[i]; p.on = !!q; if (q) p.model = m4.place([q.x, view.ground(q.x, q.z) - up(q) / 1000 + .0012, q.z], q.yaw); }); const c = K.cone; if (c) { const y = view.ground(c.x, c.z), a = c.yaw, X = [Math.cos(a), 0, Math.sin(a)], Y = v3.unit([-Math.sin(a) * .92, .30, Math.cos(a) * .92]), Z = v3.cross(X, Y); c.model = new Float32Array([...X, 0, ...Y, 0, ...Z, 0, c.x + Math.sin(a) * .03, y + .016 - Math.min(.06, up(c) / 1000), c.z - Math.cos(a) * .03, 1]); c.coat = 1 - Math.exp(-up(c) / 3.2); } view.stale = true; };

  // 绿柱子：三十五度到五十五度、有绿毯子、有点深的静池子里
  const p = [], ix = []; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 9; i++) { p.push(i / 9 * 6.28319, j / 10, 0, 0); if (j < 10 && i < 9) { const k = j * 10 + i; ix.push(k, k + 10, k + 1, k + 1, k + 10, k + 11); } } { const k0 = p.length / 4; for (let i = 0; i <= 12; i++) for (const e of [-1, 0, 1]) p.push(i / 12 * 6.28319, 1, e, 1); for (let i = 0; i < 12; i++) for (const e of [0, 1]) { const k = k0 + i * 3 + e; ix.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } }
  const MAX = 420, c0 = new Float32Array(MAX * 4), c1 = new Float32Array(MAX * 4), cm = G.mesh({ pos: [4, new Float32Array(p)], i0: [4, c0, 1], i1: [4, c1, 1] }, new Uint16Array(ix)), Q = G.prog('column', COL_VS, COL_FS), QD = G.prog('columnD', COL_VS, 'void main(){}'); let cols = [], count = 0; view.things.push({ shade: 2, late: true, draw(U, dark) { if (!count || me.life.show < .02) return; (dark ? QD : Q).use(U, { show: me.life.show }); cm.draw(count); } });
  const pick = k => { const a = Math.sin(k * 12.9898 + 4.1) * 43758.5453; return a - Math.floor(a); };
  function columns() { const [a, b] = view.raw; cols = []; for (let j = OZ + 2; j < OZ + H - 3; j++) for (let i = OX + 2; i < OX + W - 2; i++) { const c = j * EW + i, k = c * 4; if (a[k] < 33 || a[k] > 55 || a[k + 1] < .30 || b[k] < .45) continue; for (let q = 0; q < 3 && cols.length < MAX; q++) { let w = c * 3.1 + q * 19.3; const r = () => pick(w += 1.47), x = X0 + (i + r()) * CELL, z = Z0 + (j + r()) * CELL; if (r() > .95 * smooth(-.10, .28, fbm(x * 3.7 + 21, z * 3.7 + 4))) continue; const y = view.ground(x, z), h = view.water(x, z) - y; if (h < .013) continue; const n = cols.length * 4; const full = r() < .55; c0.set([x, y - .001, z, full ? h : h * (.35 + .5 * r())], n); c1.set([.0013 + .0021 * r() * r(), r() * 6.28, r(), full ? r() * 1.15 : 0], n); cols.push([x, z]); } } count = cols.length; if (count) { cm.put('i0', c0, count * 4); cm.put('i1', c1, count * 4); } }

  Object.defineProperties(K, Object.getOwnPropertyDescriptors({ // 有一项是现算的，不能直接 assign
    slideText: '点一下池子，把玻片插进去。烫的池子、凉的池子，都值得一试。', clothText: '点一下台阶，把黑布架在那一截上。', slideDone: '插好了。等上两三天，再点一下玻片，取出来看。',
    take: { stick: '点一下石头，把木签插下去。唇口上插一根，池底再插一根，好比着看。', cone: '点一下有水流过的石头，把松果放上去。', chip: '点一下灰白的干石头，敲一小块下来。' },
    column: (x, z, d = .05) => cols.some(c => Math.hypot(c[0] - x, c[1] - z) < d),
    // 拿着东西点了一下。返回 true：放好了；'keep'：没放成，还拿着
    lay(tool, [x, , z]) {
      if (!this.take[tool]) return false; if (!inside(x, z)) { me.say(tool === 'chip' ? '敲台阶上的石头才行。' : '放在台阶上才行。', 4); return 'keep'; } const q = notes.look(x, z);
      if (tool === 'chip') { if (q.wet || q.Z < .25) { me.say(q.wet ? '这儿还有水，石头天天在长，敲不得。找一块灰白的干石头。' : '这儿的水刚走，石头太新，里头还没住人。找一块发灰的。', 5); return 'keep'; } K.chip = { x, z, day: me.day, u: 0 }; me.sound.tone(1900, 900, .05, .16, { type: 'triangle' }); me.sound.puff('white', 'bandpass', 3200, 1200, .09, .22); if (notes.ans[10]) me.say('敲开了。断口上有一道细细的绿线。', 6); else { notes.solve(10, [1]); setTimeout(me.solved, me.still ? 0 : 900); } return true; }
      if (tool === 'stick') { if (!q.wet) { me.say('这儿没有水，石头不长了。找个有水流过的地方。', 5); return 'keep'; } if (idle(x, z)) { me.say('这儿石头几乎不长。往台阶中间挪一挪。', 5); return 'keep'; } const pool = q.deep > .010, rim = !pool && [0, 1, 2, 3, 4, 5, 6, 7].some(i => { const t = notes.look(x + Math.cos(i * .785) * .045, z + Math.sin(i * .785) * .045); return t.wet && t.deep > .010; }), gone = sticks.length >= TOP && sticks.shift(); sticks.push({ x: +x.toFixed(4), z: +z.toFixed(4), day: me.day, g0: grew(x, z), pool, on: pool ? '池底' : rim ? '唇口' : '石面', yaw: pick(x * 31 + z * 57) * 6.28 }); stand(); me.sound.tone(700, 420, .05, .16, { type: 'triangle' }); notes.cue('stick'); me.say(`${gone ? '最早那根拔出来，插到了这儿。' : `插好了，在${pool ? '池底' : rim ? '池子的唇口上' : '石面上'}。红线正好和石面一样平。`}过一周，点一下它，看埋了多深。`, 9); return true; }
      if (!q.wet || idle(x, z)) { me.say(q.wet ? '这儿石头几乎不长。往台阶中间挪一挪。' : '这儿没有水，裹不上石头。找个有水流过的地方。', 5); return 'keep'; } K.cone = { x: +x.toFixed(4), z: +z.toFixed(4), day: me.day, g0: grew(x, z), yaw: pick(x * 17 + z * 91) * 6.28 }; stand(); me.sound.dip(q.deep > .01); notes.cue('cone'); me.say('放好了。过一两周，点一下松果，看看成了什么样。', 8); return true;
    },
    hit(o, d, bt) { let best = null; sticks.forEach((q, i) => { const t = near(o, d, [q.x, view.ground(q.x, q.z) + .05, q.z], bt, .035); if (t && (!best || t < best.t)) best = { kind: 'stick', k: i, t }; }); const c = K.cone; if (c) { const t = near(o, d, [c.x, view.ground(c.x, c.z) + .02, c.z], bt, .045); if (t && (!best || t < best.t)) best = { kind: 'cone', t }; } return best; },
    at(h) { const q = h.kind === 'stick' ? sticks[h.k] : K.cone; return [q.x, 0, q.z]; },
    // 点了木签或松果
    touch(h) {
      const q = h.kind === 'stick' ? sticks[h.k] : K.cone; if (!q) return; const n = Math.round(days(q)), v = up(q), was = notes.done;
      if (h.kind === 'stick') { q.said = true; if (n < 1) return me.say('刚插下去，红线还在石面上。过一周再来看。', 5); notes.sticks(sticks.map(t => ({ days: days(t), up: up(t), pool: t.pool, on: t.on }))); if (v > 108) { sticks.splice(h.k, 1); stand(); if (notes.done === was) me.say(`插了 ${n} 天，整根都埋进石头里了。`, 7); } else if (notes.done === was) me.say(`插了 ${n} 天，红线被石头埋住了${v < 1 ? '不到 1' : ` ${Math.round(v)}`} 毫米。${n >= 5 && notes.half ? notes.half : ''}`, 8); }
      else { q.said = true; if (n < 1) return me.say('刚放下去，还是棕色的。过一两周再来看。', 5); if (n >= 7 && v >= .4) notes.solve(7, [n, v]); if (notes.done === was) me.say(v < .4 ? `泡了 ${n} 天，才蒙上薄薄一层白。再等等。` : `泡了 ${n} 天，裹上了 ${v.toFixed(1)} 毫米白石头。`, 7); if (notes.ans[7] && notes.done === was) { K.cone = null; stand(); me.say(v > 45 ? `放了 ${n} 天，整个被台阶吞进去了，挖不出来了。` : `泡了 ${n} 天，裹上了 ${v.toFixed(1)} 毫米。收起来了，想再放一个，去「手边」拿。`, 7); } }
      if (notes.done > was) me.solved(); me.badge(); me.save();
    },
    // 量水温的时候：旁边有什么；碰碎了薄冰没有
    near: p => ({ dusk: view.day[1] > .35, column: K.column(p.x, p.z), moved: K.moved, left: !K.left || K.left[clamp(p.z / DX | 0, 0, H - 1) * W + clamp(p.x / DX | 0, 0, W - 1)] }),
    poked(p) { if (!(p.ice > .4 && p.deep > .005)) return; const M = s.M, i = p.x / DX | 0, j = p.z / DX | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (j + b) * W + i + a; if (j + b >= 0 && j + b < H && i + a >= 0 && i + a < W) M[k] *= a || b ? .45 : 0; } view.fields(s); me.sound.tone(2600, 1700, .035, .10, { type: 'triangle' }); me.sound.tone(3400, 2200, .03, .07, { when: .04, type: 'triangle' }); me.dirty(); if (!K.told) { K.told = true; return '一碰就碎了，碎片沉下去了。'; } },
    scope(cv, q) { const c = me.tools.cloth, T = notes.look(q.x, q.z).T; terraceScope(cv, { film: q.film, T, seed: q.x * 3.7 + q.z, lit: !(c && Math.abs(q.x - c.x) < .36) }); const n = Math.round(days(q)), k = kind(T); return `<b>${n ? `泡了 ${n} 天` : '刚插进去'}，水温 ${Math.round(T)} 度</b>${q.film < .3 ? '几乎还是干净的，只有零星几个。再等两天。' : `${['一丛丛的针，是石头结出来的，叫文石。', '针和方块混在一块儿长，都是石头。', '一块块歪着的方块，是石头，叫方解石。'][k]}${T > 58 ? '夹在中间的细丝，是不靠光的细菌。' : T > 46 ? '橙褐的丝，是靠光过日子的细菌。' : T > 22 ? '拧着圈的绿丝，是螺旋藻一类的蓝细菌。' : ''}`}`; },
    peered(q) { const n = Math.round(days(q)), T = notes.look(q.x, q.z).T; if (n >= 2 && q.film > .3) notes.solve(8, [Math.round(T), n, kind(T)]); },
    // 等日子之前、之后
    before() { K.from = { ...s.vent }; K.wet = s.h.map((v, k) => v > 1.2e-4 && s.live[k] > .04 ? 1 : 0); },
    gone(when) {
      const a = K.from, v = s.next && s.u > .4 ? s.next : s.vent, d = a ? Math.hypot(v.x - a.x, v.z - a.z) : 0; if (d > .3) { K.moved = s.next ? me.day : Math.max(1, me.day - s.age); K.left = K.wet; notes.reveal(11); me.badge(); return `${when}泉眼把自己堵上了。水换了个口子，从${v.x > a.x ? '右' : '左'}边 ${d.toFixed(1)} 米的地方冒了出来。去看看。`; } return '';
    },
    news(L, n, when) {
      const ready = sticks.some(q => days(q) >= 5 && !q.said) ? '木签插了好几天了，点一下，看埋了多深。' : K.cone && !K.cone.said && days(K.cone) >= 7 ? '松果泡了好些天了，点一下看看。' : ''; if (ready) return when + ready;
      if (L.kind === 'season') return when + { 秋天: '天凉下来，热气看得更清楚了。台阶又高了一截。', 冬天: '雪落在干石头上，热水流过的地方一点也存不住。', 春天: '雪化了。绿的又往外铺开了一圈。', 夏天: '又是夏天。台阶和去年已经不是一个样子了。' }[me.season]; if (L.kind === 'hour') return { 傍晚: '太阳快落下去了。看看泉眼下面那些白丝，变粉了。', 中午: '太阳到顶了。凑近绿池子，看看底下立着的小柱子。' }[me.clock] || ''; return when + (n <= 1 ? '过了一夜。唇口又高了一点点，要拿木签才量得出来。' : '一周下来，唇口高了几毫米。凑近了看，池子的边不在老地方了。');
    },
    // 看见了什么，就想起要问什么
    look(q, p, d, tips, quiet) {
      const see = (c, i) => c && notes.reveal(i), col = d < .75 && K.column(p[0], p[2], .07), ice = d < 1.5 && q.wet && q.ice > .5 && q.deep > .006, str = q.wet && q.S > .3 && d < 1.4, n = [see(str, 2), see(col, 5), see(ice, 6), see(!q.wet && q.Z > .5 && d < 1.1, 10)].some(Boolean);
      if (quiet <= 0) { if (col && !tips.col) { tips.col = 1; me.say('池底立着一根根小柱子。量量它旁边的水温。', 7); } else if (str && view.day[1] > .4 && !tips.pink) { tips.pink = 1; me.say('白丝变粉了。量一下。', 6); } else if (ice && d < .8 && !tips.ice) { tips.ice = 1; me.say('水面上漂着白片。拿温度计碰一下。', 7); } else if (d < .5 && !tips.fly3 && me.life.near(p[0], p[2], .09) > 1) { tips.fly3 = 1; me.say('小黑点是水蝇。台阶上也有，待在凉一些的边上。', 6); } } return n;
    },
    tick(dt) { const c = K.chip; if (!c) { view.grit = [0, 0, 0, 0]; return; } if (me.day - c.day > 20) c.out = true; c.u = clamp(c.u + dt * (c.out ? -1 : 1) / (me.still ? .05 : .25)); view.grit = [c.x, c.z, .034, c.u]; if (c.out && !c.u) K.chip = null; },
    renew() { place.pool.x = s.vent.x; place.pool.z = s.vent.z; stand(); columns(); },
    clear() { sticks.length = 0; K.cone = K.chip = null; K.moved = 0; K.left = null; stand(); },
    get data() { const f = q => ({ x: q.x, z: q.z, day: q.day, up: +up(q).toFixed(2), pool: q.pool, on: q.on, yaw: +q.yaw.toFixed(2), said: !!q.said }); return { sticks: sticks.map(f), cone: K.cone && f(K.cone), chip: K.chip && { x: K.chip.x, z: K.chip.z, day: K.chip.day }, moved: K.moved, vent: { ...s.vent } }; },
    load(d) { const ok = q => q && isFinite(q.x + q.z + q.day + (q.up || 0)), f = q => ({ ...q, g0: -(q.up || 0), yaw: q.yaw || 0 }); for (const q of (d?.sticks || []).filter(ok).slice(0, TOP)) sticks.push(f(q)); if (ok(d?.cone)) K.cone = f(d.cone); if (ok(d?.chip)) K.chip = { ...d.chip, u: 1 }; K.moved = d?.moved || 0; if (d?.vent && Math.hypot(d.vent.x - s.vent.x, d.vent.z - s.vent.z) > .3) { K.moved = Math.max(1, me.day - s.age); notes.reveal(11); K.away = true; } stand(); }
  }));
  K.renew(); return K;
}
