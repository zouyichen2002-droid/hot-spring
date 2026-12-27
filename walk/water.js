// 水面：会流、会折光、会反光。还有一层能被温度计和石头搅动的水波
import { hex, BASE, SKY, SHADE } from './glsl.js';
const FIELD = 'uniform sampler2D uA, uB, uC; ';

// 水波：一块布一样的水面，r 是高低，g 是上一刻的高低
export const WAVE = BASE + `uniform sampler2D src, tH; uniform vec4 poke[6]; uniform float full; in vec2 uv; out vec4 o; void main(){
  vec2 e = 1. / vec2(textureSize(src, 0)), h = texture(src, uv).rg; float n = texture(src, uv + vec2(e.x, 0.)).r + texture(src, uv - vec2(e.x, 0.)).r + texture(src, uv + vec2(0., e.y)).r + texture(src, uv - vec2(0., e.y)).r; vec2 p = uv * L + O;
  float d = waterY(p) - hill(p) - texture(tH, uv).r, v = h.r * 2. - h.g + .22 * (n - 4. * h.r); v *= mix(.90, .984, smoothstep(.0, .025, d)) * smoothstep(-.001, .004, d);
  for (int i = 0; i < 6; i++) if (poke[i].w != 0.) { float r = length(p - poke[i].xy) / poke[i].z; v += poke[i].w * exp(-r * r * 2.5); } o = vec4(v, h.r, 0., 1.); }`;

export const WATER_VS = BASE + `in vec2 pos; uniform mat4 vp; uniform sampler2D tR; out vec3 P; void main(){ float y = waterY(pos) + textureLod(tR, ext(pos), 0.).r * .5; P = vec3(pos.x, y, pos.y); gl_Position = vp * vec4(P, 1.); }`;
export const WATER_FS = BASE + SKY + SHADE + FIELD + `
uniform sampler2D tH, tW, tR, bg, bgz; uniform mat4 vp; uniform vec3 eye; uniform vec2 size; uniform vec4 rocks[3], milk; in vec3 P; out vec4 o; // milk：酸泉的水里满是细小的硅，看着像兑了奶
vec2 N2(vec2 v){ return v * 2. - 1.; }
void main(){
  vec2 p = P.xz, uv = ext(p), sc = gl_FragCoord.xy / size; if (gl_FragCoord.z > texture(bgz, sc).r) discard; float d = P.y - hill(p) - texture(tH, uv).r; if (d < -.0015) discard;
  vec3 V = normalize(eye - P); float dist = length(eye - P); vec4 A = texture(uA, uv), C = texture(uC, uv); vec2 vel = C.yz; float sp = min(length(vel) * 14., 1.6), pond = smoothstep(-1.6, -2.4, p.x);

  // 细波顺着水流漂，两层轮流，看不出接缝；底下高低不平的地方，水面跟着鼓
  vec2 wob = (texture(tG, p * .9).ra - .5) * .35; float far = smoothstep(9., 1., dist), ph = fract(time * .62), pj = fract(ph + .5), k = abs(1. - 2. * ph); vec2 fl = vel * 1.75 + vec2(.006, .002), a = N2(texture(tW, p / .5 - fl * ph).rg) + .8 * N2(texture(tW, mat2(.83, .56, -.56, .83) * p / .223 - fl * ph * 2.2 + .4 + wob).rg), b = N2(texture(tW, p / .5 - fl * pj + .53).rg) + .8 * N2(texture(tW, mat2(.83, .56, -.56, .83) * p / .223 - fl * pj * 2.2 + .9 + wob).rg);
  vec2 n = mix(a, b, k) * (.030 + .115 * smoothstep(.06, 1.1, sp)) * mix(.55, 1., far); n += N2(texture(tW, p / .92 + time * vec2(.014, .010)).rg) * mix(.022, .040, pond) + N2(texture(tW, p / .37 - time * vec2(.017, .012)).rg) * .012;
  vec2 e = L / vec2(textureSize(tR, 0)); n += vec2(texture(tR, uv + vec2(e.x, 0.) / L).r - texture(tR, uv - vec2(e.x, 0.) / L).r, texture(tR, uv + vec2(0., e.y) / L).r - texture(tR, uv - vec2(0., e.y) / L).r) / (2. * e.x) * .9;
  float s = .014; vec2 bedg = vec2(textureLod(tH, uv + vec2(s, 0.) / L, 2.5).r - textureLod(tH, uv - vec2(s, 0.) / L, 2.5).r, textureLod(tH, uv + vec2(0., s) / L, 2.5).r - textureLod(tH, uv - vec2(0., s) / L, 2.5).r) / (2. * s); n += bedg / (1. + length(bedg) * 1.6) * .16 * smoothstep(.15, 1., sp) * smoothstep(.06, .01, d);
  float froth = 0.; for (int i = 0; i < 3; i++) if (rocks[i].w > 0.) { vec2 r = p - rocks[i].xz; float l = length(r) / rocks[i].w, up = smoothstep(.1, -1., r.x / rocks[i].w); n += normalize(r) * exp(-abs(l - 1.02) * 11.) * (.10 + .25 * up); float wake = smoothstep(.16, .0, abs(abs(r.y) / rocks[i].w - .92 - .10 * max(0., r.x / rocks[i].w))) * smoothstep(-.4, .3, r.x / rocks[i].w) * exp(-max(0., r.x) / rocks[i].w * .9); froth += (exp(-abs(l - 1.03) * 14.) * (.35 + .65 * up) + wake * .55) * smoothstep(.1, .7, sp + up * .5); }
  float rimw = exp(-max(d, 0.) / .0016); n += bedg / (1. + length(bedg) * 1.6) * rimw * .20; vec3 N = normalize(vec3(-n.x, 1., -n.y));                                    // 贴边的地方水面会翘起来

  // 透过水看下去：按折射往下走到水底，再回到屏幕上取那一点
  vec3 I = refract(-V, N, .752); float path = max(d, 0.) / max(-I.y, .25); path = min(path, .9); vec4 h = vp * vec4(P + I * path, 1.); vec2 at = h.xy / h.w * .5 + .5; { vec2 off = at - sc, room = mix(sc, 1. - sc, step(0., off)); at = sc + off * room / (room + abs(off) * 1.6 + 1e-4); } if (texture(bgz, at).r < gl_FragCoord.z) at = sc; vec3 c = texture(bg, at).rgb;
  float deep = path + max(d, 0.) * .9, shd = shadow(P, vec3(0., 1., 0.)), big = smoothstep(.06, .30, d), sunny = mix(mix(.35, .66, big), 1., shd); vec3 tint = exp(-deep * mix(vec3(1.7, .30, .20), vec3(3.6, .66, .26), big)); vec3 blue = mix(${hex('7fc6cf')}, ${hex('1d6fb0')}, smoothstep(.10, .85, d)) * .74 * lamp(); c = c * tint + blue * (1. - exp(-deep * mix(.8, 1.9, big))) * sunny; if (milk.w > 0.) c = mix(c, milk.rgb * (SUNC * .30 * mix(.45, 1., shd) + ambient(vec3(0., 1., 0.)) * .62) * (.94 + .12 * texture(tG, p * .37 + time * .004).a), 1. - exp(-deep * milk.w * mix(.08, 1., smoothstep(-1.4, -2.6, p.x))));

  // 反光：天、远处的树、太阳
  float f = .035 + .965 * pow(1. - sat(dot(N, V)), 4.4); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 rf = sky(R); vec3 H = normalize(sun + V); float nh = sat(dot(N, H)), g = (pow(nh, 900.) * 38. + pow(nh, 160.) * .7) * (.06 + .94 * smoothstep(.001, .009, d)); // 几毫米的水贴着粗糙的底，反不出镜子一样的太阳
  c = mix(c, rf, f * .92) + SUNC * g * shd * (.02 + .98 * pow(1. - sat(dot(H, V)), 5.));
  float ft = texture(tG, p * 7. - vel * time * 2.).r * .6 + texture(tG, p * 17. - vel * time * 3.).a * .4; c = mix(c, vec3(.92, .95, .95) * (1.1 + shd) * lamp(), sat(froth) * smoothstep(.42, .62, ft + froth * .12) * .55);
  o = vec4(mix(texture(bg, sc).rgb, fog(c, dist), smoothstep(-.0015, .0012, d)), 1.);
}`;
