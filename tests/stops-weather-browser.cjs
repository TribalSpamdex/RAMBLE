const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/tmp/chromium',
    args: ['--no-sandbox'],
    ...(process.env.RAMBLE_PROXY ? { proxy: { server: process.env.RAMBLE_PROXY } } : {})
  });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
    const errors = [], requests = [], stopDownloads = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => { if (req.url().includes('/data/stops/')) stopDownloads.push(req.url()); });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
    let forecastFails = true;
    await page.route('https://api.open-meteo.com/**', route => {
      requests.push(new URL(route.request().url()));
      return route.fulfill({ status: forecastFails ? 503 : 200, json: { current: { temperature_2m: 8, weather_code: 3 }, daily: { time: [today], temperature_2m_max: [11], temperature_2m_min: [5], precipitation_probability_max: [40], wind_speed_10m_max: [9] } } });
    });
    await page.route('https://api.postcodes.io/postcodes/**', route => {
      const devon = route.request().url().endsWith('EX311AA');
      return route.fulfill({ json: { status: 200, result: devon ? { postcode: 'EX31 1AA', latitude: 51.081, longitude: -4.059 } : { postcode: 'TR11 3QY', latitude: 50.152, longitude: -5.067 } } });
    });
    const base = process.env.RAMBLE_URL || 'http://127.0.0.1:8080/RAMBLE/';
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const tour = [];
    for(let i=0;i<5;i++){
      await page.locator('#tour-text').waitFor();
      tour.push(await page.locator('#tour-text').innerText());
      await page.locator('#tour-next').click();
    }
    assert.match(tour.join(' '), /Today’s weather/); assert.match(tour.join(' '), /Near halfway/); assert.match(tour.join(' '), /photo becomes its cover/);
    assert.equal(stopDownloads.length, 0); assert.equal(requests.length, 0);
    await page.locator('#today-weather').click();
    assert.match(await page.locator('#today-weather-body').innerText(), /Choose the area/);
    await page.locator('#weather-search-place').click();
    assert.equal(await page.locator('#location').evaluate(el => el === document.activeElement), true);
    await page.locator('#settings').click();
    await page.locator('#home-postcode').fill('EX31 1AA');
    await page.locator('#home-save').click();
    await page.waitForFunction(() => state.location && !state.areaBusy);
    await page.locator('#close-settings').click();
    await page.locator('#today-weather').click();
    await page.locator('#today-weather-retry').waitFor();
    forecastFails = false;
    await page.locator('#today-weather-retry').click();
    await page.locator('#today-weather-body .weather-now').waitFor();
    assert.match(await page.locator('#today-weather-place').innerText(), /EX31 1AA/);
    assert.match(await page.locator('#today-weather-body').innerText(), /8°C/);
    assert.equal(requests.at(-1).searchParams.get('latitude'), '51.081');
    await page.locator('#close-today-weather').click();
    await page.locator('#location').fill('TR11 3QY'); await page.locator('#find-walks').click();
    await page.waitForFunction(() => state.location?.name === 'TR11 3QY' && !state.areaBusy);
    await page.locator('#today-weather').click();
    await page.locator('#today-weather-body .weather-now').waitFor();
    assert.equal(requests.at(-1).searchParams.get('latitude'), '50.152');
    await page.locator('#close-today-weather').click();
    await page.locator('#stop-filters summary').click();
    await page.route('**/data/stops/coffee.json*', route => route.fulfill({status:503}));
    await page.locator('#stop-kind').selectOption('coffee');
    await page.locator('#retry-stops').waitFor();
    await page.unroute('**/data/stops/coffee.json*');
    await page.locator('#retry-stops').click();
    await page.waitForFunction(() => state.shown.length > 0 && document.querySelector('#stop-status').textContent.includes('opening times'));
    const all = await page.evaluate(() => state.shown.length);
    assert.ok(await page.evaluate(() => state.shown.some(w => w.guideStops?.some(s=>s.name==='Swanpool Beach Café'))));
    await page.locator('#stop-position').selectOption('middle');
    await page.waitForFunction(() => state.shown.length > 0 && document.querySelector('#stop-status').textContent.includes('continuous'));
    assert.ok(await page.evaluate(() => state.shown.every(w => {
      const s=RambleStops.match(w, 'coffee', true); return s && s.position>=334 && s.position<=666 && s.offset<=150;
    })));
    assert.ok(await page.evaluate(() => state.shown.length) < all);
    assert.match(await page.locator('.walk-card .stop-match').first().innerText(), /along the mapped walk/);
    await page.locator('.card-open').first().click();
    await page.locator('#detail-body .stop-match a').waitFor();
    await page.locator('#close-detail').click();
    await page.locator('#clear-filters').click();
    assert.equal(await page.locator('#stop-kind').inputValue(), '');
    assert.equal(await page.locator('#stop-position').isDisabled(), true);
    assert.equal(await page.locator('#sort').inputValue(), 'nearest');
    assert.equal(await page.locator('#extra-filters').isVisible(), true);
    assert.deepEqual(errors, []);
    console.log('Verified five tour screens, weather for home and destination, forecast retry, stop index retry, guide-listed cafés, middle-third matches and reset.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
