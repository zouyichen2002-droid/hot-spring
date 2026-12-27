// 碱泉的手记：十八个问题，答案里填你自己量到的数；一张慢慢补全的水温图；量到哪儿就告诉你那儿住着谁。酸泉那本从这里接着写（acidnotes.js）
import { pool, clamp, smooth } from './land.js';
import { o2 } from './cut.js';

const RAMP = [[14, 58, 52, 40], [20, 45, 38, 22], [30, 64, 41, 20], [42, 107, 42, 14], [50, 178, 68, 11], [57, 224, 111, 15], [64, 204, 138, 28], [69, 168, 149, 48], [73, 222, 201, 102], [77, 240, 236, 214], [83, 240, 214, 206], [92, 226, 240, 240]]; // 和设计稿同一套颜色
export const hue = (t, R = RAMP) => { let i = 1; while (i < R.length - 1 && t > R[i][0]) i++; const a = R[i - 1], b = R[i], f = clamp((t - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * f); };
const n0 = v => Math.round(v), cm = v => Math.max(5, Math.round(v * 100 / 5) * 5);

export const ASK = [
  { q: '藻毯的边，为什么是个 V 字？', tip: '从岸边到沟中间，横着量三下。', a: d => `沟边 ${d[0]} 度，往里 ${d[1]} 度，中间 ${d[2]} 度。中间水深，流得急，热水冲得远。两边水浅，走得慢，早早就凉了。看得见的藻毯最烫只住到 73 度上下，所以越靠中间，它就得退到越下游。连起来是个 V 字。` },
  { q: '急水里粉色的细丝，住在几度的水里？', tip: '找到那些甩来甩去的细丝，把温度计插进去。', a: d => `${d[0]} 度。这是细菌，一个接一个连成丝，扎根在急水里。这么烫的水里没有光合作用，它们靠溶在水里的东西过日子，用不着太阳。` },
  { q: '同一条沟，为什么一截黄，一截橙？', tip: '黄绿的地方量一下，橙的地方也量一下。', a: d => `黄绿的那截 ${d[0]} 度，橙的那截 ${d[1]} 度。水温不同，住的细菌就不同。烫一些的地方，聚球藻占了多数。凉下来以后，别的也住得下了，它们身上的橙色素能挡太阳。` },
  { q: '石头背后的水，凉了几度？', tip: '从岸边搬一块石头放进沟里，再量它的下游那一侧。', a: d => `没放石头的时候，这里 ${d[0]} 度；现在 ${d[1]} 度，凉了 ${d[2]} 度。水得绕着石头走，背后的水慢下来，在那儿多待了一会儿，热就散掉了。`, small: '凉多少是模型算的，真水里的测量我没有找到。' },
  { q: '露出水面的毯子，摸着有多凉？', tip: '找一块顶出水面的藻毯，把温度计的尖头贴上去。', a: d => `${d[0]} 度。${d[1] ? `才离开 ${d[2]} 厘米，水里就有 ${d[1]} 度。` : ''}毯子越长越厚，把自己顶出了水面，热水只好从两边绕过去。` },
  { q: '水蝇为什么偏挑这种地方产卵？', tip: '凑到很近，找一小堆粉橙色的卵，在旁边量一下。', a: d => `卵旁边 ${d[0]} 度。过了四十来度，卵和幼虫就活不成。这里露在水外头，够凉，脚下又全是吃的，可再往旁边挪一步，就是热水了。` },
  { q: '白的地方真的什么都没有吗？', tip: '打开「手边」，拿玻片插进 75 度以上、看着发白的急水里。等上两天，再取出来看。', a: d => `玻璃在 ${d[1]} 度的水里泡了 ${d[0]} 天，拿到显微镜底下，全是细菌：短的是杆，长的连成丝。水太烫，光合作用做不了，靠溶在水里的东西过日子却还行。平时看不见，是因为水太急，留不住厚厚一层。` },
  { q: '黑布底下剩下了谁？', tip: '从「手边」拿黑布，架在黄绿的那一截上。等一周再掀开，量一量底下。', a: d => `盖了 ${d[0]} 天，水温还是 ${d[1]} 度，黄绿的那层却没了。它们靠光吃饭，没有光就长不动，被水一点点冲走。剩下的是粉红的底毯，里头的细菌没有光也能撑很久。`, small: '布洛克在黄石做过这个实验：七十度的地方，40 小时少一半，一周后只剩底毯。' },
  { q: '掀开以后，谁先回来？', tip: '隔几周，再去掀开过的地方量一下。', a: d => `掀开 ${d[0]} 天了，黄绿的那层又铺上了。先回来的还是聚球藻：旁边没盖住的地方还有活的，水也不停地捎来几个，落下来就分裂。`, small: '回来得多快，是模型算的，没找到实测。' },
  { q: '坝是谁拆的？', tip: '找一块爬着幼虫的厚毯，把温度计贴上去别拿走，等一两周。', a: d => `${d[2]} 天前，这儿 ${d[0]} 度，露在水外头，爬满了幼虫。${d[1] - d[0] >= 4 ? `现在它矮了下去，热水漫到跟前，${d[1]} 度。` : `现在 ${d[1]} 度，毯子已经矮下去一截。`}拆坝的就是幼虫：它们把脚下的毯子吃空，坝一塌，没来得及长大的也跟着烫死了。`, small: '幼虫吃垮藻坝，有人在黄石观察过。塌得多快是调出来的。' },
  { q: '水蝇钻进 43 度的水里，怎么没烫死？', tip: '蹲在厚毯边上等一会儿，会有水蝇往水里走。看见了，就量量它下去的地方。', a: d => `它下去的地方 ${d[0]} 度。成虫待在 43 度以上就活不成。可它下水时，身上裹着一层空气，水碰不着身子，够它低头吃上几口再上来。` },
  { q: '大雪天，谁还醒着？', tip: '等到下雪，找一块还有水蝇的厚毯，量一下。', a: d => `气温${d[0] < 0 ? `零下 ${-d[0]}` : ` ${d[0]}`} 度，这块毯子 ${d[1]} 度，水蝇照样在上面吃，在上面产卵。泉水一年到头都是热的，守着它，就没有冬天。`, small: '雪盖到离水多近，是估的。' },
  { q: '绿的那层有多厚？', tip: '打开「手边」，拿「切开看」，在黄绿或橙色的毯子上切一刀。把针一路往下扎，扎到光快没了的地方。', a: d => `只有 ${d[0]} 毫米上下。针到了 ${d[1]} 毫米深，光就只剩${d[2] < 1 ? '不到 1' : ` ${d[2]}`}% 了。靠光产氧的，全挤在最上面这薄薄一层。底下橙红的那些不产氧，吃上面漏下来的东西，也用得上剩下的一点红光。`, small: '实测：五十度以上的毯子，产氧的只有最上面 0.5 到 1.1 毫米。' },
  { q: '中午的毯子里，氧气有多少？', tip: '等到中午切一刀，拿针在绿的那层里上下找，找到最高的数。', a: d => `${d[0]} 毫米深的地方，${d[1]} 微摩尔，是水里的 ${d[2]} 倍。绿的那层晒着太阳不停地产氧，来不及散掉，就憋在毯子里，还鼓成了气泡。`, small: '这个数是模型算的。实测：55 度的毯子，正午一毫米深处约 900 微摩尔。' },
  { q: '天黑以后，氧气去哪儿了？', tip: '等到半夜，再把针扎到半毫米以下。在切面里点「让太阳走」也行。', a: d => `天黑了 ${d[0]} 个钟头，${d[1]} 毫米深的地方，氧气${d[2] < 1 ? '是零' : `只剩 ${d[2]}`}。没有光，就没人产氧了。可毯子里人人都还在呼吸，很快就把剩下的用光。`, small: '实测：日出以前，毯子里没有氧气。' },
  { q: '拿手遮住太阳，氧气能撑多久？', tip: '大白天切一刀，点「用手遮住光」，盯着针上的数。', a: d => `从 ${o2(d[1])} 掉到 ${o2(d[2])}，只用了 ${d[0] < 60 ? `${d[0]} 秒` : `${Math.floor(d[0] / 60)} 分${d[0] % 60 ? ` ${d[0] % 60} 秒` : '钟'}`}。产得快，用得也快：毯子里的氧气看着多，其实是一边产一边用，一停就见底。`, small: '有人在章鱼泉拿东西遮过，也是一两分钟。' },
  { q: '夜里，谁爬到上面来了？', tip: '天黑几个钟头以后切一刀，看看最上面那薄薄一层。', a: d => `天黑 ${d[0]} 个钟头，绿的上头蒙了一层橙粉色的细丝。它们叫绿弯菌，会贴着东西滑。夜里毯子里没了氧气，它们就往表面爬，那儿还有一点。`, small: '夜里往上爬，有人撒了金刚砂看见过。爬得多快、铺多厚，是估的。' },
  { q: '毯子天天长，怎么没越堆越高？', tip: '从「手边」拿金刚砂，在毯子上撒一小撮。过几周，在那儿切一刀，把针对准黑的那一线。', a: d => `${d[0]} 天，黑沙埋下去 ${d[1]} 毫米。毯子一直在上面长，把它盖在底下。可最底下的老毯子也一直在烂，长一点，烂一点，厚薄就差不多。`, small: '布洛克他们在章鱼泉撒过：一天长 0.05 毫米上下，两厘米厚的毯子，一年能烂光。' }
];

export class Notes {
  // ask：问哪些；cues：出了什么事，就想起第几问
  constructor(view, base, ask = ASK, cues = { reads: 2, stone: 3, cloth: 7, slide: 6, grit: 17, cut: 12, snow: 11 }) { this.view = view; this.base = base; this.ask = ask; this.cues = cues; this.ramp = RAMP; this.bulk = .9; this.stones = []; this.now = 0; this.wipe(); }
  cue(k) { const i = this.cues[k]; return i != null && this.reveal(i); }
  wipe() { this.odd = ''; this.bare = null; this.dams = []; this.dived = false; this.reads = []; this.open = this.ask.map((_, i) => i === 0); this.ans = this.ask.map(() => null); }
  get done() { return this.ans.filter(Boolean).length; }
  load(d) { try { if (d && Array.isArray(d.reads) && [6, 12, this.ask.length].includes(d.ans?.length)) { const all = a => this.ask.map((_, i) => a[i] || null); this.reads = d.reads.filter(r => r && isFinite(r.x + r.z + r.T)).slice(-200).map(r => ({ d: 0, ...r })); this.open = all(d.open || []).map(Boolean); this.open[0] = true; this.ans = all(d.ans); this.bare = d.bare || null; this.dams = d.dams || []; this.dived = !!d.dived; } } catch { } }
  get data() { const { reads, open, ans, bare, dams, dived } = this; return { reads, open, ans, bare, dams, dived }; }

  // 一个点上的全部情况
  look(x, z) { const v = this.view, g = (t, c) => v.at(x, z, t, c), up = v.skin(x, z) - v.water(x, z); return { x, z, T: g(0, 0), T0: this.first(x, z), B: g(1, 0), U: g(1, 1), M: g(1, 2), S: g(1, 3), C: g(2, 0), F: g(0, 3), up, wet: up < 0, pool: pool(x, z) }; }
  first(x, z) { const r = this.view.raw[0]; this.view.raw[0] = this.base; const t = this.view.at(x, z, 0, 0); this.view.raw[0] = r; return t; } // 一块石头都没放的时候
  who(p, by = {}) {
    if (p.snow) return '雪底下，没人住'; if (!p.wet && p.M > .3 && by.grubs > 2) return '爬着幼虫的厚毯，它们在吃脚下的藻'; if (p.wet && this.uncovered(p) && p.U > .2 && p.B < .35) return '粉红的底毯，没有光也能撑很久';
    if (p.pool < .97) return '泉眼。水里也住着细菌，只是看不见'; if (!p.wet && p.M > .35) return p.T < 40 ? '露出水面的厚毯，够凉，水蝇会来' : '露出水面的厚毯，还太烫，水蝇不来'; if (!p.wet && p.B < .4) return '干的碎石和硅华，没人住';
    if (p.S > .3) return '粉色细丝：扎根在急水里的细菌'; if (p.B > .3) return p.C > 69 ? '黄绿的薄膜：聚球藻' : p.C > 61 ? '黄绿到金色：聚球藻，底下垫着粉红的底毯' : p.C > 49 ? '橙色的毯子：蓝细菌，橙色素能挡太阳' : p.C > 40 ? '红褐的毯子，虫子也住得下了' : p.C > 32 ? '褐色的毯子' : '深褐的眉藻，喜欢凉水';
    if (p.U > .3) return '粉红的底毯'; return p.T > 74 ? '看着是白的，水里其实有细菌' : '白底，还没人搬来';
  }
  reveal(i) { if (!this.open[i] && !this.ans[i]) { this.open[i] = true; this.fresh = i; return true; } }
  solve(i, d) { if (this.ans[i]) return; this.open[i] = true; this.ans[i] = d; (this.got ||= []).push(i); }

  // 是不是刚掀开黑布的那一截（两边各让出几厘米）
  uncovered(p) { const b = this.bare; return !!b && p.x > b.x0 + .07 && p.x < b.x1 - .07; }
  // 把这一下写进本子。同一个地方重新量，就换掉旧的
  jot(p, more) { const R = this.reads, r = { x: +p.x.toFixed(3), z: +p.z.toFixed(3), T: +p.T.toFixed(1), wet: p.wet, B: +p.B.toFixed(2), S: +p.S.toFixed(2), off: Math.abs(p.T - p.T0) > 1.5, d: Math.round(this.now), ...more }, i = R.findIndex(q => Math.hypot(q.x - r.x, q.z - r.z) < .035); if (i >= 0) R.splice(i, 1); R.push(r); if (R.length > 200) R.shift(); return r; }
  // 记下一次读数，看看哪些问题有答案了。by：旁边有些什么（卵、幼虫、水蝇、下水的地方、气温）
  read(p, by) {
    const eggs = by.eggs, r = this.jot(p, { C: +p.C.toFixed(1) }), now = r.d, R = this.reads;
    // 一：差不多同一条横线上三个数，差得够多
    if (!this.ans[0]) { const L = R.filter(q => now - q.d < 10 && q.wet && !q.off && q.x > -1 && Math.abs(q.x - r.x) < .4).sort((a, b) => a.T - b.T); if (L.length > 2) { const lo = L[0], hi = L[L.length - 1], mid = L.slice(1, -1).sort((a, b) => Math.abs(a.T - (lo.T + hi.T) / 2) - Math.abs(b.T - (lo.T + hi.T) / 2))[0]; if (hi.T - lo.T >= 6 && Math.abs(hi.z - lo.z) > .15 && Math.abs(mid.z - lo.z) > .04 && Math.abs(mid.z - hi.z) > .04) this.solve(0, [n0(lo.T), n0(mid.T), n0(hi.T)]); } }
    if (p.wet && p.S > .3) this.solve(1, [n0(p.T)]);
    { const m = R.filter(q => now - q.d < 10 && q.wet && q.B > .3), y = m.filter(q => q.C > 62 && q.C < 74).pop(), o = m.filter(q => q.C > 47 && q.C < 59).pop(); if (y && o) this.solve(2, [n0(y.T), n0(o.T)]); }
    // 四：石头背后凉了才算答上。要是反而热了，或者没什么变化，就说说为什么
    this.odd = ''; if (p.wet && !this.ans[3]) for (const s of this.stones) {
      const u = (p.x - s.x) / s.r, w = Math.abs(p.z - s.z) / s.r, d = p.T - p.T0; if (u < -2 || u > 6 || w > 3.5) continue;
      if (d <= -1.5 && u > 0 && w < 2) { this.odd = ''; this.solve(3, [n0(p.T0), n0(p.T), Math.max(1, n0(p.T0) - n0(p.T))]); break; }
      if (d >= 1.5) this.odd = `这儿反而热了 ${Math.max(1, n0(p.T) - n0(p.T0))} 度：石头把急水里的热水挤到这边来了。把它搬到水最急的中间，再量它背后。`; else if (u > .8 && w < 2 && !this.odd) this.odd = '石头在这儿没起多大作用。再贴近它一点量，或者换个水急的地方放。';
    }
    if (!p.wet && p.M > .35 && p.B > .2 && p.pool > 1) { let t = 0, d = 9; for (let k = 0; k < 400; k++) { const a = k * 2.4, q = .04 + .4 * Math.sqrt(k / 400), x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, T = this.view.at(x, z, 0, 0); if (q < d && T > p.T + 9 && this.view.ground(x, z) < this.view.water(x, z) - .004) { d = q; t = T; } } this.solve(4, [n0(p.T), t ? n0(t) : 0, t ? cm(d) : 0]); }
    if (eggs.d < .10) this.solve(5, [n0(p.T)]);
    // 八、九：掀开黑布的那一截
    if (p.wet && this.uncovered(p) && p.C > 54 && p.C < 75) { const b = this.bare, ago = now - Math.round(b.day); if (b.days >= 5 && ago <= 4 && p.B < .42 && p.U > .15) { this.solve(7, [Math.round(b.days), n0(p.T)]); this.reveal(8); } if (this.ans[7] && ago >= 5 && p.B > .5) this.solve(8, [ago]); }
    // 十：先记下爬着幼虫的地方，过几天再量，矮下去了就算
    if (!this.ans[9]) { for (const m of this.dams) if (now - m.d >= 4 && Math.hypot(m.x - p.x, m.z - p.z) < .06 && (p.T > m.T + (p.wet ? 3 : 4) || p.M < m.M - .12)) { this.solve(9, [n0(m.T), n0(p.T), now - m.d]); break; } if (!p.wet && by.grubs > 2) { this.dams = this.dams.filter(m => Math.hypot(m.x - p.x, m.z - p.z) > .06).slice(-7); this.dams.push({ x: r.x, z: r.z, T: r.T, M: +p.M.toFixed(2), d: now }); this.reveal(9); } }
    if (this.dived && p.wet && p.T > 40 && p.T < 50 && by.dip) this.solve(10, [n0(p.T)]);
    if (by.air < 0 && by.snow > .5 && !p.wet && p.M > .3 && p.T > 11 && by.flies) this.solve(11, [by.air, n0(p.T)]);
  }
  // 切面里的一次读数
  slice(d) {
    if (d.T < 74 && d.green > .3 && d.day > .2 && !d.hand && d.share < .06 && d.z > d.green && d.z < d.thick) this.solve(12, [+d.green.toFixed(1), +d.z.toFixed(1), Math.round(d.share * 100)]);
    if (d.hour > 10.4 && d.hour < 15.5 && d.C > d.water * 3 && d.C > d.peak.C * .93 && !d.hand) this.solve(13, [+d.z.toFixed(1), o2(d.C), Math.round(d.C / d.water)]);
    if (d.dark > .8 && d.z > .35 && d.z < 3 && d.C < 12 && d.green > .3) this.solve(14, [Math.max(1, Math.round(d.dark)), +d.z.toFixed(1), Math.round(d.C)]);
    if (d.crawl > .5) { this.reveal(16); if (d.z > -.25 && d.z < .45) this.solve(16, [Math.max(1, Math.round(d.dark))]); }
    if (d.grit && d.grit.days >= 7 && d.grit.z > .15 && Math.abs(d.z - d.grit.z) < .2) this.solve(17, [d.grit.days, +d.grit.z.toFixed(1)]);
  }
  // 还差什么，给个小提示
  hint(i) { if (i === 0) { const r = this.reads[this.reads.length - 1], n = r ? this.reads.filter(q => q.wet && Math.abs(q.x - r.x) < .4).length : 0; if (n === 1) return '量了一下。顺着横的方向，再量两下。'; if (n >= 2) return `这一带量了 ${n} 下。再往沟中间，或者再往沟边挪一挪。`; } if (i === 2) { const y = this.reads.some(q => q.wet && q.B > .3 && q.C > 62 && q.C < 74), o = this.reads.some(q => q.wet && q.B > .3 && q.C > 47 && q.C < 59); if (y) return '黄绿的量过了，还差橙的。'; if (o) return '橙的量过了，还差黄绿的。'; } if (i === 8 && this.bare) return `掀开 ${Math.max(0, Math.round(this.now - this.bare.day))} 天了，还没长满。过几周再来量。`; if (i === 9 && this.dams.length) return '爬着幼虫的地方量过了。隔一两周，再量同一个地方，看它矮了没有。'; return i === 3 && this.odd || this.ask[i].tip; }

  // 水温图：只画你量过的附近，中间的靠旁边几个读数推出来
  map(cv, me) {
    const A = { x0: -.7, x1: 6.7, z0: .05, z1: 3.15 }, d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * d), H = Math.round(W * (A.z1 - A.z0) / (A.x1 - A.x0)); if (!W) return; cv.width = W; cv.height = H; const g = cv.getContext('2d'), px = x => (x - A.x0) / (A.x1 - A.x0) * W, pz = z => (z - A.z0) / (A.z1 - A.z0) * H, v = this.view; g.fillStyle = '#e4e2d8'; g.fillRect(0, 0, W, H);
    const w = 200, h = Math.round(w * H / W), im = new ImageData(w, h), R = this.reads.filter(r => r.x > A.x0 - 1 && r.x < A.x1 + 1); this.edge ||= new Map();
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const x = A.x0 + (i + .5) / w * (A.x1 - A.x0), z = A.z0 + (j + .5) / h * (A.z1 - A.z0); let wet = this.edge.get(k); if (wet === undefined) this.edge.set(k, wet = z > 2.75 ? 0 : smooth(-.12, .05, v.at(x, z, 0, 1) + this.bulk * v.at(x, z, 1, 2) + (this.bulk < .5 ? .12 : 0))); if (!wet) continue; let a = 0, t = 0, near = 9, old = 0; for (const r of R) { const u = (r.x - x) * .42, q = (r.z - z) * 1.5, s = u * u + q * q, c = 1 / (s * s + 1e-5); a += c; t += c * r.T; if (s < near) { near = s; old = r.d ?? 0; } } let c = a ? hue(t / a, this.ramp) : [0, 0, 0]; if (this.now - old > 20) { const l = c[0] * .3 + c[1] * .5 + c[2] * .2; c = c.map(v => (v * .35 + l * .65) * .7 + 62); } const f = R.length ? smooth(.52, .24, Math.sqrt(near)) : 0; im.data[k] = 206 + (c[0] - 206) * f; im.data[k + 1] = 208 + (c[1] - 208) * f; im.data[k + 2] = 204 + (c[2] - 204) * f; im.data[k + 3] = 255 * wet; }
    const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, W, H);
    g.fillStyle = '#b9ac97'; g.fillRect(0, pz(2.88), W, H); g.strokeStyle = '#9b8d77'; g.lineWidth = d; for (let x = 0; x < W; x += 9 * d) { g.beginPath(); g.moveTo(x, pz(2.88)); g.lineTo(x, H); g.stroke(); }
    for (const s of this.stones) { g.fillStyle = '#5d5751'; g.beginPath(); g.ellipse(px(s.x), pz(s.z), Math.max(3 * d, s.r / 7.4 * W), Math.max(3 * d, s.r / 7.4 * W) * .9, 0, 0, 7); g.fill(); }
    const F = 13 * d, put = []; g.font = `700 ${F}px "PingFang SC","Microsoft YaHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = R.length - 1; i >= 0; i--) { const r = R[i], x = px(r.x), z = pz(r.z); g.fillStyle = '#10201f'; g.beginPath(); g.arc(x, z, 2.2 * d, 0, 7); g.fill(); const y = z - F * .85; if (x < F || x > W - F || y < F * .6 || put.some(p => Math.abs(p[0] - x) < F * 1.7 && Math.abs(p[1] - y) < F)) continue; put.push([x, y]); g.lineWidth = 3.4 * d; g.lineJoin = 'round'; g.strokeStyle = '#fffd'; g.fillStyle = this.now - (r.d ?? 0) > 20 ? '#5f6b69' : '#10201f'; g.strokeText(Math.round(r.T), x, y); g.fillText(Math.round(r.T), x, y); }
    if (me && me.x > A.x0 && me.x < A.x1) { const x = px(me.x), z = Math.min(H - 6 * d, pz(Math.min(3.05, me.z))); g.save(); g.translate(x, z); g.rotate(me.yaw); g.fillStyle = '#c8452b'; g.beginPath(); g.moveTo(0, -7 * d); g.lineTo(5 * d, 5 * d); g.lineTo(-5 * d, 5 * d); g.closePath(); g.fill(); g.restore(); }
  }
}
