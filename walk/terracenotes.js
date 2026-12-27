// 石灰华台阶的手记：十二个问题。规矩和另外两本一样，答案里填自己量到的数
import { Notes } from './notes.js';
import { clamp } from './land.js';
import { acidity, sulfide } from './terrace.js';

const n0 = v => Math.round(v), n1 = v => v.toFixed(1), mm = v => v < 1 ? '不到 1' : ` ${n0(v)}`, RAMP = [[8, 206, 201, 190], [18, 190, 176, 146], [26, 150, 140, 98], [34, 96, 98, 46], [42, 84, 84, 34], [48, 150, 92, 44], [54, 196, 116, 52], [60, 220, 164, 104], [65, 234, 206, 172], [70, 214, 232, 232], [75, 150, 208, 222]];

export const ASK = [
  { q: '水流下来，酸碱会变吗？', tip: '打开「手边」，夹上试纸。先在泉眼边量一下，再到下面凉一些的池子里量一下。', a: d => `${d[1]} 度的地方是 ${d[0]}，流到 ${d[3]} 度的地方，变成了 ${d[2]}。地底下的水憋着一肚子二氧化碳，像没开盖的汽水。一冒出来，气就往外跑，水就没那么酸了。气一跑，溶在水里的石头也待不住，又变回了石头。这一面坡，就是这么来的。` },
  { q: '石头长得有多快？', tip: '打开「手边」，拿木签插一根在池子的唇口上，再插一根在池底。过一周，点一下木签看看。', a: d => `${d[4] || '唇口'}上的木签，${d[0]} 天被石头埋住了${mm(d[1])} 毫米；池底那根，${d[2]} 天才埋了${mm(d[3])} 毫米。水漫过唇口的时候又薄又急，气跑得最快，石头就在那儿长。唇口越长越高，后面的池子就越来越深。一圈圈的池子，是水自己砌的。`, small: '有人在黄石的一处泉眼边插过一根小棍，和石面一样平。一年以后，石头高出了 74 厘米。' },
  { q: '烫水里一绺绺的白丝，是什么？', tip: '凑近泉眼下面白花花的急水，在丝上量一下。', a: d => `${d[0]} 度。是细菌连成的丝，一根挨一根，顺着水漂。它们靠水里的硫化氢，再加上一点点氧气过日子，不用太阳。石头就裹着它们往上长。`, small: '有人数过：这种丝里，十个细菌有九个是同一类。长着丝的地方，石头一天能长五毫米以上。' },
  { q: '太阳落了，白丝怎么粉了？', tip: '用「等一等」等到傍晚，再量一下白丝。', a: d => `${d[0]} 度，还是那些丝，白天是米白的，这会儿成了粉的。研究这些泉的人记过：每天傍晚都这样，到了白天又变回去。`, small: '为什么会变，没找到靠得住的说法。' },
  { q: '橙的和绿的，各守着几度？', tip: '在橙的石面上量一下，再在绿的池子里量一下。', a: d => `橙的 ${d[0]} 度，绿的 ${d[1]} 度。两样都靠光过日子。碱泉那边，六十几度还有黄绿的聚球藻，这里没有：水里硫化氢多，它受不了。能在硫化氢里过日子的几种细菌，就把位子占了。`, small: '橙的里头有绿丝菌和席藻，绿的里头有绿菌和螺旋藻。' },
  { q: '绿池子里那些小柱子，是什么？', tip: '凑近绿的池子，找一根从池底立起来的小柱子，在它旁边量一下。', a: d => `${d[0]} 度。是藻毯被气泡拽起来的。气泡裹在毯子的胶里跑不掉，就把毯子一点点往上拽，拽成一根小柱子，一直顶到水面。顶上那一小圈白的，是围着气泡结的石头。` },
  { q: '水面上漂着的白片，是冰吗？', tip: '在白片上量一下水温。', a: d => `${d[0]} 度的水，结不了冰。这也是石头。水面上气跑得最快，静水的面上就先结出一层，薄得跟纸一样。一碰就碎，沉到池底，过几天又结一层。`, small: '实测只有十分之一毫米厚。' },
  { q: '松果放进去，会怎么样？', tip: '打开「手边」，把松果放在有水流过的石头上。过一两周，点一下它。', a: d => `泡了 ${d[0]} 天，裹上了 ${n1(d[1])} 毫米白石头，一片片鳞还看得清。再放下去，就会被台阶吞进去。坡上那几棵枯树，也是这么被埋掉半截的。`, small: '一百多年前，真有人在这里把瓶子、松果、马蹄铁泡白了，卖给游客。现在当然不许了。' },
  { q: '水温不一样，结出来的石头一样吗？', tip: '打开「手边」，拿玻片插进池子里。过两三天，取出来看。', a: d => `${d[0]} 度的水里泡了 ${d[1]} 天，玻片上长的是${['一丛丛的针，这叫文石', '针和方块都有，文石和方解石混着长', '一块块的小方块，这叫方解石'][d[2]]}。同样的水，同样的料，水温不同，搭出来的样子就不同：44 度往上，结的全是针；凉到 30 度以下，全是方块；中间两样都有。` },
  { q: '盖上黑布，石头还长吗？', tip: '把黑布架在有橙有绿的那一截上。过一周掀开，量一量底下。', a: d => `盖了 ${d[0]} 天，${d[1]} 度的地方，橙的绿的都没了，石头却还在长，只是慢了些。它们不用太阳，气照样往外跑。`, small: '有人在泉水里做过试验：把八成的微生物滤掉，石头就只有原来四成快；拿紫外线照死它们，石头却照长。帮上忙的是它们的身子，死活倒不要紧。' },
  { q: '干掉的石头里，还有人住吗？', tip: '打开「手边」，在灰白的干石头上敲下一小块看看。', a: () => `断口上，离表面一两毫米的地方，有一道细细的绿线。是躲进石头里的蓝细菌。外头又晒又干，石头替它们挡着，漏进来的一点光刚够用。`, small: '实测：绿线在石头表面下 1 到 5 毫米，自己厚 1 到 3 毫米。' },
  { q: '水怎么换地方了？', tip: '泉眼隔几个月会自己堵上，水从旁边另找一个口子冒出来。等到那时候，去水刚走的地方，或者新的泉眼边，量一下。', a: d => d[0] ? `水走了才 ${d[1]} 天，这里已经干了，毯子也没了。泉眼天天长石头，长着长着，就把自己堵上了，水只好另找出路。刚干的石头雪白，晒久了发灰。哪天水再流回来，毯子也跟着回来。` : `这里 ${d[1]} 度，是新的泉眼。老的那个天天长石头，把自己堵上了，水只好另找出路。水走到哪儿，住户跟到哪儿；水离开的地方，只剩一片白。` }
];

export class TerraceNotes extends Notes {
  constructor(view, base) { super(view, base, ASK, { reads: 4, cloth: 9, slide: 8, strip: 0, stick: 1, cone: 7, chip: 10 }); this.ramp = RAMP; this.bulk = 0; }
  // 水里还剩几分气：只问有水的格子，别让旁边干石头掺进来
  left(x, z) { const s = this.view.s, i = clamp(x / 6 * 128 - .5, 0, 126.99), j = clamp(z / 2.625 * 56 - .5, 0, 54.99), a = i | 0, b = j | 0; let w = 0, v = 0; for (const [p, q, k] of [[0, 0, (1 - i + a) * (1 - j + b)], [1, 0, (i - a) * (1 - j + b)], [0, 1, (1 - i + a) * (j - b)], [1, 1, (i - a) * (j - b)]]) { const n = (b + q) * 128 + a + p; if (s.h[n] > 5e-5) { w += k; v += k * s.c[n]; } } return w ? v / w : 0; }
  look(x, z) { const p = super.look(x, z), s = this.view.s; p.Z = p.C; p.F = this.left(x, z); p.ph = acidity(p.F); p.H = p.wet ? sulfide(p.F) : 0; p.deep = Math.max(0, -p.up); p.ice = p.M; p.M = 0; p.pool = Math.min(...[s.vent, s.u > .3 && s.next].filter(Boolean).map(v => Math.hypot(x - v.x, z - v.z) / .10)); return p; }
  who(p, by = {}) {
    if (p.snow) return '雪底下，没人住'; if (p.pool < 1 && p.wet) return '泉眼。水看着发蓝，其实是清的'; if (by.column) return '气泡拽起来的绿柱子'; if (!p.wet) return p.Z < .25 ? '水刚走，石头雪白，毯子都没了' : by.flies ? '干石头，停着水蝇' : '干了的老石灰华，灰扑扑的';
    if (p.ice > .4 && p.deep > .005) return '水面上结的薄石头，跟纸一样薄'; if (p.S > .3) return by.dusk ? '细菌连成的丝，傍晚变粉了' : '白丝：细菌连成的，靠硫化氢过日子';
    if (p.U > .35 && p.T > 48) return p.deep > .008 ? '橙褐的毯子，铺在池底' : '橙的一层，贴着石头长'; if (p.B > .35) return by.flies ? '绿褐的薄毯，水蝇在上头吃' : p.deep > .008 ? p.T > 45 ? '绿里带黄的毯子' : '绿的毯子，深的地方发黑' : p.T > 26 ? '褐绿的薄毯' : '凉水里薄薄一层浅褐的'; if (p.U > .35) return '橙的一层，颜色发暗';
    return p.T > 58 ? '新长的白石头，光溜溜的' : '白石头，还没人搬来';
  }
  read(p, by) {
    const r = this.jot(p, { U: +p.U.toFixed(2), ph: +p.ph.toFixed(1), H: n0(p.H) }), R = this.reads, wet = p.wet; this.odd = '';
    if (by.strip && wet) { r.s = 1; const L = R.filter(q => q.s && q.wet).sort((a, b) => a.ph - b.ph), a = L[0], b = L[L.length - 1]; if (a && b.ph - a.ph >= .9 && a.T > b.T) this.solve(0, [n1(a.ph), n0(a.T), n1(b.ph), n0(b.T)]); }
    if (wet && p.S > .3) { this.solve(2, [n0(p.T)]); if (by.dusk) this.solve(3, [n0(p.T)]); else this.reveal(3); }
    if (wet) { const o = R.filter(q => q.wet && q.U > .4 && q.S < .3 && q.T > 49).pop(), g = R.filter(q => q.wet && q.B > .4 && !(q.U > .4) && q.T < 49 && q.T > 24).pop(); if (o && g) this.solve(4, [n0(o.T), n0(g.T)]); else if (o || g) this.reveal(4); }
    if (by.column) this.solve(5, [n0(p.T)]);
    if (wet && p.ice > .4 && p.deep > .005) this.solve(6, [n0(p.T)]);
    if (wet && this.uncovered(p) && p.T > 28 && p.T < 64 && p.S < .3) { const b = this.bare; if (b.days >= 5 && this.now - b.day <= 4 && p.B < .35 && p.U < .35) this.solve(9, [n0(b.days), n0(p.T)]); }
    const m = by.moved; if (m && this.open[11]) { const d = Math.max(1, n0(this.now - m)); if (!wet && p.Z < .45 && by.left) this.solve(11, [1, d]); else if (wet && p.T > 62 && p.pool < 4) this.solve(11, [0, n0(p.T)]); }
  }
  // 木签：唇口的和池底的都看过，才算知道
  sticks(L) { const a = L.filter(q => q.days >= 5 && !q.pool).sort((p, q) => q.up - p.up)[0], b = L.filter(q => q.days >= 5 && q.pool).sort((p, q) => q.days - p.days)[0]; if (a && b && a.up / a.days > b.up / b.days) this.solve(1, [n0(a.days), a.up, n0(b.days), b.up, a.on]); this.half = this.ans[1] ? '' : a && b ? '这两根长得差不多快。找个更烫的池子，唇口、池底再各插一根。' : a ? '唇口上的看过了，再在池底插一根。' : b ? '池底的看过了，再在唇口上插一根。' : ''; }
  hint(i) {
    const R = this.reads; if (i === 0) { const L = R.filter(q => q.s && q.wet); if (L.length) { const a = Math.min(...L.map(q => q.ph)); return a < 7 ? `最酸的量到了 ${n1(a)}。再往下面凉的池子里量。` : `量到了 ${n1(a)}。再往上，到泉眼边量一下。`; } }
    if (i === 1 && this.half) return this.half; if (i === 4) { const o = R.some(q => q.wet && q.U > .4 && q.T > 49), g = R.some(q => q.wet && q.B > .4 && !(q.U > .4) && q.T < 49 && q.T > 24); if (o !== g) return o ? '橙的量过了，还差绿的池子。' : '绿的量过了，还差橙的石面。'; } return ASK[i].tip;
  }
  map(cv, me) { this.edge = null; super.map(cv, me); } // 水会换地方，别记着老样子
}
