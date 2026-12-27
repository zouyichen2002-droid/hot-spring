// node start.mjs [种子] [天数]   让石灰华台阶自己长一阵，把长成的石面、水温存成 start.js，第一次打开就从那儿开始。改了坡或者长石头的规则，要重新跑
import { writeFileSync } from 'node:fs';
globalThis.window = globalThis; await import('../spring.js'); const { Terrace } = await import('./terrace.js');
const m = new Terrace(); m.seed = +(process.argv[2] || 7); m.begin(); for (let d = 0, n = +(process.argv[3] || 95); d < n; d++) m.step(1); m.heat(1500); m.run(200); m.heat(300);
const p = m.pack(); p.v = [m.vent.x, m.vent.z, -1, -1, 0, 0, 72]; // 泉眼从今天算起，七十多天以后才堵上
writeFileSync(new URL('./start.js', import.meta.url), `// 石灰华台阶第一次打开时的样子：用 terrace.js 自己长了几十天存下来的。改了坡或长石头的规则，要重新存（node start.mjs）\nexport const START = ${JSON.stringify(p)};\n`); console.log('start.js', (JSON.stringify(p).length / 1024).toFixed(0), 'KB', m.vent);
