// 各个着色器都要用的几段：换算、噪点、天空、打光、影子
import { X0, Z0, LX, LZ, HU } from './land.js';
const F = n => { const s = String(+(+n).toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };
// 颜色都用看得见的十六进制写，进着色器前换成线性的
export const hex = h => 'vec3(' + [0, 2, 4].map(i => F((parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)).join(',') + ')';
export const SUN = (v => v.map(a => a / Math.hypot(...v)))([-.70, .70, -.36]); // 太阳在上游那头偏对岸：能看清起伏，热气会发亮

// 地势：hill 是一面大坡，waterY 是水面有多高。两条泉的水沟是平的；石灰华台阶换成另一份（places.js 里的 lie），水面一级一级
export const LIE = 'float hill(vec2 p){ return 0.; } float waterY(vec2 p){ return slope(p.x) + level * HU; }';
export const BASE = `
#define sat(x) clamp(x, 0., 1.)
const vec2 O = vec2(${F(X0)}, ${F(Z0)}), L = vec2(${F(LX)}, ${F(LZ)}); const float HU = ${F(HU)};
uniform vec3 sun, beam, lampAt; uniform vec4 day, torch; // sun：太阳（夜里是月亮）在哪边；beam：它有多亮、什么颜色；day：夜到几分、霞光几分、日头落在哪边；torch：头灯朝哪照、多亮
uniform float level, time; uniform sampler2D tG; uniform float gloom; uniform vec4 air; // gloom：阴了几分。 air：冬天到几分、雪盖了几分、天黑到几分、草黄到几分
vec2 ext(vec2 p){ return (p - O) / L; }
float slope(float x){ return -.010 * max(x, -2.); }
${LIE}
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }`;

// 小随机数和平铺的云状噪点（只在开头烤贴图时用）
// 雪：离热水远、冷透了的地方才盖得住。t 是那儿的温度
export const SNOW = `float patchy(vec2 p){ if (air.y < .002) return 0.; if (air.y > .998) return 1.; float n = texture(tG, p * .037 + .2).a * .34 + texture(tG, p.yx * .13 + .6).r * .36 + texture(tG, p * .73 + .37).r * .22 + texture(tG, p * 2.9 + .11).a * .08; return smoothstep(0., .3, air.y * 1.3 - smoothstep(.36, .64, n)); } // 化雪的时候一块一块地化
float snowy(vec2 p, float t, float up, vec4 a, vec4 b){ if (air.y < .002) return 0.; float e = min(p.y - O.y, O.y + L.y - p.y) + (a.r - .5) * .5; return patchy(p) * smoothstep(8.5, 1.5, t * smoothstep(.02, .62, e) + (a.a - .5) * 9. + (b.r - .5) * 5.) * smoothstep(-.12, .30, up + (b.a - .5) * .3); }
vec3 white1(float n){ return vec3(.80, .845, .90) * (.93 + .14 * n); }`;
export const NOISE = `
uvec2 mixu(uvec2 v){ v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ (v >> 16u); }
vec2 h2(ivec2 i, int n, int s){ i = ((i % n) + n) % n; uvec2 v = mixu(uvec2(i + ivec2(s * 101, s * 57))); return vec2(v & 65535u) / 65535.; }
float vn(vec2 p, int n, int s){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*f*(f*(f*6. - 15.) + 10.); return mix(mix(h2(i, n, s).x, h2(i + ivec2(1, 0), n, s).x, f.x), mix(h2(i + ivec2(0, 1), n, s).x, h2(i + 1, n, s).x, f.x), f.y); }
float vn2(vec2 p, ivec2 n, int s){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*(3. - 2.*f);
  #define H(o) (h2(ivec2((i.x + o.x) % n.x, (i.y + o.y) % n.y), 4096, s).x)
  return mix(mix(H(ivec2(0)), H(ivec2(1, 0)), f.x), mix(H(ivec2(0, 1)), H(ivec2(1)), f.x), f.y); }
float fbm(vec2 uv, int n, int oct, int s){ float a = .5, r = 0., t = 0.; for (int k = 0; k < oct; k++) { r += a * vn(uv * float(n), n, s + k); t += a; a *= .5; n *= 2; } return r / t; }
vec3 cells(vec2 p, int n, int s, float jit){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 r = h2(i + ivec2(x, y), n, s), o = vec2(x, y) + .5 + (r - .5) * jit - f; float d = dot(o, o); if (d < a) { b = a; a = d; id = r.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }`;

// 天：晴，薄薄几片云，天边一圈长满松树的矮山
export const SKY = `
float lamp(){ return (1. - .955 * air.z) * mix(1., .034, day.x); }
#define SUNC (beam * mix(vec3(1.), vec3(.80, .84, .93), air.x) * (1. - .955 * air.z) * (1. - .86 * gloom))
#define DUSK (mix(${hex('f0935a')}, ${hex('b98fae')}, sat(day.x * 1.6)) * day.y * (1. - .8 * gloom))
#define HAZE (mix(${hex('c3d3e0')}, ${hex('d4dde6')}, air.x) * lamp() + DUSK * .10)
vec3 heaven(vec3 d){ float y = max(d.y, 0.), s = max(dot(d, sun), 0.); vec3 c = mix(${hex('9fc0e4')}, ${hex('3a6fb4')}, pow(sat(y * 1.2), .62)); c = mix(c, ${hex('dfe8ee')}, exp(-y * 8.) * .72); c = mix(c, mix(vec3(lum(c)), c, .62) * 1.12, air.x); c = mix(c * 1.12 + vec3(1., .86, .62) * (pow(s, 5.) * .16 + pow(s, 48.) * .45), mix(vec3(.62, .66, .71), vec3(.44, .49, .56), y), gloom * .94); c *= lamp() * mix(vec3(1.), vec3(.62, .84, 1.5), day.x); if (day.y > 0.) c = mix(c, DUSK * 1.15, exp(-y * 4.2) * (.22 + .72 * pow(sat(dot(normalize(d.xz + 1e-5), day.zw) * .5 + .5), 2.5)) * day.y); return c; }
vec3 sky(vec3 d){
  vec3 c = heaven(d); if (d.y > .015) { vec2 p = d.xz / (d.y + .16) * .30 + time * .0006; float n = texture(tG, p * .31).r * .55 + texture(tG, p * .83 + .3).a * .32 + texture(tG, p * 2.3).r * .13, k = smoothstep(.50 - .07 * air.x, .70, n) * smoothstep(.02, .20, d.y) * (1. - gloom); c = mix(c, lamp() * mix(${hex('aebccb')}, ${hex('ffffff')} * 1.25, smoothstep(.50, .78, n + .12 * dot(normalize(d.xz + 1e-4), normalize(sun.xz)))), k * .82); }
  float a = atan(d.z, d.x) / 6.28318; for (int i = 0; i < 2; i++) { float f = float(i), h = mix(.098, .045, f) * (.35 + 1.25 * texture(tG, vec2(a * 2. + f * .37, .21 + f * .3)).r) + mix(.012, .010, f) * texture(tG, vec2(a * mix(34., 60., f), .6)).r + mix(.005, .007, f) * texture(tG, vec2(a * mix(110., 170., f), .8)).b, tex = texture(tG, vec2(a * 40., d.y * 26. + f)).r;
    c = mix(c, mix(mix(mix(${hex('5d7364')}, ${hex('3d4c2e')}, f), vec3(.62, .68, .76), air.y * (.30 + .45 * smoothstep(.35, .7, tex))) * (.65 + .75 * tex) * lamp(), HAZE, mix(.50, .24, f)), smoothstep(h + .0022, h - .0012, d.y)); }
  return c;
}
vec3 ambient(vec3 n){ return (mix(mix(${hex('c4bba9')}, ${hex('d3dbe6')}, air.y * .7), ${hex('a8c2e2')} * 1.12, sat(n.y * .5 + .5)) + vec3(.10, .085, .06) * sat(dot(n, sun))) * mix(1., lamp(), .985) * (1. + .30 * gloom) * mix(vec3(1.), vec3(.70, .90, 1.35), day.x) + DUSK * .30 * sat(n.y * .5 + .5); } // 白地会反上来不少光
vec3 fog(vec3 c, float d){ return mix(c, HAZE * .95, (1. - exp(-max(d - 6., 0.) * .0052)) * .85); }`;

// 影子：一张管整个场景，一张跟着蹲下的人看近处
export const SHADE = `
uniform sampler2DShadow sh1, sh2; uniform mat4 m1, m2; uniform float close;
float tap(sampler2DShadow m, vec3 q, float r, vec2 px){ float s = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * 2.399963 + px.x, k = sqrt((float(i) + .5) / 8.) * r; s += texture(m, vec3(q.xy + k * vec2(cos(a), sin(a)), q.z)); } return s / 8.; }
float shadow(vec3 P, vec3 N){
  float spin = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832; float s = 1.;
  vec3 q = (m1 * vec4(P + N * .012, 1.)).xyz * .5 + .5; if (all(greaterThan(q, vec3(.002))) && all(lessThan(q, vec3(.998)))) s = tap(sh1, q - vec3(0., 0., .0006), .0011, vec2(spin));
  if (close > 0.) { q = (m2 * vec4(P + N * .0012, 1.)).xyz * .5 + .5; if (all(greaterThan(q, vec3(.01))) && all(lessThan(q, vec3(.99)))) { vec2 b = abs(q.xy * 2. - 1.); s = min(s, mix(1., tap(sh2, q - vec3(0., 0., .0004), .0024, vec2(spin)), close * smoothstep(.98, .70, max(b.x, b.y)))); } }
  return s;
}
// wet 0 到 1：越湿越亮；soft：光能透进去多少（藻毯、菌丝是胶一样的）
vec3 lit(vec3 alb, vec3 P, vec3 N, vec3 V, float sh, float ao, float wet, float soft){
  float nl = dot(N, sun), d = mix(max(nl, 0.), max((nl + .45) / 1.45, 0.) * .92, soft); vec3 c = alb * (SUNC * d * sh + ambient(N) * ao) + alb * alb * SUNC * soft * .35 * sh * pow(sat(dot(-V, sun) * .5 + .5), 3.);
  if (wet > 0.) { vec3 H = normalize(sun + V); float f = .02 + .98 * pow(1. - sat(dot(N, V)), 5.), e = mix(18., 420., wet * wet), s = pow(sat(dot(N, H)), e) * (e + 8.) / 25.; c = c * (1. - f * wet) + heaven(reflect(-V, N)) * f * wet * ao + SUNC * s * sh * (.02 + .98 * pow(1. - sat(dot(H, V)), 5.)) * wet * .8; }
  if (torch.w > 0.) { vec3 l = lampAt - P; float r2 = dot(l, l); l /= sqrt(r2); float k = torch.w * (smoothstep(.86, .985, dot(-l, torch.xyz)) + .10 * smoothstep(.35, .95, dot(-l, torch.xyz))) / (.20 + r2 * .24), f = max(dot(N, l), 0.); c += alb * vec3(1., .93, .80) * k * mix(f, f * .7 + .25, soft) * (.35 + .65 * ao); if (wet > 0.) c += vec3(1., .95, .85) * k * wet * pow(f, 90.) * .25; }
  return c;
}`;
