// 不开浏览器，在 Node 里把三个地方的水和住户算出来，检查：没有坏数、各种住户待在自己受得了的水温里、过一季不会死光、存档取得回来。
// 改了模型里的旋钮以后跑一遍（npm test）。画面不在这里测。
globalThis.window = globalThis;
await import('../spring.js'); const { AcidSpring } = await import('../walk/acid.js'), { Terrace, acidity } = await import('../walk/terrace.js'), { freeze, thaw } = await import('../walk/days.js');

let bad = 0; const ok = (what, yes, note = '') => { console.log(yes ? '  好' : '  坏', what, note); if (!yes) bad++; };
const sound = s => Object.values(s).every(v => !(v instanceof Float32Array) || v.every(isFinite)), area = (s, f) => { let n = 0; for (let k = 0; k < s.T.length; k++) if (f(k)) n++; return n; };
const PARTS = { walk: [['B', 1.2], ['U', 1], ['M', 1], ['S', 1], ['F', 1], ['G', 51], ['C', 102]], acid: [['B', 1], ['U', 1], ['M', 1], ['S', 1], ['F', 1], ['G', 51], ['Z', 1]], terrace: [['B', 1], ['U', 1], ['M', 1], ['S', 1], ['Z', 1]] };
const season = s => { for (let d = 0; d < 90; d++) s.step(1); return s; };
function keeps(s, make, parts) { const d = JSON.parse(JSON.stringify(freeze(s, parts))), t = make(); if (!thaw(t, d, parts)) return false; return parts.every(([k, m]) => s[k].every((v, i) => v > m || Math.abs(v - t[k][i]) <= m / 250)) && (!s.z || s.z.every((v, i) => Math.abs(v - t.z[i]) < 1e-4)); }

console.log('碱泉'); { const make = () => new globalThis.Spring({ eddy: .006, hatch: 4, eat: .12, eggs: .006 }), s = make().settle(230), wet = k => s.D[k] > .05; // 泉边的水最烫，绿的到七十三度上下为止
  ok('没有坏数', sound(s)); ok('绿的过不了 77 度', area(s, k => wet(k) && s.T[k] > 77 && s.B[k] > .3) === 0); ok('长着毯子', area(s, k => s.B[k] > .5) > 800, area(s, k => s.B[k] > .5)); ok('有粉色细丝', area(s, k => s.S[k] > .3) > 50, area(s, k => s.S[k] > .3)); season(s); ok('过一季还活着', sound(s) && area(s, k => s.B[k] > .5) > 800); ok('存档取得回来', keeps(s, make, PARTS.walk)); }
console.log('酸泉'); { const make = () => new AcidSpring(), s = make().settle(200), wet = k => s.D[k] > .05;
  ok('没有坏数', sound(s)); ok('绿的过不了 60 度', area(s, k => wet(k) && s.T[k] > 60 && s.B[k] > .3) === 0); for (const [n, k] of [['黄丝', 'S'], ['铁锈', 'U'], ['绿的', 'B'], ['紫毡子', 'Z']]) ok(`有${n}`, area(s, i => s[k][i] > .4) > 50, area(s, i => s[k][i] > .4)); season(s); ok('过一季还活着', sound(s) && area(s, k => s.B[k] > .4) > 50); ok('存档取得回来', keeps(s, make, PARTS.acid)); }
console.log('石灰华台阶'); { const make = () => new Terrace(), s = make().open(), wet = k => s.h[k] > 1.2e-4 && s.live[k] > .04, ph = f => { let a = 0, n = 0; for (let k = 0; k < s.T.length; k++) if (wet(k) && f(s.T[k])) { a += acidity(s.c[k]); n++; } return a / n; };
  ok('没有坏数', sound(s)); const hot = ph(t => t > 68), cool = ph(t => t > 24 && t < 32); ok('水越流越不酸', hot < 6.9 && cool > 7.6, `${hot.toFixed(2)} → ${cool.toFixed(2)}`); ok('绿的过不了 62 度', area(s, k => wet(k) && s.T[k] > 62 && s.B[k] > .3) === 0); ok('白丝只在烫水里', area(s, k => wet(k) && s.T[k] < 50 && s.S[k] > .3) === 0); s.grew.fill(0); season(s); ok('石头长高了', Math.max(...s.grew) > .01, `最多 ${(Math.max(...s.grew) * 1000).toFixed(0)} 毫米`); ok('过一季还活着', sound(s) && area(s, k => s.B[k] > .4) > 100); ok('存档取得回来', keeps(s, make, PARTS.terrace)); }
console.log(bad ? `有 ${bad} 处不对` : '都好'); process.exit(bad ? 1 : 0);
