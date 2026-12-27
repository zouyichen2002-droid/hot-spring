// WebGL2 的薄薄一层：程序、贴图、画布、网格、矩阵。没有用三维库
export const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
};
export const m4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
  look(eye, dir, up = [0, 1, 0]) { const z = v3.unit(dir.map(v => -v)), x = v3.unit(v3.cross(up, z)), y = v3.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1]); },
  // 摆放：位置、绕竖轴转、大小
  place([x, y, z], yaw = 0, s = 1) { const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s; return new Float32Array([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1]); },
  apply(m, p) { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [0, 1, 2].map(i => (m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]) / w).concat(w); }
};

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n';
const SLOTS = ['pos', 'nor', 'uv', 'i0', 'i1', 'i2', 'i3']; // 顶点数据固定放在这几个位置，所有程序通用

export function open(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('这台设备没有 WebGL2');
  const hdr = !!gl.getExtension('EXT_color_buffer_float'), half = hdr || !!gl.getExtension('EXT_color_buffer_half_float'), an = gl.getExtension('EXT_texture_filter_anisotropic'); if (!half) throw new Error('这块显卡画不了高亮度的颜色');
  const KIND = {
    rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.FLOAT], half4: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], r16f: hdr ? [gl.R16F, gl.RED, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: hdr ? [gl.RG16F, gl.RG, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
    hdr: hdr ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], shadow: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT]
  };
  const G = { gl, info: gl.getParameter(gl.VERSION), swap: null }, bank = new Map(), kept = new Set();
  // 换地方的时候，把这一处建的贴图、网格、画布一次放掉。程序留着，下回来就不用再编译
  G.own = f => { kept.add(f); return f; }; G.clear = () => { for (const f of [...kept]) f(); kept.clear(); };
  const once = f => { const g = G.own(() => { if (kept.delete(g)) f(); }); return g; };

  // swap：[原来的一句, 换成的一句]，换地方的时候给所有着色器换同一段
  G.prog = (name, vs, fs) => {
    if (G.swap) [vs, fs] = [vs, fs].map(t => t.split(G.swap[0]).join(G.swap[1])); const id = vs + '\0' + fs; if (bank.has(id)) return bank.get(id); const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s); s.src = src; (p.parts ||= []).push(s); }
    SLOTS.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); let U = null;
    const ready = () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const bad = p.parts.map(s => gl.getShaderInfoLog(s)).join('\n'), at = /ERROR: 0:(\d+)/.exec(bad); throw new Error(`着色器「${name}」出错：${gl.getProgramInfoLog(p)}\n${bad}\n${at ? (HEAD + p.parts[gl.getShaderInfoLog(p.parts[0]) ? 0 : 1].src).split('\n').slice(Math.max(0, at[1] - 3), +at[1] + 1).join('\n') : ''}`); }
      U = {}; let unit = 0; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''), sam = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_2D_SHADOW; U[n] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: sam ? unit++ : -1 }; }
      gl.useProgram(p); for (const n in U) if (U[n].unit >= 0) gl.uniform1i(U[n].at, U[n].unit);
    };
    const made = {
      name, ready, use(...sets) {
        if (!U) ready(); gl.useProgram(p);
        for (const o of sets) for (const n in o) {
          const u = U[n], v = o[n]; if (!u || v == null) continue;
          if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.t); } else if (u.type === gl.FLOAT) u.size > 1 ? gl.uniform1fv(u.at, v) : gl.uniform1f(u.at, v); else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, v); else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, v); else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, v); else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, v); else gl.uniform1i(u.at, v);
        }
      }
    };
    bank.set(id, made); return made;
  };

  G.tex = (kind, w, h, { data = null, repeat = false, mip = false, near = false, sharp = 0 } = {}) => {
    const t = { t: gl.createTexture(), w, h, kind, mip }, [inner, fmt, type] = KIND[kind]; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t.t); if (mip && !data) gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, inner, w, h); else gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, data);
    const set = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v), dep = kind === 'depth'; set(gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); set(gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); set(gl.TEXTURE_MAG_FILTER, near || dep ? gl.NEAREST : gl.LINEAR); set(gl.TEXTURE_MIN_FILTER, near || dep ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (kind === 'shadow') { set(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); set(gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); } if (sharp && an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, sharp); if (mip && data) gl.generateMipmap(gl.TEXTURE_2D);
    t.put = d => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, fmt, type, d); }; t.mips = () => { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); }; t.free = once(() => gl.deleteTexture(t.t)); return t;
  };
  // 画布：可以有好几张颜色，也可以带深度。samples 大于 0 就是抗锯齿的，要先 resolve 才能当贴图用
  G.fbo = (colors, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.t, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0); gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); const a = colors[0] || depth; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('画布建不起来 ' + a.kind); return { f, w: a.w, h: a.h, colors, depth, free: once(() => gl.deleteFramebuffer(f)) }; };
  G.msaa = (w, h, want) => {
    const f = gl.createFramebuffer(), inner = KIND.hdr[0], n = Math.min(want, ...[inner, gl.DEPTH_COMPONENT24].map(k => Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, k, gl.SAMPLES)))), rb = [inner, gl.DEPTH_COMPONENT24].map(k => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, k, w, h); return r; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]); return { f, w, h, n, free: once(() => { gl.deleteFramebuffer(f); rb.forEach(r => gl.deleteRenderbuffer(r)); }) };
  };
  G.blit = (a, b, mask) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.f); gl.blitFramebuffer(0, 0, a.w, a.h, 0, 0, b.w, b.h, mask, gl.NEAREST); };
  G.to = (f, w = f?.w, h = f?.h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.f : null); gl.viewport(0, 0, w, h); };

  // 网格：{ pos:[每点几个数, 数据], i0:[几个数, 数据, 1] }，第三个数是 1 表示每一份换一次
  G.mesh = (attrs, index, mode = gl.TRIANGLES) => {
    const vao = gl.createVertexArray(), buf = {}; gl.bindVertexArray(vao); let n = 0;
    for (const k in attrs) { const [size, data, div = 0] = attrs[k], b = buf[k] = gl.createBuffer(), at = SLOTS.indexOf(k); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, div ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(at, div); if (!div) n = data.length / size; }
    let type = 0, ib = null; if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib = gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); type = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; n = index.length; } gl.bindVertexArray(null); once(() => { gl.deleteVertexArray(vao); for (const k in buf) gl.deleteBuffer(buf[k]); if (ib) gl.deleteBuffer(ib); });
    return { count: n, tris: n / 3, draw(times = 0) { gl.bindVertexArray(vao); if (index) times ? gl.drawElementsInstanced(mode, n, type, 0, times) : gl.drawElements(mode, n, type, 0); else times ? gl.drawArraysInstanced(mode, 0, n, times) : gl.drawArrays(mode, 0, n); }, put(k, data, len = data.length) { gl.bindBuffer(gl.ARRAY_BUFFER, buf[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, len); } };
  };
  const full = G.mesh({ pos: [2, new Float32Array([-1, -1, 3, -1, -1, 3])] }); kept.clear(); // 铺满全屏的这一个一直留着
  G.FULL = 'in vec2 pos; out vec2 uv; void main(){ uv = pos * .5 + .5; gl_Position = vec4(pos, 0., 1.); }';
  G.full = () => full.draw();
  return G;
}
