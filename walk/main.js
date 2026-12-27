// 走、看、蹲、凑近；量水温；搬石头；架黑布、插玻片；等日子过去；记手记；在三个地方之间来回
import '../spring.js';
import { PLACES } from './places.js';
import { View } from './view.js';
import { Props, DECK, WALK, ROCKS } from './props.js';
import { Life } from './life.js';
import { Sound } from './sound.js';
import { v3, m4 } from './gl.js';
import { Tools, CLOTH } from './tools.js';
import { season, nextSeason, nextHail, date, nameOf, airT, degrees, snowing, freeze, thaw, HAIL, yday } from './days.js';
import { heavens, morning, nameHour, stops } from './sky.js';
import { sunlight } from './mat.js';
import { Cut } from './cut.js';
import { land, clamp, smooth, POOL, extend, EW, EH, settleIn } from './land.js';
import { duo } from './duo.js';

const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches, finger = matchMedia('(pointer: coarse)').matches;
const canvas = $('c'), sound = new Sound(), mix = (a, b, t) => a + (b - a) * t;
let older = false, place = PLACES.walk, moving = false, strip = false; // place：人在哪条泉；strip：试纸夹上了没有
let cut, s, view, props, life, notes, base, tools, kit = null, day = 0, hour = morning(0), lapse = null, tool = null, simText = null, clock = 0, playing = false, settling = 0;

// 人在哪、朝哪看。low：0 站着，1 蹲着，2 凑到跟前；want 是想要的高低。A 是凑近时盯着的那一点
const PATH = [{ x0: -6.1, x1: 7.72, z0: 3, z1: 3.8 }, { x0: 6.95, x1: 7.72, z0: -1.5, z1: 3.8 }];
const me = { x: 2.2, z: 3.12, yaw: -.6, pitch: -.40, low: 0, want: 0, A: null, ex: 2.2, ez: 3.12, go: null, stride: 0, bob: 0 };
const cam = { eye: [2.2, 1.8, 3.1], dir: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], fov: .96, lean: 0, focus: [0, 0, 0], far: false };
const rod = { on: false, tip: null, from: null, to: null, u: 1, T: 20, at: null, wait: 0 };
let hand = null, drop = null; const keys = new Set(), mouse = { x: 0, y: 0, in: false };

/* ── 走和看 ── */
const within = (w, x, z) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1, onPath = (x, z) => PATH.some(w => within(w, x, z)), onDeck = (x, z) => WALK.some(w => within(w, x, z)), clampTo = (w, x, z) => [clamp(x, w.x0, w.x1), clamp(z, w.z0, w.z1)];
const surf = (x, z) => view.inside(x, z) ? Math.max(view.ground(x, z), view.water(x, z)) : land(x, z);
// 蹲下时身子往前探，最多探出栈道三十厘米
function reachOut(x, z, yaw, d) { const X = x + Math.sin(yaw) * d, Z = z - Math.cos(yaw) * d; let best = [x, z], far = 9; for (const w of WALK) { const a = clamp(X, w.x0 - .3, w.x1 + .3), b = clamp(Z, w.z0 - .3, w.z1), q = Math.hypot(a - X, b - Z); if (q < far) { far = q; best = [a, b]; } } return best; }
// 凑近看的那一点：要在够得着的地方，也不能钻到木板底下
function keepA(p) {
  let x = clamp(p[0], -5.2, 8), z = clamp(p[2], -.8, 2.78); const dx = x - me.ex, dz = z - me.ez, d = Math.hypot(dx, dz), m = 2.75; if (d > m) { x = me.ex + dx / d * m; z = me.ez + dz / d * m; }
  if (x > 6.7 && x < 8 && me.z < 2.99) x = me.ex < 7.35 ? 6.7 : 8; const g = view.ground(x, z), w = view.water(x, z); return [x, w > g ? g + Math.min(.018, (w - g) * .5) : g, z];
}
function camera(dt) {
  const k = still ? 1 : 1 - Math.exp(-dt * 7.5); if (hand !== null && me.want > 1) me.want = 1; me.low += (me.want - me.low) * k; if (Math.abs(me.low - me.want) < .001) me.low = me.want;
  if (me.want > 1 && !me.A) { const h = hit(cam.eye, cam.dir); me.A = keepA(h && h.t < 4.5 ? h.p : [me.x + Math.sin(me.yaw) * 1.2, 0, me.z - Math.cos(me.yaw) * 1.2]); }
  const e = smooth(0, 1, Math.min(1, me.low)), n = clamp(me.low - 1), tall = DECK + mix(1.52, .5, e);
  if (me.A && me.want <= 1 && n < .004) { const q = v3.unit(v3.sub(me.A, [me.ex, tall, me.ez])); me.yaw = Math.atan2(q[0], -q[2]); me.pitch = Math.asin(q[1]); me.A = null; }
  if (!me.A) { const o = reachOut(me.x, me.z, me.yaw, .55), r = 1 - Math.exp(-dt * mix(60, 9, e)); me.ex += (mix(me.x, o[0], e) - me.ex) * r; me.ez += (mix(me.z, o[1], e) - me.ez) * r; }
  let eye = [me.ex, tall + (still ? 0 : Math.sin(me.bob * 6.28) * .011 * (1 - e)), me.ez], dir;
  if (me.A) {
    const A = me.A, v = v3.sub(eye, A), d0 = Math.hypot(...v), el = Math.atan2(v[1], Math.hypot(v[0], v[2])), az = Math.atan2(v[2], v[0]), a = mix(el, clamp(el, .55, 1.15), smooth(0, 1, n)), d = d0 * Math.pow(.125 / d0, n); if (n > 0) eye = [A[0] + Math.cos(az) * Math.cos(a) * d, A[1] + Math.sin(a) * d, A[2] + Math.sin(az) * Math.cos(a) * d];
    for (const r of props.rocks) { const c = [r.at[0], r.at[1] + r.tall / 2, r.at[2]], u = v3.sub(eye, c), l = Math.hypot(...u); if (l < r.r + .05) eye = v3.add(c, u, (r.r + .05) / l); } eye[1] = Math.max(eye[1], surf(eye[0], eye[2]) + .045); dir = v3.unit(v3.sub(A, eye)); cam.focus = [...A]; cam.far = false;
  } else { const c = Math.cos(me.pitch); dir = [Math.sin(me.yaw) * c, Math.sin(me.pitch), -Math.cos(me.yaw) * c]; }
  cam.eye = eye; cam.dir = dir; cam.right = v3.unit(v3.cross(dir, [0, 1, 0])); cam.up = v3.cross(cam.right, dir); cam.lean = me.low; const f = mix(mix(.98, .90, e), .64, n), asp = canvas.clientWidth / Math.max(1, canvas.clientHeight); cam.fov = 2 * Math.atan(Math.min(1.1, Math.max(Math.tan(f / 2), mix(.44, .30, n) / asp)));
  if (!me.A) { const h = hit(eye, dir); cam.focus = h ? h.p : v3.add(eye, dir, 6); cam.far = !h || h.t > 9; }
}
function ray(px, py) { const w = canvas.clientWidth, h = canvas.clientHeight, t = Math.tan(cam.fov / 2), x = (px / w * 2 - 1) * t * w / h, y = (1 - py / h * 2) * t; return v3.unit(v3.add(v3.add(cam.dir, cam.right, x), cam.up, y)); }
// 视线碰到的第一样东西：石头、木板、地面或水面
function hit(o, d) {
  let best = null, bt = 40; props.rocks.forEach((r, k) => { if (k === hand) return; const q = [1 / r.r, 2 / r.tall, 1 / r.r], O = v3.sub(o, [r.at[0], r.at[1] + r.tall / 2, r.at[2]]).map((v, i) => v * q[i]), D = d.map((v, i) => v * q[i]), A = v3.dot(D, D), B = v3.dot(O, D), C = v3.dot(O, O) - 1.2, S = B * B - A * C; if (S > 0) { const t = (-B - Math.sqrt(S)) / A; if (t > 0 && t < bt) { bt = t; best = { kind: 'rock', k }; } } });
  if (d[1] < -.004) {
    const t = (DECK - o[1]) / d[1]; if (t > 0 && t < bt && onDeck(o[0] + d[0] * t, o[2] + d[2] * t)) { bt = t; best = { kind: 'deck' }; }
    const low = t => o[1] + d[1] * t < surf(o[0] + d[0] * t, o[2] + d[2] * t), a = Math.max(0, ((place.top || .16) - o[1]) / d[1]), b = Math.min(40, (-.5 - o[1]) / d[1]), N = place.top ? 160 : 64; let p = a; for (let i = 1; i <= N && p <= bt; i++) { const t = a + (b - a) * i / N; if (low(t)) { let lo = p, hi = t; for (let j = 0; j < 12; j++) { const m = (lo + hi) / 2; if (low(m)) hi = m; else lo = m; } if (hi < bt) { bt = hi; best = { kind: 'ground' }; } break; } p = t; }
  }
  const h = tools.hit(o, d, bt); if (h) { best = h; bt = h.t; } const w = kit?.hit(o, d, bt); if (w) { best = w; bt = w.t; } if (best) { best.t = bt; best.p = v3.add(o, d, bt); } return best;
}
// 走到离 (x, z) 最近的地方，到了再做 act；look 是边走边看的东西
function walkTo(x, z, act, look) {
  let best = null, far = 1e9; for (const w of PATH) { const [a, b] = clampTo(w, x, z), q = Math.hypot(a - x, b - z) + .12 * Math.hypot(a - me.x, b - me.z); if (q < far) { far = q; best = [a, b]; } }
  const way = []; if (!PATH.some(w => within(w, me.x, me.z) && within(w, ...best))) way.push([clamp(me.z < 3 ? me.x : best[0], 7, 7.7), 3.3]); way.push(best); me.go = { way, act, look, low: Math.min(1, me.want), t: 0 }; me.want = Math.min(1, me.want);
}
function walk(dt) {
  let f = 0, r = 0, spin = 0; const k = c => keys.has(c); if (k('KeyW') || k('ArrowUp')) f++; if (k('KeyS') || k('ArrowDown')) f--; if (k('KeyA')) r--; if (k('KeyD')) r++; if (k('ArrowLeft') || k('KeyQ')) spin--; if (k('ArrowRight') || k('KeyE')) spin++; const busy = f || r || spin;
  if (me.A) { if (busy) { const m = Math.hypot(...v3.sub(me.A, cam.eye)) * .9 * dt, F = v3.unit([cam.dir[0], 0, cam.dir[2]]); me.A = keepA(v3.add(v3.add(me.A, cam.right, (r + spin) * m), F, f * m)); } return; }
  if (busy) me.go = null; me.yaw += spin * 1.5 * dt; const v = mix(1.35, .55, clamp(me.low)); let dx = 0, dz = 0;
  if (f || r) { const l = Math.hypot(f, r); dx = (Math.sin(me.yaw) * f + Math.cos(me.yaw) * r) / l * v * dt; dz = (-Math.cos(me.yaw) * f + Math.sin(me.yaw) * r) / l * v * dt; }
  else if (me.go) {
    const g = me.go, [x, z] = g.way[0], d = Math.hypot(x - me.x, z - me.z); g.t += dt; if (d > 1.1 || g.way.length > 1) me.want = 0; const m = Math.min(d, 1.75 * dt * Math.min(1, .3 + g.t * 2)); if (d > .004) { dx = (x - me.x) / d * m; dz = (z - me.z) / d * m; }
    if (g.look) turn(g.look, dt); else if (g.way.length > 1 && d > .3) turn([x + dx * 200, .6, z + dz * 200], dt * .6); if (d < .02) { g.way.shift(); if (!g.way.length) { me.go = null; me.want = Math.max(me.want, g.low); g.act?.(); } } label();
  }
  if (dx || dz) { const nx = me.x + dx, nz = me.z + dz, x0 = me.x, z0 = me.z; if (onPath(nx, nz)) { me.x = nx; me.z = nz; } else if (onPath(nx, me.z)) me.x = nx; else if (onPath(me.x, nz)) me.z = nz; const m = Math.hypot(me.x - x0, me.z - z0); me.stride += m; me.bob += m / 1.35; if (me.stride > .68) { me.stride = 0; sound.step(); } }
}
function turn(p, dt) { const y = Math.atan2(p[0] - cam.eye[0], -(p[2] - cam.eye[2])), d = y - me.yaw, k = 1 - Math.exp(-dt * 3.4), q = Math.atan2(p[1] - cam.eye[1], Math.hypot(p[0] - cam.eye[0], p[2] - cam.eye[2])); me.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k; me.pitch += (clamp(q, -1.2, -.1) - me.pitch) * k; }
// 滚轮或两指：往下蹲、凑近。(px, py) 是鼠标在哪，凑近时朝那边靠
function closer(d, px, py) {
  if (!playing) return; if (d) me.go = null; const was = me.want; if (place.cut && was >= 1.999 && d > 0 && hand === null && !tool) { push += d; if (push > .75) { push = 0; slice(me.A || cam.focus); } else if (!tips.push) { tips.push = 1; say('再往里推，就把它切开看。', 6); } return; } push = 0; me.want = clamp(me.want + d, 0, hand === null ? 2 : 1);
  if (me.want > 1 && d > 0 && px != null) { const h = hit(cam.eye, ray(px, py)); if (h && h.kind !== 'deck' && h.t < 5) me.A = keepA(v3.mix(me.A || keepA(cam.focus), h.p, was < 1 ? .25 : clamp(d * 1.6, 0, .6))); } label();
}
const label = () => { const t = me.want > .5 ? '站起来' : '蹲下'; if ($('low').textContent !== t) $('low').textContent = t; };

/* ── 量水温 ── */
const reachable = p => Math.hypot(p[0] - me.x, p[2] - me.z) < 2.95;
// 尖头落到 p 那里：水里插到半深，露出来的地方贴着表面
function probe(p) { rod.flies = life.near(p[0], p[2], .15); const x = p[0], z = p[2], g = view.inside(x, z) ? view.ground(x, z) : land(x, z), w = view.water(x, z); rod.from = rod.on ? rod.tip : v3.add(v3.add(cam.eye, cam.right, .25), cam.up, -.3); rod.to = [x, w > g + .001 ? g + (w - g) * .45 : g + .0012, z]; rod.tip = rod.from; rod.u = 0; rod.on = true; rod.at = null; }
function rodTick(dt) {
  if (!rod.on) return; if (rod.u < 1) {
    rod.u = Math.min(1, rod.u + dt / (still ? .05 : .42)); rod.tip = v3.mix(rod.from, rod.to, smooth(0, 1, rod.u)); rod.tip[1] += Math.sin(Math.PI * rod.u) * Math.min(.25, .03 + Math.hypot(...v3.sub(rod.to, rod.from)) * .22);
    if (rod.u >= 1) { const [x, , z] = rod.to, wet = view.inside(x, z) && view.water(x, z) > view.ground(x, z) + .001; sound.dip(wet); if (wet) view.pokes.push([x, z, .016, .0042]); rod.at = [x, z]; rod.wait = .9; $('who').textContent = '…'; }
  } else {
    const p = there(...rod.at); rod.T += (p.T - rod.T) * (1 - Math.exp(-dt * 5.5)); if (rod.wait > 0 && (rod.wait -= dt) <= 0) { rod.T = p.T; record(p); } if (p.wet && Math.random() < dt * 14) view.pokes.push([rod.at[0], rod.at[1], .010, .0007 * Math.random()]); $('deg').textContent = rod.T.toFixed(1); if (strip && p.wet && rod.wait <= 0) pads(p);
  }
  const e = smooth(0, 1, Math.min(1, me.low)); props.hold(rod.tip, v3.add([me.ex, DECK + mix(1.05, .34, e), me.ez], cam.right, .30));
}
const there = (x, z) => view.inside(x, z) ? notes.look(x, z) : (t => ({ x, z, T: t, T0: t, B: 0, U: 0, M: 0, S: 0, C: t, Z: 0, H: 0, F: 0, up: 1, wet: false, pool: 9, out: true, snow: view.air[1] > .5 }))(airNow() + 3);
const airNow = () => Math.round(airT(day) - 7 * view.day[0]), light0 = () => sunlight(Math.floor(day + 1e-6), hour) * (1 - .55 * (view.gloom || 0)); // 气温；水面上有多亮
function record(p) {
  const by = { eggs: life.eggNear(p.x, p.z), grubs: life.grubNear(p.x, p.z, .07), flies: Math.max(rod.flies || 0, life.near(p.x, p.z, .15)), dip: life.dips.some(d => Math.hypot(d.wx - p.x, d.wz - p.z) < .12), soldier: life.bigNear(p.x, p.z, .06), strip, air: airNow(), snow: view.air[1], ...kit?.near(p) }; if (!p.wet && by.snow > .5 && p.T < 7 && p.M < .3) p.snow = true;
  $('who').textContent = notes.who(p, by); const crack = kit?.poked(p); $('pads').hidden = !(strip && p.wet); if (strip && p.wet) pads(p); if (p.out) return; const was = notes.done; notes.read(p, by); if (notes.reads.length > 1) notes.cue('reads'); if (strip) notes.cue('strip');
  if (notes.done > was) solved(); else if (crack) say(crack, 6); else if (notes.odd) { notes.cue('stone'); say(notes.odd, 10); } else if (!tips.dip) { tips.dip = 1; say(finger ? '再量几处看看。两指张开，能蹲下去凑近。' : '再量几处看看。滚轮往前推，能蹲下去凑近。', 8); } else if ((place.acid || kit) && !strip && !tips.strip) { tips.strip = 1; say(kit ? '打开「手边」，夹上试纸。泉眼边量一下，下面的池子里再量一下。' : '打开「手边」，把试纸夹到温度计上，再量量看有多酸。', 8); } else if (kit) { if (notes.reads.length > 4 && !tips.stick && !kit.sticks.length) { tips.stick = 1; notes.cue('stick'); say('打开「手边」，拿根木签插在池子的唇口上，看石头一周长多高。', 8); } } else if (notes.reads.length > 5 && !tips.lift) { tips.lift = 1; notes.cue('stone'); say('岸边的碎石地上有三块石头，可以搬。', 7); }
  save(); badge(); if (!$('note').hidden) paper();
}

/* ── 石头 ── */
function pick(k) { hand = k; const r = props.rocks[k]; sound.lift(); if (r.wet) { r.wet = false; for (let i = 0; i < 5; i++) view.pokes.push([r.at[0] + (Math.random() - .5) * r.r, r.at[2] + (Math.random() - .5) * r.r, r.r * .5, .004]); stones(); } notes.cue('stone'); badge(); label(); if (!tips.put) { tips.put = tips.lift = 1; say(finger ? '搬起来了。点一下水沟，把它放进去。' : '搬起来了。点一下水沟，把它放进去。按 Esc 放回原处。', 8); } }
function put(p) {
  const k = hand, r = props.rocks[k]; if (k === null) return; let x = p[0], z = p[2]; for (let i = 0; i < 12; i++) props.rocks.forEach((o, j) => { if (j === k) return; const d = Math.hypot(x - o.at[0], z - o.at[2]), m = (r.r + o.r) * .92; if (d < m) { const a = d > .001 ? [(x - o.at[0]) / d, (z - o.at[2]) / d] : [1, 0]; x = o.at[0] + a[0] * m; z = o.at[2] + a[1] * m; } });
  const deck = onDeck(x, z); let y = DECK; if (!deck) { y = 9; for (let i = 0; i < 9; i++) { const a = i * .785, q = i < 8 ? r.r * .45 : 0; y = Math.min(y, view.ground(x + Math.cos(a) * q, z + Math.sin(a) * q)); } y -= .006; } drop = { k, from: [...r.at], to: [x, y, z], u: 0, deck }; hand = null;
}
const home = () => put(props.rocks[hand].home); // 放回原处
function rockTick(dt) {
  if (hand !== null) { const r = props.rocks[hand], q = v3.add(v3.add(v3.add(cam.eye, cam.dir, .52), cam.up, -.25), cam.right, .02); q[1] -= r.tall / 2 - Math.sin(clock * 1.6) * .004; props.move(hand, v3.mix(r.at, q, 1 - Math.exp(-dt * 12)), r.yaw + dt * .1); }
  if (!drop) return; const d = drop, r = props.rocks[d.k]; d.u = Math.min(1, d.u + dt / (still ? .05 : .46)); const u = d.u, e = smooth(0, 1, Math.min(1, u * 1.5)), up = Math.max(d.from[1], d.to[1] + .22), y = u < .55 ? mix(d.from[1], up, smooth(0, .55, u)) : mix(up, d.to[1], ((u - .55) / .45) ** 2); props.move(d.k, [mix(d.from[0], d.to[0], e), y, mix(d.from[2], d.to[2], e)], r.yaw); if (u < 1) return;
  drop = null; props.move(d.k, d.to, r.yaw); peel = null; const w = !d.deck && view.inside(d.to[0], d.to[2]) && view.water(d.to[0], d.to[2]) > view.ground(d.to[0], d.to[2]) + .004; sound.stone(w, r.r); r.wet = !d.deck; r.out = !w; if (w) for (let i = 0; i < 6; i++) { const a = i * 1.05; view.pokes.push([d.to[0] + Math.cos(a) * r.r * .9, d.to[2] + Math.sin(a) * r.r * .9, r.r * .4, .011]); } stones(); if (w && !tips.stone) { tips.stone = 1; say('水要绕开它走。等一会儿，再量量它的下游那一侧。', 8); } save();
}
const block = ([x, , z], r) => x > .05 && x < 5.95 && z > .05 && z < 2.58 ? [{ x: x / 6, y: z / 2.625, r: r * .72 / 6 }] : []; // 石头底下是圆的，挨着水底的那圈只有七成宽
// 石头动过以后，重新算水往哪流
function stones() {
  s.put(props.rocks.filter(r => r.wet).flatMap(r => block(r.at, r.r)));
  notes.odd = ''; notes.stones = props.rocks.filter((r, i) => i !== hand).map(r => ({ x: r.at[0], z: r.at[2], r: r.r })); props.rocks.forEach((r, i) => view.rocks.set(r.wet ? [...r.at, r.r * .86] : [0, 0, 0, 0], i * 4)); settling = 110;
}

/* ── 黑布和玻片 ── */
function take(t) { menu(); me.go = null; if (hand !== null) home(); tool = t; say(kit?.take[t] ? kit.take[t] : kit && t === 'cloth' ? kit.clothText : kit && t === 'slide' ? kit.slideText : t === 'cut' ? '点一下毯子，在那儿切一刀。' : t === 'grit' ? '点一下毯子，撒一小撮黑的金刚砂做记号。' : t === 'peel' ? '点一下绿的、紫的或者铁锈色的地方，用镊子拨开一小块。' : t === 'cloth' ? '点一下水沟，把黑布架在那一截上。' : place.acid ? '点一下水面，把玻片插进去。黄的、铁锈色的地方都值得一试。' : '点一下水面，把玻片插进去。白的急水里值得一试。', 8); canvas.focus({ preventScroll: true }); }
function lay(p) {
  const [x, , z] = p; if (tool === 'cut') { tool = null; return slice(p); } if (tool === 'grit') return sprinkle(p); if (tool === 'peel') return pry(p); { const t = tool, r = kit?.lay(t, p); if (r) { if (r !== 'keep') { tool = null; badge(); save(); } return; } } if (tool === 'cloth') { if (z > 2.7 || x < 0 || x > 6.2) return say(kit ? '架在台阶上才行。' : '架在水沟上才行。', 4); tool = null; const c = tools.spread(x); s.cover = c; tools.cloth.day = day; if (still) tools.lift = 0; sound.cloth(); notes.cue('cloth'); say(`盖好了。水照样流，只是没了光。等上${place.acid ? '两三周' : '一周'}，再点一下黑布，掀开看。`, 9); }
  else { if (!view.inside(x, z) || view.water(x, z) - view.ground(x, z) < .014) return say(kit ? '这儿水太浅，玻片插不住。找个深一点的池子。' : '这儿水太浅，玻片插不住。往沟中间挪一挪。', 4); tool = null; tools.dip(x, z); tools.slide.day = day; tools.slide.film = 0; for (let i = 0; i < 3; i++) view.pokes.push([x, z, .014, .004]); sound.dip(true); notes.cue('slide'); say(kit ? kit.slideDone : place.acid ? there(x, z).U > .3 ? '插好了。等上两周，再点一下玻片，取出来看。' : '插好了。过几天点一下玻片，取出来看看长了什么。' : there(x, z).T > 74 ? '插好了。等上两天，再点一下玻片，取出来看。' : '插好了。过几天点一下玻片，取出来看看长了什么。', 8); } badge(); save();
}
// 金刚砂：毯子一天长约 0.05 毫米，把它慢慢盖住；越往下，老毯子一边烂一边塌，埋得就越慢
const buried = (g, q) => { const t = Math.max(1, 47 * q.M + 1.1 + 1.6 * Math.max(q.B, q.U)), v = .055 * clamp(q.B) * (.35 + .65 * smooth(22, 45, q.T)) * (1 - smooth(70, 75, q.T)); return t * (1 - Math.exp(-v * Math.max(0, day - g.day) / t)); };
function dust() { if (place.acid || kit) return; if (!grit) { view.grit = [0, 0, 0, 0]; return; } const z = buried(grit, notes.look(grit.x, grit.z)); view.grit = [grit.x, grit.z, .026, Math.exp(-z / .22)]; }
function sprinkle(p) { const [x, , z] = p; if (!view.inside(x, z)) return say('撒在毯子上才行。', 4); const q = notes.look(x, z); if (Math.max(q.B, q.U) < .3 || q.T > 74) return say('这儿没有毯子，撒了也没用。换一块有颜色的地方。', 5); tool = null; grit = { x, z, day }; dust(); sound.dip(false); notes.cue('grit'); badge(); say('撒好了，一小圈黑的就是。过几周再来，在这儿切一刀，看它埋了多深。', 9); save(); }
// 用镊子拨开一小块，看看底下。过一天就合上了
let peel = null; function pry(p) { const [x, , z] = p; if (!view.inside(x, z)) return say('这儿没什么可拨的。', 4); const q = notes.look(x, z); if (q.pool < 1) return say('泉眼里太深，够不着。', 4); if (Math.max(q.B, q.U, q.Z, q.S) < .3) return say('这儿是白的硅，硬的，拨不动。', 4); tool = null; peel = { x, z, day, u: 0 }; sound.dip(q.wet); const was = notes.done, t = notes.peel(q); if (notes.done > was) { peel.told = true; setTimeout(() => { solved(); }, still ? 0 : 900); } else say(`拨开了。${t}`, 7); badge(); save(); }
function peelTick(dt) { if (kit) return kit.tick(dt); if (!place.acid) return; if (!peel) { view.grit = [0, 0, 0, 0]; return; } if (day - peel.day > .9) peel.out = true; peel.u = clamp(peel.u + dt * (peel.out ? -1 : 1) / (still ? .05 : .5)); view.grit = [peel.x, peel.z, .034, smooth(0, 1, peel.u)]; if (peel.out && !peel.u) peel = null; }
// 试纸：两小块，一块看多酸，一块看有多少硫化氢
const phHue = v => v < 4 ? '#e8663a' : v < 6 ? '#e9b53c' : v < 7.5 ? '#8fae3e' : '#2f7f78', gasOf = p => place.strip.gas ? place.strip.gas(p) : p.H || 0;
function pads(p) { const h = gasOf(p), k = smooth(0, 70, h), v = p.ph ?? place.strip.ph; $('ph').textContent = `酸碱 ${p.ph ? v.toFixed(1) : v}${place.strip.about ? ' 上下' : ''}`; $('phc').style.background = phHue(v); $('gas').textContent = `硫化氢 ${h < 1 ? '几乎没有' : `${Math.round(h)} 微摩尔`}`; $('gasc').style.background = `rgb(${236 - 170 * k | 0},${230 - 176 * k | 0},${214 - 176 * k | 0})`; }
// 切开看
const veil = f => { if (still) return f(); $('veil').classList.add('on'); setTimeout(() => { f(); $('veil').classList.remove('on'); }, 260); };
function slice(p) {
  const [x, , z] = p; if (cut.on || lapse) return; if (!view.inside(x, z)) return say('这儿是碎石地，切不开。找一块毯子。', 4); const q = notes.look(x, z); if (q.pool < 1) return say('泉眼里太深，切不到底。', 4); if (!q.wet && Math.max(q.B, q.U) < .2) return say('这儿是干的硅华，里头没什么。找一块有颜色的地方。', 5); const g = grit && Math.hypot(grit.x - x, grit.z - z) < .045 ? { z: buried(grit, q), days: Math.round(day - grit.day) } : null, c = tools.cloth; $('say').classList.remove('on'); quiet = 0; me.go = null;
  veil(() => { cut.open(q, { hour, day: yday(day), covered: !!c && Math.abs(x - c.x) < CLOTH.half, grit: g }); owed = 0; $('cut').hidden = false; document.body.classList.add('cutting'); $('ink').focus({ preventScroll: true }); [12, 13, 14, 15].forEach(i => notes.reveal(i)); badge(); if (g) notes.reveal(17); });
}
let owed = 0, grit = null; function leave() { // 合上切面，回到水边
  if (!cut.on) return; veil(() => { cut.on = false; $('cut').hidden = true; document.body.classList.remove('cutting'); if (owed) { for (let i = 0; i < owed * 4; i++) s.step(.25); day += owed; owed = 0; weather(); view.grow(s); bare0(); life.renew(); dust(); simText = null; } else weather(); shift(); if (me.want > 1.6) me.want = 1.75; push = 0; canvas.focus({ preventScroll: true }); save(); badge(); });
}
const inside = { gloom: () => view.gloom || 0, night: () => { owed++; }, clock: (d, h) => { hour = h; }, settle: () => { }, close: leave, shaded: d => { const was = notes.done; notes.solve(15, [Math.round(d.sec / 5) * 5, d.from, d.to, +d.z.toFixed(1)]); told(was); }, read: d => { const was = notes.done; notes.slice(d); told(was); } };
const told = was => { if (notes.done > was) { solved(); badge(); save(); } };
function uncover() { const c = tools.cloth, n = day - c.day; tools.fold(); s.cover = null; sound.cloth(); if (n >= 1) notes.bare = { x0: c.x - CLOTH.half, x1: c.x + CLOTH.half, days: n, day }; const long = place.acid ? 9 : 5; say(n >= long ? `掀开了，盖了 ${Math.round(n)} 天。${place.acid ? '量一量原来绿的地方。' : '量一量底下。'}` : n >= 1 ? `掀开了。才盖了 ${Math.round(n)} 天，盖上${place.acid ? '两三周' : '一周'}会更明显。` : '收起来了。', 8); save(); }
function peer() { // 看玻片
  if (place.acid) return peerAcid(); if (kit) { const was = notes.done; $('scope').hidden = false; $('seen').innerHTML = kit.scope($('lens'), tools.slide); $('keep').focus({ preventScroll: true }); kit.peered(tools.slide); return told(was); } const q = tools.slide, n = Math.round(day - q.day), T = there(q.x, q.z).T; $('scope').hidden = false; place.scope($('lens'), { film: q.film, T, seed: q.x * 3.7 + q.z }); $('seen').innerHTML = `<b>${n ? `泡了 ${n} 天` : '刚插进去'}，水温 ${Math.round(T)} 度</b>${q.film < .3 ? '几乎还是干净的，只有零星几个。再等两天。' : T > 74 ? '短的是杆状细菌，长的连成丝。这么烫的水里没有光合作用，它们靠溶在水里的东西过日子。' : T > 60 ? '绿的短杆是聚球藻，靠光过日子。细长的丝是别的细菌。' : T > 32 ? '绿的短杆少了，多了一节一节的粗丝，也是靠光过日子的蓝细菌。' : '凉水里来的人多，一节一节的丝占了上风。'}`; $('keep').focus({ preventScroll: true });
  if (n >= 2 && T >= 74.5) { const was = notes.done; notes.solve(6, [n, Math.round(T)]); if (notes.done > was) solved(); badge(); save(); }
}
function peerAcid() {
  const q = tools.slide, n = Math.round(day - q.day), p = there(q.x, q.z), T = p.T, c = tools.cloth, lit = !(c && Math.abs(q.x - c.x) < CLOTH.half), rust = p.H < 12 && T > 40; $('scope').hidden = false; place.scope($('lens'), { film: q.film, T, H: p.H, days: n, lit, seed: q.x * 3.7 + q.z });
  $('seen').innerHTML = `<b>${n ? `泡了 ${n} 天` : '刚插进去'}，水温 ${Math.round(T)} 度</b>${q.film < .3 ? '几乎还是干净的，只有零星几个。再等几天。' : p.H > 14 ? '短杆和连成串的，是靠硫化氢和氢气过日子的细菌。亮晶晶的小黄粒是硫磺。' : T > 56 ? n < 14 ? '先来的是杆状的细菌。铁锈还没攒起来，再泡上一阵。' : '橙色的是铁锈，一粒压着一粒。裹在里头的小圆点，是把铁变成锈的古菌。' : T > 36 && lit ? n < 8 ? '杆状的细菌先来了，零星几个绿的小球。' : `绿的小球靠光过日子，有的正一分为二。${rust && n > 13 ? '橙色的还是铁锈。' : ''}` : T < 36 && lit ? n < 10 ? '还没几样东西。紫的那种长得慢，再等等。' : '一节一节的粗丝，外头染着紫，每一节里有两团绿。' : '没有光，绿的一个也没来。'}`; $('keep').focus({ preventScroll: true });
  if (n >= 14 && T > 56 && rust && q.film > .3) { const was = notes.done; notes.solve(3, [n, Math.round(T)]); if (notes.done > was) solved(); badge(); save(); }
}
$('keep').onclick = () => { $('scope').hidden = true; canvas.focus({ preventScroll: true }); }; $('drop').onclick = () => { tools.pull(); $('scope').hidden = true; canvas.focus({ preventScroll: true }); save(); };

/* ── 等日子过去 ── */
let push = 0; function weather() { const q = season(day); s.winter = q.cold; view.air[0] = q.cold; view.air[1] = q.snow; view.air[3] = q.dry; notes.now = day; const t = `${date(day)}　${nameOf(day)}`; if ($('when').firstChild.textContent !== t) { $('when').firstChild.textContent = t; } const n = `第 ${Math.floor(day + .01) + 1} 天　${nameHour(yday(day), hour)}`; if ($('when').lastElementChild.textContent !== n) $('when').lastElementChild.textContent = n; }
// 太阳挪到这会儿该在的地方。shade：连影子和晒得到晒不到一起重算
function shift(shade = true) { const q = heavens(yday(day), hour, place.turn); view.beam = q.beam; view.day = q.day; view.torch = q.day[0] * .62; view.expo = mix(.62 - .07 * smooth(.7, .92, q.up), 1.12, q.day[0]) * (1 + .25 * q.day[1] * (1 - q.day[0])) * (place.expo || 1); view.fizz = smooth(.12, .5, light0()); if (shade) { view.aim(q.sun); view.relief(); } else view.sun = q.sun; }
function wait(kind, H) {
  if (lapse || !playing) return; menu(); if (hand !== null) home(); tool = null; me.go = null; const am = kind === 'day' && hour < morning(day) - .6, to = kind === 'hour' ? Math.round(day) + Math.floor(H / 24) : kind === 'day' ? Math.round(day) + (am ? 0 : 1) : kind === 'week' ? Math.round(day) + 7 : kind === 'hail' ? nextHail(day) : nextSeason(day).day, n = to - day;
  const h1 = kind === 'hour' ? H : (kind === 'hail' ? 15 : morning(to)) + (am ? 0 : 24), sweep = kind !== 'hour' && n > 1 && Math.abs(h1 - 24 - hour) < .6 ? 0 : 1; // 太阳要走到几点；隔好几天又是同一个钟点的，就不看它转了
  lapse = { kind, h0: hour, h1, sweep, from: day, to, t: 0, f: 0, phase: 'go', step: n <= 7 ? .25 : 1, dur: still ? .8 : kind === 'hour' ? clamp(1.6 + (H - hour) * .3, 2.4, 5) : n <= 1 ? 5 : n <= 7 ? 4 : clamp(4.5 + n / 40, 5, 10), snap: { D: s.D.slice(), T: s.T.slice(), M: s.M.slice() } }; kit?.before(); document.body.classList.add('busy'); quiet = 0; $('say').classList.remove('on');
}
// 玻片泡久了：碱泉的是一层白膜；酸泉的，铁锈慢慢糊上去
function soak() { const q = tools.slide; if (!q) return; const d = day - q.day; q.film = place.grown(d); if (place.acid) { const p = there(q.x, q.z), k = smooth(5, 24, d) * smooth(13, 5, p.H) * smooth(38, 48, p.T), y = smooth(8, 26, p.H) * .8; q.coat = [mix(.80, .46, k), mix(mix(.78, .72, y), .15, k), mix(mix(.68, .30, y), .03, k), .3 + .55 * k]; } }
function lapseTick(dt) {
  const L = lapse; L.t += dt; L.f++; const quickly = L.kind === 'hour' || L.to - L.from <= 1, redraw = () => { if (L.f % 7 === 1) view.grow(s, true); else if (L.f % 2) view.fields(s); };
  if (L.phase === 'go') {
    const u = Math.min(1, L.t / L.dur), aim = L.from + (L.to - L.from) * (u < .1 ? u * u * 5 : u > .9 ? 1 - (1 - u) ** 2 * 5 : .05 + (u - .1) * 1.125), h = L.step; let k = 0; while (day + h <= aim + 1e-6 && k++ < 14) { s.step(h); day += h; }
    if (L.to > L.from) life.show = Math.max(0, life.show - dt * 3.5); if (L.sweep) { const e = smooth(0, 1, quickly ? u : Math.min(1, u * 1.6)); hour = (L.h0 + (L.h1 - L.h0) * e) % 24; if (!still || u >= 1) shift(L.f % 4 === 1); } else hour = L.h1 % 24; soak(); weather(); if (L.to > L.from) redraw(); if (u < 1) return;
    while (day < L.to - 1e-6) { const d = Math.min(h, L.to - day); s.step(d); day += d; } day = L.to; hour = L.h1 % 24; weather(); shift(); L.t = 0; L.f = 0; if (L.to === L.from) L.f = 9; L.phase = L.kind === 'hail' ? 'storm' : 'end'; if (L.phase === 'storm') say(`${date(day)}，下午起了雷雨云。`, 4); return;
  }
  if (L.phase === 'storm') { // 冰雹：先暗下来，再砸
    const t = still ? L.t * 3 : L.t, k = smooth(1.2, 2.2, t) * smooth(6.4, 5.2, t); view.air[2] = .42 * smooth(0, 1.6, t) * smooth(8, 6.2, t); view.gloom = smooth(0, 1.6, t) * smooth(8, 6, t); tools.fall = [still ? 0 : k, 1, 0, 0]; sound.hail(k); for (let i = 0, n = Math.random() < k * dt * 60 ? 5 : 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random() * 1.6; view.pokes.push([cam.focus[0] + Math.cos(a) * r, cam.focus[2] + Math.sin(a) * r, .008, .003 + .003 * Math.random()]); }
    if (t > 3.4) { if (!L.hit) { L.hit = true; L.b = [s.B, s.U, s.M, s.F].map(a => a.slice()); } const e = smooth(3.4, 5.4, t); if (!L.over) { [s.B, s.U, s.M, s.F].forEach((a, q) => { const b = L.b[q], c = [.002, .1, .12, 0][q]; for (let i = 0; i < a.length; i++) a[i] = b[i] * (1 + (c - 1) * e); }); if (e >= 1) L.over = true; } s.water(8); redraw(); } if (t < 8) return; tools.fall = [0, 0, 0, 0]; view.air[2] = view.gloom = 0; L.phase = 'end'; L.f = 0; return;
  }
  if (L.to === L.from) L.f = 10;
  // 收尾分几帧做，免得卡一大下
  if (L.f === 1 && L.kind === 'hail') grit = null; if (L.f === 9 || L.to === L.from) dust(); if (L.f <= 6) { for (let i = 0; i < 6; i++) s.water(8); if (L.f === 6) view.fields(s); return; } if (L.f === 7) return bare0(); if (L.f === 8) { view.grow(s); return; } if (L.f === 9) { life.renew(); kit?.renew(); return; }
  lapse = null; document.body.classList.remove('busy'); if (me.A) me.A = keepA(me.A); if (rod.on && rod.at) probe([rod.at[0], 0, rod.at[1]]); simText = null; if (view.air[1] > .5) notes.cue('snow'); save(); badge(); if (!$('note').hidden) paper(); say(news(L), 11);
}
// 一块石头都没放的时候，水温本来是多少
function bare0() { base = view.raw[0].slice(); if (!place.kit && [].concat(s.stone || []).length) { const c = Object.assign(Object.create(Object.getPrototypeOf(s)), s); for (const k in c) if (ArrayBuffer.isView(c[k])) c[k] = c[k].slice(); c.put([]); for (let i = 0; i < 40; i++) c.water(8); const o = [0, 1, 2].map(() => new Float32Array(EW * EH * 4)); extend(c, o); base = o[0]; } notes.base = base; }
const newsAcid = (L, n, when) => {
  if (L.kind === 'season') return when + { 秋天: '天凉下来了，水照样冒着热气。', 冬天: '雪落在白滩上，几乎分不出来。水散热快，绿的往泉眼缩回去一截。', 春天: '雪化了。绿的又往下游铺开。', 夏天: '又是夏天。铁锈一层一层，又厚了些。' }[nameOf(day)]; if (L.kind === 'hour') return nameHour(yday(day), hour) === '中午' ? '太阳到顶了。凑近绿的垫子看，挂着一粒粒小气泡。' : ''; if (n <= 1) return when + '过了一夜。';
  const k = tools.cloth ? '黑布还盖着。' : props.rocks.some(r => r.wet && !r.out) ? '去石头背后量一量。' : ''; return when + (k || '铁锈又厚了一点点。凑近了看，小台阶挪了地方。');
};
// 回来一看，变了什么
function news(L) {
  const n = Math.round(L.to - L.from), when = `${date(day)}。`; if (L.kind === 'hail') return '藻毯几乎全打碎了，只剩白底。不到半年，它会自己长回来。';
  const gone = kit?.gone(when); if (gone) return gone;
  if (tools.slide && day - tools.slide.day >= (place.acid ? there(tools.slide.x, tools.slide.z).U > .3 ? 14 : 5 : 2) && !tools.slide.told) { tools.slide.told = true; return `${when}玻片泡了 ${Math.round(day - tools.slide.day)} 天，点一下，取出来看看。`; } if (tools.cloth && day - tools.cloth.day >= (place.acid ? 12 : 5) && !tools.cloth.told) { tools.cloth.told = true; return `${when}黑布盖了 ${Math.round(day - tools.cloth.day)} 天，点一下，掀开看看。`; }
  if (place.acid) { const say2 = newsAcid(L, n, when); if (say2) return say2; } if (kit) { const t = kit.news(L, n, when); if (t) return t; }
  if (L.kind === 'season') return when + { 秋天: '草黄了，天凉下来，沟里还是老样子地热闹。', 冬天: '雪落下来了。水面散热快，黄绿的那截往泉眼缩了回去。', 春天: '雪在化。藻毯又往下游伸出去一截。', 夏天: '又是夏天。藻毯换过好几茬，坝也不在老地方了。' }[nameOf(day)];
  if (L.kind === 'hour') return { 清早: '天亮了。', 中午: '太阳到顶了。这会儿毯子里的氧气最多。', 傍晚: '太阳快落下去了。', 半夜: '半夜了。泉水照样热着，头灯给你点上了。' }[nameHour(yday(day), hour)] || when;
  let best = null, top = 2.5; const W = 128, H = 56, { D, T, M } = L.snap, kind = k => D[k] < -.005 && M[k] > .35 && s.D[k] > .02 && s.T[k] > T[k] + 3 ? 1 : D[k] > .02 && s.D[k] < -.005 && s.M[k] > .35 ? 2 : 0;
  for (let j = 2; j < H - 2; j += 2) for (let i = 2; i < W - 2; i += 2) { const x = (i + .5) / W * 6, z = (j + .5) / H * 2.625; if (Math.hypot(x - me.x, z - me.z) > 3.4) continue; const c = [0, 0, 0]; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) c[kind((j + b) * W + i + a)]++; for (const q of [1, 2]) if (c[q] * (q === 1 ? 1.4 : 1) > top) { top = c[q] * (q === 1 ? 1.4 : 1); best = [q, x, z]; } }
  if (!best) return n > 1 ? when + '这一周变化不大，凑近了才看得出来。' : when + '过了一夜。'; const a = Math.atan2(best[1] - me.x, me.z - best[2]) - me.yaw, d = Math.atan2(Math.sin(a), Math.cos(a)), side = Math.abs(d) > 2 ? '你身后' : d < -.35 ? '你左边' : d > .35 ? '你右边' : '你正前方'; return when + (best[0] === 1 ? `${side}有一块厚毯塌了，热水漫了过去。` : `${side}有一块毯子新顶出了水面。`);
}
let kept = 0; function restart() { // 从头来：重新放水，回到七月一日
  say('正在重新放水…', 9); toggle(false); setTimeout(() => { const f = place.make().settle(place.days); peel = null; for (const k in f) if (ArrayBuffer.isView(f[k]) && s[k]) s[k].set(f[k]); s.level = f.level; s.seed = f.seed; if (place.kit) for (const k of ['vent', 'next', 'u', 'age', 'last', 'moved', 'day', 'stir']) s[k] = f[k]; s.cover = null; kit?.clear(); tools.fold(); tools.pull(); grit = null; dust(); tool = null; if (hand !== null) hand = null; props.rocks.forEach((r, i) => { r.wet = false; r.out = true; props.move(i, [...r.home]); }); day = 0; hour = morning(0); rod.on = false; rod.at = null; props.stick.on = false; weather(); shift(); stones(); settling = 0; for (let i = 0; i < 40; i++) s.water(8); view.fields(s); bare0(); view.grow(s); life.renew(); kit?.renew(); simText = null; kept = 0; save(); badge(); say(`七月一日。${place.name}回到了一开始的样子。`, 7); }, 60);
}

/* ── 点一下、拖一下 ── */
function tap(px, py) {
  if (menuOpen()) return menu(); if (!playing || lapse || !$('scope').hidden) return; const h = hit(cam.eye, ray(px, py)); if (!h || h.t > 25) return; const p = h.p, far = Math.min(...PATH.map(w => { const [a, b] = clampTo(w, p[0], p[2]); return Math.hypot(a - p[0], b - p[2]); }));
  if (h.kind === 'deck' && hand === null) return walkTo(p[0], p[2]); if ((h.kind === 'cloth' || h.kind === 'slide') && hand === null) { const act = h.kind === 'cloth' ? uncover : peer; return reachable(p) || h.kind === 'cloth' && Math.abs(p[0] - me.x) < 1.6 ? act() : walkTo(p[0], p[2], act, p); } if (kit && /stick|cone/.test(h.kind) && hand === null && !tool) { const at = kit.at(h), act = () => kit.touch(h); return reachable(at) ? act() : walkTo(at[0], at[2], act, p); } if (h.kind === 'cloth') return say('黑布架在这儿，石头放不下去。', 4); if (h.kind === 'rock') { if (hand !== null || tool) return; const at = props.rocks[h.k].at; return reachable(at) ? pick(h.k) : walkTo(at[0], at[2], () => pick(h.k), at); }
  const act = () => hand !== null ? put(p) : tool ? lay(p) : probe(p); if (reachable(p)) { me.go = null; return act(); } if (far > 2.9) return say('那儿离栈道太远，够不着。', 3); walkTo(p[0], p[2], act, p);
}
function drag(dx, dy) { me.go = null; const t = 2 * Math.tan(cam.fov / 2) / canvas.clientHeight; if (me.A) { const d = Math.hypot(...v3.sub(me.A, cam.eye)), F = v3.unit([cam.dir[0], 0, cam.dir[2]]); me.A = keepA(v3.add(v3.add(me.A, cam.right, -dx * t * d), F, dy * t * d / Math.max(.35, -cam.dir[1]))); } else { me.yaw -= dx * t * 1.05; me.pitch = clamp(me.pitch + dy * t * 1.05, -1.35, .75); } }
const P = new Map(); let pinch = 0, moved = 0, t0 = 0;
canvas.addEventListener('pointerdown', e => { canvas.focus({ preventScroll: true }); sound.start(); if (e.button === 2) { if (hand !== null) home(); tool = null; return; } try { canvas.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { moved = 0; t0 = e.timeStamp; } else { moved = 99; const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
canvas.addEventListener('pointermove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = e.pointerType === 'mouse'; const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (!playing) return;
  if (P.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 7) { drag(dx, dy); canvas.classList.add('grab'); } } else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 20 && d > 20) closer(Math.log(d / pinch) * 1.05, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; if (me.A) drag(dx / 2, dy / 2); }
});
const lift = e => { if (!P.delete(e.pointerId)) return; canvas.classList.remove('grab'); if (e.type === 'pointerup' && !P.size && moved <= 7 && e.timeStamp - t0 < 600) tap(e.clientX, e.clientY); if (P.size) { moved = 99; pinch = 0; } };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { mouse.in = false; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); closer(clamp(-e.deltaY * (e.deltaMode === 1 ? 33 : 1) * (e.ctrlKey ? .012 : .0021), -.35, .35), e.clientX, e.clientY); }, { passive: false });
addEventListener('keydown', e => {
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; if (cut.on) return e.code === 'KeyM' ? $('snd').click() : cut.key(e); if (e.code === 'Escape' && !$('scope').hidden) return $('keep').click(); if (e.code === 'Escape' && (tool || menuOpen())) { tool = null; quiet = .01; return menu(); } if (e.code === 'KeyT') return $('later').click(); if (e.code === 'KeyF') return $('hand').click(); if (e.code === 'KeyN') return toggle(); if (e.code === 'KeyM') return $('snd').click(); if (e.code === 'Escape') { if (!$('note').hidden) return toggle(false); if (hand !== null) return home(); me.want = me.want > 1 ? 1 : 0; return label(); }
  if (e.target instanceof Element && e.target.closest('button,a')) return; if (e.code === 'Space' || e.code === 'KeyC') { e.preventDefault(); if (!e.repeat) $('low').click(); } else if (e.code === 'Enter') { e.preventDefault(); if (!e.repeat) tap(canvas.clientWidth / 2, canvas.clientHeight / 2); } else if (e.code === 'Equal' || e.code === 'NumpadAdd') closer(.2); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') closer(-.2); else if (/^(Arrow\w+|Key[WASDQE])$/.test(e.code)) { keys.add(e.code); mouse.in = false; mouse.key = true; e.preventDefault(); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

/* ── 字和按钮 ── */
const tips = {}, seen = {}; let quiet = 0; function say(t, sec = 6) { $('say').textContent = t; $('say').classList.add('on'); quiet = sec; }
function badge() { $('book').firstElementChild.textContent = `${notes.done}/${notes.ask.length}`; $('book').classList.toggle('new', notes.open.some((o, i) => o && !notes.ans[i] && !seen[i])); }
function solved() { const g = notes.got; notes.got = []; sound.jot(); say(g.length > 1 ? `手记补上了 ${g.length} 条。打开看看。` : `手记补上了一条：${notes.ask[g[0]].q}`, 7); if (notes.done === notes.ask.length) setTimeout(() => { const t = others().find(p => !far('done', p.id)); say(`${{ 11: '十一', 12: '十二', 18: '十八' }[notes.ask.length]}条都记下了。${t ? `${t.name}那边也去看看。` : '再蹲一会儿也行。'}`, 9); }, 7500); else if (place.id !== 'walk') { if (notes.done > 2 && Object.values(elsewhere).some(r => r.length) && !tips.cross) { tips.cross = 1; setTimeout(() => say('打开手记，几个地方能对着看了。', 9), 7500); } } else if (notes.ans.slice(0, 12).every(Boolean) && !tips.cut) { tips.cut = 1; setTimeout(() => say('水边的都弄明白了。打开「手边」，把毯子切开看看。', 10), 7500); } else if (notes.ans.slice(0, 6).every(Boolean) && !tips.time) { tips.time = 1; setTimeout(() => say('六条老问题都有答案了。试试「等一等」，让日子往前走。', 10), 7500); } }
// 别处的存档：不写 k 就问去过没有；reads 量过的数；done 是不是全记下了
let elsewhere = {}; const others = () => Object.values(PLACES).filter(p => p !== place), menuOpen = () => ['waits', 'things', 'spots'].some(k => !$(k).hidden);
function far(k, id) { let d = null; try { d = JSON.parse(localStorage.getItem(PLACES[id].store)); } catch { } return k === 'reads' ? d?.reads || [] : k === 'done' ? !!d?.ans?.length && d.ans.every(Boolean) : !!d; }
function save() { try { simText ||= freeze(s, place.parts); const q = tools.slide, c = tools.cloth; localStorage.setItem('hotspring.at', JSON.stringify({ at: place.id, strip })); localStorage.setItem(place.store, JSON.stringify({ v: 2, ...notes.data, day, hour: +hour.toFixed(2), grit, sim: simText, rocks: props.rocks.map((r, i) => i === hand || drop?.k === i ? null : { at: r.at.map(v => +v.toFixed(4)), yaw: +r.yaw.toFixed(3), wet: r.wet }), cloth: c && { x: c.x, day: c.day }, slide: q && { x: q.x, z: q.z, day: q.day }, ...(kit && { kit: kit.data }) })); } catch { } }
// 打开、收起两个小菜单
function menu(id) { for (const [k, b] of [['waits', 'later'], ['things', 'hand'], ['spots', 'trip']]) { const v = k === id && $(k).hidden; $(k).hidden = !v; $(b).setAttribute('aria-expanded', v); } if (id === 'waits' && !$(id).hidden) { stops(yday(day), hour).forEach((q, i) => { $('h' + i).textContent = `到${q[0]}`; }); $('w3').firstChild.textContent = `等到${nextSeason(day).name}`; $('w3').lastElementChild.textContent = date(nextSeason(day).day); $('w4').hidden = !place.hail; $('w2').lastElementChild.textContent = place.week; $('w4').lastElementChild.textContent = `${date(nextHail(day))}，藻毯会被打碎`; } if (id === 'spots' && !$(id).hidden) others().forEach((p, i) => { $('p' + i).firstChild.textContent = p.name; $('p' + i).lastElementChild.textContent = p.blurb; }); if (id === 'things' && !$(id).hidden) { $('t1').firstChild.textContent = tools.cloth ? '收起黑布' : '黑布'; $('t1').lastElementChild.textContent = tools.cloth ? '掀开，看看底下' : `架在${kit ? '台阶' : '水沟'}上，挡住太阳`; $('t2').firstChild.textContent = tools.slide ? '取出玻片' : '玻片'; $('t2').lastElementChild.textContent = tools.slide ? '拿到显微镜底下看' : '插进水里，看会长出什么'; $('t4').lastElementChild.textContent = grit ? `上回撒的，过了 ${Math.round(day - grit.day)} 天` : '撒在毯子上做记号，看它长多快'; $('t3').hidden = $('t4').hidden = !place.cut; $('t6').hidden = !place.acid && !kit; $('t6').firstChild.textContent = kit ? '敲开看' : '拨开看'; $('t6').lastElementChild.textContent = kit ? '敲一小块干石头，看看里头' : '用镊子拨开一小块，看看底下'; $('t7').hidden = $('t8').hidden = !kit; if (kit) { const L = kit.sticks, c = kit.cone; $('t7').lastElementChild.textContent = L.length ? `插着 ${L.length} 根，最早的 ${Math.round(day - L[0].day)} 天了` : '插进石头，量它长得多快'; $('t8').firstChild.textContent = c ? '看看松果' : '松果'; $('t8').lastElementChild.textContent = c ? `泡了 ${Math.round(day - c.day)} 天` : '放进水里，看它变成石头'; } $('t5').firstChild.textContent = strip ? '取下试纸' : '试纸'; $('t5').lastElementChild.textContent = strip ? '不量酸碱了' : '夹在温度计上，量有多酸'; ['slide', 'cloth', 'cut', 'grit', 'stick', 'cone', 'chip'].forEach(k => notes.cue(k)); badge(); } }
$('later').onclick = () => { if (!lapse) menu('waits'); }; $('hand').onclick = () => { if (!lapse) menu('things'); }; [0, 1, 2].forEach(i => { $('h' + i).onclick = () => { const q = stops(yday(day), hour)[i]; wait('hour', q[1]); }; }); $('w1').onclick = () => wait('day'); $('w2').onclick = () => wait('week'); $('w3').onclick = () => wait('season'); $('w4').onclick = () => wait('hail');
const reach = (p, act) => { menu(); canvas.focus({ preventScroll: true }); reachable(p) ? act() : walkTo(p[0], p[2], act, p); }; $('t1').onclick = () => tools.cloth ? reach([tools.cloth.x, 0, 1.6], uncover) : take('cloth'); $('t3').onclick = () => take('cut'); $('t4').onclick = () => take('grit'); $('t6').onclick = () => take(kit ? 'chip' : 'peel'); $('t7').onclick = () => take('stick'); $('t8').onclick = () => kit.cone ? reach([kit.cone.x, 0, kit.cone.z], () => kit.touch({ kind: 'cone' })) : take('cone'); $('t5').onclick = () => { strip = !strip; menu(); canvas.focus({ preventScroll: true }); $('pads').hidden = true; if (strip && rod.on && rod.at) record(there(...rod.at)); else if (strip) say('试纸夹上了。点一下水面。', 5); save(); }; $('t2').onclick = () => tools.slide ? reach([tools.slide.x, 0, tools.slide.z], peer) : take('slide');
function toggle(v = $('note').hidden) { $('note').hidden = !v; $('book').setAttribute('aria-expanded', v); if (v) { paper(); notes.open.forEach((o, i) => { if (o) seen[i] = 1; }); $('shut').focus({ preventScroll: true }); } else canvas.focus({ preventScroll: true }); badge(); }
function paper() { $('qs').innerHTML = notes.ask.map((a, i) => notes.open[i] || notes.ans[i] ? `<li class="${notes.ans[i] ? 'done' : ''}"><h3>${a.q}</h3><p>${notes.ans[i] ? a.a(notes.ans[i]) : notes.hint(i)}</p>${notes.ans[i] && a.small ? `<small>${a.small}</small>` : ''}</li>` : '<li class="blank"><h3>还没想到要问什么</h3></li>').join(''); $('none').hidden = notes.reads.length > 0; duo($('duo'), { ...elsewhere, [place.id]: notes.reads }); notes.map($('map'), { x: me.x, z: me.z, yaw: me.yaw }); }
$('low').onclick = () => { closer(me.want > .5 ? -2 : 1 - me.want); canvas.focus({ preventScroll: true }); }; $('book').onclick = () => toggle(); $('shut').onclick = () => toggle(false); $('snd').onclick = () => { sound.start(); sound.set(!sound.on); $('snd').textContent = sound.on ? '声音开' : '声音关'; $('snd').setAttribute('aria-pressed', sound.on); };
let sure = 0; $('wipe').onclick = () => { clearTimeout(sure); if (!sure) { $('wipe').textContent = others().some(p => far('', p.id)) ? '三个地方一起擦掉？再点一下' : '真的擦掉？再点一下'; sure = setTimeout(() => { sure = 0; $('wipe').textContent = '擦掉，从头来'; }, 4000); return; } sure = 0; $('wipe').textContent = '擦掉，从头来'; if (lapse || moving) return; try { others().forEach(p => localStorage.removeItem(p.store)); } catch { } elsewhere = {}; notes.across = []; notes.wipe(); for (const k in seen) delete seen[k]; restart(); };
$('go').onclick = () => { sound.start(); playing = true; $('start').classList.add('off'); setTimeout(() => { $('start').hidden = true; }, still ? 0 : 700); document.body.classList.add('play'); canvas.focus({ preventScroll: true }); say(day > 0 ? `${date(day)}，第 ${Math.floor(day + .01) + 1} 天。${place.id === 'walk' ? '' : `你在${place.name}。`}手记还在，接着看吧。` : notes.reads.length ? older ? '手记还在。这回日子能往前走了，试试「等一等」。' : '手记还在，接着看吧。' : '点一下水面，量量水温。', 9); };

/* ── 每一帧 ── */
const project = p => { const q = m4.apply(view.vp, p); return q[3] > 0 ? [(q[0] * .5 + .5) * canvas.clientWidth, (.5 - q[1] * .5) * canvas.clientHeight, q[3]] : null; };
function overlay() { // 温度计旁边的字、鼠标下面的小圈
  const W = canvas.clientWidth, H = canvas.clientHeight, g = $('tag'), q = rod.on && rod.at && project(rod.tip); g.hidden = !(q && q[0] > -40 && q[0] < W + 40 && q[1] > -40 && q[1] < H + 40);
  if (!g.hidden) { const w = g.offsetWidth, h = g.offsetHeight, x = q[0] + 22 + w < W - 8 ? q[0] + 22 : q[0] - w - 22; const X = clamp(x, 8, Math.max(8, W - w - 8)), b = $('say').getBoundingClientRect(), top = quiet > 0 && X < b.right + 8 && X + w > b.left - 8 ? b.bottom + 10 : 8; g.style.transform = `translate(${X.toFixed(1)}px,${clamp(q[1] - h - 20, top, Math.max(8, H - h - 84)).toFixed(1)}px)`; }
  const c = $('ring'), key = !mouse.in && mouse.key, x = key ? W / 2 : mouse.x, y = key ? H / 2 : mouse.y, d = ray(x, y), h = playing && !P.size && (mouse.in || key) ? hit(cam.eye, d) : null, o = h && h.t < 14 && !(h.kind === 'rock' && hand !== null) && project(h.p); c.hidden = !o;
  if (o) { const f = H / 2 / Math.tan(cam.fov / 2), r = hand !== null ? props.rocks[hand].r : h.kind === 'rock' ? props.rocks[h.k].r * 1.15 : .012, a = hand !== null || h.kind === 'rock' ? Math.max(9, r * f / o[2]) : clamp(r * f / o[2], 7, 15), b = h.kind === 'rock' ? a : a * clamp(-d[1], .3, 1); c.style.cssText = `width:${2 * a}px;height:${2 * b}px;transform:translate(${o[0] - a}px,${o[1] - b}px)`; c.className = h.kind === 'deck' && hand === null ? 'deck' : tool || /rock|cloth|slide|stick|cone/.test(h.kind) ? 'rock' : ''; if (tool === 'cloth' && h.kind === 'ground' && h.p[2] < 2.7) c.style.width = c.style.height = '26px'; }
  canvas.classList.toggle('hot', !!o && /rock|cloth|slide|stick|cone/.test(h.kind) && !tool); canvas.classList.toggle('bare', !o);
}
let gaze = 0; function look(dt) { // 看见了什么，就想起要问什么
  if ((gaze += dt) < .3 || lapse) return; gaze = 0; const p = me.A || cam.focus, d = Math.hypot(...v3.sub(p, cam.eye)); if (cam.far || d > 2.2 || !view.inside(p[0], p[2])) return; const q = notes.look(p[0], p[2]); let n = false; if (place.acid || kit) { if (kit ? kit.look(q, p, d, tips, quiet) : lookAcid(q, p, d)) { badge(); if (!$('note').hidden) paper(); } return; } if (q.S > .3 && d < 1.4) n = notes.reveal(1) || n; if (!q.wet && q.M > .35 && d < .7) n = notes.reveal(4) || n;
  if (d < .5 && (life.near(p[0], p[2], .09) > 1 || life.eggNear(p[0], p[2]).d < .05)) { n = notes.reveal(5) || n; if (!tips.fly) { tips.fly = 1; say('小黑点是水蝇，不咬人。温度计伸过去，它们就飞开了。', 7); } }
  if (d < .6 && !notes.dived && life.diver(p[0], p[2], .14)) { notes.dived = true; n = notes.reveal(10) || n; quiet = 0; }
  if (d < .55 && quiet <= 0) { const w = life.diver(p[0], p[2], .14); if (w) { if (!tips.dive) { tips.dive = 1; say('有一只走下水了，身上裹着一层亮亮的空气。量量那儿的水温。', 9); } } else if (life.grubNear(p[0], p[2], .07) > 2) { n = notes.reveal(9) || n; if (!tips.grub) { tips.grub = 1; say('一条条灰白的是水蝇的幼虫，正埋头吃脚下的藻毯。褐色的小桶是蛹。', 8); } } else if (!tips.spider && life.spider(p[0], p[2], .10)) { tips.spider = 1; say('蜘蛛。它守在毯子上逮水蝇。', 6); } else if (tips.fly && !tips.mite && life.eggNear(p[0], p[2]).d < .03 && d < .3) { tips.mite = 1; say('卵堆边上的小红点是水螨，来吃卵的。', 6); } }
  if (n) { badge(); if (!$('note').hidden) paper(); }
}
function lookAcid(q, p, d) {
  const see = (c, i) => c && notes.reveal(i), eggs = life.eggNear(p[0], p[2]).d < .05, fly = d < .5 && (eggs || life.near(p[0], p[2], .09) > 1), big = d < .7 && life.bigNear(p[0], p[2], .09), n = [see(q.S > .3 && d < 1.4, 1), see(q.S < .1 && q.U > .4 && q.B < .2 && d < 1.3, 3), see(q.B > .4 && d < 1.3, 4), see(q.Z > .45 && d < 1.2, 6), see(fly, 7), see(big, 10)].some(Boolean);
  if (quiet <= 0) { if (big && !tips.big) { tips.big = 1; say('那条扁扁的、一节一节的，是活的。量量它旁边。', 7); } else if (fly && !tips.fly2) { tips.fly2 = tips.fly = 1; say('小黑点是水蝇。酸泉的这种，跟碱泉的不是同一种。', 7); } else if (q.Z > .45 && d < .9 && !tips.peel) { tips.peel = 1; say('边上这片紫得发黑。打开「手边」，用镊子拨开看看。', 8); } } return n;
}
let last = 0, slow = [], tune = 0; function pace(ms) { // 跟不上就把画面调小一点
  if (ms > 200) return; if (lapse || cut.on) { slow = []; return; } slow.push(ms); if (slow.length < 40) return; const m = slow.sort((a, b) => a - b)[20]; slow = []; view.ms = m; if (++tune < 2 || m < 22) return; if (!view.light) { view.light = true; view.samples = 2; view.w = 0; } else if (view.scale > .6) view.scale = Math.max(.6, view.scale * clamp(Math.sqrt(17 / m), .75, .93)); else if (view.samples > 1) { view.samples = 1; view.w = 0; }
}
function frame(now) { requestAnimationFrame(frame); const ms = now - last; last = now; if (!view.hold && !moving) { step(clamp(ms / 1000, .001, .1)); pace(ms); } }
function step(dt) {
  clock += dt; if (cut.on) { view.resize(); cut.tick(dt); if (cut.on) cut.draw(clock); if (quiet > 0 && (quiet -= dt) <= 0) $('say').classList.remove('on'); sound.tick({ dt, near: .25, pan: 0, pool: .1, wind: .25 }); return; } if (!playing && !still) me.yaw = (place.from?.[1] ?? -.6) + Math.sin(clock * .12) * .07; walk(dt); view.resize(); camera(dt); if (!lapse) rodTick(dt); rockTick(dt); tools.tick(dt); peelTick(dt); if (lapse) lapseTick(dt); else { life.show = Math.min(1, life.show + dt * 2); const w = still ? 0 : snowing(day) * .8; tools.fall[1] = 0; tools.fall[0] += (w - tools.fall[0]) * Math.min(1, dt * 1.5); view.gloom = Math.min(.9, tools.fall[0] * 1.3); }
  if (settling > 0) { settling--; s.water(8); if (settling % 2 === 0) view.fields(s); if (!settling && rod.at) record(there(...rod.at)); }
  if (Math.random() < dt * 5) { const a = Math.random() * 6.28, r = Math.random() * .5; view.pokes.push(kit ? [POOL.x + Math.cos(a) * r * .12, POOL.z + Math.sin(a) * r * .12, .012 + .012 * Math.random(), .0022 * Math.random()] : [POOL.x - .28 + Math.cos(a) * r, POOL.z - .12 + Math.sin(a) * r, .03 + .03 * Math.random(), .003 * Math.random()]); } // 泉眼里一直有东西往上冒
  life.zoom = smooth(.95, 1.5, me.low); life.eye = [cam.focus[0], cam.focus[2]]; life.tick(dt, rod.on ? rod.tip : null, cam.eye, d => sound.buzz(d)); view.render(cam, clock, dt); overlay(); if (playing) look(dt); if (quiet > 0 && (quiet -= dt) <= 0) $('say').classList.remove('on');
  const dx = clamp(cam.eye[0], -.5, 7) - cam.eye[0], dz = 1.25 - cam.eye[2], dist = Math.hypot(dx, dz, cam.eye[1]), pd = Math.hypot(cam.eye[0] - POOL.x, cam.eye[2] - POOL.z); sound.tick({ dt, near: Math.max(clamp(1.15 / (dist + .35) - .25), clamp(me.low - 1) * .9), pan: clamp((dx * cam.right[0] + dz * cam.right[2]) / Math.max(.6, dist), -1, 1), pool: clamp(1.5 / (pd + .4) - .22), wind: mix(1, .45, clamp(me.low)) });
}

/* ── 到一个地方 ── */
const rest = () => new Promise(r => setTimeout(r, 20)), oops = t => { $('oops').hidden = false; $('oops').textContent = t; $('start').hidden = true; }, fail = e => { console.error(e.message, e); oops(/WebGL2|高亮度/.test(e.message) ? '这个浏览器画不出 3D 水沟，要支持 WebGL 2 才行。换台电脑，或者换个新一点的浏览器试试。' : '水沟没铺出来。刷新一下试试。'); };
// 把那边的水、地、住户都摆出来。三个地方用同一本日历：人不在的时候，那边的日子也照样过
async function arrive(p, tell) {
  const first = !view, t = [performance.now()], mark = () => t.push(performance.now()), G = view?.G, keep = view && { light: view.light, scale: view.scale, samples: view.samples }; G?.clear(); place = p; settleIn(p);
  let old = null, had = false, from = 0; try { old = JSON.parse(localStorage.getItem(p.store)); } catch { } s = p.make(); simText = null; hand = drop = tool = peel = grit = kit = null; settling = 0; Object.assign(rod, { on: false, at: null, tip: null, u: 1 }); for (const k in seen) delete seen[k];
  try { if (old?.sim && old.day >= 0 && thaw(s, old.sim, p.parts)) { had = true; from = +old.day; simText = old.sim; } else throw 0; } catch { s.settle(p.days); } if (first) { day = from; if (had) hour = old.hour >= 0 && old.hour < 24 ? old.hour : morning(yday(day)); } else day = Math.max(day, from);
  const gap = Math.min(p.kit ? 120 : 240, had ? day - from : Math.min(60, day)); if (gap > .01) { simText = null; if (had) { s.put((old.rocks || []).flatMap((r, i) => r?.wet && r.at?.every(isFinite) ? block(r.at, ROCKS[i]) : [])); if (old.cloth) s.cover = [(old.cloth.x - CLOTH.half) / 6, (old.cloth.x + CLOTH.half) / 6]; } for (let d = day - gap; d < day - 1e-6;) { const h = Math.min(1, day - d); s.winter = season(d).cold; s.step(h); d += h; } }
  s.winter = season(day).cold; for (let i = 0; i < 40; i++) s.water(had ? 12 : 6); mark(); await tell('正在让藻毯长出来…');
  view = new View(canvas, p, { G }); if (keep) Object.assign(view, keep); view.resize(); { const q = season(day); view.air = [q.cold, q.snow, 0, q.dry]; } view.grow(s); base = Float32Array.from(view.raw[0]); mark(); await tell('正在铺木板、种松树…');
  props = new Props(view); tools = new Tools(view, props); life = new Life(view); notes = new p.Notes(view, base); if (cut) cut.view = view; else cut = new Cut(view, inside); notes.stones = props.rocks.map(r => ({ x: r.at[0], z: r.at[2], r: r.r })); notes.load(old); elsewhere = Object.fromEntries(others().map(q => [q.id, far('reads', q.id)])); notes.across = elsewhere[p.acid ? 'walk' : 'acid']; older = !!old && !had; weather(); shift(); if (p.kit) { kit = p.kit(desk); if (had) try { kit.load(old.kit); } catch (e) { console.warn(e); } }
  if (had) try { let wet = false; old.rocks?.forEach((r, i) => { if (!r || !r.at.every(isFinite)) return; props.move(i, r.at, r.yaw); props.rocks[i].wet = !!r.wet; wet ||= r.wet; }); if (wet) { stones(); for (; settling > 0; settling--) s.water(8); view.fields(s); bare0(); } if (old.cloth) { s.cover = tools.spread(old.cloth.x); tools.cloth.day = old.cloth.day; tools.lift = 0; } if (old.grit && isFinite(old.grit.x + old.grit.z + old.grit.day)) { grit = old.grit; dust(); } if (old.slide) { tools.dip(old.slide.x, old.slide.z); tools.slide.day = old.slide.day; soak(); } } catch (e) { console.warn(e); } mark();
  $('fine').textContent = p.fine; $('mapcap').textContent = p.mapcap; { const [x, yaw, pitch] = p.from || [2.2, -.6, -.40]; Object.assign(me, { x, ex: x, yaw, pitch }); } $('pads').hidden = true; Object.assign(me, { z: 3.12, ez: 3.12, low: 0, want: 0, A: null, go: null }); badge(); label(); camera(1); step(.016); return t.slice(1).map((v, i) => Math.round(v - t[i]));
}
// 台阶那边的东西要用到的，随用随取
const desk = { say, solved, badge, save, still, sound, dirty: () => { simText = null; }, get view() { return view; }, get props() { return props; }, get notes() { return notes; }, get tools() { return tools; }, get life() { return life; }, get s() { return s; }, get day() { return day; }, get season() { return nameOf(day); }, get clock() { return nameHour(yday(day), hour); } };
// 去别处
async function travel(id) {
  if (moving || lapse || drop || !playing || cut.on || !PLACES[id] || id === place.id) return; menu(); if (!$('note').hidden) toggle(false); $('scope').hidden = true; if (hand !== null) { const r = props.rocks[hand]; r.wet = false; props.move(hand, [...r.home]); hand = null; stones(); } save();
  const to = PLACES[id], fresh = !far('', id); moving = true; quiet = .01; $('say').classList.remove('on'); $('road').textContent = to.road; $('veil').classList.add('on'); await new Promise(r => setTimeout(r, still ? 0 : 280));
  try { await arrive(to, rest); } catch (e) { return fail(e); } moving = false; last = performance.now(); slow = []; $('veil').classList.remove('on'); canvas.focus({ preventScroll: true }); save(); say(fresh ? to.hello : kit?.away ? `${to.again}你不在的时候，泉眼挪了地方。` : `${to.again}${date(day)}，第 ${Math.floor(day + .01) + 1} 天。`, 9); if (notes.pair) { const n = notes.done; notes.pair(); if (notes.done > n) setTimeout(() => { solved(); badge(); save(); }, 2500); badge(); }
}
$('trip').onclick = () => { if (!lapse && !moving) menu('spots'); }; [0, 1].forEach(i => { $('p' + i).onclick = () => travel(others()[i].id); $('go' + (i + 2)).onclick = () => { $('go').click(); travel(others()[i].id); }; });

/* ── 开头 ── */
(async () => {
  try {
    let at = null; try { at = JSON.parse(localStorage.getItem('hotspring.at')); } catch { } strip = !!at?.strip; await rest(); const took = await arrive(PLACES[at?.at] || PLACES.walk, t => { $('load').textContent = t; return rest(); });
    $('load').hidden = true; $('go').hidden = $('go2').hidden = $('go3').hidden = false; others().forEach((p, i) => { $('go' + (i + 2)).textContent = `先去${p.name}`; }); $('go').focus({ preventScroll: true }); requestAnimationFrame(n => { last = n; frame(n); }); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); view.hold = true; oops('显卡把画面收走了。刷新一下就能接着看。'); });
    window.__w = { menu, cut, slice, leave, travel, arrive, PLACES, cam, me, rod, sound, v3, wait, take, uncover, peer, pry, save, closer, tap, probe, pick, put, walkTo, step, hit, ray, project, stones, get s() { return s; }, get view() { return view; }, get props() { return props; }, get life() { return life; }, get notes() { return notes; }, get tools() { return tools; }, get place() { return place; }, get moving() { return moving; }, get strip() { return strip; }, get peel() { return peel; }, get grit() { return grit; }, set grit(g) { grit = g; dust(); }, get day() { return day; }, get hour() { return hour; }, set hour(h) { hour = h; weather(); shift(); }, get lapse() { return lapse; }, get tool() { return tool; }, get kit() { return kit; }, get elsewhere() { return elsewhere; }, get hand() { return hand; }, get settling() { return settling; }, err: () => view.gl.getError(), took };
  } catch (e) { fail(e); }
  window.__ready = 1;
})();
