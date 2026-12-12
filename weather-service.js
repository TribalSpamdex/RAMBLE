/* Open-Meteo forecasts at the walk's recorded coordinate. No keys or background polling. */
(function(root){
 'use strict';
 const CACHE_KEY='ramble-weather-v1',TTL=30*60*1000;
 const memory=new Map();
 function point(w){return w&&Number.isFinite(w.lat)&&Number.isFinite(w.lon)&&w.lat>=49.8&&w.lat<=61.3&&w.lon>=-9&&w.lon<=2.5?{lat:w.lat,lon:w.lon}:null;}
 function description(code){
  if(code===0)return 'Clear sky';if([1,2].includes(code))return 'Partly cloudy';if(code===3)return 'Overcast';
  if([45,48].includes(code))return 'Fog';if([51,53,55,56,57].includes(code))return 'Drizzle';
  if([61,63,65,66,67].includes(code))return 'Rain';if([71,73,75,77,85,86].includes(code))return 'Snow';
  if([80,81,82].includes(code))return 'Rain showers';if([95,96,99].includes(code))return 'Thunderstorms';return 'Conditions unavailable';
 }
 const value=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 function parse(data,now=Date.now()){
  const d=data.daily,c=data.current||{};
  if(!d||!Array.isArray(d.time))throw Error('Forecast unavailable');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  const days=d.time.map((date,i)=>({date,code:value(d.weather_code?.[i]),high:value(d.temperature_2m_max?.[i]),low:value(d.temperature_2m_min?.[i]),rainChance:value(d.precipitation_probability_max?.[i]),rain:value(d.precipitation_sum?.[i]),wind:value(d.wind_speed_10m_max?.[i]),gusts:value(d.wind_gusts_10m_max?.[i]),sunrise:d.sunrise?.[i]||null,sunset:d.sunset?.[i]||null})).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date>=today).slice(0,7);
  if(!days.length||!days.some(x=>x.high!==null))throw Error('Forecast unavailable');
  return {fetchedAt:now,current:{time:typeof c.time==='string'?c.time:null,temperature:value(c.temperature_2m),feels:value(c.apparent_temperature),code:value(c.weather_code),wind:value(c.wind_speed_10m),gusts:value(c.wind_gusts_10m)},days};
 }
 function readCache(key){
  if(memory.has(key))return memory.get(key);
  try{const all=JSON.parse(localStorage.getItem(CACHE_KEY)||'{}');const entry=all[key];if(entry&&Number.isFinite(entry.fetchedAt)&&Array.isArray(entry.days)){memory.set(key,entry);return entry;}}catch{}
  return null;
 }
 function saveCache(key,result){
  memory.set(key,result);if(memory.size>40)memory.delete(memory.keys().next().value);
  try{let all=JSON.parse(localStorage.getItem(CACHE_KEY)||'{}');if(!all||typeof all!=='object'||Array.isArray(all))all={};all[key]=result;
   const entries=Object.entries(all).filter(([,v])=>v&&Date.now()-v.fetchedAt<TTL).sort((a,b)=>b[1].fetchedAt-a[1].fetchedAt).slice(0,40);
   localStorage.setItem(CACHE_KEY,JSON.stringify(Object.fromEntries(entries)));
  }catch{}
 }
 async function forecast(w,{signal,refresh=false,onRetry}={}){
  const p=point(w);if(!p)throw Error('This walk has no recorded location yet.');
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const key=p.lat.toFixed(3)+','+p.lon.toFixed(3),cached=readCache(key);
  const dateUK=stamp=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp));
  if(!refresh&&cached&&Date.now()>=cached.fetchedAt&&Date.now()-cached.fetchedAt<TTL&&dateUK(cached.fetchedAt)===dateUK(Date.now()))return cached;
  const params=new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:'Europe/London',forecast_days:'7',wind_speed_unit:'mph',temperature_unit:'celsius',precipitation_unit:'mm',current:'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset'});
  for(let attempt=0;attempt<2;attempt++){
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
   const controller=new AbortController(),abort=()=>controller.abort();
   signal?.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,12000);
   try{
    const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:controller.signal,priority:'high'});
    if(!response.ok)throw Error('Weather service unavailable');
    const data=await response.json();
    if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
    const result=parse(data);
    saveCache(key,result);
    return result;
   }catch(error){
    // A timeout or lost connection can recover. Respect cancellation and HTTP refusals.
    if(attempt||signal?.aborted||root.navigator?.onLine===false||(!controller.signal.aborted&&error.name!=='TypeError'))throw error;
    onRetry?.();
   }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
   }
  }
 }
 const api={point,description,parse,forecast};root.RambleWeather=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
