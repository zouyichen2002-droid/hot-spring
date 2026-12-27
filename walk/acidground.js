// 酸泉的地面：瓷一样的白壳、挂着硫磺的黄丝、一级一级的铁锈小台阶、绿得发亮的藻、紫得发黑的毡子
import { hex, BASE, NOISE, SKY, SHADE, SNOW } from './glsl.js';
import { smooth, clamp, HU } from './land.js';

const FIELD = `uniform sampler2D uA, uB, uC; `;
// 两张大表：b 是 绿藻 铁锈 厚度 硫磺，c 是 紫藻 流向 沟底
const TERR = `
// 铁锈的小台阶：顺着水往下一级一级，边沿弯弯曲曲，每一级的唇口高出一线。x 是级里走到哪儿，y 是唇口
vec3 steps(vec2 p, vec4 g1, vec4 g2, float k){ float a = texture(tG, p * vec2(.40, .62) * k + .13).r, b = texture(tG, p * vec2(1.1, 1.7) * k + .41).a, f = p.x * 19. * k + (a - .5) * 9. + (b - .5) * 4.2 + abs(fract(p.y * 5.3 * k + a * 2.2 + b) - .5) * 1.5 + (g2.r - .5) * .7, t = fract(f); return vec3(t, smoothstep(.55, .92, t) * smoothstep(1., .955, t), fract(sin(floor(f) * 12.9898) * 43758.5453)); }`;
// 白滩：瓷白的硅壳，夹着灰泥和碎砂，几处淡黄的硫渍、浅褐的铁渍。里外两张地都用它，接缝才看不出来。clear：离得近、看得清几分
const PLAIN = `vec3 plain(vec2 p, float clear, vec4 g0, vec4 g1, vec4 s){
  vec4 g2 = texture(tG, p * 2.9 + .11), g3 = texture(tG, p * .037 + .2), g5 = texture(tG, p.yx * .093 + .2), sb = texture(tS, p.yx / 1.47 + .3); float sa = mix(.42, s.a, clear), fine = mix(.5, g2.r, clear);
  vec3 c = mix(${hex('b3aea3')}, ${hex('e6e2d8')}, smoothstep(.26, .72, g1.r * .42 + fine * .26 + sa * .34)); c = mix(c, ${hex('f1eee6')}, smoothstep(.58, .74, g0.a * .6 + g1.a * .4) * .55);
  vec3 gravel = pow(mix(vec3(.60, .58, .54), s.rgb, .25 + .75 * clear), vec3(2.2)) * (.80 + .5 * pow(mix(vec3(.6), sb.rgb, clear), vec3(2.2))) * 1.30; c = mix(c, gravel, smoothstep(.47, .64, g0.a * .55 + g1.a * .45 + (sa - .4) * .25) * .66);
  c = mix(c, c * ${hex('b4aea6')} * 1.12, smoothstep(.44, .66, g3.r * .6 + g0.r * .4 + (g2.a - .5) * .18) * .70); c = mix(c, c * ${hex('ecd58c')} * 1.05, smoothstep(.55, .74, g3.a * .6 + g0.r * .25 + g1.r * .15 + (fine - .5) * .2) * .50); c = mix(c, c * ${hex('d6a57e')} * 1.08, smoothstep(.56, .74, g5.r * .7 + g1.a * .3 + (fine - .5) * .2) * .42); return c; }`;

const RIM = `float inner(vec2 p){ vec2 e = min(p - O, O + L - p); return min(e.x, e.y); } `; // 离这块地的边还有多远
export const HEIGHT = BASE + NOISE + FIELD + SNOW + TERR + RIM + `uniform sampler2D tK; uniform float full; in vec2 uv; layout(location = 0) out vec4 o;
  float dome(vec2 p, int s){ vec3 c = cells(p, 4096, s, .9); return max(0., 1. - c.x * c.x * 1.9); }
  void main(){
    vec2 p = uv * L + O; vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11); vec2 w = (vec2(g1.r, g1.a) - .5) * .07 + (vec2(g2.r, g2.a) - .5) * .024; vec4 A = texture(uA, uv + w * .5 / L), B = texture(uB, uv + w * .7 / L), C = texture(uC, uv + w * .7 / L), K = texture(tK, uv);
    float h = texture(uC, uv + w * .4 / L).w + .32 * B.z, up = texture(uC, uv).w - full; vec2 q = p + 40. + w * .8; float slow = 1. - smoothstep(.03, .10, length(C.yz));
    float iron = smoothstep(.25, .75, B.y) * (1. - .8 * smoothstep(.35, .8, B.w)), pur = smoothstep(.30, .72, C.x + (g1.a - .5) * .7 + (g2.r - .5) * .3), gre = smoothstep(.25, .7, B.x);
    vec3 a = steps(p, g1, g2, 1.), b = steps(p + 7.3, g1, g2, 2.3); h += iron * (1. - .75 * gre) * (1. - pur) * mix(.35, 1., slow) * ((a.x - .5) * .060 + a.y * .030 + (a.z - .5) * .03 + ((b.x - .5) * .018 + b.y * .010)); // 一级两三毫米
    h += smoothstep(.2, .7, B.w) * ((K.r - .5) * .07 + (K.g - .5) * .08 + dome(q * 34., 81) * .03);                                                                                                       // 黄丝和絮
    h += gre * (.42 * dome(q * 26., 71) + .34 * dome(q * 58., 72) - .3) * .036;                                                                                                                         // 绿的只有薄薄一层
    float puff = .50 * dome(q * 9., 73) + .32 * dome(q * 21. + g2.xw, 74) + .18 * dome(q * 50., 75); h += pur * (.06 + (puff - .35) * .30 + (g2.a - .5) * .10);                                                  // 紫毡子鼓鼓囊囊，一两厘米厚
    float dry = smoothstep(-.03, .10, up), rim = smoothstep(-.06, .05, up) * smoothstep(.55, .10, up) * (1. - pur * .85) * (.2 + .8 * smoothstep(.44, .62, g1.r + (g2.a - .5) * .5)), knob = .55 * dome(q * 15. + g2.xw * 1.5, 64) + .30 * dome(q * 41., 65) + .15 * dome(q * 110., 66); h += rim * (.10 + .21 * knob);
    float sn = snowy(p, A.x, up, g1, g2);
    vec3 v = cells(q * 6.2 + w * 5., 4096, 77, .85), v2 = cells(q * 14. + w * 9., 4096, 78, .8); float crack = 1. - smoothstep(.0, .075, (v.y - v.x)), fine = 1. - smoothstep(0., .07, v2.y - v2.x), plate = smoothstep(.30, .75, up) * smoothstep(.42, .60, g0.r * .6 + g1.a * .4) * smoothstep(.12, .85, inner(p) + (g1.r - .5) * .5) * (1. - .88 * sn); h += plate * (smoothstep(.0, .5, v.y - v.x) * -.05 + .05 - .22 * crack - .07 * fine * step(.5, v.z)) ; // 干裂的白泥壳，边上微微翘
    h += ((g2.r - .5) * .11 + (g1.a - .5) * .24 * smoothstep(-.2, .6, up) + (g0.a - .5) * .5 * smoothstep(.2, 1., up)) * smoothstep(0., .4, inner(p));
    h += sn * (.75 + .5 * g1.a + .22 * g2.r); rim *= 1. - sn;
    o = vec4(slope(p.x) + HU * h, max(rim, plate * crack * (1. - sn) * -1.), 0., 1.); }`; // 第二个数：正的是白壳有多浓，负的是裂缝

const ALONG = `vec2 along(vec2 p){ return vec2(p.x, p.y - .22 * sin(p.x * .883 + 2.5)); }
`;
const DETAIL = `uniform sampler2D tS, tSn, tM, tMn;
` + ALONG + `// 比大图更细的起伏，单位米：干地上的细砂、紫毡子的绒
float fine(vec2 p, float pur, float mat){ float g = texture(tS, p / .6).a, n = texture(tM, along(p) / .21).g; return (g - .3) * .0026 * (1. - mat) + pur * (n - .4) * .0052; }`;
const COVER = `float purple(vec4 C, vec4 g1, vec4 g2, float mg){ return smoothstep(.30, .72, C.x + (g1.a - .5) * .7 + (g2.r - .5) * .3 + (mg - .4) * .25); }`;

// 三样住户各是什么颜色。桥两头的地共用这一份
const COATS = `
vec3 rusty(float old, float lip, float low, vec3 under, vec4 g1, vec4 g2, vec4 g4, vec4 m){ vec3 rust = mix(${hex('b8692d')}, ${hex('86421f')}, smoothstep(.15, .60, old)); rust = mix(rust, ${hex('4e2417')}, smoothstep(.55, 1., old) * .85); rust *= .62 + .34 * m.r + .40 * g4.a; rust = mix(rust, ${hex('cf8d47')} * (.72 + .45 * g4.r), lip * (1. - .45 * old)); rust = mix(rust, rust * vec3(.60, .52, .50), low * .50); rust = mix(rust, ${hex('caa06a')}, smoothstep(.60, .80, g2.r * .6 + m.g * .4) * .40 * (1. - old)); rust = mix(rust, mix(rust, under, .5), smoothstep(.60, .74, g1.r * .5 + g2.a * .5) * .55 * (1. - old)); return rust; }
vec3 leafy(float thick, float comb, float T, vec4 g1, vec4 g2, vec4 g4, vec4 m){ vec3 leaf = mix(${hex('8fa04a')}, ${hex('58893a')}, smoothstep(0., .45, thick)); leaf = mix(leaf, ${hex('2f6430')}, smoothstep(.35, .95, thick * .55 + g1.r * .30 + g2.a * .25)); leaf = mix(leaf, ${hex('7a9a4a')}, smoothstep(.54, .74, g2.r * .5 + g4.a * .5) * .55); leaf = mix(leaf, vec3(lum(leaf)), .12); leaf *= .66 + .30 * m.g + .22 * m.r; leaf = mix(leaf, leaf * ${hex('c9d8a0')} * 1.5, smoothstep(.50, .80, comb * .6 + g2.r * .4) * .45); leaf = mix(leaf, leaf * ${hex('c4ad70')} * 1.3, smoothstep(41., 34., T) * .6); return leaf; }
vec3 felted(float slit, float hem, vec4 g0, vec4 g1, vec4 g2, vec4 g4, vec4 z){ vec3 felt = mix(${hex('171114')}, ${hex('3d2c36')}, z.g * .60 + z.r * .28 + (g2.r - .5) * .5); felt = mix(felt, ${hex('4d3634')}, smoothstep(.44, .62, g1.r * .5 + g0.a * .5) * .50); felt = mix(felt, ${hex('604c56')}, smoothstep(.62, .85, z.g + (g4.r - .5) * .3) * .50); felt = mix(felt, mix(${hex('3b4a24')}, ${hex('6e7f3c')}, z.r), slit * .60); felt = mix(felt, mix(${hex('6b7440')}, ${hex('8c7c56')}, g2.r), hem * .50); return felt; }`;

export const GROUND_VS = (BASE + FIELD + DETAIL + COVER + `in vec2 pos; uniform sampler2D tH; uniform vec4 patchAt; uniform float lod; out vec3 P; uniform mat4 vp; void main(){ vec2 p = patchAt.z > 0. ? patchAt.xy + pos * patchAt.z : pos, uv = ext(p); float h = textureLod(tH, uv, lod).r;
  if (patchAt.z > 0.) { vec4 B = textureLod(uB, uv, 0.); float e = max(abs(pos.x), abs(pos.y)), pur = smoothstep(.35, .7, textureLod(uC, uv, 0.).x); h += fine(p, pur, max(pur, smoothstep(.2, .6, max(B.x, max(B.y, B.w))))) * smoothstep(.98, .85, e / patchAt.w); }
  P = vec3(p.x, h, p.y); gl_Position = vp * vec4(P, 1.); }`);

export const GROUND_FS = BASE + NOISE + SKY + SHADE + SNOW + FIELD + DETAIL + COVER + TERR + PLAIN + COATS + `
uniform sampler2D tH, tN, tK, tW; uniform vec3 eye; uniform vec4 hole, grit; uniform float fizz; in vec3 P; out vec4 o; vec2 N2(vec2 v){ return v * 2. - 1.; }
void main(){
  vec2 p = P.xz, uv = ext(p); if (hole.z > 0. && max(abs(p.x - hole.x), abs(p.y - hole.y)) < hole.z) discard; vec3 V = normalize(eye - P); float dist = length(eye - P);
  vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g2 = texture(tG, p * 2.9 + .11), g4 = texture(tG, p * 11.3 + .2); vec2 w = ((vec2(g1.r, g1.a) - .5) * .07 + (vec2(g2.r, g2.a) - .5) * .024) / L;
  vec4 A = texture(uA, uv + w * .5), B = texture(uB, uv + w * .7), C = texture(uC, uv + w * .7), K = texture(tK, uv), R = texture(tN, uv); vec2 q = along(p) / .32, q2 = along(p) / .21; vec4 m = texture(tM, q), mn = texture(tMn, q), z = texture(tM, q2), zn = texture(tMn, q2), m2 = texture(tM, q * .31 + .2), s = texture(tS, p / .6), sn = texture(tSn, p / .6), sb = texture(tS, p.yx / 1.47 + .3);
  float edge = texture(tH, uv).g, rim = max(edge, 0.), crack = max(-edge, 0.), wy = waterY(p), up = (P.y - wy) / HU, dep = max(0., -up), wet = smoothstep(.08, -.02, up), damp = smoothstep(.70, .0, up), T = A.x;

  // 干地
  vec3 dry = plain(p, 1., g0, g1, s) * (.92 + .14 * g4.r); dry *= 1. - .58 * crack; dry = mix(dry, ${hex('e4dfd2')} * (.82 + .20 * s.a), rim * .72); // 水边的一圈白
  float stain = smoothstep(.62, .10, up) * smoothstep(23., 32., T) * smoothstep(74., 64., T); dry = mix(dry, mix(${hex('8a5a34')}, ${hex('c99a63')}, g2.r * .6 + s.a * .4), stain * (1. - rim * .7) * .75); vec3 bedc = mix(dry, dry * vec3(.60, .57, .52), damp * (1. - rim * .8) * (1. - stain * .5));
  vec3 under = mix(${hex('b5b2a4')}, ${hex('dad6c9')}, smoothstep(.35, .7, g1.r * .6 + s.a * .5)) * (.70 + .36 * s.a) * (.86 + .2 * g4.r); under = mix(under, mix(${hex('8f7656')}, ${hex('b9a27c')}, s.a), smoothstep(.40, .66, g1.a * .55 + g2.r * .45) * smoothstep(66., 58., T) * smoothstep(3., .5, dep) * .75); under = mix(under, ${hex('dfe6e2')}, smoothstep(2., 7., dep)); bedc = mix(bedc, under, wet * (1. - rim * .3));

  // 铁锈：新的橙，老的褐到暗红。台阶的唇口最新，积水的坑里最深
  vec3 a = steps(p, g1, g2, 1.), b = steps(p + 7.3, g1, g2, 2.3); float iron = smoothstep(.12, .62, B.y + (K.r - .5) * .26 + (g2.a - .5) * .34 + (g1.r - .5) * .22), old = sat(smoothstep(.12, .85, B.z) * .8 + (g1.a - .5) * 1.0 + (g0.r - .5) * .7 + (a.z - .5) * .5);
  vec3 rust = rusty(old, a.y * .46 + b.y * .16, smoothstep(.30, .0, a.x), under, g1, g2, g4, m);

  // 硫磺：奶白到柠檬黄，顺着水拉成丝
  float sul = smoothstep(.10, .55, B.w + (K.r - .5) * .42 + (g2.r - .5) * .22); vec3 yel = mix(${hex('e2dac4')}, ${hex('dfc276')}, smoothstep(.30, .80, K.g * .55 + g1.r * .45 + (B.w - .6) * .5)); yel = mix(yel, ${hex('c29a3e')}, smoothstep(.55, .85, K.r * .5 + g2.a * .5) * .65); yel = mix(yel, ${hex('a39f92')}, smoothstep(.52, .30, K.g * .6 + g2.r * .4) * .45); yel *= .66 + .36 * K.r + .20 * m.r;

  // 绿藻：最烫到五十五六度。薄的地方透着底下的锈，厚的地方绿得发暗
  float gc = B.x + (K.r - .5) * .24 + (g2.r - .5) * .62 + (g1.a - .5) * .50 + (m.g - .4) * .30 + (g4.r - .5) * .22, gre = smoothstep(.20, .66, gc), thick = smoothstep(.45, 1.05, gc); vec3 leaf = leafy(thick, K.g, T, g1, g2, g4, m);

  // 紫藻：晒着的一面紫得发黑，褶子里和破口上露出绿
  float pur = purple(C, g1, g2, z.g), slit = smoothstep(.30, .12, z.g + (g2.a - .5) * .5) * .5 + smoothstep(.70, .82, g1.r * .5 + z.a * .5) * .45; float hem = pur * smoothstep(.78, .42, C.x + (g1.a - .5) * .7); vec3 felt = felted(slit, hem, g0, g1, g2, g4, z);

  bedc = mix(bedc, yel, sul * .92 * step(-.4, -up)); bedc = mix(bedc, rust, iron * (1. - .72 * sul) * smoothstep(.45, .02, up)); bedc = mix(bedc, leaf, gre * .94 * smoothstep(.55, .10, up)); bedc = mix(bedc, felt, pur);
  float mat = max(max(iron * (1. - sul), gre) * smoothstep(.45, .02, up), max(pur, sul * .7));

  // 凑到跟前才看得见的细纹。紫毡子是一根根丝缠的
  float nr = smoothstep(.62, .16, dist) * mat; vec2 q4 = mat2(.96, .28, -.28, .96) * q * 4.7; vec4 mz = vec4(.5), mzn = vec4(.5); if (nr > 0.) { mz = texture(tM, q4); mzn = texture(tMn, q4); float gr = mix(mz.r, mz.g + .12, max(pur, .55 * gre)); bedc *= mix(1., .58 + .88 * gr, nr); if (pur > .1) { vec4 w1 = texture(tM, mat2(.6, .8, -.8, .6) * p / .031), w2 = texture(tM, mat2(-.3, .954, -.954, -.3) * p / .023 + .3); float th = max(smoothstep(.55, .80, w1.r), smoothstep(.58, .84, w2.r)); bedc = mix(bedc, bedc * 1.9 + vec3(.020, .012, .018), th * nr * pur * .6); } bedc = mix(bedc, bedc * 1.45 + .012, smoothstep(.72, .9, gr) * nr * .5); }

  // 用镊子拨开的那一小块：露出底下
  float torn = 0.; if (grit.w > .01) { float r = length(p - grit.xy) / grit.z + (g4.r - .5) * .34 + (g2.a - .5) * .5; torn = smoothstep(1.02, .90, r) * grit.w; vec3 low = mix(under, mix(${hex('b9713a')}, ${hex('7e3a1b')}, m.r * .7 + g2.r * .4) * (.72 + .45 * m.g), smoothstep(.12, .45, B.y) * (1. - pur)); vec3 fresh = mix(${hex('41662a')}, ${hex('7f9a45')}, z.r * .6 + m.r * .5); low = mix(low, mix(fresh, vec3(lum(fresh)), .14) * (.58 + .36 * z.g), pur); bedc = mix(bedc, low, torn); bedc *= 1. - .45 * smoothstep(.10, .0, abs(r - .98)) * grit.w; }

  float snow = snowy(p, A.x, up - .5 * air.y, g1, g2); snow = smoothstep(.25, .6, snow) * smoothstep(-.02, .12, up); bedc = mix(bedc, white1(g2.r * .7 + s.a * .3), snow); mat *= 1. - snow; nr *= 1. - snow;

  // 起伏
  vec2 n = N2(R.xy) * 1.5; float near = smoothstep(7., .5, dist); n += -N2(sn.xy) * (1. - mat) * mix(.42, .22, wet) * mix(.35, 1., near); n += -(N2(mn.xy) * .55 * max(sul, iron * .7) + N2(mn.zw) * .55 * gre) * (1. - pur) * mat * mix(.3, 1., near); n += -N2(zn.zw) * 1.25 * pur * (1. - snow) * mix(.35, 1., near); n += -(N2(mzn.xy) * .5 + N2(mzn.zw) * mix(.35, .9, pur)) * nr; n = mix(n, N2(R.xy) * 1.3 - N2(sn.xy) * .10 * near, snow); vec3 N = normalize(vec3(n.x, 1., n.y));
  float ao = R.w * mix(sn.z, 1., max(snow, .45 + .45 * mat)), vis = mix(mix(R.z, 1., .12), .74, smoothstep(.5, 2.6, dep)); // 奶白的水里光早散开了，深处没有利落的影子
  if (dep > 0.) { float ph = fract(time * .55), pj = fract(ph + .5); vec2 fl = C.yz * 1.2, wb = (texture(tW, p / .41 + time * vec2(.031, .021)).rg - .5) * .05, q1 = p * 1.31 + wb, qq = mat2(.8, .6, -.6, .8) * p * 1.73 - wb; float c1 = texture(tG, q1 - fl * ph).g, c2 = texture(tG, q1 - fl * pj + .37).g, c3 = texture(tG, qq - fl * ph).g, c4 = texture(tG, qq - fl * pj + .61).g, k = abs(1. - 2. * ph), net = pow(1. - max(mix(c1, c2, k), mix(c3, c4, k) * .9), 5.); vis *= mix(1., .82 + 1.35 * net, smoothstep(.02, .5, dep) * smoothstep(12., 2., dep) * .75); }
  float shine = max(mix(.06, .62, damp * (1. - rim) * (1. - smoothstep(.3, .7, up))), .74 * max(iron * (1. - gre), pur * .55) * smoothstep(.40, .0, up)); vec3 col = lit(bedc, P, N, V, mix(shadow(P, N), .64, smoothstep(1., 5., dep) * .85) * vis, ao, shine * (1. - wet) * (1. - snow), mix(max(pur * .30, max(gre, sul) * .55), .45, snow));
  if (fizz > .01 && dist < 1.4 && wet > .5) { // 晒着太阳的绿藻上也挂氧气珠
    vec2 bb = p / .0042, r = h2(ivec2(floor(bb)), 4096, 53), r2 = h2(ivec2(floor(bb)), 4096, 59); float live = gre * (1. - snow) * (1. - torn), rad = (.12 + .27 * r2.y * r2.y) * (.45 + .55 * fract(time * .013 + r.x)) * min(1., fizz * 1.4);
    if (r2.x < .30 * live * smoothstep(.36, .60, g1.r * .6 + g2.a * .4)) { vec2 qb = (fract(bb) - .5 - (r - .5) * .36) / rad, vd = normalize(V.xz + 1e-5); qb -= vd * dot(qb, vd) * (1. - max(.45, V.y)) * .8; float l = length(qb), e = max(.03, dist * .0011 / (rad * .0042)); if (l < 1. + e) { vec3 Nb = normalize(vec3(qb.x, sqrt(max(.0, 1. - l * l)) + .05, qb.y)); vec3 bc = col * mix(.60, 1.12, smoothstep(.25, .9, Nb.y)) + beam * vis * (pow(max(dot(Nb, normalize(sun + V)), 0.), 90.) * 1.3 + smoothstep(.72, .95, l) * max(-dot(normalize(qb + 1e-5), normalize(sun.xz + 1e-5)), 0.) * .10); col = mix(col, bc, smoothstep(1. + e, 1. - e, l) * smoothstep(1.4, .7, dist)); } } }
  o = vec4(fog(col, dist), 1.);
}`;

// 外面那一圈：一大片光秃秃的白，远处淌着几缕锈色和绿色
export const LAND_FS = BASE + SKY + SHADE + SNOW + `uniform sampler2D tS, tSn, tM, tMn, tE;` + FIELD + ALONG + COVER + TERR + PLAIN + COATS + `float deep(float x){ return .37 + .085 * sin(x * .8833 + 2.5) + .03 * sin(x * 1.8333 + 1.); } // 最深那道的中线，和 acid.js 的 shape 一致
uniform vec3 eye; in vec3 P, N0; in vec4 M; out vec4 o;
void main(){
  vec2 p = P.xz; vec3 V = normalize(eye - P); float dist = length(eye - P), near = smoothstep(9., 1., dist), clear = smoothstep(16., 4., dist); vec4 g0 = texture(tG, p * .21), g1 = texture(tG, p * .73 + .37), g3 = texture(tG, p * .037 + .2), g5 = texture(tG, p * .011 + .6), s = texture(tS, p / .6), sn = texture(tSn, p / .6), sb = texture(tS, p.yx / 1.47 + .3);
  vec3 c = plain(p, clear, g0, g1, s) * (.92 + .14 * mix(.5, texture(tG, p * 11.3 + .2).r, clear));
  // 远处的几道细流：先锈色，后绿色，边上发紫
  float run = 0.; { float y = p.y + (texture(tG, vec2(p.x * .021, .3)).r - .5) * 9. + (texture(tG, vec2(p.x * .09, .7)).a - .5) * 2.2, d = abs(fract(y / 7.3 + .5) - .5) * 7.3, id = floor(y / 7.3 + .5), on = step(.45, fract(sin(id * 91.7) * 437.5)) * smoothstep(6., 9., max(abs(p.y - 1.) * 1.3, max(p.x - 9., -8. - p.x))) * smoothstep(95., 45., length(p)); float wide = (.22 + .5 * texture(tG, vec2(p.x * .05, id * .31)).r) * (1. + .5 * (g1.r - .5)); run = on * smoothstep(wide * 1.5, wide * .6, d + (g1.a - .5) * .5); float mid = on * smoothstep(wide * .75, wide * .3, d + (g1.r - .5) * .4); vec3 e = mix(mix(${hex('4b3340')}, ${hex('6d7a3a')}, g0.a), ${hex('a8602c')}, mid); e = mix(e, ${hex('5f8f38')}, smoothstep(.45, .62, texture(tG, vec2(p.x * .035 + id * .2, .1)).r) * mid * .8); c = mix(c, e * (.75 + .5 * g1.r), run * .82); }
  vec2 em = p / 80. + .5; float gr = mix(texture(tE, em).r, .85, smoothstep(.36, .5, max(abs(em.x - .5), abs(em.y - .5)))); gr = sat(gr * 1.1 + ((g1.a - .5) * .7 + (g3.a - .5) * .6) * step(.02, gr)) * (1. - run); vec3 turf = mix(${hex('9b8f5c')}, ${hex('727545')}, smoothstep(.35, .65, g0.a * .6 + g3.r * .5)); turf = mix(turf, ${hex('b7a578')}, min(1., smoothstep(.46, .70, g1.r * .5 + g3.a * .5) * .75 + .7 * air.w)) * (.55 + .75 * texture(tG, p * 5.3).r); c = mix(c, turf, smoothstep(.15, .6, gr) * .9);
  float damp = M.y * smoothstep(31., 15., p.x + (g3.r - .5) * 9.); c = mix(c, c * vec3(.70, .67, .62), smoothstep(.0, 1., damp + (g1.a - .5) * .9 * (1. - damp) * step(.001, damp)));
  // 水沟的下游：先照桥这边的排法（中间绿，两边一道锈，外面紫毡子），越往下摊得越开、越凉，绿的断成几缕，最后全让给紫毡子，干成一片锈渍
  float ap = 0., film = 0., pur = 0., T = 0.; vec4 m = vec4(.5), z = vec4(.5); vec2 mb = vec2(0.); if (M.z > .004) {
    vec4 g2 = texture(tG, p * 2.9 + .11), g4 = mix(vec4(.5), texture(tG, p * 11.3 + .2), clear); vec2 w = p + (vec2(texture(tG, p * .117).r, texture(tG, p.yx * .131 + .4).r) - .5) * vec2(2.6, 1.5), q = along(p) / .32, q2 = along(p) / .21; m = texture(tM, q); z = texture(tM, q2);
    float r1 = texture(tG, vec2(w.x * .053, w.y * .47)).r, r2 = texture(tG, vec2(w.x * .149 + .3, w.y * 1.31 + .1)).r, r3 = texture(tG, vec2(mix(p.x, w.x, .3) * .37, mix(p.y, w.y, .3) * 2.9) + .6).r, k = r1 * .5 + r2 * .34 + r3 * .16, away = smoothstep(9., 24., p.x), grow = smoothstep(8.3, 12.5, p.x), join = smoothstep(8.3, 9.4, p.x);
    // 顺着水回到缝口，看那儿的水多热、长着什么，再往下推：一路变凉，绿的和锈跟着温度退
    vec2 up = ext(vec2(8.22, (deep(8.22) + .12 + (p.y / 2.625 - deep(p.x) - .12) / (1. + max(0., p.x - 7.) * .13) * 1.159) * 2.625 + grow * ((r1 - .5) * 2.2 + (r2 - .5) * .9))); vec4 B0 = texture(uB, up); float cold = texture(uA, ext(vec2(8.22, -.85))).x;
    T = cold + max(0., texture(uA, up).x - cold) * exp(-(p.x - 8.3) / 9.) * (1. + grow * (r3 - .5) * 1.1); float hot = mix(B0.x, .85 * smoothstep(32., 39., T), join), warm = mix(B0.y, .92 * smoothstep(27. - 12. * air.x, 32. - 12. * air.x, T), join);
    float gone = smoothstep(.60, 1., away + (r1 - .5) * .8 + (r3 - .5) * .4), cov = M.z * mix(.74, .70, away) + (k - .5) * mix(1.3, 2.0, away) + (r3 - .5) * mix(2.6, 1.5, grow) + (g1.r - .5) * 1.0 + (g0.a - .5) * .8 - 1.3 * smoothstep(.24, .02, M.z);
    float gre = smoothstep(.20, .66, hot + (g2.r - .5) * .62 + (g1.a - .5) * .50 + (m.g - .4) * .30 + (g4.r - .5) * .22), iron = smoothstep(.12, .62, warm + (g2.a - .5) * .34 + (g1.r - .5) * .22); pur = purple(vec4(mix(texture(uC, up).x, smoothstep(.22, 1.02, cov) * (1. - warm), join)), g1, g2, z.g);
    c = mix(c, c * mix(${hex('e6ded2')}, ${hex('dcc4a4')}, away), smoothstep(.12, .60, M.z + (k - .5) * .8 + (g1.r - .5) * .6)); vec3 crust = c * mix(vec3(.80, .62, .48), vec3(.95, .84, .72), r3);
    vec3 a = steps(p, g1, g2, 1.), b = steps(p + 7.3, g1, g2, 2.3); float old = sat(.42 + (g1.a - .5) + (g0.r - .5) * .7 + (a.z - .5) * .5 + .7 * away); vec3 h = mix(c, rusty(old, (a.y * .46 + b.y * .16) * clear, smoothstep(.30, .0, a.x) * mix(.5, 1., clear), c, g1, g2, g4, m), iron); h = mix(h, leafy(smoothstep(.45, 1.05, hot + (g2.r - .5) * .6 + (g1.a - .5) * .5), .5, T, g1, g2, g4, m), gre * .94);
    h = mix(h, felted(smoothstep(.30, .12, z.g + (g2.a - .5) * .5) * .3 + smoothstep(.70, .82, g1.r * .5 + z.a * .5) * .27, 0., g0, g1, g2, g4, z), pur);
    ap = max(max(iron, gre), pur) * (1. - gone); c = mix(mix(c, crust, smoothstep(.2, .6, cov) * smoothstep(.25, .8, away)), h, ap); film = smoothstep(28., 37., T + (g1.r - .5) * 7.) * (1. - pur) * (1. - gone); c = mix(c, mix(c, vec3(lum(c)), .10) * vec3(.90, .96, 1.12) + vec3(.004, .010, .012), film * .8); mb = mix(texture(tMn, q).zw * 2. - 1., (texture(tMn, q2).zw * 2. - 1.) * 1.8, pur) * ap * near + vec2(b.y * .3 + a.y * .7, 0.) * iron * (1. - gre) * (1. - pur) * near; } // 隔着一层水看，颜色凉一点
  float snow = patchy(p) * smoothstep(.55, .2, max(max(damp, M.z * 1.6) * smoothstep(1.5, 8.5, T + (g1.a - .5) * 9.), run) + (g1.r - .5) * .5) * smoothstep(.16, .34, g0.a * .5 + s.a * .2 * clear + .25 - .2 * gr * (1. - clear)); c = mix(c, white1(g1.r), snow); ap *= 1. - snow; film *= 1. - snow;
  vec2 n = -(sn.xy * 2. - 1.) * near * .5 * (1. - gr) * (1. - .85 * snow) + (vec2(g1.r, texture(tG, p.yx * .57 + .5).a) - .5) * .8 * (1. - ap * .8); n = mix(n, -mb * .8, ap * .8) * (1. - .75 * film); vec3 N = normalize(N0 + vec3(n.x, 0., n.y) * .7); o = vec4(fog(lit(c, P, N, V, shadow(P, N0), mix(sn.z, 1., .6), max(max(damp * .45, run * .7) * (1. - ap), max(film * .80, pur * ap * .22)) * (1. - snow), max(ap * .3, snow * .4)), dist), 1.);
}`;

// 走路、停虫子要用的高度：和上面 fine() 对得上
export function skin(v, x, z) {
  const pick = (d, u, w, c) => { u = (u - Math.floor(u)) * 1024 - .5; w = (w - Math.floor(w)) * 1024 - .5; const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, at = (p, q) => d[((q & 1023) * 1024 + (p & 1023)) * 4 + c]; return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255; };
  const pur = smooth(.35, .7, v.at(x, z, 2, 0)), mat = Math.max(pur, smooth(.2, .6, Math.max(v.at(x, z, 1, 0), v.at(x, z, 1, 1), v.at(x, z, 1, 3)))), q = z - .22 * Math.sin(x * .883 + 2.5); return v.ground(x, z) + (pick(v.tS, x / .6, z / .6, 3) - .3) * .0026 * (1 - mat) + pur * (pick(v.tM, x / .21, q / .21, 1) - .4) * .0052;
}
