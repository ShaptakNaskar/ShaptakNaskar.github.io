import { chromium } from 'playwright-core'; import { buildSync } from 'esbuild'; import fs from 'fs';
const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
const js = buildSync({ entryPoints: ['bake-trees.page.js'], bundle: true, write: false, format: 'iife', loader: { '.png': 'dataurl', '.jpg': 'dataurl' } }).outputFiles[0].text;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('console', m => console.log(m.text().slice(0, 300))); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('about:blank'); await p.addScriptTag({ content: js });
const { out, info } = await p.evaluate(() => window.bake());
for (const [k, v] of Object.entries(out)) fs.writeFileSync(`${dir}/${k}`, Buffer.from(v, 'base64'));
console.log(JSON.stringify(info)); await b.close();
