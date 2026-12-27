// 酸泉的手记：十一个问题。规矩和碱泉那本一样，答案里填自己量到的数
import { Notes } from './notes.js';
import { clamp } from './land.js';
import { PH, GAS } from './acid.js';

const n0 = v => Math.round(v), RAMP = [[14, 196, 190, 178], [18, 118, 92, 116], [24, 62, 40, 66], [31, 66, 52, 50], [36, 74, 104, 36], [44, 70, 142, 44], [53, 128, 176, 58], [57, 186, 116, 44], [61, 190, 96, 34], [65, 158, 68, 26], [68, 206, 150, 50], [71, 226, 204, 90], [76, 242, 236, 196], [92, 214, 236, 240]];

export const ASK = [
  { q: '这水到底有多酸？', tip: '打开「手边」，把试纸夹到温度计上，再点一下水。', a: d => `试纸上是 ${d[0]}，和淡醋、橙汁差不多。碱泉那边是 8.3 上下，这里比它酸了十几万倍。地底下冒上来的硫化氢碰到氧气，就变成了硫酸。` },
  { q: '泉口挂的黄丝，是什么？', tip: '带着试纸，在黄的地方量一下。', a: d => `${d[0]} 度，水里有 ${d[1]} 微摩尔硫化氢，就是臭鸡蛋的那个味道。黄的是硫磺。细菌连成丝，扎在水底，靠硫化氢和氢气过日子，硫磺就挂了它们一身。` },
  { q: '黄的走到哪儿，就不走了？', tip: '带着试纸，在黄的地方量一下，再往下游，在铁锈色的地方量一下。', a: d => `黄的那里，硫化氢还有 ${d[0]}；铁锈色的那里，只剩 ${d[1]}。水一路往下流，硫化氢一路跑进空气里，也一路被吃掉。它快没了，硫磺就断了，铁锈也才留得住。`, small: '诺里斯的贝奥武夫泉就是这样：源头 120 微摩尔，六米外剩 8。' },
  { q: '铁锈色的，真是铁锈吗？', tip: '打开「手边」，拿玻片插进铁锈色的水里。等上两周，再取出来看。', a: d => `玻璃在 ${d[1]} 度的水里泡了 ${d[0]} 天，糊上了一层橙色。拿到显微镜底下，真是铁锈，里头裹着一颗颗圆的小东西。水里溶着铁，它们把铁变成锈，靠这个过日子，用不着太阳。锈越积越厚，就成了一级一级的小台阶。`, small: '实测：四天就有吃铁的古菌住上去，两周到一个月，肉眼看得见锈。' },
  { q: '绿的从几度开始？', tip: '从铁锈色的地方往下游，一点一点量，找到绿的最靠上游的那条边。', a: d => `${d[0]} 度的地方还是一片锈，到 ${d[1]} 度就绿了。酸水里靠光过日子的，最烫只能到五十五六度，碱泉那边能到 73 度。那边顶着烫的是蓝细菌，它们受不了酸，一个也来不了。`, small: '看着是绿的，其实是红藻一家的，学名 Cyanidioschyzon。' },
  { q: '盖上黑布，谁会没了？', tip: '把黑布架在又有绿又有锈的那一截上。等两三周再掀开，量一量原来绿的地方。', a: d => `盖了 ${d[0]} 天，水温还是 ${d[1]} 度，绿的没剩多少了，底下的铁锈却一点没变。锈里的住户吃的是水里的铁，有没有太阳都一样。上游的黄丝也是，吃的是硫化氢和氢气。`, small: '绿的没得多快，是估的。' },
  { q: '边上紫得发黑的，是什么？', tip: '打开「手边」，拿「拨开看」，在紫黑的毡子上拨开一小块。', a: d => `拨开一看，底下是鲜绿的。这是一种长成细丝的绿藻，一根一根缠成了毡子。晒着太阳的那面自己染成紫黑色，像撑着一把伞，替底下的绿挡着光。这里 ${d[0]} 度，它怕烫，只守着凉下来的湿边。`, small: '学名 Zygogonium，没找到靠得住的中文名。紫色能挡紫外线，是在别处的同类身上测出来的。' },
  { q: '这儿的水蝇，和碱泉的是同一种吗？', tip: '在绿的、紫的垫子上找水蝇、卵或者幼虫，量一下它脚边。', a: d => `它脚边 ${d[0]} 度，水是酸的。长得差不多，可不是同一种。黄石有两种别处没有的水蝇，一种只在酸的热泉，一种只在碱的热泉，各守一边。` },
  { q: '石头背后，怎么绿了？', tip: '搬块石头，放进铁锈色的水里，挑六十度上下的地方。等上三四周，再量它背后绿了的地方。', a: d => `没放石头的时候，这里 ${d[0]} 度，绿的住不了。石头一挡，背后的水凉到了 ${d[1]} 度，绿的就搬来了。只差这几度，住户就换了一茬。`, small: '凉多少、几天变绿，是模型算的。' },
  { q: '同样六十度，两边住着谁？', tip: '碱泉和酸泉，各找一处六十度上下的地方量一下。', a: d => `碱泉 ${d[0]} 度那里，是靠光过日子的藻毯；酸泉 ${d[1]} 度那里，${d[2] ? '是挂着硫磺的黄丝，靠硫化氢和氢气' : '是一层铁锈，锈里的住户靠水里的铁'}。水温一样，酸碱不一样，两边的住户一个都不重样。` },
  { q: '紫毡子里拱来拱去的大虫，是谁？', tip: '凑近紫黑的毡子找一找。看见了，在它旁边量一下。', a: d => `它旁边 ${d[0]} 度。这是水虻的幼虫，正在啃脚下的紫毡子。长大了会变成一种像蜂的蝇子，飞走。`, small: '黄石有人看见水虻的幼虫吃这种毡子。它的大小和样子是估着画的。' }
];

export class AcidNotes extends Notes {
  constructor(view, base) { super(view, base, ASK, { reads: 1, stone: 8, cloth: 5, slide: 3, strip: 2 }); this.ramp = RAMP; this.bulk = .32; }
  look(x, z) { const p = super.look(x, z); p.Z = p.C; p.H = this.gas(x, z); return p; }
  // 水里的硫化氢，微摩尔。模型只算中间六米，往上游接到泉眼
  gas(x, z) {
    const s = this.view.s, h = s.H2S; if (x < 0) { const t = clamp(-x / 2.2); return GAS.source + (GAS.vent - GAS.source) * t; } if (x > 5.95) return 0;
    const i = clamp(x / 6 * 128 - .5, 0, 126.99), j = clamp(z / 2.625 * 56 - .5, 0, 54.99), a = i | 0, b = j | 0; let w = 0, v = 0; for (const [p, q, k] of [[0, 0, (1 - i + a) * (1 - j + b)], [1, 0, (i - a) * (1 - j + b)], [0, 1, (1 - i + a) * (j - b)], [1, 1, (i - a) * (j - b)]]) { const n = (b + q) * 128 + a + p; if (s.D[n] > 0) { w += k; v += k * h[n]; } } return w ? v / w : 0;
  }
  who(p, by = {}) {
    if (p.snow) return '雪底下，没人住'; if (p.pool < .97) return '泉眼。水发蓝发白，是满水细小的硅'; if (by.soldier) return '水虻的幼虫，在啃紫毡子';
    if (p.Z > .4 && p.Z > p.B) return p.wet ? '紫黑的毡子，一根根丝缠成的' : '紫黑的毡子，摸着湿乎乎的'; if (!p.wet && p.B < .3) return p.U > .3 ? '干了的铁锈壳' : '白的硅壳，没人住';
    if (p.S > .3) return '黄丝：挂满硫磺的细菌'; if (p.B > .35) return p.T > 45 ? '绿得发亮的一层，在它能受的最烫的地方' : '绿的一层，厚厚实实'; if (p.U > .3) return p.T > 45 ? '铁锈小台阶，底下的住户靠铁过日子' : '老铁锈，颜色发暗'; return p.T > 68 ? '看着是白的，水里其实有细菌' : '白底，还没人搬来';
  }
  read(p, by) {
    const r = this.jot(p, { U: +p.U.toFixed(2), Z: +p.Z.toFixed(2), H: Math.round(p.H) }), now = r.d, R = this.reads, wet = p.wet, h = Math.round(p.H); this.odd = '';
    if (by.strip && wet) { r.s = 1; this.solve(0, [PH.toFixed(1)]); if (p.S > .3) this.solve(1, [n0(p.T), h]); }
    { const y = R.filter(q => q.s && q.S > .3).pop(), o = R.filter(q => q.s && q.U > .35 && q.S < .15 && q.H < 14).pop(); if (y && o) this.solve(2, [y.H, o.H]); }
    { const o = R.filter(q => q.wet && !q.off && q.U > .3 && q.B < .2 && q.T > 55.5 && q.T < 62).sort((a, b) => a.T - b.T)[0], g = R.filter(q => q.wet && !q.off && q.B > .3 && q.T > 49).sort((a, b) => b.T - a.T)[0]; if (o && g) this.solve(4, [n0(o.T), n0(g.T)]); }
    if (this.uncovered(p) && p.T > 38 && p.T < 56) { const b = this.bare, ago = now - Math.round(b.day); if (b.days >= 9 && ago <= 4 && p.B < .45 && p.U > .3) this.solve(5, [Math.round(b.days), n0(p.T)]); }
    if (by.flies || by.eggs.d < .10 || by.grubs) this.solve(7, [n0(p.T)]);
    if (wet && !this.ans[8]) for (const s of this.stones) { const u = (p.x - s.x) / s.r, w = Math.abs(p.z - s.z) / s.r; if (u < 0 || u > 8 || w > 2.4 || p.T0 < 56.5) continue; if (p.B > .3 && p.T < p.T0 - 1) { this.solve(8, [n0(p.T0), n0(p.T)]); break; } if (p.T < 54.8) this.odd = `石头背后凉到 ${n0(p.T)} 度了，绿的住得下了。等几周再来看。`; else if (p.T < 56.5) this.odd = `石头背后凉到 ${n0(p.T)} 度，还差一点点：绿的要 55 度以下才长得起来。把石头往下游挪一挪。`; else if (p.T < p.T0 - 1) this.odd = `石头背后凉了 ${Math.max(1, n0(p.T0 - p.T))} 度，可还有 ${n0(p.T)} 度，绿的住不了。把石头往下游挪一挪。`; }
    if (by.soldier) this.solve(10, [n0(p.T)]);
    this.pair();
  }
  // 两边都量过六十度上下的地方，才能对着看。另一条泉的读数由 main.js 塞进来
  pair() { const near = L => (L || []).filter(q => q.wet && q.T > 56.5 && q.T < 63.5).sort((a, b) => Math.abs(a.T - 60) - Math.abs(b.T - 60)), a = near(this.across).find(q => q.B > .3), b = near(this.reads).find(q => q.U > .3 || q.S > .3); if (this.across?.length && this.reads.length) this.reveal(9); if (a && b) this.solve(9, [n0(a.T), n0(b.T), b.S > .3 ? 1 : 0]); }
  // 掀开了紫毡子
  peel(p) { if (p.Z > .35 && p.Z > p.B) { this.solve(6, [n0(p.T)]); return '底下是鲜绿的。'; } if (p.B > .35) return p.U > .3 && p.T > 44 ? '绿的只有薄薄一层，底下还是铁锈。' : '绿的底下是白底。'; if (p.S > .3) return '一碰就散，底下是白的硅。'; if (p.U > .3) return '一层一层都是锈，底下是白的硅。'; return '底下还是白的硅。'; }
  hint(i) {
    const R = this.reads; if (i === 2) { const y = R.some(q => q.s && q.S > .3), o = R.some(q => q.s && q.U > .35 && q.S < .15 && q.H < 14); if (y) return '黄的量过了，还差铁锈色的。'; if (o) return '铁锈色的量过了，还差黄的。'; }
    if (i === 4) { const o = R.filter(q => q.wet && q.U > .3 && q.B < .2 && q.T > 55.5), g = R.filter(q => q.wet && q.B > .3); if (g.length) return `最烫的绿，量到了 ${n0(Math.max(...g.map(q => q.T)))} 度。再往上游挪一挪。`; if (o.length) return `${n0(Math.min(...o.map(q => q.T)))} 度还是锈。再往下游量。`; }
    if (i === 9) { const a = (this.across || []).some(q => q.wet && q.B > .3 && q.T > 56.5 && q.T < 63.5), b = R.some(q => q.wet && q.T > 56.5 && q.T < 63.5); if (a !== b) return a ? '碱泉的六十度量过了，还差这边的。' : '这边的六十度量过了，还差碱泉的。'; }
    return i === 8 && this.odd || ASK[i].tip;
  }
}
