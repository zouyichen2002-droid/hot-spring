// 地面：先把碎石、藻毯、波纹烤成能平铺的小贴图，再把整条水沟的高低烤成一张大图，最后逐点上色
import { hex, BASE, NOISE, SKY, SHADE, SNOW } from './glsl.js';
import { EW, EH } from './land.js';

/* ── 能平铺的小贴图 ── */
export const TILE = {
  // 云状起伏两种、裂块、细沙
  grain: NOISE + `in vec2 uv; out vec4 o; void main(){ vec3 c = cells(uv * 26., 26, 5, 1.); o = vec4(fbm(uv, 4, 7, 1), min(1., c.y - c.x), h2(ivec2(gl_FragCoord.xy), 4096, 2).x, fbm(uv, 6, 6, 11)); }`,
  // 硅华碎石：灰的多，夹白片、黑片、一点褐。60 厘米一块
  gravel: NOISE + `in vec2 uv; out vec4 o;
  vec4 peb(vec2 uv, int n, float fill, int s){ vec2 p = uv * float(n); ivec2 c = ivec2(floor(p)); vec2 f = fract(p); vec4 r = vec4(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 g = c + ivec2(x, y); vec2 a = h2(g, n, s), b = h2(g, n, s + 9), q = h2(g, n, s + 17); if (q.x > fill) continue; vec2 d = f - vec2(x, y) - .18 - .64 * a; float t = b.x * 6.2832; d = mat2(cos(t), sin(t), -sin(t), cos(t)) * d; d.x *= .7 + .8 * b.y;
      float an = atan(d.y, d.x), R = (.22 + .28 * q.y) * (1. + .14 * cos(an * 3. + a.x * 6.) + .11 * cos(an * 4. + a.y * 9.) + .05 * cos(an * 7. + b.x * 9.)), l = length(d) / R; if (l < 1.) { float z = R * (1. - pow(l, 3.4)) * (.72 + .34 * dot(d, vec2(cos(a.y * 6.), sin(a.y * 6.))) / R); if (z > r.x) r = vec4(z, fract(q.x * 91.7), a.x, smoothstep(1., .7, l)); } }
    return r; }
  void main(){
    float sand = fbm(uv, 90, 4, 3), hgt = .10 * sand + .10 * fbm(uv, 7, 3, 6); vec3 c = mix(vec3(.47, .465, .42), vec3(.67, .655, .61), sand);
    for (int i = 0; i < 4; i++) { int n = i == 0 ? 150 : i == 1 ? 72 : i == 2 ? 36 : 17; vec4 v = peb(uv, n, i == 0 ? .80 : i == 1 ? .52 : i == 2 ? .26 : .07, 20 + i * 5); float z = v.x * 26. / float(n) + hgt * .55; if (v.x > 0. && z > hgt) { hgt = z; float t = v.y; vec3 q = t < .50 ? vec3(.60, .59, .55) : t < .70 ? vec3(.76, .75, .71) : t < .79 ? vec3(.90, .89, .86) : t < .92 ? vec3(.38, .37, .33) : vec3(.66, .56, .47); c = q * (.80 + .22 * v.z + .10 * sand) * (.72 + .28 * v.w); } }
    o = vec4(c, clamp(hgt * 1.25, 0., 1.)); }`,
  // 藻毯的手感：顺水的丝、疙瘩、气孔、花斑。32 厘米一块
  mat: NOISE + `in vec2 uv; out vec4 o; void main(){
    float w = fbm(uv, 5, 4, 21) - .5; vec2 q = uv + vec2(0., w * .05) + 1.; float a = vn2(q * vec2(5., 60.), ivec2(5, 60), 31), b = vn2(q * vec2(12., 140.), ivec2(12, 140), 32), c = vn2(q * vec2(26., 300.), ivec2(26, 300), 33); a = 1. - abs(2. * a - 1.);
    vec3 c1 = cells(uv * 17. + w, 17, 41, .85), c2 = cells(uv * 43. + w, 43, 42, .85), c3 = cells(uv * 95., 95, 43, .9), c4 = cells(uv * 52., 52, 44, .9); float g = .62 * max(0., 1. - c1.x * c1.x * 2.6) + .28 * max(0., 1. - c2.x * c2.x * 2.8) + .12 * max(0., 1. - c3.x * c3.x * 2.8);
    float por = c4.z < .16 ? smoothstep(.34, .22, c4.x) : 0.; o = vec4(a * .40 + b * .36 + c * .24, g, por, fbm(uv, 5, 5, 51)); }`,
  // 水面的细波：几十道波叠在一起。r g 是斜度，b 是高低，a 是水底的光纹。50 厘米一块
  wave: NOISE + `in vec2 uv; out vec4 o; void main(){ float h = 0., lap = 0.; vec2 g = vec2(0.); for (int i = 0; i < 56; i++) { vec2 r = h2(ivec2(i, 3), 997, 71), r2 = h2(ivec2(i, 9), 997, 72); float k = mix(4., 27., pow(r.x, 1.3)), a = r.y * 6.2832; vec2 K = round(k * vec2(cos(a), sin(a))); float kk = length(K); if (kk < 3.) continue; float ph = (dot(uv, K) + r2.x) * 6.2832, A = pow(kk, -1.75); h += A * cos(ph); g -= A * K * sin(ph); lap += A * kk * kk * cos(ph) * smoothstep(24., 8., kk); }
    o = vec4(g * .34 + .5, h * 1.3 + .5, clamp(.32 + lap * .052, 0., 1.)); }`,
  // 由高低算出斜度：k 说明用哪个通道
  slope: `in vec2 uv; out vec4 o; uniform sampler2D src; uniform float kind; void main(){ ivec2 s = textureSize(src, 0), p = ivec2(gl_FragCoord.xy);
    #define T(x, y) texelFetch(src, ((p + ivec2(x, y)) % s + s) % s, 0)
    vec4 dx = T(1, 0) - T(-1, 0), dy = T(0, 1) - T(0, -1); if (kind < .5) { float h = T(0, 0).a, lo = textureLod(src, uv, 4.).a; o = vec4(vec2(dx.a, dy.a) * 2.2 + .5, clamp(.62 + (h - lo) * 1.9, 0., 1.), h); } else o = vec4(vec2(dx.r, dy.r) * 3.2 + .5, vec2(dx.g, dy.g) * 3.4 + .5); }`
};

/* ── 整条水沟的大图 ── */
const FIELD = `uniform sampler2D uA, uB, uC; `;
export const BAKE = {
  // 把模型的小格子平滑地放大四倍
  up: BASE + `uniform sampler2D tA, tB, tC; in vec2 uv; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c; const vec2 SZ = vec2(${EW}., ${EH}.);
  vec4 bic(sampler2D t, vec2 uv){ vec2 p = uv * SZ - .5, i = floor(p), f = p - i, g = 1. - f; vec2 w0 = g*g*g/6., w1 = (4. + f*f*(3.*f - 6.))/6., w2 = (4. + g*g*(3.*g - 6.))/6., w3 = f*f*f/6., s0 = w0 + w1, s1 = w2 + w3, x = (i - .5 + w1/s0)/SZ, y = (i + 1.5 + w3/s1)/SZ; return (texture(t, x)*s0.x + texture(t, vec2(y.x, x.y))*s1.x)*s0.y + (texture(t, vec2(x.x, y.y))*s0.x + texture(t, y)*s1.x)*s1.y; }
  void main(){ a = bic(tA, uv); b = bic(tB, uv); c = bic(tC, uv); }`,
  // 顺着水流把细沙抹成丝
  lic: BASE + FIELD + `in vec2 uv; out vec4 o; void main(){ vec2 p = uv, q = uv, st = .0042 / L; float s = 0., c = 0.; for (int i = 0; i < 20; i++) { vec2 v = texture(uC, p).yz, w = texture(uC, q).yz; v = normalize(v + vec2(.012, 0.)); w = normalize(w + vec2(.012, 0.)); p += v * st; q -= w * st; s += texture(tG, p * L * .62).b + texture(tG, q * L * .62).b; c += texture(tG, p * L * .19 + .3).b + texture(tG, q * L * .19 + .3).b; } o = vec4(sat((s / 40. - .5) * 3.4 + .5), sat((c / 40. - .5) * 2.8 + .5), 0., 1.); }`,
  // 高低。水沟里的东西全在这里：薄膜、厚毯的一团团、岸边一圈白壳
  height: BASE + NOISE + FIELD + SNOW + `uniform sampler2D tK; uniform float full; in vec2 uv; layout(location = 0) out vec4 o;
  float dome(vec2 p, int s){ vec3 c = cells(p, 4096, s, .9); return max(0., 1. - c.x * c.x * 1.9); }
  void main(){
    vec2 p = uv * L + O; vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11); vec2 w = (vec2(g1.r, g1.a) - .5) * .06 + (vec2(g2.r, g2.a) - .5) * .02; vec4 B = texture(uB, uv + w * .6 / L), C = texture(uC, uv + w * .4 / L), K = texture(tK, uv);
    float T = C.x, th = B.z, live = sat(max(B.x, B.y)), h = C.w + .95 * th, up = C.w - full; vec2 q = p + 40. + w * .8;
    float cush = .55 * dome(q * 10., 61) + .30 * dome(q * 21., 62) + .15 * dome(q * 44., 63);                 // 厚毯鼓成一团一团
    h += smoothstep(.10, .55, th) * (cush - .46) * mix(.62, .34, smoothstep(45., 62., T)); h += live * ((K.g - .5) * .16 + (K.r - .5) * .06) * smoothstep(38., 52., T) + live * smoothstep(46., 34., T) * (.6 * dome(q * 52., 67) + .4 * dome(q * 23., 68) - .4) * .22;
    float rim = smoothstep(-.05, .06, up) * smoothstep(.62, .12, up) * (1. - smoothstep(.12, .42, th)); rim *= .25 + .85 * smoothstep(.40, .60, g1.r + (g2.a - .5) * .5); // 水边的白壳，断断续续
    float knob = .55 * dome(q * 17. + g2.xw * 1.5, 64) + .30 * dome(q * 47., 65) + .15 * dome(q * 120., 66); h += rim * (.16 + .30 * knob); h += (g2.r - .5) * .16 + (g1.a - .5) * .22 * smoothstep(-.2, .6, up);
    float sn = snowy(p, texture(uA, uv + w * .5 / L).x, up, g1, g2); h += sn * (.75 + .5 * g1.a + .22 * g2.r); rim *= 1. - sn; // 雪有四五厘米厚
    o = vec4(slope(p.x) + HU * h, rim, 0., 1.); }`,
  // 斜度、晒不晒得到、窝在里面多暗。水边的白壳有多浓存在另一张里
  relief: BASE + `uniform sampler2D tH; in vec2 uv; out vec4 o; float at(vec2 u){ return hill(u * L + O) + texture(tH, u).r; } void main(){
    vec2 e = 1. / vec2(textureSize(tH, 0)), d = L * e; float h = at(uv), hx = at(uv + vec2(e.x, 0.)) - at(uv - vec2(e.x, 0.)), hz = at(uv + vec2(0., e.y)) - at(uv - vec2(0., e.y)); vec2 s = vec2(hx, hz) / (2. * d);
    float rise = sun.y / length(sun.xz), occ = 0.; vec2 dir = normalize(sun.xz); for (int i = 1; i <= 24; i++) { float t = .0022 * float(i) + .00034 * float(i * i); occ = max(occ, (at(uv + dir * t / L) - h - t * rise) / (.0008 + t * .10)); }
    float ao = 0.; for (int a = 0; a < 10; a++) { float an = float(a) * .62832; vec2 D = vec2(cos(an), sin(an)); float m = 0.; for (int k = 1; k <= 5; k++) { float r = .0045 * float(k * k); m = max(m, (at(uv + D * r / L) - h) / r); } ao += m / sqrt(1. + m * m); }
    o = vec4(clamp(-s / 3. + .5, 0., 1.), 1. - sat(occ), sat(1. - ao / 10. * 1.15)); }`,
  // 给走路、水蝇、放石头用：把高低打包成普通颜色读回来
  pack: BASE + `uniform sampler2D tH; uniform float top; in vec2 uv; out vec4 o; void main(){ vec2 t = textureLod(tH, uv, 1.).rg; float v = clamp((hill(uv * L + O) + (top > .5 ? t.g : t.r) + 2.) / 3., 0., .999999) * 255.; float a = floor(v), b = floor(fract(v) * 255.), c = fract(fract(v) * 255.); o = vec4(a / 255., b / 255., c, 1.); }`
};

/* ── 逐点上色 ── */
// 藻毯的颜色跟着住惯了的水温走（温度对照 Nugent 2015 表 1，颜色对着黄石的照片调过）
const MATS = `
vec3 ramp(float t){ vec3 c = ${hex('524530')}; c = mix(c, ${hex('644a2a')}, smoothstep(20., 32., t)); c = mix(c, ${hex('824f26')}, smoothstep(32., 42., t)); c = mix(c, ${hex('a8601f')}, smoothstep(41., 50., t)); c = mix(c, ${hex('c8751f')}, smoothstep(48., 56., t)); c = mix(c, ${hex('c28f2e')}, smoothstep(58., 63., t)); c = mix(c, ${hex('a99750')}, smoothstep(62., 68., t)); c = mix(c, ${hex('bfb88e')}, smoothstep(69., 73.5, t)); return mix(c, ${hex('e2dcc0')}, smoothstep(73., 76.5, t)); }
vec2 N2(vec2 v){ return v * 2. - 1.; }`;
const DETAIL = `uniform sampler2D tS, tSn, tM, tMn;
float cz(float x){ float s = x / 6.; return 2.625 * (.47 + .075 * sin(s * 5. + .4)); }
vec2 along(vec2 p){ return vec2(p.x, p.y - cz(p.x)); }   // 丝顺着水沟走
// 比大图更细的起伏，单位米：碎石、丝、疙瘩
float fine(vec2 p, float mat, float T, float th, float dry){ vec2 a = along(p); float g = texture(tS, p / .6).a, f = texture(tM, a / .32).r, n = texture(tM, a / .32).g; return (g - .3) * .0052 * (1. - mat) + mat * ((f - .5) * .0016 * smoothstep(36., 50., T) * (1. - .8 * dry) + (n - .4) * .0044 * smoothstep(56., 40., T) * smoothstep(.05, .4, th)); }`;
export const GROUND_VS = BASE + FIELD + DETAIL + `in vec2 pos; uniform sampler2D tH; uniform vec4 patchAt; uniform float lod; out vec3 P; void main(){ vec2 p = patchAt.z > 0. ? patchAt.xy + pos * patchAt.z : pos, uv = ext(p); float h = textureLod(tH, uv, lod).r;
  if (patchAt.z > 0.) { vec4 B = textureLod(uB, uv, 0.); float e = max(abs(pos.x), abs(pos.y)); h += fine(p, smoothstep(.15, .5, max(B.x, B.y)), textureLod(uC, uv, 0.).x, B.z, smoothstep(-.02, .2, (h - waterY(p)) / HU)) * smoothstep(.98, .85, e / patchAt.w); }
  P = vec3(p.x, h, p.y); gl_Position = vp * vec4(P, 1.); }`.replace('out vec3 P;', 'out vec3 P; uniform mat4 vp;');
export const GROUND_FS = BASE + NOISE + SKY + SHADE + SNOW + FIELD + DETAIL + MATS + `
uniform sampler2D tH, tN, tK, tW; uniform vec3 eye; uniform vec4 hole, grit; uniform float amp, fizz; in vec3 P; out vec4 o;
void main(){
  vec2 p = P.xz, uv = ext(p); if (hole.z > 0. && max(abs(p.x - hole.x), abs(p.y - hole.y)) < hole.z) discard; vec3 V = normalize(eye - P); float dist = length(eye - P);
  vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11); vec2 w = ((vec2(g1.r, g1.a) - .5) * .06 + (vec2(g2.r, g2.a) - .5) * .02) / L;
  vec4 A = texture(uA, uv + w * .5), B = texture(uB, uv + w), C = texture(uC, uv + w), K = texture(tK, uv), R = texture(tN, uv); vec2 q = along(p) / .32; vec4 m = texture(tM, q), mn = texture(tMn, q), m2t = texture(tM, q * .31 + .2), s = texture(tS, p / .6), sn = texture(tSn, p / .6), sb = texture(tS, p.yx / 1.47 + .3);
  float rim = texture(tH, uv).g, wy = waterY(p), up = (P.y - wy) / HU, dep = max(0., -up), cz1 = smoothstep(60., 42., C.x), T = C.x + (g1.a - .5) * (6. + 20. * cz1) + (K.r - .5) * 5. + ((m2t.a - .5) * 14. + (g2.r - .5) * 12.) * cz1, th = B.z, wet = smoothstep(.10, -.02, up), damp = smoothstep(.75, .0, up);
  float live = smoothstep(.10, .58, B.x + (K.r - .5) * .34 + (m.r - .5) * .34 + (g2.r - .5) * .2), und = smoothstep(.16, .62, B.y + (K.r - .5) * .35), mat = max(live, und * .92);

  // 干地：灰的碎石，越靠近热水越白越板结
  vec3 stone = pow(s.rgb, vec3(2.2)) * (.78 + .5 * pow(sb.rgb, vec3(2.2))) * 1.32, crust = mix(${hex('b9b3a6')}, ${hex('ece9e1')}, smoothstep(.3, .72, g1.r * .45 + g2.r * .35 + s.a * .4)); float hotp = smoothstep(4.6, 1.2, length(vec2(p.x + 3.85, p.y - 1.)) - 1.2);
  float white = sat(max(rim * 1.5, smoothstep(.95, .1, up) * .62 + hotp * .35) + (g0.a - .5) * .7); vec3 dry = mix(stone, crust * (.80 + .34 * s.a), white); dry = mix(dry, dry * ${hex('d8c4a4')} * 1.25, smoothstep(.52, .70, g0.r) * .45 * (1. - rim));
  float stain = smoothstep(17., 24., C.x) * smoothstep(72., 60., C.x) * smoothstep(.55, .25, up); dry = mix(dry, mix(${hex('6d5a38')}, ${hex('a58c60')}, g2.r * .6 + s.a * .4) * (.6 + .6 * m.g), stain * (1. - rim * .6) * .92); vec3 bedc = mix(dry, dry * vec3(.52, .50, .45), damp * (1. - rim * .85) * (1. - stain * .7)); vec3 under = mix(${hex('d9d3c2')}, ${hex('bfb7a0')}, smoothstep(.35, .7, g1.r * .6 + s.a * .5)) * (.72 + .4 * s.a); float used = smoothstep(.02, .35, max(B.x, B.y)); under = mix(under, ${hex('ece8db')} * (.86 + .34 * s.a), .45 * smoothstep(84., 76., T) * (1. - used)); under = mix(under, under * ${hex('d8cfa2')} * 1.2, smoothstep(80., 73., T) * (.22 + .78 * used)); under = mix(under, mix(${hex('8f7a4c')}, ${hex('b39c68')}, g2.r) * (.55 + .7 * s.a), smoothstep(62., 50., C.x) * .85 * (.12 + .88 * used)); under = mix(under, ${hex('d3d6cc')}, smoothstep(3., 9., dep)); bedc = mix(bedc, under, wet * (1. - rim * .4));

  // 藻毯：上面一层靠光，底下一层粉红的不靠光
  vec3 pink = mix(${hex('8a4b3a')}, ${hex('d08d76')}, sat(K.r * .75 + m.r * .55 - .15)) * (.70 + .30 * K.g + .25 * m2t.a) * (1. - .30 * smoothstep(.35, .10, m2t.g)), c = ramp(T); float deepg = smoothstep(.45, .95, dep + (g1.r - .5) * .9) * smoothstep(50., 56., T) * smoothstep(70., 64., T); c = mix(c, ${hex('6b6122')}, deepg * .42);
  c *= .55 + .55 * K.r + .42 * m.r; c = mix(c, c * vec3(1.25, 1.08, .75), smoothstep(.5, .8, m2t.a) * .7); c *= 1. - .35 * smoothstep(.35, .12, m2t.g) * smoothstep(.1, .5, th);
  float bump = smoothstep(54., 38., T) * mix(.6, 1., smoothstep(.1, .45, th)); c = mix(c, c * (.55 + .95 * m.g), bump); c = mix(c, c * 1.5 + .02, smoothstep(.62, .85, m.g + (m2t.a - .5) * .5) * bump * .5);
  float out1 = smoothstep(-.02, .22, up) * mat; vec3 top = mix(${hex('8a6f4a')}, ${hex('6a4f33')}, smoothstep(.35, .65, m2t.a)) * (.6 + .75 * m.g); c = mix(c, top, out1 * .60);                                             // 露出水面的：褐色、干一点
  float gold = smoothstep(-.13, -.02, up) * smoothstep(.20, .03, up) * mat * smoothstep(.12, .4, th); c = mix(c, ${hex('c2954a')} * (.62 + .6 * m.g + .2 * m.r), gold * .62);                                                                // 贴着水面的一圈金边
  c = mix(c, ${hex('d9d6cc')}, smoothstep(.70, .80, g2.a * .42 + m2t.a * .36 + m.g * .27) * out1 * smoothstep(.22, .5, th) * .8);                                                                                                                                      // 顶上结的白硅壳
  bedc = mix(bedc, pink, und * .92); bedc = mix(bedc, c, live); float str = sat(B.w) * smoothstep(.36, .62, K.g * .55 + K.r * .25 + m.r * .3); bedc = mix(bedc, mix(${hex('c99a88')}, ${hex('ecd3c4')}, smoothstep(.35, .8, m.r * .6 + K.r * .5)), str * .45 * wet);

  // 凑到跟前才看得见的细纹：胶一样的小颗粒和丝
  float nr = smoothstep(.62, .16, dist) * mat; vec2 q4 = mat2(.96, .28, -.28, .96) * q * 4.7; vec4 mz = vec4(.5), mzn = vec4(.5); if (nr > 0.) { mz = texture(tM, q4); mzn = texture(tMn, q4); float gr = mix(mz.r, mz.g + .12, smoothstep(52., 40., T)); bedc *= mix(1., .62 + .80 * gr, nr); bedc = mix(bedc, bedc * 1.5 + .015, smoothstep(.72, .9, gr) * nr * .6); }

  if (grit.w > .01) { float r = length(p - grit.xy) / grit.z, k = smoothstep(1.15, .2, r + (g2.a - .5) * .8); vec4 z = texture(tS, p / .042 + .3); bedc = mix(bedc, vec3(.010, .012, .016) + .10 * smoothstep(.80, .95, z.a), smoothstep(.62 - .34 * k, .70 - .30 * k, z.a * .7 + texture(tG, p * 31.).g * .3) * step(.02, k) * grit.w); } // 撒的金刚砂
  float snow = snowy(p, A.x, up - .5 * air.y, g1, g2); snow = smoothstep(.25, .6, snow) * smoothstep(-.02, .12, up); bedc = mix(bedc, white1(g2.r * .7 + s.a * .3), snow); mat *= 1. - snow; nr *= 1. - snow;

  // 起伏：大图的斜度加上细节的斜度
  vec2 n = N2(R.xy) * 1.5; float near = smoothstep(7., .5, dist); n += -N2(sn.xy) * (1. - mat) * mix(.95, .4, wet) * mix(.35, 1., near); n += -(N2(mn.xy) * .75 * smoothstep(36., 52., T) * (1. - .75 * smoothstep(-.02, .2, up)) + N2(mn.zw) * 1.15 * bump) * mat * mix(.3, 1., near); n += -(N2(mzn.xy) * .55 * smoothstep(38., 52., T) + N2(mzn.zw) * .95 * smoothstep(54., 38., T)) * nr; n = mix(n, N2(R.xy) * 1.3 - N2(sn.xy) * .10 * near, snow); vec3 N = normalize(vec3(n.x, 1., n.y));
  float ao = R.w * mix(sn.z, 1., max(snow, .35 + .5 * mat)), vis = mix(R.z, 1., .12);
  if (dep > 0.) { // 水底的光网：波纹聚的光，水越深越散
    float ph = fract(time * .55), pj = fract(ph + .5); vec2 fl = C.yz * 1.2, wb = (texture(tW, p / .41 + time * vec2(.031, .021)).rg - .5) * .05, q1 = p * 1.31 + wb, q2 = mat2(.8, .6, -.6, .8) * p * 1.73 - wb; float a = texture(tG, q1 - fl * ph).g, b = texture(tG, q1 - fl * pj + .37).g, a2 = texture(tG, q2 - fl * ph).g, b2 = texture(tG, q2 - fl * pj + .61).g, k = abs(1. - 2. * ph), net = pow(1. - max(mix(a, b, k), mix(a2, b2, k) * .9), 5.); vis *= mix(1., .82 + 1.35 * net, smoothstep(.02, .5, dep) * smoothstep(30., 6., dep) * .75); }
  vec3 col = lit(bedc, P, N, V, mix(shadow(P, N), .64, smoothstep(4., 13., dep) * .85) * vis, ao, mix(mix(.05, .5, damp * (1. - rim)), .72, out1) * (1. - wet) * (1. - snow), mix(mat * .55, .45, snow)); 
  if (fizz > .01 && dist < 1.4 && wet > .5) { // 晒着太阳的毯子上挂着的氧气珠
    vec2 b = p / .0042, r = h2(ivec2(floor(b)), 4096, 53), r2 = h2(ivec2(floor(b)), 4096, 59); float live = mat * smoothstep(34., 42., T) * smoothstep(68., 60., T) * (1. - snow), rad = (.12 + .27 * r2.y * r2.y) * (.45 + .55 * fract(time * .013 + r.x)) * min(1., fizz * 1.4);
    if (r2.x < .34 * live * smoothstep(.36, .60, g1.r * .6 + g2.a * .4)) { vec2 q = (fract(b) - .5 - (r - .5) * .36) / rad, vd = normalize(V.xz + 1e-5); q -= vd * dot(q, vd) * (1. - max(.45, V.y)) * .8; float l = length(q), e = max(.03, dist * .0011 / (rad * .0042)); if (l < 1. + e) { vec3 Nb = normalize(vec3(q.x, sqrt(max(.0, 1. - l * l)) + .05, q.y)); float in1 = smoothstep(1. + e, 1. - e, l); vec3 bc = col * mix(.60, 1.12, smoothstep(.25, .9, Nb.y)) + beam * vis * (pow(max(dot(Nb, normalize(sun + V)), 0.), 90.) * 1.3 + smoothstep(.72, .95, l) * max(-dot(normalize(q + 1e-5), normalize(sun.xz + 1e-5)), 0.) * .10); col = mix(col, bc, in1 * smoothstep(1.4, .7, dist)); } } }
  o = vec4(fog(col, dist), 1.);
}`;

// 外面那一圈
export const LAND_VS = BASE + `in vec3 pos, nor; in vec4 uv; uniform mat4 vp; out vec3 P, N0; out vec4 M; void main(){ P = pos; P.y += air.y * .050 * (1. - max(uv.y, sat(uv.z * 3.))); N0 = nor; M = uv; gl_Position = vp * vec4(P, 1.); }`;
export const LAND_FS = BASE + SKY + SHADE + SNOW + `uniform sampler2D tS, tSn, tM, tMn, tE; uniform vec3 eye; in vec3 P, N0; in vec4 M; out vec4 o;
void main(){
  vec2 p = P.xz; vec3 V = normalize(eye - P); float dist = length(eye - P), near = smoothstep(9., 1., dist); vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g3 = texture(tG, p * .037 + .2), s = texture(tS, p / .6), sn = texture(tSn, p / .6), sb = texture(tS, p.yx / 1.47 + .3);
  float clear = smoothstep(16., 4., dist); vec3 c = pow(mix(vec3(.60, .59, .55), s.rgb, .25 + .75 * clear), vec3(2.2)) * (.78 + .5 * pow(mix(vec3(.6), sb.rgb, clear), vec3(2.2))) * 1.32; float white = sat(M.w * .5 + (g0.a - .5) * .9 + (g1.r - .5) * .5); c = mix(c, mix(${hex('b9b3a6')}, ${hex('e6e2d8')}, g1.r) * (.8 + .34 * s.a), white * .8); c = mix(c, c * ${hex('d8c4a4')} * 1.2, smoothstep(.48, .68, g0.r) * .6);
  vec2 em = p / 80. + .5; float gr = mix(texture(tE, em).r, .9, smoothstep(.36, .5, max(abs(em.x - .5), abs(em.y - .5)))); gr = sat(gr * 1.15 + ((g1.a - .5) * .7 + (g3.a - .5) * .6) * step(.02, gr)); vec3 turf = mix(${hex('9b8f5c')}, ${hex('727545')}, smoothstep(.35, .65, g0.a * .6 + g3.r * .5)); turf = mix(turf, ${hex('b7a578')}, min(1., smoothstep(.46, .70, g1.r * .5 + g3.a * .5) * .75 + .7 * air.w)) * (.55 + .75 * texture(tG, p * 5.3).r); c = mix(c, turf, smoothstep(.15, .6, gr) * .92);
  c = mix(c, c * vec3(.62, .59, .52), M.y);
  // 水沟的下游：水摊成薄薄一层，一缕一缕往外散，毯子从橙褐变成灰褐，越走越稀
  float ap = 0., film = 0.; vec4 m = vec4(.5); vec2 mb = vec2(0.); if (M.z > .004) {
    vec2 w = p + (vec2(texture(tG, p * .117).r, texture(tG, p.yx * .131 + .4).r) - .5) * vec2(2.6, 1.5); float r1 = texture(tG, vec2(w.x * .053, w.y * .47)).r, r2 = texture(tG, vec2(w.x * .149 + .3, w.y * 1.31 + .1)).r, r3 = texture(tG, vec2(w.x * .41, w.y * 3.7) + .6).r, run = r1 * .5 + r2 * .34 + r3 * .16, away = smoothstep(8.5, 24., p.x);
    ap = smoothstep(.36, .60, M.z * mix(1.25, .80, away) + (run - .5) * mix(1.1, 2.3, away)); film = ap * smoothstep(.47, .60, run); m = texture(tM, w * vec2(1.7, 2.3)); mb = (texture(tMn, w * vec2(1.7, 2.3)).zw * 2. - 1.) * ap * near;
    vec3 warm = mix(${hex('553716')}, ${hex('96601f')}, r2 * .6 + m.r * .5), cool = mix(${hex('4f4329')}, ${hex('8d7a4f')}, r3 * .5 + m.r * .5); c = mix(c, c * ${hex('d2b98c')}, smoothstep(.12, .40, M.z + (run - .5) * .8)); c = mix(c, mix(warm, cool, sat(away * 1.1 + (r1 - .5) * 1.4)) * (.62 + .7 * m.g), ap); c *= mix(1., .80, film); }
  float snow = patchy(p) * smoothstep(.55, .2, max(M.y, M.z * 1.6) + (g1.r - .5) * .5) * smoothstep(.16, .34, g0.a * .5 + s.a * .2 * clear + .25 - .2 * gr * (1. - clear)); c = mix(c, white1(g1.r), snow); ap *= 1. - snow; film *= 1. - snow;
  vec2 n = -(sn.xy * 2. - 1.) * near * .9 * (1. - gr) * (1. - .85 * snow) + (vec2(g1.r, texture(tG, p.yx * .57 + .5).a) - .5) * .9 * (1. - ap * .8); n = mix(n, -mb * .8, ap * .8) * (1. - .75 * film); vec3 N = normalize(N0 + vec3(n.x, 0., n.y) * .7); o = vec4(fog(lit(c, P, N, V, shadow(P, N0), mix(sn.z, 1., .5), max(M.y * .45 * (1. - ap), film * .88) * (1. - snow), max(ap * .3, snow * .4)), dist), 1.);
}`;
