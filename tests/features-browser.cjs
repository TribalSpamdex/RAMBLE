const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox'],...(process.env.RAMBLE_PROXY?{proxy:{server:process.env.RAMBLE_PROXY}}:{})});
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,ignoreHTTPSErrors:true});
 const page=await context.newPage();const errors=[],requests=[];let fail=false;
 page.on('pageerror',e=>errors.push(e.message));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const times=Array.from({length:7},(_,i)=>new Date(Date.parse(today+'T12:00:00Z')+i*86400000).toISOString().slice(0,10));
 const data={current:{time:today+'T12:00',temperature_2m:8,apparent_temperature:5,weather_code:3,wind_speed_10m:12,wind_gusts_10m:22},daily:{time:times,temperature_2m_max:[10,11,12,13,14,15,16],temperature_2m_min:[2,3,4,5,6,7,8],weather_code:[61,3,0,80,45,71,95],precipitation_probability_max:[80,20,0,60,10,40,90],precipitation_sum:[4,1,0,2,0,1,7],wind_speed_10m_max:[15,10,8,15,5,12,25],wind_gusts_10m_max:[30,20,18,30,15,22,45],sunrise:times.map(t=>t+'T08:00'),sunset:times.map(t=>t+'T16:10')}};
 await page.route('https://api.open-meteo.com/**',async route=>{requests.push(new URL(route.request().url()));await route.fulfill({status:fail?503:200,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(process.env.RAMBLE_URL||'http://127.0.0.1:8083/RAMBLE/',{waitUntil:'domcontentloaded',timeout:75000});await page.waitForSelector('#walkthrough[open]');
 assert.equal(await page.locator('#tour-remember').isChecked(),true);
 assert.equal(await page.locator('#tour-back').isDisabled(),true);
 await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#tour-step').innerText(),'STEP 2 OF 5');
 await page.locator('#tour-back').click();assert.equal(await page.locator('#tour-step').innerText(),'STEP 1 OF 5');
 for(const width of [360,393,430]){await page.setViewportSize({width,height:740});assert.ok(await page.locator('#walkthrough').evaluate(e=>e.scrollWidth<=e.clientWidth),'tour overflow '+width);}
 await page.locator('#tour-skip').click();await page.reload({waitUntil:'domcontentloaded',timeout:75000});await page.waitForFunction(()=>state.routes.length>0);assert.equal(await page.locator('#walkthrough').evaluate(e=>e.open),false);
 await page.locator('#settings').click();await page.locator('#replay-tour').click();await page.waitForSelector('#walkthrough[open]');
 assert.equal(await page.locator('#tour-step').innerText(),'STEP 1 OF 5');
 await page.locator('#tour-remember').uncheck();await page.locator('#tour-skip').click();await page.reload({waitUntil:'domcontentloaded',timeout:75000});await page.waitForSelector('#walkthrough[open]');
 await page.locator('#tour-remember').check();for(let i=0;i<5;i++)await page.locator('#tour-next').click();
 await page.evaluate(()=>openWalk('heddon'));await page.waitForSelector('.weather-day');
 assert.equal(await page.locator('.weather-day').count(),7);assert.match(await page.locator('#walk-weather').innerText(),/8°C/);assert.match(await page.locator('#walk-weather').innerText(),/Wind 12 mph/);
 assert.equal(requests[0].searchParams.get('latitude'),'51.215775');assert.equal(requests[0].searchParams.get('longitude'),'-3.926418');
 await page.locator('.weather-section').scrollIntoViewIfNeeded();
 await page.locator('#detail').screenshot({path:'/tmp/ramble-weather.png'});
 await page.locator('#close-detail').click();await page.evaluate(()=>openWalk('heddon'));await page.waitForSelector('.weather-day');assert.equal(requests.length,1,'Reopen uses forecast cache');
 fail=true;await page.locator('#refresh-weather').click();await page.waitForFunction(()=>document.getElementById('walk-weather').textContent.includes('unavailable'));assert.equal(await page.locator('#refresh-weather').isEnabled(),true);
 await page.locator('#close-detail').click();const before=requests.length;
 await page.evaluate(()=>openWalk(state.routes.find(r=>!Number.isFinite(r.lat)&&!r.geometryFile).id));
 assert.match(await page.locator('#walk-weather').innerText(),/does not have one yet/);assert.equal(await page.locator('#refresh-weather').isVisible(),false);assert.equal(requests.length,before);
 await page.locator('#close-detail').click();fail=false;
 const other=await page.evaluate(()=>state.routes.find(r=>r.id.startsWith('nrw-walk')).id);await page.evaluate(id=>openWalk(id),other);await page.waitForSelector('.weather-day');
 for(const width of [360,430,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow '+width);assert.ok(await page.locator('#detail').evaluate(e=>e.scrollWidth<=e.clientWidth),'detail overflow '+width);}
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({tourFirstUse:true,tourNavigation:true,tourRemember:true,tourReplay:true,forecastDays:7,walkCoordinates:true,cache:true,retry:true,unlocatedWalk:true,newRouteWeather:true,pageErrors:errors}));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
