// 几个地方对着看：同一根水温线上，各处住着谁。只画量过的，左边烫、右边凉
import { clamp } from './land.js';

const HOT = 90, COLD = 15, LIGHT = '靠光';
// 颜色照着实物挑，又把相邻两行的深浅拉开，色弱的人也分得出；每行都写着名字，不用靠颜色认
const WHO = {
  walk: { name: '碱泉', ph: '酸碱约 8.3', rows: [
    { n: '粉色细丝', c: '#d4615c', by: '靠溶在水里的东西', is: q => q.wet && q.S > .3 },
    { n: '黄绿的', c: '#b3b032', by: LIGHT, is: q => q.wet && q.S <= .3 && q.B > .3 && (q.C ?? q.T) > 62 },
    { n: '橙的', c: '#cf5a08', by: LIGHT, is: q => q.wet && q.S <= .3 && q.B > .3 && (q.C ?? q.T) <= 62 && (q.C ?? q.T) > 47 },
    { n: '褐的', c: '#7e4504', by: LIGHT, is: q => q.wet && q.S <= .3 && q.B > .3 && (q.C ?? q.T) <= 47 }] },
  acid: { name: '酸泉', ph: '酸碱 3.1', rows: [
    { n: '黄丝', c: '#d0a81c', by: '靠硫化氢和氢气', is: q => q.wet && q.S > .3 },
    { n: '铁锈', c: '#a83f1c', by: '靠水里的铁', is: q => q.wet && q.S <= .3 && q.U > .3 && q.B <= .3 && !(q.Z > .4) },
    { n: '绿的', c: '#55ad42', by: LIGHT, is: q => q.wet && q.S <= .3 && q.B > .3 && !(q.Z > q.B) },
    { n: '紫毡子', c: '#6d3f8c', by: LIGHT, is: q => q.Z > .4 && !(q.B >= q.Z) }] },
  terrace: { name: '台阶', ph: '酸碱 6.3 到 8', rows: [
    { n: '白丝', c: '#cf7f9c', by: '靠硫化氢', is: q => q.wet && q.S > .3 },
    { n: '橙的', c: '#c65a08', by: LIGHT, is: q => q.wet && q.S <= .3 && q.U > .4 },
    { n: '绿的', c: '#5fae48', by: LIGHT, is: q => q.wet && q.S <= .3 && q.B > .4 && !(q.U > .4) }] }
};
const at = t => (HOT - t) / (HOT - COLD), pct = v => `${(v * 100).toFixed(2)}%`, node = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// 每一行量到了几度到几度
export const tally = (id, reads) => WHO[id].rows.map(r => { const T = (reads || []).filter(q => r.is(q)).map(q => q.T); return { ...r, count: T.length, lo: Math.round(Math.min(...T)), hi: Math.round(Math.max(...T)) }; });

const NEAR = 2; // 量过的那几度，上下各让两度
let now = 60, held = false; // 那根线停在几度；动过它没有
export function duo(box, reads) { // reads：每个地方量过的数。有两个地方量到了住户，才有得比
  const L = Object.keys(WHO).map(id => [id, tally(id, reads[id])]).filter(([, R]) => R.some(r => r.count)); box.hidden = L.length < 2; if (box.hidden) return; box.style.setProperty('--rows', L.length);
  const plot = box.querySelector('.plot'), out = box.querySelector('.out'), line = node('div', 'line'), all = []; plot.replaceChildren();
  for (const [id, R] of L) {
    const h = node('div', 'r g'); h.append(node('span', 'n', WHO[id].name), node('span'), node('span', 'v', WHO[id].ph)); plot.append(h);
    for (const r of R) if (r.count) { const e = node('div', 'r'), t = node('span', 't'), b = node('i'), a = clamp(at(r.hi + .6)), z = clamp(at(r.lo - .6)); b.style.cssText = `left:${pct(a)};width:max(10px,${pct(z - a)});background:${r.c}`; t.append(b); e.append(node('span', 'n', r.n), t, node('span', 'v', r.lo === r.hi ? `${r.lo} 度` : `${r.hi} 到 ${r.lo} 度`)); plot.append(e); all.push([r, e]); }
  }
  const x = node('div', 'x'); for (let t = 80; t >= 20; t -= 20) { const s = node('span', '', t); s.style.left = pct(at(t)); x.append(s); } plot.append(x, line);
  const here = (r, t) => r.count && t <= r.hi + NEAR && t >= r.lo - NEAR, who = R => { const S = R.filter(r => here(r, now)); return S.length ? S.map(r => `${r.n}，${r.by}`).join('；') : '还没量到'; };
  const show = t => { now = clamp(Math.round(t), COLD, HOT); plot.style.setProperty('--u', at(now)); out.replaceChildren(node('b', '', `${now} 度`), ...L.map(([id, R]) => { const s = node('span', '', who(R)); s.prepend(node('em', '', WHO[id].name)); return s; })); for (const [r, e] of all) e.classList.toggle('on', here(r, now)); plot.setAttribute('aria-valuenow', now); plot.setAttribute('aria-valuetext', `${now} 度。${L.map(([id, R]) => `${WHO[id].name}：${who(R)}`).join('。')}`); };
  const aim = e => { held = true; const b = plot.querySelector('.t').getBoundingClientRect(); show(HOT - (e.clientX - b.left) / b.width * (HOT - COLD)); };
  plot.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) aim(e); }; plot.onpointerdown = aim;
  plot.onkeydown = e => { const d = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); held = true; show(now + d); };
  // 靠光的，各处最烫到几度
  const top = L.map(([id, R]) => [WHO[id].name, Math.max(...R.filter(r => r.count && r.by === LIGHT).map(r => r.hi))]).filter(([, t]) => isFinite(t)); box.querySelector('.sum').textContent = (top.length > 1 ? `靠光过日子的，${top.map(([n, t]) => `${n}最烫量到 ${t} 度`).join('，')}。` : '') + L.map(([id, R]) => { const n = R.filter(r => !r.count).length; return n ? `${WHO[id].name}还有${'零一两三四'[n]}种住户没碰上。` : ''; }).join('');
  // 没动过那根线，就停在离六十度最近、几处都量到了人的地方
  if (!held) for (let d = 0; d < 30; d++) { const t = [60 - d, 60 + d].find(t => L.every(([, R]) => R.some(r => here(r, t)))); if (t) { now = t; break; } } show(now);
}
