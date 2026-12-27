// 切面怎么画：毯子竖着切开一刀，前面是切口，后面能看见一点表面。单位是毫米，越往里推，看见的东西越小，最后是一个个细菌
import { BASE, SKY, NOISE, hex } from './glsl.js';

export const CUT_FS = BASE + NOISE + `
uniform vec2 size; uniform vec3 seat; uniform vec4 body, kind, state, grit; uniform vec4 bub[14]; uniform sampler2D tS, tM; uniform float seed; in vec2 uv; out vec4 o;
// seat：看哪儿（横、竖）、画面有多宽。body：水温、毯子多厚、绿的一层多厚、靠光那层有几分。kind：底毯几分、丝状蓝细菌几分、眉藻几分、在不在水里
// state：表面多亮、光走多深剩三分之一、往上爬的丝几分、夜到几分。grit：金刚砂埋在多深、有多少
vec3 ramp(float t){ vec3 c = ${hex('524530')}; c = mix(c, ${hex('6b4c28')}, smoothstep(20., 32., t)); c = mix(c, ${hex('8d5526')}, smoothstep(32., 42., t)); c = mix(c, ${hex('b5651f')}, smoothstep(41., 50., t)); c = mix(c, ${hex('d07a1f')}, smoothstep(48., 56., t)); c = mix(c, ${hex('c9962e')}, smoothstep(58., 63., t)); c = mix(c, ${hex('b0a04c')}, smoothstep(62., 68., t)); c = mix(c, ${hex('bfb88e')}, smoothstep(69., 73.5, t)); return mix(c, ${hex('e2dcc0')}, smoothstep(73., 76.5, t)); }
vec4 g(vec2 p){ return texture(tG, p + seed); }
// 表面的高低：x 横着，z 往里
float top(vec2 p){ float r = body.y < .5 ? .3 : 1.; float h = ((g(p / 23.).r - .5) * 2.1 + (g(p / 7.1 + .3).a - .5) * .75) * r * mix(.6, 1.25, max(kind.y, kind.z)); h += (g(p * vec2(.10, .55)).r - .5) * .22 * r + (g(p / 1.6).r - .5) * .10 * r; return h; }
float cap(vec2 q, float l){ q.x -= clamp(q.x, -l, l); return length(q); }
// 一格里一根短杆：返回 有没有、哪边亮、编号、离边多远。s 是格子多大，up 是站起来几分
vec4 rods(vec2 p, float s, float len, float rad, float up, int sd){ vec2 q = p / s; ivec2 c = ivec2(floor(q)); vec4 best = vec4(9., 0., 0., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 i = c + ivec2(x, y); vec2 a = h2(i, 4096, sd), b = h2(i, 4096, sd + 7); vec2 d = q - vec2(i) - .5 - (a - .5) * .9; float t = mix(b.x * 6.2832, 1.5708 + (b.x - .5) * .5, up), cs = cos(t), sn = sin(t); d = vec2(d.x * cs + d.y * sn, -d.x * sn + d.y * cs); d.y += d.x * d.x * (b.y - .5) * .25; float l = len * (.55 + .8 * a.y), e = (cap(d, l) - rad) * s; if (e < best.x) { vec2 k = vec2(d.x - clamp(d.x, -l, l), d.y); best = vec4(e, dot(vec2(k.x * cs - k.y * sn, k.x * sn + k.y * cs), vec2(-.5, .8)) / rad, b.y, d.x / l); } } return best; }
// 一束一束的长丝：w 多粗，wav 弯多大。返回 离边多远、哪边亮、编号、顺着丝走了多远
vec4 threads(vec2 p, float w, float an, float wav, float sd){ float cs = cos(an), sn = sin(an); vec2 q = vec2(p.x * cs + p.y * sn, -p.x * sn + p.y * cs); float ph = q.y / (w * 46.) + sd * 40.; q.y += wav * w * (7. * sin(q.x / (w * 61.) + ph + 1.3 * sin(ph * .7)) + 2.6 * sin(q.x / (w * 23.7) - ph * 1.6 + 2.) + .9 * sin(q.x / (w * 9.1) + ph * 2.3)); float v = q.y / (w * 1.18), i = floor(v), f = fract(v) - .5; float n = fract(sin(i * 91.17 + sd * 37.) * 43758.5); f += .16 * sin(q.x / (w * (6. + 5. * n)) + n * 60.) + .10 * sin(q.x / (w * 3.7) + n * 90.); return vec4((abs(f) - .42) * w, f * 2., n, q.x / w); }

// 碎晶：带棱角的小片。返回 离边多远（格子为单位，负的在里头）、明暗
vec2 shard(vec2 p, int sd){ ivec2 c = ivec2(floor(p)); vec2 best = vec2(9., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 i = c + ivec2(x, y); vec2 a = h2(i, 4096, sd), b = h2(i, 4096, sd + 5); if (b.x < .3) continue; vec2 d = p - vec2(i) - .5 - (a - .5) * .7; float t = b.y * 6.2832, e = -9., lit = 0.; for (int j = 0; j < 5; j++) { float an = t + 1.2566 * float(j) + .5 * sin(float(j) * 2.3 + a.x * 9.); vec2 n = vec2(cos(an), sin(an)); float k = dot(d, n) - (.17 + .13 * fract(a.y * 7. + float(j) * .37)); if (k > e) { e = k; lit = .5 + .5 * dot(n, vec2(-.5, .8)); } } if (e < best.x) best = vec2(e, lit); } return best; }

// 切口上的颜色。d 是离表面多深
vec3 face(vec2 p, float d, float px, out float wet){
  float T = body.x, thick = body.y; vec4 n1 = g(p / 5.7), n2 = g(p / 1.9 + .4), n3 = mix(g(p * vec2(.017, .115) + .2), g(p * vec2(.043, .271) + .7), .42), n4 = g(p * vec2(.11, .83) + .6), n5 = g(p * vec2(.31, 1.9) + .1), n6 = mix(g(p * vec2(.83, 1.27) + .35), g(mat2(.8, .6, -.6, .8) * p * 1.13), .5), n7 = g(mat2(.6, .8, -.8, .6) * p * 3.7 + .15), mt = texture(tM, (p + (n2.ra - .5) * .9) * vec2(.085, .30)), mf = texture(tM, mat2(.94, .34, -.34, .94) * (p + (n2.ar - .5) * .8 + (n6.ra - .5) * .22) * vec2(.38, .9) + .3);
  float dd = d + (n1.a - .5) * .42 * smoothstep(0., .8, d) + (n2.r - .5) * .20 * smoothstep(0., .4, d); float green = body.z > .02 ? smoothstep(body.z + .16, body.z - .16, dd) * body.w : 0., solid = smoothstep(thick + .25, thick - .10, d + (n1.r - .5) * .9 + (n2.a - .5) * .5);
  vec3 gold = ramp(T) * 1.12, deep = mix(mix(${hex('49661f')}, ${hex('5f7a2a')}, smoothstep(58., 70., T)), ${hex('4c5a22')}, max(kind.y, kind.z) * .7), c1 = mix(gold, deep, smoothstep(.02, .42, dd)); c1 *= (.62 + .40 * mf.r + .30 * n4.r + .36 * n5.a) * mix(1., .55 + .9 * n6.a, .7) * mix(1., .5 + n7.a, .4 * smoothstep(.006, .003, px)); c1 = mix(c1, gold * .62, smoothstep(.60, .72, n5.r * .6 + n4.a * .4) * smoothstep(.1, .5, dd) * .5);
  float lam = smoothstep(.40, .60, n3.r * .62 + n4.a * .38 + (n5.r - .5) * .16), old = smoothstep(2.6, 7.5, d + (n1.r - .5) * 2.); vec3 c2 = mix(mix(${hex('a8472a')}, ${hex('d98a5c')}, lam), mix(${hex('7d5a3c')}, ${hex('bfa27c')}, lam), old); c2 = mix(c2, mix(${hex('6e4a2c')}, ${hex('a8825a')}, lam), max(kind.y, kind.z) * .55); c2 *= (.62 + .36 * mt.r + .30 * mf.g + .24 * n5.a) * mix(1., .6 + .8 * n6.a, .45) * mix(1., .5 + n7.a, .3 * smoothstep(.006, .003, px)); c2 = mix(c2, ${hex('e6e0d0')}, smoothstep(.70, .78, n2.a * .6 + mf.g * .4) * (.12 + .7 * old)); // 越老越淡，夹着白硅粒
  vec3 c = mix(mix(${hex('cbbf9f')}, c2, max(kind.x, step(1.2, thick) * .8)), c1, green);
  // 底下的硅华：白的、带孔的石头
  vec4 st = texture(tS, p / 34. + seed); float bed = (d + (n1.r - .5) * 1.5 + (n2.a - .5) * .22) * 5.2, bi = floor(bed), bf = fract(bed), bn = fract(sin(bi * 12.99) * 4375.5); vec3 k = cells(p * vec2(1.7, 3.6) + 40., 4096, 77, .95); vec3 rock = mix(${hex('b9b0a0')}, ${hex('efebe2')}, sat(bn * .55 + st.a * .35 + n5.r * .25)) * (.80 + .22 * smoothstep(.0, .22, bf) * smoothstep(1., .7, bf)) * (.72 + .52 * n6.a); rock = mix(rock, ${hex('6f675a')}, smoothstep(.20 + .16 * n6.r, .08, k.x) * step(.80, k.z) * .75); c = mix(rock, c, solid); wet = solid;

  // 推近了：先看出丝，再看出一根根短杆
  float a = smoothstep(.0030, .0011, px) * solid; if (a > 0.) {
    vec3 m = vec3(0.); float tk = max(kind.y, kind.z), lum1 = dot(c, vec3(.3, .6, .1)); vec3 gel = c * .52; m = gel;
    // 底毯里的丝：很细，一束一束缠着
    { vec4 e = threads(p, .0011, .34, 1.5, .11), f = threads(p + .37, .0009, -.62, 1.7, .53); vec3 fc = mix(${hex('b5532f')}, ${hex('f0b488')}, e.z), hc = mix(${hex('9d4526')}, ${hex('e0935f')}, f.z); fc = mix(fc, mix(${hex('8f6d4a')}, ${hex('d9c19a')}, e.z), old); hc = mix(hc, mix(${hex('7d5f40')}, ${hex('bfa27c')}, f.z), old); vec3 u = mix(gel, hc * .62, smoothstep(px, -px, f.x) * step(.25, f.z)); u = mix(u, fc * (.72 + .42 * sqrt(max(0., 1. - e.y * e.y)) + .12 * e.y), smoothstep(px, -px, e.x) * step(.12, e.z)); m = mix(m, u, 1. - green); }
    if (green > 0.) { // 聚球藻：六微米长的短杆。正午前后，半毫米深的那一带站了起来
      float up = smoothstep(.45, .85, state.x) * smoothstep(.36, .46, d) * smoothstep(.86, .76, d); vec4 f = rods(p + 3.1, .0052, .52, .15, up, 31), e = rods(p, .0050, .56, .16, up, 11); vec3 a0 = mix(mix(gold, ${hex('86a53a')}, .55), ${hex('5f8a2c')}, smoothstep(.02, .4, dd)); vec3 u = mix(gel, a0 * .50, smoothstep(px, -px, f.x)); vec4 t = threads(p + .7, .0009, .75, 1.7, .81); u = mix(u, ${hex('d98f62')} * .8, smoothstep(px, -px, t.x) * step(.80, t.z)); u = mix(u, a0 * (.62 + .55 * e.z) * (.80 + .34 * e.y) * (1. + .55 * smoothstep(.45, .1, abs(e.y - .45))), smoothstep(px, -px, e.x));
      if (tk > 0.) { vec4 h = threads(p, .0024, .10, 1.2, .27); float bar = smoothstep(.42, .5, abs(fract(h.w * .9) - .5)); vec3 hc = mix(${hex('5d6b24')}, ${hex('a88a34')}, h.z) * (.75 + .4 * sqrt(max(0., 1. - h.y * h.y))) * (1. - .28 * bar); vec3 w = mix(u * .7, hc, smoothstep(px, -px, h.x) * step(.15, h.z)); // 细席藻那样一节一节的丝
        if (kind.z > 0.) { vec4 q = threads(p, .0095, 1.45, 1.5, .67); float core = smoothstep(.62, .52, abs(q.y)); vec3 qc = mix(${hex('6e4716')}, mix(${hex('46632a')}, ${hex('6f8436')}, step(.5, fract(q.w * .8))), core) * (.8 + .3 * q.y); w = mix(w, qc, smoothstep(px, -px, q.x) * step(1. - .75 * kind.z * smoothstep(.75, .2, d), q.z)); } u = mix(u, w, tk); }
      m = mix(m, u, green); }
    c = mix(c, m * mix(1.25, 1., smoothstep(.0004, .0012, px)), a); }
  // 夜里往上爬的丝
  if (state.z > .01) { float k = state.z * smoothstep(.55, .0, d + (n2.r - .5) * .4) * solid * kind.x; vec4 e = threads(p, max(.0011, px * 1.3), 1.18, 1.4, .39); c = mix(c, mix(${hex('e08a58')}, ${hex('f6c9a4')}, n4.r), k * mix(.72, .35, a)); c = mix(c, mix(${hex('d97f4e')}, ${hex('ffd9b8')}, e.z) * (.7 + .4 * sqrt(max(0., 1. - e.y * e.y))), k * a * smoothstep(px, -px, e.x) * step(.35, e.z)); }
  // 金刚砂：一粒粒黑的
  if (grit.y > 0.) { float z = d - grit.x - (n1.r - .5) * .16; for (int i = 0; i < 2; i++) { float s1 = i == 0 ? 9. : 15., in2 = smoothstep(.20, .06, abs(z) - .02); vec2 e = shard(p * s1 + float(i) * 7., 91 + i * 11); c = mix(c, mix(vec3(.012, .014, .018), vec3(.24, .27, .32), pow(e.y, 3.) * smoothstep(-.02, -.10, e.x) * .9 + .15 * smoothstep(-.12, -.13, e.x)), smoothstep(px * s1, -px * s1, e.x + (1. - in2) * .3) * grit.y); } }
  return c;
}
void main(){
  float px = seat.z / size.x; vec2 p = seat.xy + (uv - .5) * vec2(seat.z, seat.z * size.y / size.x); float lightI = state.x, night = state.w, inwater = kind.w; vec3 sunC = mix(vec3(1.05, 1.0, .88), vec3(1.2, .80, .48), smoothstep(.45, .1, lightI)) * lightI, lampC = vec3(1., .94, .84);
  float h = top(vec2(p.x, 0.)), d = h - p.y; vec3 c; float wet;

  // 后面：水，或者空气
  float hi = sat((p.y - 1.) / 9.); vec3 w0 = mix(${hex('4f9fa6')}, ${hex('a9d9d6')}, hi) * (.12 + 1.0 * lightI), w1 = mix(${hex('8a7a58')}, ${hex('cfd6d2')}, sat(hi * 1.5)) * (.12 + 1.0 * lightI); c = mix(w1, w0, inwater); float ray = g(vec2(p.x * .045 + p.y * .02 + time * .004, .3)).r * g(vec2(p.x * .11 + p.y * .05 - time * .007, .7)).a; c += sunC * inwater * smoothstep(.20, .42, ray) * .30 * smoothstep(-1., 5., p.y); c = mix(c, vec3(.004, .016, .028) + vec3(.010, .030, .036) * hi, night * .94);
  { float mo = g(p * .9 - vec2(time * .05, 0.)).b; c += (sunC * .5 + lampC * night * .3) * smoothstep(.994, 1., texture(tG, p * .021 - vec2(time * .004, time * .0007)).b) * inwater * .5 * step(.02, px * 0. + 1.) + mo * .0; }
  // 后面露出来的一截表面
  if (d < 0.) { float k = .42, z = 0., stepz = .30, hit = -1.; for (int i = 0; i < 30; i++) { z += stepz; stepz *= 1.075; float q = p.y - k * z; if (top(vec2(p.x + z * .06, z)) > q) { float a = z - stepz / 1.075, b = z; for (int j = 0; j < 5; j++) { float m = (a + b) * .5; if (top(vec2(p.x + m * .06, m)) > p.y - k * m) b = m; else a = m; } hit = b; break; } }
    if (hit > 0.) { vec2 q = vec2(p.x + hit * .06, hit); float e = .05, hx = top(q + vec2(e, 0.)) - top(q - vec2(e, 0.)), hz = top(q + vec2(0., e)) - top(q - vec2(0., e)); vec3 N = normalize(vec3(-hx, 2. * e, -hz)); vec4 mt = texture(tM, q * vec2(.10, .28)), mf = texture(tM, q * vec2(.34, .9) + .2); vec3 a = body.z > .02 ? ramp(body.x) : ${hex('e0d8c0')}; a *= (.42 + .62 * mt.r + .44 * mf.g) * (.72 + .5 * g(q / 3.1).a); a = mix(a, mix(${hex('de8a58')}, ${hex('f3c39c')}, mf.r), state.z * kind.x * .75 * smoothstep(.2, .6, mt.r + .2)); if (grit.y > 0.) { vec3 s1 = cells(q * 9., 4096, 91, .95); a = mix(a, vec3(.03), smoothstep(.30, .22, s1.x) * step(.3, s1.z) * grit.y * smoothstep(.10, .0, grit.x)); }
      float dif = max(dot(N, normalize(vec3(-.45, .8, .1))), 0.); vec3 q3 = a * (sunC * (dif * 1.5 + .30) + lampC * (.10 + .55 * night) * (.35 + .65 * max(dot(N, normalize(vec3(.1, .6, -.7))), 0.))) + pow(max(dot(N, normalize(vec3(-.3, .8, -.5))), 0.), 60.) * (sunC * .5 + lampC * night * .2) * .26; c = mix(q3, c, smoothstep(1., 13., hit) * .92); } }
  else { c = face(p, d, px, wet); float dl = state.y; vec3 through = sunC * (exp(-d / dl) * vec3(1.55, 1.45, 1.05) + exp(-d / (dl * 3.2)) * vec3(.38, .10, .03)); // 光往下走：先没了蓝绿，剩一点红
    vec3 L = through + lampC * mix(.34, .52, night) * (.86 + .3 * g(p / 11.).r); c *= L; c += c * smoothstep(px * 3. + .035, 0., d) * (sunC * .9 + .25); }
  // 切口的边亮一线
  c += (sunC * .30 + lampC * .06) * smoothstep(px * 1.6, 0., abs(d)) * step(0., d);

  // 气泡
  for (int i = 0; i < 14; i++) { vec4 b = bub[i]; if (b.z <= 0.) continue; vec2 q = (p - b.xy) / b.z; float r = dot(q, q); if (r > 1.25) continue; float l = sqrt(r), in1 = smoothstep(1. + px / b.z, 1. - px / b.z, l), z = sqrt(max(0., 1. - r)); vec3 N = vec3(q, z); vec3 bc = c * mix(.62, 1.05, smoothstep(.2, .9, z)) ; bc += (sunC * .85 + lampC * night * .25) * (pow(sat(dot(N, normalize(vec3(-.45, .72, .52)))), 40.) * 1.6 + smoothstep(.80, .97, l) * smoothstep(-.2, .9, q.y) * .42 + smoothstep(.72, .93, l) * smoothstep(.2, -.95, q.y) * .30); bc = mix(bc, bc * .45, smoothstep(.80, 1., l) * .6); c = mix(c, bc, in1 * b.w); }
  { vec2 v = (uv - vec2(.5, .56)) * vec2(size.x / size.y, 1.); c *= mix(1. - .35 * dot(uv - .5, uv - .5), 1.18 * exp(-dot(v, v) * 1.7) + .07, night); } c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .72) * .8); o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200., 1.);
}`;
