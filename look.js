// 把 spring.js 算出来的水沟画成俯拍的样子。一整块着色器，不用任何图片素材。
(function (root) {
  const RATIO = 128 / 56; // 水沟的长宽比：约 6 米 × 2.6 米

  // 一张能无缝拼接的噪点图：云状起伏、鳞片状的小坑、细沙，都从这里取
  function grain(S = 512) {
    const rnd = (n => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296)(11), out = new Float32Array(S * S * 4);
    const cloud = (ch, first, oct, seedAmp = 1) => {
      let amp = seedAmp, sum = 0;
      for (let o = 0, f = first; o < oct; o++, f *= 2, amp /= 2) {
        const g = Float32Array.from({ length: f * f }, rnd); sum += amp;
        for (let y = 0, k = ch; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
          const a = x * f / S, b = y * f / S, i = a | 0, j = b | 0, u = a - i, v = b - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), i1 = (i + 1) % f, j1 = (j + 1) % f;
          out[k] += amp * ((g[j * f + i] * (1 - s) + g[j * f + i1] * s) * (1 - t) + (g[j1 * f + i] * (1 - s) + g[j1 * f + i1] * s) * t);
        }
      }
      for (let k = ch; k < out.length; k += 4) out[k] /= sum;
    };
    cloud(0, 4, 6); cloud(3, 6, 5);
    const c = 26, px = Float32Array.from({ length: c * c }, rnd), py = Float32Array.from({ length: c * c }, rnd);
    for (let y = 0, k = 1; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
      const a = x * c / S, b = y * c / S, i = a | 0, j = b | 0; let d1 = 9, d2 = 9;
      for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) { const q = ((j + m + c) % c) * c + (i + n + c) % c, dx = i + n + px[q] - a, dy = j + m + py[q] - b, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      out[k] = Math.min(1, Math.sqrt(d2) - Math.sqrt(d1)); // 0 = 两块之间的缝
    }
    for (let k = 2; k < out.length; k += 4) out[k] = rnd();
    const h = new Uint8Array(out.length), n = new Uint8Array(out.length), at = (x, y, ch) => out[((y + S) % S * S + (x + S) % S) * 4 + ch];
    for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
      for (let ch = 0; ch < 4; ch++) h[k + ch] = out[k + ch] * 255;
      n[k] = 128 + (at(x + 1, y, 0) - at(x - 1, y, 0)) * 1500; n[k + 1] = 128 + (at(x, y + 1, 0) - at(x, y - 1, 0)) * 1500;
      n[k + 2] = 128 + (at(x + 1, y, 1) - at(x - 1, y, 1)) * 420; n[k + 3] = 128 + (at(x, y + 1, 1) - at(x, y - 1, 1)) * 420;
    }
    return { S, h, n };
  }

  const VS = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D tA, tB, tC, tN, tG, tL; out vec4 o;
  const vec2 SZ = vec2(128., 56.); const float R = 128. / 56.;
  vec4 bic(sampler2D t, vec2 uv){ // 平滑取样，藏住格子
    vec2 p = uv * SZ - .5, i = floor(p), f = p - i, g = 1. - f;
    vec2 w0 = g*g*g/6., w1 = (4. + f*f*(3.*f - 6.))/6., w2 = (4. + g*g*(3.*g - 6.))/6., w3 = f*f*f/6., s0 = w0 + w1, s1 = w2 + w3;
    vec2 a = (i - .5 + w1/s0)/SZ, b = (i + 1.5 + w3/s1)/SZ;
    return (texture(t, a)*s0.x + texture(t, vec2(b.x, a.y))*s1.x)*s0.y + (texture(t, vec2(a.x, b.y))*s0.x + texture(t, b)*s1.x)*s1.y;
  }`;
  // 顺着水流把细沙抹成丝：藻毯和细丝的纹路都是水流拉出来的
  const LIC = HEAD + `
  uniform vec2 size;
  void main(){
    vec2 uv = gl_FragCoord.xy / size, p = uv, q = uv, st = 1.6 / size; float s = 0., c = 0.;
    for (int i = 0; i < 15; i++) {
      vec2 v = texture(tC, p).yz * vec2(1., R), w = texture(tC, q).yz * vec2(1., R); v = normalize(v + vec2(.012, 0.)); w = normalize(w + vec2(.012, 0.));
      p += v * st; q -= w * st;
      s += texture(tG, p * vec2(R, 1.) * 1.05).b + texture(tG, q * vec2(R, 1.) * 1.05).b;
      c += texture(tG, p * vec2(R, 1.) * .42 + .3).b + texture(tG, q * vec2(R, 1.) * .42 + .3).b;
    }
    o = vec4(clamp((s/30. - .5) * 2.6 + .5, 0., 1.), clamp((c/30. - .5) * 2.4 + .5, 0., 1.), 0., 1.);
  }`;
  const FS = HEAD + `
  uniform vec4 view; uniform vec2 size; uniform float time, winter, line, px; uniform vec3 stone; uniform vec3 cover;
  vec3 ramp(float t){ // 藻毯的颜色跟着住惯了的水温走（对照 Nugent 2015 表 1）
    vec3 c = vec3(.175, .150, .085);
    c = mix(c, vec3(.25, .160, .078), smoothstep(22., 33., t)); c = mix(c, vec3(.42, .165, .055), smoothstep(33., 42., t));
    c = mix(c, vec3(.70, .265, .045), smoothstep(42., 50., t)); c = mix(c, vec3(.88, .435, .06), smoothstep(49., 57., t));
    c = mix(c, vec3(.80, .54, .11), smoothstep(58., 64., t)); c = mix(c, vec3(.66, .585, .19), smoothstep(63., 69., t));
    c = mix(c, vec3(.87, .79, .40), smoothstep(69., 73.5, t)); return mix(c, vec3(.94, .90, .70), smoothstep(73., 76.5, t));
  }
  vec2 nrm(vec2 p){ return texture(tN, p).rg * 2. - 1.; } vec2 pit(vec2 p){ return texture(tN, p).ba * 2. - 1.; }
  void main(){
    vec2 uv = view.xy + vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size * view.zw, P = uv * vec2(R, 1.);
    vec4 g0 = texture(tG, P * .55), g1 = texture(tG, P * 1.9 + .37);
    vec2 warp = (vec2(g0.r, g0.a) - .5) * vec2(.035, .06) + (vec2(g1.r, g1.a) - .5) * vec2(.010, .018);
    vec4 A = bic(tA, uv + warp * .7), C = bic(tC, uv + warp * .7); vec2 vel = C.yz * vec2(1., R); float sp = length(vel) * 14.;
    float D = A.y + (g1.r - .5) * .05, wet = smoothstep(-.015, .045, D), damp = smoothstep(-.30, .02, D);

    // 水面：两层波纹轮流顺着水流漂，永远不断
    float ph = fract(time * .32), ph1 = fract(ph + .5), mixw = abs(1. - 2. * ph); vec2 fl = vel * vec2(1., R) * 5.5;
    vec2 wa = nrm(P * 3.1 - fl * ph) + .7 * nrm(P * 7.3 - fl * ph * 1.7 + .4), wb = nrm(P * 3.1 - fl * ph1 + .53) + .7 * nrm(P * 7.3 - fl * ph1 * 1.7 + .9);
    vec2 rip = mix(wa, wb, mixw) * (.10 + .42 * smoothstep(.1, 1.1, sp)) + nrm(P * 2.2 + time * vec2(.018, .011)) * .10;
    vec2 off = rip * wet * clamp(D, 0., 1.) * .012, u2 = uv + off + warp;                                   // 透过水看下去会轻轻晃
    vec4 B = bic(tB, u2), C2 = bic(tC, u2); vec2 lic = texture(tL, uv + off).rg; vec2 Q = P + off * vec2(R, 1.);
    float fib = lic.r, fine = texture(tG, Q * 3.7).r;

    // 硅华：白的，干的地方有鳞片和细坑，水边一圈圈小坎
    float e = 1.4 / 128.; vec2 gb = vec2(bic(tC, uv + vec2(e, 0.)).w - C.w, (bic(tC, uv + vec2(0., e * R)).w - C.w)) * 5.5;
    vec4 g2 = texture(tG, Q * 1.1 + .13); float step1 = fract((C.w + (g0.r - .5) * .35) * 6.5), rim = smoothstep(.0, .16, step1) * smoothstep(1., .8, step1);
    vec4 g3 = texture(tG, Q * 3.1 + .7); vec3 dry = mix(vec3(.80, .785, .75), vec3(.965, .962, .945), smoothstep(.25, .70, g0.r * .5 + g1.r * .3 + g3.r * .2)); dry *= .955 + .06 * smoothstep(.0, .16, g3.g); dry *= .93 + .10 * g3.a; dry = mix(dry * vec3(.95, .925, .88), dry, rim);
    dry = mix(dry, dry * vec3(.90, .87, .81), smoothstep(.45, 1.3, C.w));
    vec2 n = gb * mix(.20, .40, wet) + nrm(Q * 1.1) * .18 + nrm(Q * 4.3) * .26 + (pit(Q * 3.1 + .7) * .16 + nrm(Q * 9.) * .12) * (1. - wet * .5);
    vec3 bedc = mix(dry, dry * vec3(.80, .80, .76), damp * (1. - wet)); bedc = mix(bedc, mix(dry, vec3(.90, .90, .87), .55) * vec3(.93, .985, .985), wet);

    // 藻毯：上面一层靠光，底下一层粉红的不靠光
    float t = C2.x + (g0.a - .5) * 7. + (fib - .5) * 6., up = smoothstep(.10, .55, B.x + (fib - .5) * .30 + (fine - .5) * .25), un = smoothstep(.16, .62, B.y + (fib - .5) * .35), th = clamp(B.z, 0., 1.);
    vec3 pink = mix(vec3(.80, .50, .40), vec3(.93, .69, .58), fib), mat = ramp(t); mat *= .72 + .56 * fib; mat = mix(mat, mat * vec3(1.12, 1.03, .82), smoothstep(.45, .8, fine)); mat = mix(mat, mat * 1.42 + vec3(.028, .024, .006), smoothstep(37., 22., t) * smoothstep(.40, .66, texture(tG, Q * 5.1).a * .62 + texture(tG, Q * 13.).r * .38 + (fib - .5) * .30) * .62);
    float dryMat = smoothstep(.03, -.10, D) * smoothstep(.2, .5, th); mat = mix(mat, vec3(.47, .335, .185) * (.62 + .7 * fib), dryMat * .62);
    float bare = 1. - max(up, un * .92); bedc = mix(bedc, pink, un * .92); bedc = mix(bedc, mat, up);
    vec2 gm = vec2(bic(tB, u2 + vec2(e, 0.)).z - B.z, bic(tB, u2 + vec2(0., e * R)).z - B.z);
    n = mix(n, gb * .28 + gm * 2.6 + nrm(Q * 5.2) * (.22 + .4 * th) + pit(Q * 2.3) * .30 * th, 1. - bare); n += vec2(dFdx(fib), -dFdy(fib)) * -1.3 * (1. - bare) / max(px, .6);
    bedc *= 1. - .16 * smoothstep(.05, .32, length(gm)) * (1. - bare);

    // 粉色细丝：根扎在硅华上，头在急流里甩
    vec2 sw = vec2(0., sin(time * 2.7 + uv.x * 60. + g0.r * 24.) * .0030 + sin(time * 4.9 + uv.x * 130.) * .0012); float sway = texture(tL, uv + off * 2. + sw).g * .6 + texture(tL, uv + sw * 1.6 + .013).r * .4, st = clamp(B.w, 0., 1.) * smoothstep(.40, .66, sway + (g1.a - .5) * .7);
    bedc = mix(bedc, mix(vec3(.89, .56, .52), vec3(.985, .85, .80), smoothstep(.40, .75, sway)), st * .92);

    // 光从左上来
    vec3 N = normalize(vec3(-n, 1.)), L = normalize(vec3(-.52, -.60, .66)); float lam = max(dot(N, L), 0.) / L.z;
    vec3 col = bedc * mix(.58 + .45 * lam, .62 + .40 * lam, wet);
    // 水：水越深越蓝，浅处有光网，面上有反光
    float dep = clamp(D, 0., 1.1); col = mix(col, col * vec3(.74, .93, .95) + vec3(.0, .018, .026), wet * smoothstep(.0, .9, dep) * .9);
    vec2 cw = mix(wa, wb, mixw) * .012; float net = 1. - abs(texture(tG, P * 2.6 + cw + time * vec2(.020, .012), 3.5).r - texture(tG, P * 2.3 - cw - time * vec2(.013, .017) + .31, 3.5).r) * 6.; col += col * pow(clamp(net, 0., 1.), 3.) * wet * smoothstep(.02, .35, dep) * mix(.13, .07, bare);
    vec3 Nw = normalize(vec3(-rip * 1.25, 1.)); float spec = pow(max(dot(Nw, normalize(vec3(-.17, -.20, 1.))), 0.), 260.), sky = pow(1. - Nw.z, .8);
    col = mix(col, vec3(.78, .88, .95), wet * clamp(.035 + sky * .55, 0., .42)); col += vec3(1., .97, .90) * spec * wet * (.12 + .50 * smoothstep(.1, 1.0, sp));
    col += vec3(1., .98, .93) * smoothstep(.012, .0, abs(D - .012)) * damp * .10 * bare;                           // 水边一道亮线

    // 冬天：离水远的地方积雪
    float snow = winter * smoothstep(9., 2.5, A.x + (g1.r - .5) * 7.) * (1. - wet * smoothstep(1., 6., A.x + (g1.a - .5) * 6.)); vec3 Ns = normalize(vec3(-(gb * .3 + nrm(P * .8) * .22), 1.)); col = mix(col, vec3(.90, .935, .985) * (.55 + .47 * max(dot(Ns, L), 0.) / L.z), smoothstep(.15, .7, snow));

    // 石头
    if (stone.z > 0.) {
      vec2 d = (uv - stone.xy) * vec2(1., 1. / R) / stone.z; float an = atan(d.y, d.x), rr = 1. + .09 * sin(an * 2. + 1.) + .07 * sin(an * 3. + 2.6) + .035 * sin(an * 7. + .6) + (g1.r - .5) * .22, l = length(d) / rr;
      vec2 ds = d - vec2(.34, .38); float sh = 1. - smoothstep(.55, 1.25, length(ds)); col *= 1. - .45 * sh * smoothstep(.9, 1.05, l);
      float hh = sqrt(max(0., 1. - l * l)); vec3 Nr = normalize(vec3(d / rr * .95 - nrm(P * 1.6) * .75 - nrm(P * 4.7) * .60 - nrm(P * 13.) * .35, hh * .9 + .5)); vec3 rock = mix(vec3(.52, .485, .45), vec3(.80, .76, .70), smoothstep(.3, .7, texture(tG, P * 2.7).r)) * (.80 + .4 * texture(tG, P * 11.).r); rock = mix(rock, rock * vec3(.50, .47, .44), smoothstep(.76, .97, l));
      vec3 rc = rock * (.34 + .88 * max(dot(Nr, L), 0.)); if (winter > .5) rc = mix(rc, vec3(.92, .95, .99) * (.6 + .4 * hh), smoothstep(.62, .3, l + (g1.r - .5) * .3) * .9);
      col = mix(col, rc, 1. - smoothstep(.97, 1.02, l));
      float foam = smoothstep(.10, .0, abs(l - 1.05)) * wet; col += vec3(.9, .96, 1.) * foam * .28 * (.5 + .5 * smoothstep(.4, .7, g1.a));
    }
    // 73 度线
    float iso = abs(A.x - 73.) / max(fwidth(A.x), 1e-4), dash = smoothstep(.30, .36, abs(fract((uv.x * 1.2 + uv.y * .55) * 26.) - .5) + .17); col = mix(col, vec3(1.), line * (1. - smoothstep(.9 * px, 1.9 * px, iso)) * dash * smoothstep(.0, .05, D) * .95);
    // 热气：越烫越浓，冬天更浓
    vec2 wd = vec2(time * .030, -time * .011); float T2 = (texture(tA, uv + vec2(-.03, .05)).x + texture(tA, uv + vec2(-.08, .10)).x + texture(tA, uv + vec2(-.015, -.03)).x) / 3.;
    float s1 = texture(tG, P * .23 - wd).r * .55 + texture(tG, P * .52 - wd * 1.9 + .2).a * .45, vap = smoothstep(.36, .68, s1) * smoothstep(40. - 16. * winter, 86., T2); col = mix(col, vec3(.965, .975, .985), vap * mix(.55, .80, winter));
    // 遮光板：黑塑料布绷在木架上，架在水面上方
    if (cover.y > 0.) {
      float y0 = .075, y1 = .925; vec2 c0 = vec2(cover.x, y0), c1 = vec2(cover.y, y1); vec2 s0 = uv - vec2(.012, .030); if (all(greaterThan(s0, c0)) && all(lessThan(s0, c1))) col *= .55;
      if (all(greaterThan(uv, c0)) && all(lessThan(uv, c1))) { float ed = min(min(uv.x - c0.x, c1.x - uv.x), min(uv.y - c0.y, c1.y - uv.y) / R); float wr = nrm(P * vec2(.7, 1.6)).y; vec3 pl = vec3(.055, .06, .068) + vec3(.13, .14, .16) * smoothstep(.10, .55, wr); vec3 wood = mix(vec3(.42, .29, .17), vec3(.60, .44, .28), texture(tG, P * vec2(.6, 5.)).r); col = ed < .0075 ? wood * (ed < .0012 ? .6 : 1.) : mix(col, pl, cover.z); }
    }
    o = vec4(pow(clamp(col, 0., 1.), vec3(.93)), 1.);
  }`;

  class Look {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) throw new Error('没有 WebGL2');
      this.canvas = canvas; this.view = [0, 0, 1, 1]; this.scale = 1;
      const prog = fs => {
        const p = gl.createProgram(), add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }, a = add(gl.VERTEX_SHADER, VS), b = add(gl.FRAGMENT_SHADER, fs);
        gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) + gl.getShaderInfoLog(a) + gl.getShaderInfoLog(b));
        gl.useProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
        ['tA', 'tB', 'tC', 'tN', 'tG', 'tL'].forEach((n, i) => u[n] && gl.uniform1i(u[n], i)); return { p, u };
      };
      this.lic = prog(LIC); this.main = prog(FS);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const tex = (unit, w, h, inner, type, data, wrap, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return t; };
      this.data = [0, 1, 2].map(i => { const d = new Float32Array(128 * 56 * 4); tex(i, 128, 56, gl.RGBA16F, gl.FLOAT, d, gl.CLAMP_TO_EDGE); return d; });
      const g = grain(); tex(3, g.S, g.S, gl.RGBA8, gl.UNSIGNED_BYTE, g.n, gl.REPEAT, true); tex(4, g.S, g.S, gl.RGBA8, gl.UNSIGNED_BYTE, g.h, gl.REPEAT, true);
      this.LW = 1280; this.LH = 560; const lt = tex(5, this.LW, this.LH, gl.RGBA8, gl.UNSIGNED_BYTE, null, gl.CLAMP_TO_EDGE); this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lt, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.fresh = 0;
    }
    // 画布大小变了就重算能看到哪一块：太扁就裁掉上下的干地，太窄就先看上游
    fit() {
      const c = this.canvas, w = c.clientWidth, h = c.clientHeight, d = Math.min(root.devicePixelRatio || 1, 1.75) * this.scale, W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)), a = w / h; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      this.view = a >= RATIO ? [0, .5 - RATIO / a / 2, 1, RATIO / a] : [0, 0, a / RATIO, 1]; this.px = Math.max(1, d);
    }
    toWorld(x, y) { const [a, b, c, d] = this.view, r = this.canvas; return [a + x / r.clientWidth * c, b + y / r.clientHeight * d]; }
    toScreen(x, y) { const [a, b, c, d] = this.view, r = this.canvas; return [(x - a) / c * r.clientWidth, (y - b) / d * r.clientHeight]; }
    load(s) {
      const gl = this.gl, [a, b, c] = this.data, n = s.T.length;
      for (let k = 0, i = 0; k < n; k++, i += 4) { a[i] = s.T[k]; a[i + 1] = s.D[k]; a[i + 2] = s.q[k]; a[i + 3] = s.F[k]; b[i] = s.B[k]; b[i + 1] = s.U[k]; b[i + 2] = s.M[k]; b[i + 3] = s.S[k]; c[i] = s.C[k]; c[i + 1] = s.vx[k]; c[i + 2] = s.vy[k]; c[i + 3] = s.bed[k]; }
      this.data.forEach((d, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 56, gl.RGBA, gl.FLOAT, d); });
      if (this.fresh++ % 6 === 0) { gl.useProgram(this.lic.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.LW, this.LH); gl.uniform2f(this.lic.u.size, this.LW, this.LH); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    }
    draw(time, s, { line = 1, peek = .9, size = [this.canvas.width, this.canvas.height] } = {}) {
      const gl = this.gl, u = this.main.u, st = s.stone, cv = s.cover; gl.useProgram(this.main.p); gl.viewport(0, 0, ...size);
      gl.uniform4fv(u.view, this.view); gl.uniform2f(u.size, ...size); gl.uniform1f(u.time, time % 5000); gl.uniform1f(u.winter, s.winter ? 1 : 0); gl.uniform1f(u.line, line); gl.uniform1f(u.px, this.px);
      gl.uniform3f(u.stone, st ? st.x : 0, st ? st.y : 0, st ? st.r : 0); gl.uniform3f(u.cover, cv ? cv[0] : 0, cv ? cv[1] : 0, peek); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  // 画一张完整的俯视图到二维画布上（给切面图当地面用）
  Look.prototype.stamp = function (time, s, ctx, w, h) {
    const c = this.canvas, v = this.view, W = Math.min(w, c.width) | 0, H = Math.min(h, c.height, W / RATIO) | 0, px = this.px; if (W < 8 || H < 8) return;
    this.view = [0, 0, 1, 1]; this.px = 1; this.draw(time, s, { line: 0, peek: .9, size: [W, H] }); ctx.clearRect(0, 0, w, h); ctx.drawImage(c, 0, c.height - H, W, H, 0, 0, w, h); this.view = v; this.px = px;
  };
  root.Look = Look;
})(window);
