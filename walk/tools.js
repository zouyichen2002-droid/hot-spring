// 手边的两样东西：架在水沟上的黑布，插在水里的玻片。还有雪花、冰雹，和显微镜底下的样子
import { BASE, SKY, SHADE, hex } from './glsl.js';
import { Shape, rand } from './props.js';
import { v3, m4 } from './gl.js';
import { clamp, smooth } from './land.js';

export const CLOTH = { half: .36, z0: -.02, z1: 2.52, high: .15 }; // 半宽、两头、离水面多高
const CLOTH_VS = BASE + `in vec3 pos; uniform mat4 vp; uniform vec3 at; uniform float tilt; out vec3 P, N; out vec2 T;
float drop(vec2 p){ float sag = (1. - p.x * p.x) * .030 * (1. - .35 * p.y * p.y), rip = (sin(p.y * 17. + p.x * 2.6) * .5 + sin(p.y * 31. - p.x * 4.) * .3) * .0045 * (1. - abs(p.x)); return -sag + rip + sin(time * 1.3 + p.y * 5. + p.x) * .0016 * (1. - p.x * p.x); }
vec3 go(vec2 p){ float hang = max(0., abs(p.x) - 1.); return vec3(clamp(p.x, -1., 1.) * ${CLOTH.half.toFixed(3)} + sign(p.x) * hang * .10, drop(clamp(p, -1., 1.)) - hang * .42 - .006 * sin(p.y * 40.) * hang * 6. + tilt * p.y * ${((CLOTH.z1 - CLOTH.z0) / 2).toFixed(3)}, p.y * ${((CLOTH.z1 - CLOTH.z0) / 2).toFixed(3)}); }
void main(){ vec3 q = go(pos.xz), a = go(pos.xz + vec2(.02, 0.)) - q, b = go(pos.xz + vec2(0., .01)) - q; N = normalize(cross(b, a)); P = q + at; T = pos.xz; gl_Position = vp * vec4(P, 1.); }`;
const CLOTH_FS = BASE + SKY + SHADE + `uniform sampler2D tM; uniform vec3 eye; in vec3 P, N; in vec2 T; out vec4 o; void main(){ vec3 V = normalize(eye - P), n = normalize(N); if (dot(n, V) < 0.) n = -n; vec2 w = P.xz * 900.; float d = length(eye - P), k = smoothstep(2.5, .4, d); vec3 c = ${hex('23262b')} * (.85 + .3 * texture(tG, P.xz * 1.3).r) * mix(1., .72 + .56 * (.5 + .5 * sin(w.x) * sin(w.y)), k); c = mix(c, vec3(.80, .845, .90), air.y * smoothstep(.35, .6, texture(tG, P.xz * .9).a + .25) * step(.5, n.y) * .9); o = vec4(fog(lit(c, P, n, V, shadow(P, n), 1., .18, .1), d), 1.); }`;

const FALL_VS = BASE + `in vec2 pos; in vec4 i0; uniform mat4 vp; uniform vec3 eye; uniform vec4 fall; out vec2 T; out vec3 P; out float K;
void main(){ bool ice = fall.y > .5; vec3 box = ice ? vec3(5., 4., 5.) : vec3(6., 3.6, 6.), v = ice ? vec3(.9, -8.5 - 2. * i0.w, .4) : vec3(.42, -.62 - .35 * i0.w, .10), h = i0.xyz * box + v * mod(time, 600.); if (!ice) h.xz += vec2(sin(time * .9 + i0.w * 40.), cos(time * .7 + i0.w * 70.)) * .10;
  P = mod(h - eye + box * .5, box) - box * .5 + eye; float d = length(P - eye), r = (ice ? .0016 + .0016 * i0.w : .0024 + .0030 * i0.w) * step(fract(i0.w * 13.7), fall.x) * (ice ? smoothstep(.7, 1.4, d) : smoothstep(.35, .9, d)) * (1. + d * .30); vec3 f = normalize(P - eye), s = normalize(cross(f, vec3(0., 1., 0.))), u = cross(s, f); T = pos; K = ice ? 1. : 0.; P += (s * pos.x + u * pos.y * (ice ? 4.5 : 1.)) * r; gl_Position = vp * vec4(P, 1.); }`;
const FALL_FS = BASE + SKY + `uniform vec3 eye; in vec2 T; in vec3 P; in float K; out vec4 o; void main(){ float r = dot(T, T); if (r > 1.) discard; o = vec4(fog(vec3(.92, .95, 1.) * (SUNC * .36 + ambient(vec3(0., 1., 0.)) * .8), length(eye - P)), 1. - smoothstep(.3, 1., r) * (1. - .5 * K)); }`;
const GLASS_FS = BASE + SKY + SHADE + `uniform vec3 eye; uniform float film; uniform vec4 coat; in vec3 P, N; in vec4 M; out vec4 o; void main(){ vec3 V = normalize(eye - P), n = normalize(N); if (dot(n, V) < 0.) n = -n; float f = .06 + .94 * pow(1. - sat(dot(n, V)), 4.), edge = smoothstep(.0112, .0125, abs(M.y)) + smoothstep(.0360, .0375, abs(M.x)); vec3 c = heaven(reflect(-V, n)) * f + ${hex('9fd4c8')} * edge * .8 + SUNC * pow(sat(dot(reflect(-V, n), sun)), 300.) * 3.; float g = film * smoothstep(waterY(P.xz) + .002, waterY(P.xz) - .002, P.y) * (.6 + .5 * texture(tG, M.xy * 21.).r); c += (coat.w > 0. ? coat.rgb : ${hex('efe6d2')}) * g * ambient(vec3(0., 1., 0.)); o = vec4(c, .16 + .8 * f + .6 * sat(edge) + (coat.w > 0. ? coat.w : .5) * g); }`;

export class Tools {
  constructor(view, props) {
    const { G, gl } = view, me = this; Object.assign(this, { view, cloth: null, slide: null, lift: 0, fall: [0, 0, 0, 0] });
    // 黑布：一张会微微下垂的布，四根杆撑着
    const nx = 21, nz = 91, p = [], idx = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p.push((i / (nx - 1) * 2 - 1) * 1.12, 0, j / (nz - 1) * 2 - 1); if (i < nx - 1 && j < nz - 1) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
    const m = G.mesh({ pos: [3, new Float32Array(p)] }, new Uint32Array(idx)), P = G.prog('cloth', CLOTH_VS, CLOTH_FS), D = G.prog('clothD', CLOTH_VS, 'void main(){}'); view.things.push({ shade: true, draw(U, dark) { if (!me.cloth) return; const c = me.cloth; (dark ? D : P).use(U, { at: [c.x, c.y + me.lift * .5, (CLOTH.z0 + CLOTH.z1) / 2], tilt: c.k }); m.draw(); } });
    const s = new Shape(), a = CLOTH.half, z = (CLOTH.z1 - CLOTH.z0) / 2; for (const e of [-1, 1]) { s.tube([[a * e, .002, -z - .05], [a * e, .002, z + .05]], [.011, .011], 8, 2, { seed: .3 }); for (const f of [-1, 1]) s.tube([[a * e * 1.03, -.36, (z + .02) * f], [a * e * .99, .035, (z - .01) * f]], [.012, .012], 8, 2, { seed: .6 + e * .1 }); } this.frame = props.add(s.mesh(G), m4.place([0, -9, 0]), { on: false });
    // 玻片：夹在一根细铁丝上，顶上系一截红布条
    const w = new Shape(); w.tube([[.016, -.03, 0], [.016, .115, 0]], [.0011, .0011], 6, 4); w.tube([[.016, .046, 0], [.004, .046, 0]], [.0016, .0016], 6, 4); w.box([.026, .108, 0], [.011, .006, .0006], 5); this.wire = props.add(w.mesh(G), m4.place([0, -9, 0]), { on: false, shade: 2 });
    const g = new Shape(); g.box([0, .030, 0], [.013, .038, .0006], 8, { long: 1 }); const gm = g.mesh(G), VS = BASE + `in vec3 pos, nor; in vec4 uv; uniform mat4 vp, model; out vec3 P, N; out vec4 M; void main(){ P = (model * vec4(pos, 1.)).xyz; N = mat3(model) * nor; M = vec4(pos.y - .030, pos.x, 0., 0.); gl_Position = vp * vec4(P, 1.); }`, Q = G.prog('glass', VS, GLASS_FS);
    view.things.push({ late: true, draw(U) { if (!me.slide) return; gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); Q.use(U, { model: me.slide.model, film: me.slide.film || 0, coat: me.slide.coat || [0, 0, 0, 0] }); gm.draw(); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); } });
    // 雪花和冰雹
    const r = rand(913), n = 4200, F = new Float32Array(n * 4).map(() => r()), fm = G.mesh({ pos: [2, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])], i0: [4, F, 1] }), W = G.prog('fall', FALL_VS, FALL_FS); view.things.push({ late: true, draw(U) { if (me.fall[0] < .01) return; gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); W.use(U, { fall: me.fall }); fm.draw(n); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); } });
  }
  // 黑布架在 x 这一截上
  spread(x) { const v = this.view, zm = (CLOTH.z0 + CLOTH.z1) / 2; x = clamp(x, .45, 5.55); let y = v.water(x, 1.2), k = 0; if (v.tall) { const top = z => Math.max(...[-.3, -.15, 0, .15, .3].map(d => Math.max(v.ground(x + d, z), v.water(x + d, z)))); k = (top(2.4) - top(.2)) / 2.2; y = -9; for (let z = .05; z < 2.5; z += .1) y = Math.max(y, top(z) - k * (z - zm)); y -= .05; } // 台阶是斜的，布也跟着斜
    this.cloth = { x, y: y + CLOTH.high, k }; this.lift = 1; this.frame.on = true; this.frame.model = m4.place([x, this.cloth.y, zm]); this.frame.model[9] = k; v.stale = true; return [(x - CLOTH.half) / 6, (x + CLOTH.half) / 6]; }
  fold() { this.cloth = null; this.frame.on = false; this.frame.model = m4.place([0, -9, 0]); this.view.stale = true; }
  dip(x, z) { const v = this.view, y = v.ground(x, z), yaw = Math.atan2(-v.at(x, z, 2, 2), v.at(x, z, 2, 1) + .004), M = m4.place([x, y + .004, z], yaw); this.slide = { x, z, y, model: M, film: 0 }; this.wire.on = true; this.wire.model = M; }
  pull() { this.slide = null; this.wire.on = false; }
  // 视线碰到了哪一样
  hit(o, d, bt) {
    let best = null; if (this.cloth && d[1] - this.cloth.k * d[2] < -.004) { const c = this.cloth, t = (c.y - .012 + c.k * (o[2] - (CLOTH.z0 + CLOTH.z1) / 2) - o[1]) / (d[1] - c.k * d[2]), x = o[0] + d[0] * t, z = o[2] + d[2] * t; if (t > 0 && t < bt && Math.abs(x - c.x) < CLOTH.half + .03 && z > CLOTH.z0 && z < CLOTH.z1) { bt = t; best = { kind: 'cloth', t }; } }
    if (this.slide) { const s = this.slide, c = [s.x, s.y + .055, s.z], q = v3.sub(c, o), t = v3.dot(q, d), r = Math.hypot(...v3.sub(v3.add(o, d, t), c)); if (t > 0 && t < bt + .1 && r < Math.max(.05, t * .018)) best = { kind: 'slide', t }; } return best;
  }
  tick(dt) { if (this.lift > 0) { this.lift = Math.max(0, this.lift - dt * 2.6); this.view.stale = true; } }
}

// 显微镜的圆视野：先铺一层亮底，画完再压上暗边和比例尺。酸泉那边（acidscope.js）也用这两段
export function stage(cv, seed) {
  const N = cv.width = cv.height = 720, g = cv.getContext('2d'), r = rand(1 + Math.floor(seed * 9973) % 2147480000), R = N / 2, G = (a, b) => a + (b - a) * r(), um = N / 90; g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip(); const bg = g.createRadialGradient(R * .9, R * .85, 0, R, R, R); bg.addColorStop(0, '#d9dccf'); bg.addColorStop(.7, '#c3c8bb'); bg.addColorStop(1, '#7f867c'); g.fillStyle = bg; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,250' : '110,118,104'},${.05 + .07 * r()})`; g.beginPath(); g.arc(r() * N, r() * N, G(12, 70), 0, 7); g.fill(); } g.lineCap = 'round'; g.lineJoin = 'round'; return { N, g, r, R, G, um };
}
export function rim({ N, g, R, um }) {
  const v = g.createRadialGradient(R, R, R * .72, R, R, R); v.addColorStop(0, 'rgba(10,20,20,0)'); v.addColorStop(1, 'rgba(10,20,20,.55)'); g.fillStyle = v; g.fillRect(0, 0, N, N); g.restore(); g.fillStyle = '#16201f'; g.fillRect(N * .60, N * .86, 10 * um, 5); g.font = `700 ${N * .036}px "PingFang SC","Microsoft YaHei",sans-serif`; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#d9dccfcc'; g.strokeText('10 微米', N * .60 + 5 * um, N * .845); g.fillText('10 微米', N * .60 + 5 * um, N * .845);
}
// 碱泉的玻片。film 0 到 1：长了多少；T：在几度的水里泡的。凭资料里说的杆和丝画的，不是照片
export function scope(cv, { film, T, seed }) {
  const Q = stage(cv, seed), { N, g, r, G, um } = Q;
  const green = smooth(75, 71, T), wire = smooth(66, 58, T), line = (p, w, col, soft) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = w + um * .55; g.strokeStyle = `rgba(250,252,240,${soft ? .25 : .75})`; g.stroke(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const rod = soft => { const x = r() * N, y = r() * N, a = r() * 6.28, isG = r() < green, l = (isG ? G(4, 9) : G(2, 6)) * um, w = (isG ? 1.5 : .75) * um, b = (r() - .5) * .5, p = []; for (let i = 0; i <= 5; i++) { const t = i / 5 - .5; p.push([x + Math.cos(a + b * t) * l * t, y + Math.sin(a + b * t) * l * t]); } line(p, w, isG ? `rgba(94,124,46,${soft ? .3 : .9})` : `rgba(58,64,60,${soft ? .22 : .88})`, soft); };
  const thread = soft => { let x = r() * N, y = r() * N, a = r() * 6.28; const p = [], c = r() < wire, n = G(30, 90) | 0; for (let i = 0; i < n; i++) { p.push([x, y]); a += (r() - .5) * .28; x += Math.cos(a) * um; y += Math.sin(a) * um; } const w = (c ? 2.1 : .62) * um; line(p, w, c ? `rgba(120,112,40,${soft ? .3 : .85})` : `rgba(62,66,62,${soft ? .2 : .82})`, soft); if (c && !soft) { g.strokeStyle = 'rgba(60,54,20,.5)'; g.lineWidth = 1.2; for (let i = 3; i < p.length; i += 3) { const [u, v] = p[i], [s, t] = p[i - 1], l = Math.hypot(u - s, v - t); g.beginPath(); g.moveTo(u - (v - t) / l * w * .5, v + (u - s) / l * w * .5); g.lineTo(u + (v - t) / l * w * .5, v - (u - s) / l * w * .5); g.stroke(); } } };
  const life = T > 93 ? .05 : 1; for (let i = 0, n = film * life * 120; i < n; i++) r() < .8 ? rod(true) : thread(true); for (let i = 0, n = film * life * 16 + (film > .05 ? 1 : 0); i < n; i++) thread(false); for (let i = 0, n = film * life * 420 + 2; i < n; i++) rod(false); rim(Q);
}
