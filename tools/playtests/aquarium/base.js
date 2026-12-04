const { chromium, devices } = require('playwright');
const ROOT=require('path').resolve(__dirname, '../../..');
const OUT=require('path').resolve(__dirname, '../../../.smoke/playtests/aquarium') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
(async()=>{
  const b=await chromium.launch();
  for(const [n,o] of [['desk',{viewport:{width:1440,height:900},deviceScaleFactor:1}],['phone',devices['iPhone 13']]]){
    const p=await (await b.newContext(o)).newPage();
    p.on('pageerror',e=>console.log('ERR',e.message));
    await p.goto('file://'+ROOT+'/index.html'); await p.waitForTimeout(500);
    await p.evaluate(()=>{Game.newGame(1); Story.skip(); UIManager.p5CloseModal(true); Game.switchScene('tank');});
    await p.waitForTimeout(1500);
    await p.screenshot({path:`${OUT}/base_${n}.png`});
  }
  await b.close();
})();
