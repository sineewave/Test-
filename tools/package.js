#!/usr/bin/env node
/*
 * Build a playable release folder: dist/AquaWorld_v<ver>/
 *   - index.html + style.css + js/ + tankbg01.png  (the normal multi-file game)
 *   - AquaWorld_单文件版.html                       (everything inlined; one file for phones)
 *   - 如何游玩.txt
 * Usage: node tools/package.js [version]   then zip the folder.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ver = process.argv[2] || '2.0';
const OUT = path.join(ROOT, 'dist', `AquaWorld_v${ver}`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const copy = rel => { const d = path.join(OUT, rel); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(ROOT, rel), d); };
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
['index.html', 'style.css', 'tankbg01.png', ...scripts].forEach(copy);

// single file: inline css, scripts, and the background image as a data URI
const png = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'tankbg01.png')).toString('base64');
const esc = s => s.replace(/<\/script/gi, '<\\/script');
let one = html.replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8')}\n</style>`);
for (const s of scripts) {
  const src = fs.readFileSync(path.join(ROOT, s), 'utf8').split('tankbg01.png').join(png);
  one = one.replace(`<script src="${s}"></script>`, () => `<script>/* ${s} */\n${esc(src)}\n</script>`);
}
fs.writeFileSync(path.join(OUT, 'AquaWorld_单文件版.html'), one);

fs.writeFileSync(path.join(OUT, '如何游玩.txt'), `AquaWorld 深海水族馆 v${ver}

【怎么打开】
电脑：双击 index.html（或 AquaWorld_单文件版.html），用 Chrome / Edge / Safari 打开即可。
手机：把「AquaWorld_单文件版.html」发到手机，用浏览器打开（一个文件就能玩）。
不需要联网，不需要安装。存档保存在浏览器里（同一个浏览器、同一个文件位置才能读到存档）。

【玩法】
你是小白猫，接手了外公留下的水族馆。
· 出门 → 码头 → 海图选钓点钓鱼：按住蓄力抛竿，浮漂沉下去时点一下提竿，按住收线、松开放线，别让张力进红区。
· 鱼放进鱼缸：喂食、清洁、布置装饰，09:00–18:00 有游客买票参观。
· 晚上把两条鱼配对，第二天早上出鱼卵 → 孵化。基因真实遗传，花纹/颜色/体型都会传给后代。
· 体力：在家睡觉才能回满；钓鱼时可以小憩一次；能量棒可以临时补充。凌晨 2 点还没睡会晕倒。
· 修好小鲸号后可以潜水探索、拍照、捡宝箱和外公的日记。
· 跟镇上的居民交朋友、接委托、参加比赛，跟着任务面板推进 6 章故事。

【设置】
右下「设置」里可以调音乐/音效音量和画质（高/中/低，手机卡顿时调低）。
`);
console.log('built', OUT, `(${scripts.length} scripts)`);
