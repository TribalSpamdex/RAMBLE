const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true});
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{value:async args=>window.shared=args}));
  const base=process.env.RAMBLE_URL || 'http://127.0.0.1:8080/';
  await page.goto(base+'?walk=heddon',{waitUntil:'domcontentloaded'});
  await page.locator('#log-walk').click();
  await page.getByRole('button',{name:'Record another walk'}).click();
  await page.locator('#close-detail').click();
  await page.locator('.mobile-nav [data-view=completed]').click();
  assert.equal(await page.locator('.walk-card').count(),1);
  assert.match(await page.locator('.walk-card').innerText(),/2 completions/);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Undo last completion'}).click();
  assert.match(await page.locator('#walk-visits').innerText(),/1 completion/);
  await page.evaluate(()=>importVisits(exportVisits()));
  assert.equal(await page.evaluate(()=>exportVisits().length),1);
  await page.locator('#close-detail').click();
  await page.locator('#settings').click();
  await page.locator('#share-app').click();
  assert.equal(await page.evaluate(()=>window.shared.url),new URL('./',base).href);
  await page.locator('#close-settings').click();
  for(const type of ['Out and back','Circular']){
   const id=await page.evaluate(type=>state.routes.find(w=>w.councilCredit && w.type===type && w.area==='Devon').id,type);
   await page.evaluate(id=>openWalk(id),id);
   await page.locator('#walk-map').waitFor();
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download-gpx').click()]);
   const xml=require('node:fs').readFileSync(await download.path(),'utf8');
   assert.ok(xml.includes('rowmaps.com') && xml.includes('<trkpt'));
   assert.ok(await page.evaluate(xml=>!new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror'),xml));
   await page.locator('#close-detail').click();
  }
  console.log('Repeat visits, persistence, undo, backup deduplication and clean app sharing passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
