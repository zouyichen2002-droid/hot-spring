// 三处地方：地形、住户、手边能用的、说的话，各是各的。几处的住户绝不混在一起
import { AcidSpring, shape, bedAt, PH } from './acid.js';
import { HEIGHT, GROUND_VS, GROUND_FS, LAND_FS, skin } from './acidground.js';
import { Notes } from './notes.js';
import { AcidNotes } from './acidnotes.js';
import { smooth, clamp, OX } from './land.js';
import { scope } from './tools.js';
import { acidScope } from './acidscope.js';
import { Terrace, lay } from './terrace.js';
import { LIE, LIC, HEIGHT as T_HEIGHT, RELIEF, GROUND_VS as T_GVS, GROUND_FS as T_GFS, WATER, LAND_FS as T_LAND, skin as T_skin } from './terraceground.js';
import { TerraceNotes } from './terracenotes.js';
import { terraceScope } from './terracescope.js';
import { terracePlay } from './terraceplay.js';

const Alkaline = window.Spring, RULES = { eddy: .006, hatch: 4, eat: .12, eggs: .006 }; // 只给 3D 版用的：石头后面的回水；幼虫孵出来才开吃
// 酸泉的泉眼：一大一小两个池子连着，边上弯弯曲曲
const ring = (x, z, c) => { const dx = x - c.x, dz = z - c.z, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / (c.r * (1 + .12 * Math.sin(2 * a + c.p) + .08 * Math.sin(3 * a + c.p * 2.3) + .04 * Math.sin(5 * a + c.p * 3.1))); };
const join = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); }, BIG = { x: -3.75, z: 1.05, r: 1.25, p: .9 }, SMALL = { x: -4.95, z: -.35, r: .62, p: 2.7 };

export const PLACES = {
  walk: {
    id: 'walk', name: '碱泉', store: 'hotspring.walk', shape: Alkaline.shape, bedAt: Alkaline.bedAt, pool: { x: -3.85, z: 1, r: 1.45 }, full: .3, days: 230, make: () => new Alkaline(RULES), Notes, scope,
    parts: [['B', 1.2], ['U', 1], ['M', 1], ['S', 1], ['F', 1], ['G', 51], ['C', 102]],
    strip: { ph: 8.3, about: true, gas: () => 0 }, cut: true, hail: true,
    life: { mat: (raw, k) => raw[1][k + 2] > .3, dive: true, spiders: true, mites: true, eggs: 22 }, // mat：这一格能不能落脚
    grown: d => 1 - Math.exp(-d / 1.2), // 玻片上长了几分。两天就满满一层
    road: '往下盆地走，回碱泉那边…', blurb: '一条水沟，藻毯黄的橙的都有', mapcap: '左边是泉眼，水往右流，下面那条是木栈道。',
    hello: '到了。这条是碱泉。先点一下水面，量量水温。', again: '回到碱泉了。',
    week: '坝会塌，也会新长起来',
    fine: '碱泉是照着黄石章鱼泉、蘑菇泉的资料编的，不是哪一条真沟。水温和水流是简化着算的。卵、幼虫、蛹各要几天，坝多久塌一次，雪盖到哪儿，是调出来或估出来的。蛹待在哪儿、水螨是不是红的，没找到确切的说法。显微镜底下的样子和毯子的切面是画的，不是照片。毯子里的光和氧气是照着实测的几个数算的，别的温度下是推的。试纸在这边的读数是个大概。钟点按太阳算，正午就是 12 点。水蝇和卵比真的大了一点。'
  },
  acid: {
    id: 'acid', name: '酸泉', store: 'hotspring.acid', shape, bedAt, pool: BIG, basin: (x, z) => join(ring(x, z, BIG), ring(x, z, SMALL), .25), full: .45, barren: 14, days: 200, make: () => new AcidSpring(), Notes: AcidNotes, scope: acidScope,
    parts: [['B', 1], ['U', 1], ['M', 1], ['S', 1], ['F', 1], ['G', 51], ['Z', 1]],
    strip: { ph: PH, gas: null }, acid: true, bare: true,
    shaders: { HEIGHT, GROUND_VS, GROUND_FS, LAND_FS }, skin, milk: [.52, .74, .82, 3.4], steam: [46, 34],
    life: { mat: (raw, k) => Math.max(raw[1][k], raw[2][k]) > .42, soldiers: true, eggs: 12, flies: 150, dye: 1, hair: [40, 190, 5] }, // hair：从第几列到第几列有丝，一格几丛
    grown: d => 1 - Math.exp(-d / 3.2), // 酸水里慢一些：四天才看得出来
    road: '去诺里斯那边…', blurb: '一条酸水沟，铁锈、绿膜、紫毡子', mapcap: '左边是泉眼，水往右流，下面那条是木栈道。',
    hello: '到了。水一样是烫的，可住在这儿的，跟碱泉一个都不重样。', again: '又到酸泉了。',
    week: '铁锈会变厚，绿的会挪一挪',
    fine: '酸泉是照着黄石诺里斯贝奥武夫泉一带的资料编的，也不是哪一条真沟。温度、酸度和硫化氢的多少照着实测调，水流是简化着算的。绿的没了光多久会死、掀开后多久长回来，紫毡子长得多快，地皮底下有多热，是估的。颜色照着文字资料调，没有对过照片。水虻幼虫有多大、长什么样，显微镜底下的样子，是画出来的大概。酸泉里有没有蜘蛛和水螨、冰雹打下来会怎样，没找到记录，就没放。水蝇和卵比真的大了一点。'
  },
  terrace: {
    id: 'terrace', name: '石灰华台阶', store: 'hotspring.terrace', shape: Alkaline.shape, bedAt: Alkaline.bedAt, lay, turn: -2.8, expo: .92, pool: { x: 2.1, z: .31, r: .1 }, full: 0, days: 0, top: .95, from: [2.6, -.1, -.42], make: () => new Terrace(), Notes: TerraceNotes, scope: terraceScope, kit: terracePlay,
    parts: [['B', 1], ['U', 1], ['M', 1], ['S', 1], ['Z', 1]],
    strip: { ph: 7, gas: null },
    shaders: { LIE, LIC, HEIGHT: T_HEIGHT, RELIEF, GROUND_VS: T_GVS, GROUND_FS: T_GFS, WATER, LAND_FS: T_LAND }, skin: T_skin, steam: [52, 30],
    life: { mat: (raw, k) => raw[1][k] > .35, film: -.0014, eggs: 0, flies: 120, drape: true, hair: [OX, OX + 128, 9, .00015] }, // 水膜不到一毫米半的地方，水蝇也站得住
    grown: d => 1 - Math.exp(-d / 3.2), road: '去猛犸那边…', blurb: '一面白石头台阶，天天在长', mapcap: '上面那头是泉眼，水往下淌，下面那条是木栈道。',
    hello: '到了。这儿的石头天天在长，唇口、池子，都是水自己砌的。先量量水温。', again: '又到台阶了。',
    week: '石头会长高几毫米',
    fine: '台阶是照着黄石猛犸热泉的资料编的，不是哪一座真台阶，比真的小。水怎么流、气跑得多快、石头长得多快，都是简化着算的，照着实测的酸碱、水温和快慢调过。真台阶是整片一起抬高的，这里减掉了平均长的那份，当作木栈道也跟着抬，所以看着不会把你埋住。栈道底下那条水沟里不长石头。泉眼几个月一堵，新口子开在哪儿，是编的。石头几天变灰、毯子多久铺满、松果裹得多快，是估的。显微镜底下的样子是画的，不是照片，橙的绿的也没分到种。白丝傍晚变粉有人记过，为什么会变，没找到靠得住的说法。台阶上有没有蜘蛛、水螨、水虻，没找到记录，就没放。水蝇比真的大了一点。真的石灰华一碰就碎，敲不得，也别往泉水里放东西。'
  }
};
