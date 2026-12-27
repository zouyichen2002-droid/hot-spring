// npm run build   把 walk/ 里的代码和 ../spring.js 合成一个网页 dist/shuigou.html，双击就能打开。代码不压缩，方便以后改
import { build } from 'esbuild'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), at = (...p) => path.join(here, ...p);
const out = await build({ entryPoints: [at('main.js')], bundle: true, format: 'esm', target: 'es2022', charset: 'utf8', write: false, logLevel: 'warning' }), js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), tag = '<script type="module" src="main.js"></script>', html = readFileSync(at('index.html'), 'utf8');
if (html.split(tag).length !== 2) throw new Error('index.html 里找不到入口脚本'); mkdirSync(at('dist'), { recursive: true }); writeFileSync(at('dist/shuigou.html'), html.replace(tag, () => `<script type="module">\n${js}</script>`));
// exe 用的那份：不去网上取标题字体，用系统自带的宋体，断网也一样
const page = readFileSync(at('dist/shuigou.html'), 'utf8'), off = page.replace(/<link [^>]*https:\/\/fonts\.[^>]*>\n?/g, ''); if (off.includes('//fonts.')) throw new Error('字体链接没去干净'); writeFileSync(at('dist/offline.html'), off);
console.log('dist/shuigou.html', (Buffer.byteLength(js) / 1024).toFixed(0), 'KB');
