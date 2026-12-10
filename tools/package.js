#!/usr/bin/env node
/*
 * Build a playable release folder: dist/AquaWorld_v<ver>/
 *   - index.html + style.css + js/ + tankbg01.png  (the normal multi-file game)
 *   - AquaWorld_单文件版.html                       (everything inlined; one file for phones)
 *   - 如何游玩.txt
 * and the web / PWA build: dist/AquaWorld_v<ver>_web/
 *   - the multi-file game + manifest.webmanifest + icons/ + sw.js (stamped with the version and file list)
 *   - 部署说明.txt   (upload the folder to any static host, open on the phone, 添加到主屏幕)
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
let one = html.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-build="single">') // js/pwa.js: no PWA bits in the single file
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8')}\n</style>`);
for (const s of scripts) {
  const src = fs.readFileSync(path.join(ROOT, s), 'utf8').split('tankbg01.png').join(png);
  one = one.replace(`<script src="${s}"></script>`, () => `<script>/* ${s} */\n${esc(src)}\n</script>`);
}
fs.writeFileSync(path.join(OUT, 'AquaWorld_单文件版.html'), one);

fs.writeFileSync(path.join(OUT, '如何游玩.txt'), `AquaWorld 深海水族馆 v${ver}

【怎么打开】
电脑：双击 index.html（或 AquaWorld_单文件版.html），用 Chrome / Edge / Safari 打开即可。
手机：把「AquaWorld_单文件版.html」发到手机，用浏览器打开（一个文件就能玩）。
想像 App 一样从手机桌面打开、离线也能玩：用「AquaWorld_v${ver}_web」文件夹（见里面的 部署说明.txt）。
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

// ---- Web / PWA build: the same files plus manifest, icons and a stamped service worker ----
const WEB = path.join(ROOT, 'dist', `AquaWorld_v${ver}_web`);
fs.rmSync(WEB, { recursive: true, force: true });
fs.mkdirSync(WEB, { recursive: true });
const icons = fs.readdirSync(path.join(ROOT, 'icons')).filter(f => f.endsWith('.png')).map(f => 'icons/' + f);
const webFiles = ['index.html', 'style.css', 'tankbg01.png', 'manifest.webmanifest', ...icons, ...scripts];
const hash = require('crypto').createHash('sha256');
for (const rel of webFiles) {
  const d = path.join(WEB, rel); fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), d); hash.update(rel).update(fs.readFileSync(path.join(ROOT, rel)));
}
// sw.js: a new version string + the exact file list → a new worker → 「有新版本，点击刷新」 in the game.
const swVer = `${ver}-${hash.digest('hex').slice(0, 10)}`;
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')
  .replace("'__AQW_VERSION__'", JSON.stringify(swVer))
  .replace('/*__AQW_FILES__*/[]', JSON.stringify(['./', ...webFiles.map(f => './' + f)]));
if (sw.includes('__AQW_VERSION__') || sw.includes('__AQW_FILES__')) throw new Error('sw.js placeholders not stamped');
fs.writeFileSync(path.join(WEB, 'sw.js'), sw);
fs.writeFileSync(path.join(WEB, '部署说明.txt'), `AquaWorld 深海水族馆 v${ver} · 网页版（可安装到手机主屏幕）

这个文件夹就是一个完整的网站，上传到任何静态网站空间即可，不需要服务器程序。
（直接双击 index.html 也能玩，但「安装到主屏幕」和离线缓存只有放到网上用 https 打开才有。）

【方法一：Netlify Drop（最简单，不用注册也能试）】
1. 电脑打开 https://app.netlify.com/drop
2. 把整个「AquaWorld_v${ver}_web」文件夹拖进网页。
3. 几秒后会给你一个 https://xxxx.netlify.app 的网址。

【方法二：GitHub Pages】
1. 在 GitHub 新建一个仓库，把这个文件夹里的所有文件上传到仓库根目录。
2. 仓库 Settings → Pages → Source 选「Deploy from a branch」，分支选 main、目录选 /(root)，保存。
3. 一两分钟后网址是 https://你的用户名.github.io/仓库名/

【在手机上安装】
· iPhone / iPad：用 Safari 打开网址 → 点底部「分享」按钮 → 「添加到主屏幕」→「添加」。
· 安卓：用 Chrome 打开网址 → 游戏里「设置 → 手机 App → 安装」，或浏览器菜单 ⋮ →「安装应用 / 添加到主屏幕」。
· 微信里打开的话，先点右上角 ··· 选「在浏览器打开」。
装好后从桌面图标打开：全屏、有自己的图标，第一次打开后断网也能玩。

【更新】
重新运行 node tools/package.js <版本号>，把新的文件夹整个覆盖上传。玩家下次打开时，
游戏顶部会出现「有新版本，点击刷新」，点一下就会自动存档并更新。

【存档】
存档保存在手机浏览器里。主屏幕版和浏览器里的存档是分开的：
在旧的地方「存档 → 备份存档 → 导出文件 / 复制存档码」，到新的地方「导入」即可。换手机也一样。
`);
console.log('built', WEB, `(web / PWA, sw ${swVer}, ${webFiles.length} files)`);
