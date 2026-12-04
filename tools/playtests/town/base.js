const { chromium, devices } = require('playwright');
const path=require('path').resolve(__dirname, '../../..') + '/index.html';
const out=require('path').resolve(__dirname, '../../../.smoke/playtests/town') + '/';
require('fs').mkdirSync(out, { recursive: true });
const tag=process.argv[2]||'base';
const scenes=(process.argv[3]||'city,zones,shop,aqua,bounty').split(',');
const setup=process.argv[4]||'';
(async()=>{
  const b=await chromium.launch();
  for(const [vn,opt] of [['desk',{viewport:{width:1440,height:900},deviceScaleFactor:1}],['phone',{...devices['iPhone 13'],deviceScaleFactor:1}]]){
    const ctx=await b.newContext(opt); const p=await ctx.newPage();
    p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
    await p.goto('file://'+path); await p.waitForTimeout(500);
    await p.evaluate(()=>{Game.newGame(1);}); await p.waitForTimeout(800);
    await p.evaluate(()=>{Story.skip(); UIManager.p5CloseModal(true);});
    if(setup) await p.evaluate(setup);
    for(const s of scenes){
      await p.evaluate(s=>Game.switchScene(s),s); await p.waitForTimeout(1200);
      await p.screenshot({path:out+`${tag}_${vn}_${s}.png`});
    }
    await ctx.close();
  }
  await b.close();
})();
