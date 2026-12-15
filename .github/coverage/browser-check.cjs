'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(require.resolve('playwright',{paths:[process.env.PIXEL_LOOM_BROWSER_TOOLS]}));
const fs=require('node:fs/promises');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--disable-background-networking']});
 try {
  const page=await browser.newPage({viewport:{width:1500,height:1100}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  const url='http://127.0.0.1:'+process.argv[2];
  await page.goto(url);
  await page.locator('#new-btn').click();
  await page.locator('#new-name').fill('Browser canvas');
  await page.locator('#new-width').fill('16');await page.locator('#new-height').fill('12');
  await page.locator('#create-project').click();
  assert.equal(await page.locator('#document-name').textContent(),'Browser canvas');
  for(const id of ['delete-frame','delete-layer','layer-up','layer-down']) {
   assert.equal(await page.locator('#'+id).isDisabled(),true,id+' at its boundary');
  }
  const canvas=page.locator('#art-canvas');
  const pixel=(x,y)=>canvas.evaluate((c,[x,y])=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data),[x,y]);
  const x=3,y=4;assert.deepEqual(await pixel(x,y),[0,0,0,0]);
  const b=await canvas.boundingBox();
  await page.mouse.click(b.x+b.width*(x+.5)/16,b.y+b.height*(y+.5)/12);
  const ink=[165,211,155,255];assert.deepEqual(await pixel(x,y),ink);
  await page.keyboard.press('Control+z');assert.deepEqual(await pixel(x,y),[0,0,0,0]);
  await page.keyboard.press('Control+Shift+z');assert.deepEqual(await pixel(x,y),ink);
  await page.locator('#add-frame').click();
  assert.equal(await page.locator('#frame-count').textContent(),'2 frames');
  assert.equal(await page.locator('#delete-frame').isEnabled(),true);
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Saved in this browser');
  const beforeReload=process.argv[3]?await page.evaluate(()=>globalThis.__coverage__):null;
  await page.reload();assert.deepEqual(await pixel(x,y),ink);
  assert.equal(await page.locator('#frame-count').textContent(),'2 frames');
  const exported=page.waitForEvent('download');await page.locator('#export-sheet').click();const png=await exported;
  const data=await fs.readFile(await png.path());
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[32,12]);
  assert.deepEqual(errors,[]);
  if(process.argv[3]){
   const coverage=await page.evaluate(()=>globalThis.__coverage__);
   assert.deepEqual(Object.keys(coverage).sort(),['src/app.ts','src/demo.ts','src/model.ts']);
   await fs.writeFile(process.argv[3],JSON.stringify([beforeReload,coverage]));
  }
  console.log('Chromium passed: canvas pixels, undo/redo, reload persistence and 32 × 12 sprite-sheet export.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
