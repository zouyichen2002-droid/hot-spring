// 石灰华台阶的地面和水面：一圈圈池子、弯弯的唇口、挂着细台阶的坎，白的、橙的、绿的，还有池面上那层石头结的薄冰
import { hex, BASE, NOISE, SKY, SHADE, SNOW } from './glsl.js';
import { EW, EH, CELL } from './land.js';
import { HILL } from './terrace.js';

// 地势和水面：一面大坡，水面一级一级。高低图里存的是离这面坡有多高，数小，才存得细
export const LIE = `uniform sampler2D tL; float hill(vec2 p){ ${HILL} } float waterY(vec2 p){ return hill(p) + textureLod(tL, ext(p), 0.).g; }`;
const FIELD = `uniform sampler2D uA, uB, uC; `;

// 顺着水、顺着坡往下抹成的丝
export const LIC = BASE + FIELD + `in vec2 uv; out vec4 o; void main(){ vec2 p = uv, q = uv, st = .0042 / L, a = vec2(0., 1.), b = a; float s = 0., c = 0.; for (int i = 0; i < 20; i++) { vec2 v = texture(uC, p).yz, w = texture(uC, q).yz; float l = length(v), m = length(w); if (l > 1e-5) a = v / l; if (m > 1e-5) b = w / m; p += a * st; q -= b * st; s += texture(tG, p * L * .62).b + texture(tG, q * L * .62).b; c += texture(tG, p * L * .19 + .3).b + texture(tG, q * L * .19 + .3).b; } o = vec4(sat((s / 40. - .5) * 3.4 + .5), sat((c / 40. - .5) * 2.8 + .5), 0., 1.); }`;

// 高低。模型一格快五厘米，直接放大就糊成一片坡；这里让每一点只跟高度差不多的邻居取平均，坎和唇口就利落了
export const HEIGHT = BASE + NOISE + FIELD + SNOW + `uniform sampler2D uE, sB, sC, tK; in vec2 uv; layout(location = 0) out vec4 o; layout(location = 1) out vec4 stuff; const ivec2 SZ = ivec2(${EW}, ${EH}); const float CE = ${CELL.toFixed(6)};
  vec4 soft(vec2 u, float n, float lod){ vec2 a = u * n - .5, f = fract(a); f = f * f * (3. - 2. * f); return textureLod(tG, (floor(a) + .5 + f) / n, lod); } // 粗噪声，磨圆了的
  float dome(vec2 p, int s){ vec3 c = cells(p, 4096, s, .9); return max(0., 1. - c.x * c.x * 1.9); }
  void main(){
    vec2 p = uv * L + O; vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11), g4 = texture(tG, p * 11.3 + .2), K = texture(tK, uv); float h0 = hill(p); vec2 rim2 = min(p - O, O + L - p); float inn = smoothstep(0., .3, min(rim2.x, rim2.y));
    vec4 s2 = soft(p * .92 + .11, 16., 5.), s3 = soft(p * .42 + .7, 16., 5.); vec2 c = (p - O) / CE - .5 + ((vec2(s2.r, s2.a) - .5) * 1.1 + (vec2(s3.r, s3.a) - .5) * 3.0 + (vec2(g4.r, g4.a) - .5) * .05) * inn, i0 = floor(c), f = c - i0, g = 1. - f; ivec2 I = ivec2(i0) - 1;
    vec4 bx = vec4(g.x*g.x*g.x, 4. + f.x*f.x*(3.*f.x - 6.), 4. + g.x*g.x*(3.*g.x - 6.), f.x*f.x*f.x) / 6., by = vec4(g.y*g.y*g.y, 4. + f.y*f.y*(3.*f.y - 6.), 4. + g.y*g.y*(3.*g.y - 6.), f.y*f.y*f.y) / 6.;
    vec4 dx = vec4(-g.x*g.x, 3.*f.x*f.x - 4.*f.x, 1. + 2.*f.x - 3.*f.x*f.x, f.x*f.x) / 2., dy = vec4(-g.y*g.y, 3.*f.y*f.y - 4.*f.y, 1. + 2.*f.y - 3.*f.y*f.y, f.y*f.y) / 2.;
    float w[16]; vec3 e[16]; ivec2 at[16]; float l0 = 0., lo = 9., hi = -9.; vec2 gl = vec2(0.);
    for (int q = 0; q < 16; q++) { ivec2 a = ivec2(q & 3, q >> 2); at[q] = clamp(I + a, ivec2(0), SZ - 1); vec4 t = texelFetch(uE, at[q], 0); e[q] = vec3(t.r - h0, t.g, t.b); w[q] = bx[a.x] * by[a.y]; l0 += w[q] * e[q].x; gl += vec2(dx[a.x] * by[a.y], bx[a.x] * dy[a.y]) * t.r / CE; lo = min(lo, e[q].x); hi = max(hi, e[q].x); }
    // 坡：跟高度差不多的邻居取平均，坎就有六七十度，不会糊成一片
    float l1 = 0., film = 0., sm = 0.; for (int q = 0; q < 16; q++) { float d = e[q].x - l0, k = w[q] * exp(-d * d * 620.); sm += k; l1 += k * e[q].x; } l1 /= sm; sm = 0.; for (int q = 0; q < 16; q++) { float d = e[q].x - l1, k = w[q] * exp(-d * d * 1953.); sm += k; film += k * clamp(e[q].y - e[q].z, -.02, .0011); } film /= sm;
    // 池：先认出这一点归哪个池子管。lb 是它能装到多高，D 有多深，G 离满还差多少，inside 是有几分算在池子里
    float lb = l1, D = 0., G = 0., inside = 0.; for (int n = 0; n < 3; n++) { float a = 0., t = 0.; for (int q = 0; q < 16; q++) { float d = e[q].x - lb, k = w[q] * smoothstep(.003, .008, e[q].y) * exp(-d * d * 3500.); a += k; t += k * e[q].x; } if (a > 1e-4) lb = t / a; }
    for (int q = 0; q < 16; q++) { float d = e[q].x - lb, k = w[q] * smoothstep(.003, .008, e[q].y) * exp(-d * d * 14000.); inside += k; D += k * e[q].y; G += k * e[q].z; } if (inside > 1e-4) { D /= inside; G /= inside; }
    vec4 m = vec4(0.); float ms = 0.; for (int q = 0; q < 16; q++) { float d = e[q].x - l1, k = w[q] * exp(-d * d * 1100.); ms += k; vec4 b = texelFetch(sB, at[q], 0); m += k * vec4(b.xy, b.w, texelFetch(sC, at[q], 0).x); } m /= ms;
    float T = texture(uA, uv).x, full = D - G, water = step(.0025, full), basin = smoothstep(.30, .74, inside), ring = smoothstep(.09, .25, inside) * (1. - smoothstep(.36, .62, inside)); D = mix(min(D, .034 + .3 * max(0., D - .034)), D, water);
    float bed = l1 - D * basin, rim = lb + .0010 + .0050 * (s2.a - .36) + .0016 * (g2.r - .5); bed = mix(bed, max(bed, rim), ring); // 唇口：薄薄一道边，比池面略高
    float lev = water > .5 && inside > .30 ? lb - G : -9., pond = lev > -8. ? smoothstep(.002, .012, lev - bed) : 0., wet = max(smoothstep(-.004, .0005, film), step(-8., lev) * step(bed, lev)); vec2 q = p + 40. + (vec2(g2.r, g2.a) - .5) * .03; // lev：这一点上面有没有一池水，水面在哪
    float slope1 = length(gl), face = smoothstep(.22, .75, slope1) * (1. - pond), live = max(m.x, m.y);
    float old1 = smoothstep(.2, .7, m.w); bed += ((K.g - .5) * mix(.0036, .0070, old1) + (K.r - .5) * .0014) * face * inn;                                                                // 坎上往下淌出来的棱
    bed += ((g4.r - .5) * .0036 + (g2.a - .5) * .0050) * (1. - .55 * pond) * inn + (g1.r - .5) * .010 * smoothstep(.4, .9, m.w) * inn;                                                       // 石面不平
    float hot = smoothstep(40., 47., T); bed += pond * hot * (.0085 * dome(q * 30., 71) + .0040 * dome(q * 68., 72) - .004);                                                             // 热池子底上一丛丛的文石
    vec3 v = cells(q * 58. + (vec2(g4.r, g4.a) - .5) * .8, 4096, 73, .9); bed += pond * m.x * (1. - hot) * ((1. - smoothstep(.02, .22, v.y - v.x)) * .0022 * smoothstep(.40, .60, g1.a) + (g2.r - .5) * .005);                  // 凉池子的绿毯：一两厘米一格的网
    bed += live * (1. - pond) * ((K.r - .5) * .0022 + .0014 * dome(q * 90., 74));
    float sn = snowy(p, T, -film / .05 + .02, g1, g2) * (1. - wet); bed += sn * (.030 + .020 * g1.a + .010 * g2.r) * inn; m.w = mix(m.w, .5, sn);
    float top = max(lev, bed + (film > 0. ? film : min(film, -.0015)));
    o = vec4(bed, top, 0., 1.); stuff = m; }`;

// 斜度存成法线：坎很陡，照老办法存会顶到头
export const RELIEF = BASE + `uniform sampler2D tH; in vec2 uv; out vec4 o; float at(vec2 u){ return hill(u * L + O) + texture(tH, u).r; } void main(){
    vec2 e = 1. / vec2(textureSize(tH, 0)), d = L * e; float h = at(uv), hx = at(uv + vec2(e.x, 0.)) - at(uv - vec2(e.x, 0.)), hz = at(uv + vec2(0., e.y)) - at(uv - vec2(0., e.y)); vec3 n = normalize(vec3(-hx / (2. * d.x), 1., -hz / (2. * d.y)));
    float rise = sun.y / length(sun.xz), occ = 0.; vec2 dir = normalize(sun.xz); for (int i = 1; i <= 24; i++) { float t = .0022 * float(i) + .00042 * float(i * i); occ = max(occ, (at(uv + dir * t / L) - h - t * rise) / (.0012 + t * .10)); }
    float ao = 0.; for (int a = 0; a < 10; a++) { float an = float(a) * .62832; vec2 D = vec2(cos(an), sin(an)); float m = 0.; for (int k = 1; k <= 5; k++) { float r = .0045 * float(k * k); m = max(m, (at(uv + D * r / L) - h) / r); } ao += m / sqrt(1. + m * m); }
    o = vec4(n.xz * .5 + .5, 1. - sat(occ), sat(1. - ao / 10. * 1.05)); }`;

/* ── 颜色 ── */
// 石头：刚长出来的雪白，干了几个月发灰，老的灰里带褐斑。里外两张地用同一份
const STONE = `
vec3 stone(vec2 p, float age, float clear, vec4 g0, vec4 g1, vec4 g2, vec4 s){
  vec4 g3 = texture(tG, p * .037 + .2), g5 = texture(tG, p.yx * .093 + .2); float fine = mix(.5, g2.r, clear), sa = mix(.42, s.a, clear), k = g1.r * .42 + fine * .30 + sa * .28;
  vec3 a = mix(${hex('d3d2cc')}, ${hex('edeeec')}, smoothstep(.28, .66, k)), b = mix(${hex('85827c')}, ${hex('b6b2aa')}, smoothstep(.28, .70, k + (g0.a - .5) * .4)); b = mix(b, b * ${hex('cdbb9c')} * 1.30, smoothstep(.52, .74, g3.a * .5 + g0.r * .3 + g1.a * .2) * .45); b = mix(b, ${hex('68655f')}, smoothstep(.54, .74, g5.r * .5 + g2.a * .3 * clear + g1.r * .2) * .55); b = mix(b, ${hex('cfcac0')}, smoothstep(.58, .76, g0.r * .5 + g1.a * .5) * .6);
  return mix(a, b, smoothstep(.12, .85, age)) * (.90 + .16 * s.a); }
`;
const COATS = `
// 橙的：四十几度到六十来度。越热越黄，越凉越红褐
vec3 rust(float t){ vec3 c = mix(${hex('74503e')}, ${hex('9c6549')}, smoothstep(43., 49., t)); c = mix(c, ${hex('bd8b63')}, smoothstep(49., 56., t)); c = mix(c, ${hex('d3b08c')}, smoothstep(56., 61., t)); return mix(c, ${hex('e6d9c6')}, smoothstep(61., 65., t)); }
// 绿的：热的一头橄榄黄，凉的一头浅褐；池子里深得发黑
vec3 moss(float t, float pond, float n){ vec3 c = mix(${hex('c9bda6')}, ${hex('9c8a63')}, smoothstep(24., 34., t)), d = mix(${hex('b0a48c')}, ${hex('6a6545')}, smoothstep(23., 34., t)); c = mix(c, ${hex('a67f4c')}, smoothstep(37., 47., t)); d = mix(d, ${hex('453a22')}, smoothstep(.46, .66, n) * smoothstep(27., 35., t)); d = mix(d, ${hex('7d7a34')}, smoothstep(44., 51., t) * .7); return mix(c, d, pond); }`;

export const GROUND_VS = BASE + `in vec2 pos; uniform sampler2D tH; uniform vec4 patchAt; uniform float lod; uniform mat4 vp; out vec3 P; void main(){ vec2 p = patchAt.z > 0. ? patchAt.xy + pos * patchAt.z : pos; float h = hill(p) + textureLod(tH, ext(p), lod * .55).r; P = vec3(p.x, h, p.y); gl_Position = vp * vec4(P, 1.); }`;

export const GROUND_FS = BASE + NOISE + SKY + SHADE + SNOW + FIELD + `uniform sampler2D tH, tN, tK, tQ, tW, tS, tSn, tM, tMn; uniform vec3 eye; uniform vec4 hole, grit; uniform float fizz; in vec3 P; out vec4 o;` + STONE + COATS + `
// 陡的地方从侧面贴图，平的地方从上面贴，纹路才不会拉长
vec4 wrap(sampler2D t, vec3 q, vec3 k){ vec3 a = dFdx(q), b = dFdy(q); vec4 c = vec4(0.); if (k.y > 0.) c += k.y * textureGrad(t, q.xz, a.xz, b.xz); if (k.z > 0.) c += k.z * textureGrad(t, vec2(q.x, -q.y), vec2(a.x, -a.y), vec2(b.x, -b.y)); if (k.x > 0.) c += k.x * textureGrad(t, vec2(q.z, -q.y), vec2(a.z, -a.y), vec2(b.z, -b.y)); return c; }
void main(){
  vec2 p = P.xz, uv = ext(p); if (hole.z > 0. && max(abs(p.x - hole.x), abs(p.y - hole.y)) < hole.z) discard; vec3 V = normalize(eye - P); float dist = length(eye - P), near = smoothstep(7., .5, dist);
  vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11), g4 = texture(tG, p * 11.3 + .2), s = texture(tS, p / .6), A = texture(uA, uv), C = texture(uC, uv), Q = texture(tQ, uv), K = texture(tK, uv), R = texture(tN, uv); vec2 h = texture(tH, uv).rg;
  vec3 N0; N0.xz = R.xy * 2. - 1.; N0.y = sqrt(max(.02, 1. - dot(N0.xz, N0.xz))); vec3 k3 = pow(abs(N0), vec3(5.)); k3 = max(k3 / (k3.x + k3.y + k3.z) - .06, 0.); k3 /= k3.x + k3.y + k3.z; float steep = 1. - k3.y, film = h.g - h.r, T = A.x + (g1.a - .5) * 5. + (K.g - .5) * 4., wet = smoothstep(-.0012, .0005, film), dep = max(0., film), pond = smoothstep(.003, .012, dep), damp = smoothstep(-.016, .0, film);
  vec4 m = wrap(tM, P / .32, k3), mn = wrap(tMn, P / .19, k3);

  // 石头。水刚退的白，往上越来越灰；陡坎上有往下淌的旧水痕
  float age = sat(Q.a + ((g1.r - .5) * .55 + (g2.a - .5) * .35) * smoothstep(.05, .4, Q.a)); vec3 c = stone(p, age, 1., g0, g1, g2, s); c = mix(c, c * ${hex('b9ab94')} * 1.15, steep * smoothstep(.45, .80, K.g) * smoothstep(.2, .7, age) * .5); c *= mix(1., .80, damp * (1. - wet)); c = mix(c, mix(${hex('d6d7d2')}, ${hex('eff1f0')}, smoothstep(.3, .7, K.r * .5 + g2.r * .5)), wet * .75 * (1. - .8 * smoothstep(.3, .8, age)));
  c *= mix(.78, 1.05, smoothstep(.30, .95, R.w)); // 凹处暗一点，唇口亮一点

  // 白丝打底的那一层：奶白里透一点肉色，傍晚整片变粉
  float dusk = sat(day.y * 1.25), str = smoothstep(.12, .55, Q.b + (K.r - .5) * .5 + (g2.r - .5) * .2), th = smoothstep(.30, .70, K.r * .55 + K.g * .25 + m.r * .25); vec3 silk = mix(mix(${hex('d9c4ab')}, ${hex('f3e9da')}, th), mix(${hex('d98f7b')}, ${hex('f6c3ae')}, th), sat(.06 + dusk * 1.0)); c = mix(c, silk, str * .72 * wet);
  // 橙的
  float bare = smoothstep(.80, 1.02, R.w) * (1. - pond), org = smoothstep(.34, .86, Q.g * .98 + ((K.r - .5) * .75 + (K.g - .5) * 1.1) * mix(.35, 1., steep) + (g2.r - .5) * .55 + (g1.r - .5) * .5 + (m.r - .5) * .22 - .30 * bare), n1 = K.r * .45 + m.r * .35 + g2.a * .20; vec3 oc = rust(T + (g2.r - .5) * 9. + (g1.a - .5) * 9.) * (.58 + .60 * n1 + .10 * m.g); oc = mix(oc, ${hex('a78a6a')} * (.7 + .5 * n1), smoothstep(.50, .74, g1.a * .4 + g2.a * .3 + K.g * .3) * .55); oc = mix(oc, ${hex('6f3a1c')} * (.7 + .5 * m.g), smoothstep(.56, .74, g1.r * .5 + K.g * .5) * .55 * pond); oc = mix(oc, vec3(dot(oc, vec3(.34, .52, .14))), .20); c = mix(c, oc, org * mix(.86, .95, pond) * wet);
  // 绿的
  float grn = smoothstep(.16, .62, Q.r + (K.r - .5) * .45 + (g2.r - .5) * .38 + (m.g - .4) * .22); vec3 gc = moss(T + (g2.a - .5) * 9., pond, g1.r * .55 + g2.r * .45) * (.56 + .52 * m.g + .34 * K.r); gc = mix(gc, vec3(dot(gc, vec3(.34, .52, .14))) * vec3(1.06, .99, .90), .22); c = mix(c, gc, grn * mix(.58, .95, smoothstep(22., 33., T)) * wet); float mat = max(org, grn) * wet;
  // 刚干掉的毯子：褪成灰绿的一层皮
  c = mix(c, c * ${hex('b7ab86')}, max(Q.r, Q.g) * (1. - wet) * .7);

  // 凑到跟前才看得见：石头上一粒粒的结晶，毯子上的丝
  float nr = smoothstep(.62, .16, dist); vec4 mzn = vec4(.5); if (nr > 0.) { vec3 q3 = P / .046; vec4 mz = wrap(tM, q3, k3); mzn = wrap(tMn, q3, k3); c *= mix(1., .70 + .62 * mix(mz.g + .1, mz.r, mat * .6), nr); c = mix(c, c * 1.35 + .02, smoothstep(.70, .92, mz.g) * nr * (1. - mat) * .6); }
  if (grit.w > .01) { float r = length(P - vec3(grit.x, P.y, grit.y)) / grit.z + (g4.r - .5) * .30 + (g2.a - .5) * .5, t = smoothstep(1.02, .92, r) * grit.w; c = mix(c, mix(${hex('f2eee4')}, ${hex('d8d2c4')}, g4.a), t); float band = smoothstep(.97, .90, r) * smoothstep(.70, .80, r) * grit.w; c = mix(c, mix(${hex('46572f')}, ${hex('65763f')}, g4.r), band * .8); } // 敲开的一小块：白茬口下面一道绿

  float snow = snowy(p, A.x, -film / .05 + .02, g1, g2) * (1. - wet); snow = smoothstep(.25, .6, snow); c = mix(c, white1(g2.r * .7 + s.a * .3), snow); mat *= 1. - snow; nr *= 1. - snow;

  // 起伏，加上水膜往下跑的波纹
  vec3 N = N0; N.xz += -(mn.zw * 2. - 1.) * mix(.30, .46, mat) * mix(.35, 1., near) * (1. - snow) - (mn.xy * 2. - 1.) * .22 * mat * near; N.xz += -((mzn.zw * 2. - 1.) * .42 + (mzn.xy * 2. - 1.) * .20) * nr;
  float run = wet * (1. - pond) * (1. - snow); if (run > .01) { float a = dot(vec2(P.x, P.z), normalize(vec2(-N0.z, N0.x) + vec2(1e-4, 0.))); vec2 w1 = texture(tW, vec2(a * 7.3, P.y * 2.6 + p.y * .8 + time * .33)).rg - .5, w2 = texture(tW, vec2(a * 15.1 + .3, P.y * 4.7 + p.y * 1.3 + time * .56)).rg - .5; N.xz += (w1 + w2 * .7) * run * mix(.28, .55, steep); }
  // 坎上的细台阶：顺着等高线一道一道，一两厘米一级，每一级都是个小小的唇口
  float mic = smoothstep(.22, .55, steep) * smoothstep(3.0, 1.0, dist) * (1. - pond) * (1. - snow); if (mic > .01) { vec2 dn = normalize(N0.xz + 1e-5); float al = dot(p, vec2(-dn.y, dn.x)), Yt = hill(p) + h.r, ph = Yt / mix(.017, .011, g1.r) + (g1.a - .5) * 1.6 + (g2.r - .5) * .9 + (g4.a - .5) * .35, fr = fract(ph), lipm = smoothstep(.0, .12, fr) * smoothstep(.40, .16, fr), led = smoothstep(.42, .60, fr) * smoothstep(1., .88, fr); mic *= .35 + .65 * smoothstep(.38, .62, g1.r * .5 + g2.a * .5);
    N = normalize(mix(N, normalize(vec3(N0.x, .10, N0.z)), lipm * mic * .55)); N = normalize(mix(N, normalize(vec3(N0.x * .25, 1., N0.z * .25)), led * mic * .75)); c *= mix(1., mix(.84, 1.10, smoothstep(.0, .5, abs(fr - .38)) * .5 + .62 * lipm), mic * .8); }
  N = normalize(N); vec2 Rs = mix(R.zw, textureLod(tN, uv, 2.4).zw, smoothstep(.2, .5, steep) * .85); float ao = mix(pow(Rs.y, .8), 1., .30), vis = mix(Rs.x, 1., .06);
  if (dep > .001) { float ph = fract(time * .55), pj = fract(ph + .5); vec2 fl = C.yz * .9, wb = (texture(tW, p / .41 + time * vec2(.031, .021)).rg - .5) * .05, q1 = p * 1.31 + wb, qq = mat2(.8, .6, -.6, .8) * p * 1.73 - wb; float c1 = texture(tG, q1 - fl * ph).g, c2 = texture(tG, q1 - fl * pj + .37).g, c3 = texture(tG, qq - fl * ph).g, c4 = texture(tG, qq - fl * pj + .61).g, k = abs(1. - 2. * ph), net = pow(1. - max(mix(c1, c2, k), mix(c3, c4, k) * .9), 5.); vis *= mix(1., .84 + 1.25 * net, smoothstep(.002, .025, dep) * .8); }
  vec3 col = lit(c, P, N, V, shadow(P, N0) * vis, ao, mix(.10 * damp, mix(.80, .0, pond), wet) * (1. - snow), mix(mix(.22, .42, mat), .45, snow));
  o = vec4(fog(col, dist), 1.);
}`;

// 水面：台阶上的水一池一个高低，铺不成一张布。看着画好的地，逐点算出它上面的水面在哪儿
export const WATER = BASE + NOISE + SKY + SHADE + FIELD + `
uniform sampler2D tH, tN, tW, tR, bg, bgz; uniform mat4 vp, ivp; uniform vec3 eye; uniform vec4 spring[2]; in vec2 uv; out vec4 o;
vec2 N2(vec2 v){ return v * 2. - 1.; }
void main(){
  vec2 sc = uv; float z = texture(bgz, sc).r; if (z > .99999) discard; vec4 q4 = ivp * vec4(vec3(sc, z) * 2. - 1., 1.); vec3 S = q4.xyz / q4.w, I0 = normalize(S - eye); vec2 e0 = ext(S.xz); if (min(e0.x, e0.y) < .003 || max(e0.x, e0.y) > .997 || I0.y > -.004) discard;
  vec2 h0 = texture(tH, e0).rg; float y = hill(S.xz) + h0.g; if (h0.g - h0.r < .0025) { vec2 n0 = texture(tN, e0).xy * 2. - 1.; float l0 = length(n0); if (l0 < .25) discard; vec2 s1 = S.xz + n0 / l0 * .012; h0 = texture(tH, ext(s1)).rg; if (h0.g - h0.r < .0025) discard; y = hill(s1) + h0.g; } if (S.y > y) discard; vec3 P = eye + I0 * ((y - eye.y) / I0.y); vec2 p = P.xz, u = ext(p); vec2 h1 = texture(tH, u).rg; float d = max(clamp(h1.g - h1.r, 0., .2), min(y - S.y, .03)), flat1 = smoothstep(.0, .0035, y - S.y); if (flat1 < .01) discard;
  vec4 cp = vp * vec4(P, 1.); float pz = cp.z / cp.w * .5 + .5; vec3 V = -I0; float dist = length(eye - P); vec4 A = texture(uA, u), B = texture(uB, u), C = texture(uC, u); vec2 vel = C.yz; float sp = min(length(vel) * 6., 1.6), far = smoothstep(9., 1., dist);

  vec2 wob = (texture(tG, p * .9).ra - .5) * .35; float ph = fract(time * .62), pj = fract(ph + .5), k = abs(1. - 2. * ph); vec2 fl = vel * 1.3 + vec2(.004, .002), a = N2(texture(tW, p / .5 - fl * ph).rg) + .8 * N2(texture(tW, mat2(.83, .56, -.56, .83) * p / .223 - fl * ph * 2.2 + .4 + wob).rg), b = N2(texture(tW, p / .5 - fl * pj + .53).rg) + .8 * N2(texture(tW, mat2(.83, .56, -.56, .83) * p / .223 - fl * pj * 2.2 + .9 + wob).rg);
  vec2 n = mix(a, b, k) * (.012 + .10 * smoothstep(.05, 1., sp)) * mix(.55, 1., far) + N2(texture(tW, p / .92 + time * vec2(.014, .010)).rg) * .010 + N2(texture(tW, p / .31 - time * vec2(.017, .012)).rg) * .006;
  vec2 e = L / vec2(textureSize(tR, 0)); n += vec2(texture(tR, u + vec2(e.x, 0.) / L).r - texture(tR, u - vec2(e.x, 0.) / L).r, texture(tR, u + vec2(0., e.y) / L).r - texture(tR, u - vec2(0., e.y) / L).r) / (2. * e.x) * .9;
  float boil = 0.; for (int i = 0; i < 2; i++) if (spring[i].z > 0.) { vec2 r = p - spring[i].xy; float l = length(r), g = exp(-l * l / .012) * spring[i].z; boil += g; n += (texture(tW, r * 3.1 + time * vec2(.21, .13)).rg - .5) * g * 1.0 + (texture(tW, r * 5.7 - time * vec2(.17, .25)).rg - .5) * g * .8 + normalize(r + 1e-5) * sin(l * 120. - time * 9.) * g * .06; } // 泉眼那儿往上翻
  vec3 N = normalize(vec3(-n.x, 1., -n.y));

  vec3 I = refract(-V, N, .752); float path = min(max(d, 0.) / max(-I.y, .25), .5); vec4 h = vp * vec4(P + I * path, 1.); vec2 at = h.xy / h.w * .5 + .5; { vec2 off = at - sc, room = mix(sc, 1. - sc, step(0., off)); at = sc + off * room / (room + abs(off) * 1.6 + 1e-4); } if (texture(bgz, at).r < pz) at = sc; vec3 c = texture(bg, at).rgb;
  float deep = path + d * .9, shd = shadow(P, vec3(0., 1., 0.)), lift = smoothstep(.02, .11, d), sunny = mix(.55, 1., shd), warm = smoothstep(38., 52., A.x); vec3 tint = exp(-deep * mix(vec3(2.2, .70, .95), vec3(5.0, 1.15, .50), warm)), blue = mix(${hex('a6d8d8')}, ${hex('5fb4d2')}, lift) * .72 * lamp(); float pale = 1. - .68 * smoothstep(.2, .7, max(B.x, B.y)); c = c * mix(vec3(1.), tint, pale) + blue * (1. - exp(-deep * mix(.55, 2.7, warm) * pale)) * sunny; // 水其实是清的，池底越白、水越深，看着越蓝
  float shine = .034 + .966 * pow(1. - sat(dot(N, V)), 4.6); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 rf = sky(R), H = normalize(sun + V); float nh = sat(dot(N, H)), g = (pow(nh, 900.) * 38. + pow(nh, 160.) * .7) * smoothstep(.001, .006, d);
  c = mix(c, rf, shine * .92) + SUNC * g * shd * (.02 + .98 * pow(1. - sat(dot(H, V)), 5.)); c = mix(c, vec3(.94, .96, .96) * (1. + shd) * lamp(), sat(boil * 1.5 - .25) * smoothstep(.50, .70, texture(tG, p * 9. + time * vec2(.31, .22)).r * .6 + texture(tG, p * 19. - time * vec2(.27, .35)).a * .4) * .55);

  // 静水面上结的薄冰，其实是石头：一片片拼着，边上翘一点
  float ice = (B.z * 1.05 + (texture(tG, p * 1.7).r - .5) * 1.5 + (texture(tG, p * 6.1 + .3).a - .5) * .9 - .25) * smoothstep(.003, .009, h1.g - h1.r); if (ice > .30) { vec2 wv = (texture(tG, p * 3.3).ra - .5) * 1.6 + (texture(tG, p * 13.).ra - .5) * .35; vec3 v = cells(p * 11. + 40. + wv, 4096, 91, 1.), v2 = cells(p * 31. + 7. + wv * 2., 4096, 92, 1.); float crk = smoothstep(.0, .05, v.y - v.x) * mix(1., smoothstep(.0, .09, v2.y - v2.x), step(.62, v.z)), on = smoothstep(.40, .47, ice + (v.z - .5) * .7 + (v2.z - .5) * .25) * mix(.30, 1., crk), grain = texture(tG, p * 23.).r * .6 + texture(tG, p * 61.).a * .4; vec3 q = lit(mix(${hex('c9cec8')}, ${hex('f1f1ec')}, smoothstep(.3, .7, grain)), P, normalize(vec3((texture(tG, p * 13.).ra - .5) * .30 + (v.z - .5) * .05, 1.).xzy), V, shd, 1., .30, .5); c = mix(c, q, on * mix(.30, .72, smoothstep(.45, 1., ice + (grain - .5) * .8))); }
  o = vec4(mix(texture(bg, sc).rgb, fog(c, dist), flat1), 1.);
}`;

// 外面那一圈：老台阶早干了，灰白的一大片，旧唇口一道一道，远处长了草
export const LAND_FS = BASE + SKY + SHADE + SNOW + `uniform sampler2D tS, tSn, tM, tMn, tE; uniform vec3 eye; in vec3 P, N0; in vec4 M; out vec4 o;` + STONE + `
void main(){
  vec2 p = P.xz; vec3 V = normalize(eye - P); float dist = length(eye - P), near = smoothstep(9., 1., dist), clear = smoothstep(16., 4., dist); vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11), g3 = texture(tG, p * .037 + .2), s = texture(tS, p / .6), sn = texture(tSn, p / .6), mn = texture(tMn, p / .19); vec3 n0 = normalize(N0);
  float out1 = smoothstep(4., 26., length(p - vec2(1., 1.))), age = sat(.66 + (g1.r - .5) * .55 + (g2.a - .5) * .35 * clear + .30 * out1); vec3 c = stone(p, age, clear, g0, g1, mix(vec4(.5), g2, clear), s);
  float sl = 1. - n0.y, b = fract(P.y / .062 + g1.r * 2.6 + g0.a * 4.); c *= mix(1., .74 + .40 * smoothstep(.02, .30, b), smoothstep(.02, .10, sl) * .9);
  vec2 em = p / 80. + .5; float gr = mix(texture(tE, em).r, .88, smoothstep(.36, .5, max(abs(em.x - .5), abs(em.y - .5)))); gr = sat(gr * 1.12 + ((g1.a - .5) * .7 + (g3.a - .5) * .6) * step(.02, gr)); vec3 turf = mix(${hex('9b8f5c')}, ${hex('727545')}, smoothstep(.35, .65, g0.a * .6 + g3.r * .5)); turf = mix(turf, ${hex('b7a578')}, min(1., smoothstep(.46, .70, g1.r * .5 + g3.a * .5) * .75 + .7 * air.w)) * (.55 + .75 * texture(tG, p * 5.3).r); c = mix(c, turf, smoothstep(.15, .6, gr) * .92);
  float snow = patchy(p) * smoothstep(.16, .34, g0.a * .5 + s.a * .2 * clear + .25 - .2 * gr * (1. - clear)) * smoothstep(.55, .2, (g1.r - .5) * .5); c = mix(c, white1(g1.r), snow);
  vec2 n = -(mn.zw * 2. - 1.) * near * .30 * (1. - gr) * (1. - .85 * snow) + (vec2(g1.r, texture(tG, p.yx * .57 + .5).a) - .5) * .7; vec3 N = normalize(n0 + vec3(n.x, 0., n.y) * .7); o = vec4(fog(lit(c, P, N, V, shadow(P, n0), mix(sn.z, 1., .6), 0., snow * .4), dist), 1.);
}`;

// 走路、停虫子要用的高度：高低图里已经全有了
export const skin = (v, x, z) => v.ground(x, z);
