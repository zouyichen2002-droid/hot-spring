// 太阳走到哪儿了、光是什么颜色；夜里换成月亮
import { sunAt, dayTimes } from './mat.js';
import { smooth } from './land.js';
import { SUN } from './glsl.js';

const R = sunAt(0, 8.5), TURN = Math.atan2(SUN[2], SUN[0]) - Math.atan2(R.south, R.east), MOON = (v => v.map(a => a / Math.hypot(...v)))([.34, .74, -.50]);
export const morning = d => 12 - 3.5 * (1 - .6 * smooth(9.5, 14, 24 - (dayTimes(d).set - dayTimes(d).rise))); // 上午：夏天八点半，冬天晚一些
// turn：这个地方的坡朝哪边，太阳和月亮就整个转过去多少
export function heavens(d, h, turn = 0) {
  const { up, east, south } = sunAt(d, h), a = Math.atan2(south, east) + TURN + turn, r = Math.sqrt(Math.max(0, 1 - up * up)), night = smooth(.02, -.19, up), moon = up < -.015, warm = 1 - smooth(0, .42, up), I = moon ? smooth(.55, 1, night) : smooth(-.012, .19, up);
  const dir = [Math.cos(a) * r, Math.max(up, .015), Math.sin(a) * r], l = Math.hypot(...dir);
  return { up, sun: moon ? turn ? [MOON[0] * Math.cos(turn) - MOON[2] * Math.sin(turn), MOON[1], MOON[0] * Math.sin(turn) + MOON[2] * Math.cos(turn)] : MOON : dir.map(v => v / l), beam: moon ? [.085 * I, .115 * I, .175 * I] : [3.35 * I * (1 + .12 * warm), 3.08 * I * (1 - .36 * warm), 2.62 * I * (1 - .70 * warm)], day: [night, smooth(-.24, -.03, up) * smooth(.36, .05, up), Math.cos(a), Math.sin(a)] };
}
// 这会儿叫什么
export function nameHour(d, h) { const t = dayTimes(d); return h < t.rise - 1.2 ? '半夜' : h < t.rise + 1.6 ? '清早' : h < 11 ? '上午' : h < 13.2 ? '中午' : h < t.set - 1.8 ? '下午' : h < t.set + .8 ? '傍晚' : h < 21.5 ? '天黑了' : '半夜'; }
// 接下来能等到的几个时候
export function stops(d, h) { const t = dayTimes(d), S = [['清早', t.rise + .7], ['中午', 12.2], ['傍晚', t.set - .75], ['半夜', Math.min(23.6, t.set + 4)]], next = S.filter(s => s[1] > h + .4), later = S.filter(s => s[1] <= h + .4).map(([n, x]) => [n, x + 24]); return [...next, ...later].slice(0, 3); }
