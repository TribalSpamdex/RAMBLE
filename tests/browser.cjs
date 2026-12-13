const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox'],...(process.env.RAMBLE_PROXY?{proxy:{server:process.env.RAMBLE_PROXY}}:{})});
const context=await browser.newContext({viewport:{width:393,height:852},ignoreHTTPSErrors:!!process.env.RAMBLE_PROXY,deviceScaleFactor:1,isMobile:true,hasTouch:true});
const page=await context.newPage(),errors=[],missing=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.url().includes('127.0.0.1')&&r.status()>=400)missing.push(r.url());});
const base=process.env.RAMBLE_URL||'http://127.0.0.1:8080/RAMBLE/';
await page.goto(base,{waitUntil:'domcontentloaded',timeout:75000});await page.waitForFunction(()=>state.routes.length>0);
assert.match(await page.title(),/RAMBLE/);
await page.waitForSelector('#walkthrough[open]');
assert.equal(await page.locator('#tour-back').isDisabled(),true);
for(let i=0;i<5;i++)await page.locator('#tour-next').click();
await page.locator('#browse-uk').click();
async function checkDefaultFilters(){
 const panel=page.locator('#extra-filters');
 assert.ok(await panel.isVisible());
 assert.equal(await page.locator('#more-filters').getAttribute('aria-expanded'),'true');
 for(const [id,value] of Object.entries({keywords:'',shape:'',nation:'',sort:'nearest'})){
  assert.equal(await panel.locator('#'+id).inputValue(),value,id);
 }
 assert.equal(await panel.locator('#mapped-only').isChecked(),false);
 assert.equal(await page.locator('[data-scene="all"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-collection="all"]').getAttribute('aria-pressed'),'true');
}
await checkDefaultFilters();
await page.locator('#more-filters').click();
assert.equal(await page.locator('#extra-filters').isVisible(),false);
await page.locator('#more-filters').click();
await page.locator('[data-scene="Coast"]').click();
await page.locator('[data-collection="published"]').click();
await page.locator('#shape').selectOption('linear');
await page.locator('#nation').selectOption('Wales');
await page.locator('#sort').selectOption('longest');
await page.locator('#mapped-only').check();
await page.locator('#keywords').fill('test');
await page.locator('#clear-filters').click();
await checkDefaultFilters();
await page.locator('#browse-uk').click();
assert.equal(await page.locator('#walkthrough').evaluate(x=>x.open),false);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile overflow');
await page.screenshot({path:'/tmp/ramble-mobile.png'});
const first=await page.locator('.walk-card').first().getAttribute('data-id');
await page.locator('.card-save').first().click();
await page.reload({waitUntil:'domcontentloaded',timeout:75000});await page.waitForFunction(()=>state.routes.length>0);await page.locator('#browse-uk').click();await page.waitForSelector('.walk-card');
assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('amble-uk-saved-v1')).includes(id),first),true);
await page.locator('[data-open]').first().click();await page.waitForSelector('#detail[open]');
const id=await page.evaluate(()=>state.active.id||state.active);
const photo=await page.evaluate(async id=>{
const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const c=canvas.getContext('2d');c.fillStyle='green';c.fillRect(0,0,100,100);
const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
return await AmblePhotos.upload(id,new File([blob],'test.png',{type:'image/png'}),{caption:'Test river view'});
},id);
assert.match(photo.url,/^blob:/);
await page.reload({waitUntil:'domcontentloaded',timeout:75000});await page.waitForFunction(()=>state.routes.length>0);await page.locator('#browse-uk').click();await page.waitForSelector('.walk-card');
const photos=await page.evaluate(()=>AmblePhotos.library());assert.equal(photos.photos.length,1);assert.equal(photos.photos[0].caption,'Test river view');
await page.evaluate(async photo=>{await AmblePhotos.remove(photo.id);},photo);
assert.equal(await page.evaluate(async()=>(await AmblePhotos.library()).photos.length),0);
// Exercise real bundled route/POI matching; no geocoding mock.
const stops=await page.evaluate(async()=>{const rows=state.routes.filter(r=>r.geometryFile&&/tarka/i.test(r.name));for(const w of rows){const x=await AmbleServices.lookupPOIs(w);if(x.items?.length)return {name:w.name,count:x.items.length};}return null;});
assert.ok(stops&&stops.count>0,'bundled stops load under /RAMBLE/');
await page.locator('#settings').click();await page.waitForSelector('#settings-dialog[open]');
assert.equal(await page.locator('#installed-version').innerText(),require('../package.json').version);
await page.locator('#close-settings').click();
for(const width of [360,430,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);}
assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
console.log(JSON.stringify({mobileWidths:[360,393,430],desktopWidth:1440,savedAfterReload:true,photoPersistence:true,photoDelete:true,stops,pageErrors:errors,missingAssets:missing}));
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
