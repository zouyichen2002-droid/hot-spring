// 画 exe/icon.ico：从天上往下看一口热泉，中间蓝，往外一圈圈变黄变橙。改图案后跑一次 node scripts/make-icon.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
// (x,y) 从 0 到 1；n 是图标边长，小图标的边要更平滑、少分叉
const at = (x, y, n) => {
  const dx = x - .5, dy = y - .5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), few = n < 48; if (r > .49) return null;
  const wob = (.012 * Math.sin(3 * a + 1) + .009 * Math.sin(5 * a + 2.2)) * Math.min(1, r * r * 25), ray = few ? 0 : Math.max(0, Math.sin(17 * a + 2.4 * Math.sin(3 * a))) ** 2, q = r + wob, s = q - ray * .055 * Math.min(1, Math.max(0, (q - .24) / .12));
  const B = [[0, [10, 62, 120]], [.10, [20, 104, 168]], [.18, [62, 172, 206]], [.225, [150, 214, 186]], [.255, [214, 220, 96]], [.295, [246, 190, 48]], [.34, [236, 126, 34]], [.385, [176, 70, 26]], [.415, [112, 58, 38]]];
  if (s > .43) return mix([232, 226, 212], [196, 186, 166], (dx + dy) * 1.2 + .4);
  let k = 0; while (k < B.length - 1 && B[k + 1][0] < s) k++; const c = k === B.length - 1 ? B[k][1] : mix(B[k][1], B[k + 1][1], (s - B[k][0]) / (B[k + 1][0] - B[k][0]));
  return mix(c, [255, 255, 255], .30 * Math.max(0, 1 - Math.hypot(dx + .07, dy + .09) / .13)); // 水面上一点亮光
};
const px = n => { const Q = 6, b = Buffer.alloc(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = [0, 0, 0]; let k = 0; for (let i = 0; i < Q; i++) for (let j = 0; j < Q; j++) { const p = at((x + (i + .5) / Q) / n, (y + (j + .5) / Q) / n, n); if (p) { k++; for (let t = 0; t < 3; t++) c[t] += p[t]; } } if (k) b.set([...c.map(t => Math.round(t / k)), Math.round(255 * k / Q / Q)], (y * n + x) * 4); } return b; };
const png = n => {
  const p = px(n), raw = Buffer.alloc(n * (n * 4 + 1));
  for (let y = 0; y < n; y++) p.copy(raw, y * (n * 4 + 1) + 1, y * n * 4, (y + 1) * n * 4);
  const ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))]);
};
const dib = n => {
  const p = px(n), row = Math.ceil(n / 32) * 4, b = Buffer.alloc(40 + n * n * 4 + row * n);
  b.writeUInt32LE(40, 0); b.writeInt32LE(n, 4); b.writeInt32LE(n * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(n * n * 4 + row * n, 20);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = ((n - 1 - y) * n + x) * 4, d = 40 + (y * n + x) * 4;
    b[d] = p[s + 2]; b[d + 1] = p[s + 1]; b[d + 2] = p[s]; b[d + 3] = p[s + 3];
    if (p[s + 3] < 128) b[40 + n * n * 4 + y * row + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return b;
};
const sizes = [16, 32, 48, 64, 128, 256], im = sizes.map(n => n === 256 ? png(n) : dib(n)), head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((n, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = n % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(im[i].length, o + 8); head.writeUInt32LE(off, o + 12); off += im[i].length; });
writeFileSync(new URL('../exe/icon.ico', import.meta.url), Buffer.concat([head, ...im]));
