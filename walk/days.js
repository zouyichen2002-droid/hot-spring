// 日子：从七月一日数起，一年 365 天。四季、天气，还有把水沟的样子存起来、取出来
import { smooth } from './land.js';

const MON = [[7, 31], [8, 31], [9, 30], [10, 31], [11, 30], [12, 31], [1, 31], [2, 28], [3, 31], [4, 30], [5, 31], [6, 30]];
export const yday = d => ((Math.floor(d + 1e-6) % 365) + 365) % 365;
export function date(d) { let n = yday(d); for (const [m, k] of MON) { if (n < k) return `${m} 月 ${n + 1} 日`; n -= k; } }
export const SEASONS = [{ name: '夏天', at: 9 }, { name: '秋天', at: 89 }, { name: '冬天', at: 198 }, { name: '春天', at: 290 }];
export const HAIL = 24; // 每年七月二十五日下午一场
// 这一天的样子：cold 冬天到几分，snow 雪盖了几分，dry 草黄到几分。雪什么时候下、什么时候化是估的
export function season(d) { const y = ((d % 365) + 365) % 365; return { cold: smooth(106, 153, y) * (1 - smooth(257, 313, y)), snow: smooth(128, 146, y) * (1 - smooth(276, 306, y)), dry: smooth(48, 88, y) * (1 - smooth(316, 344, y)) }; }
export const nameOf = d => { const y = yday(d); return y < 62 || y >= 335 ? '夏天' : y < 128 ? '秋天' : y < 274 ? '冬天' : '春天'; };
// 下一个换季的日子
export function nextSeason(d) { const y = yday(d), b = Math.floor(d) - y; for (let k = 0; k < 8; k++) { const s = SEASONS[k % 4], t = b + s.at + 365 * (k >> 2); if (t > d + 20) return { name: s.name, day: t }; } }
export function nextHail(d) { const b = Math.floor(d) - yday(d); return b + HAIL > d + .5 ? b + HAIL : b + HAIL + 365; }
export const airT = d => Math.round(14 - 22 * season(d).cold); // 和模型里用的气温一样
export const degrees = t => t < 0 ? `零下 ${-t} 度` : `${t} 度`;
// 雪天：冬天里三天有一天在下
export const snowing = d => { const s = season(d); if (s.snow < .02 || s.cold < .3) return 0; const h = Math.sin(Math.floor(d) * 78.233) * 43758.5453; return h - Math.floor(h) < .4 ? .35 + .65 * (h * 7 - Math.floor(h * 7)) : 0; };

// 存档：每样东西一格一个字节。存哪几样，两条泉不一样（places.js 的 parts）
export function freeze(s, PARTS) { const N = s.B.length, a = new Uint8Array(N * PARTS.length); PARTS.forEach(([k, m], q) => { for (let i = 0; i < N; i++) a[q * N + i] = Math.max(0, Math.min(255, Math.round(s[k][i] / m * 255))); }); let t = ''; for (let i = 0; i < a.length; i += 8192) t += String.fromCharCode(...a.subarray(i, i + 8192)); return { f: btoa(t), level: +s.level.toFixed(4), seed: s.seed, ...(s.pack ? s.pack() : {}) }; } // 台阶自己还要多存几样：石面、水温
export function thaw(s, d, PARTS) { const t = atob(d.f), N = s.B.length; if (t.length !== N * PARTS.length || !isFinite(d.level)) return false; PARTS.forEach(([k, m], q) => { for (let i = 0; i < N; i++) s[k][i] = t.charCodeAt(q * N + i) / 255 * m; }); s.level = d.level; s.seed = d.seed >>> 0; return s.unpack ? s.unpack(d) : true; }
