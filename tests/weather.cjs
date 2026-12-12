const assert=require('node:assert/strict');
const W=require('../weather-service.js');
const store=new Map();global.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const body={current:{time:today+'T12:00',temperature_2m:8,apparent_temperature:5,weather_code:3,wind_speed_10m:12,wind_gusts_10m:22},daily:{time:[today],temperature_2m_max:[10],temperature_2m_min:[null],weather_code:[61],precipitation_probability_max:[80],precipitation_sum:[4],wind_speed_10m_max:[15],wind_gusts_10m_max:[30],sunrise:[today+'T08:00'],sunset:[today+'T16:10']}};
(async()=>{
 assert.equal(W.point({lat:null,lon:null}),null);assert.equal(W.point({lat:0,lon:0}),null);
 assert.equal(W.description(95),'Thunderstorms');assert.equal(W.description(null),'Conditions unavailable');
 assert.equal(W.parse(body).days[0].low,null,'Missing temperature cannot be reported as zero');
 assert.throws(()=>W.parse({daily:{time:['2000-01-01'],temperature_2m_max:[10]}}));
 assert.throws(()=>W.parse({daily:{time:[today],temperature_2m_max:[null]}}));
 let calls=0;global.fetch=async u=>{calls++;const url=new URL(u);assert.equal(url.searchParams.get('latitude'),'51.215775');assert.equal(url.searchParams.get('longitude'),'-3.926418');assert.equal(url.searchParams.get('wind_speed_unit'),'mph');assert.equal(url.searchParams.get('timezone'),'Europe/London');return {ok:true,json:async()=>body};};
 const walk={lat:51.215775,lon:-3.926418};
 await W.forecast(walk);await W.forecast(walk);assert.equal(calls,1,'Reopening uses the cache');
 await W.forecast(walk,{refresh:true});assert.equal(calls,2,'Refresh bypasses the cache');
 const controller=new AbortController();controller.abort();await assert.rejects(W.forecast(walk,{signal:controller.signal}),{name:'AbortError'});
 await assert.rejects(W.forecast({lat:null,lon:null}));assert.equal(calls,2,'Unlocated walk never borrows search location');
 global.fetch=async()=>({ok:false,status:503});await assert.rejects(W.forecast(walk,{refresh:true}));
 let count=0,retries=0;
 global.fetch=async()=>{if(!count++)throw TypeError('Network interruption');return {ok:true,json:async()=>body};};
 assert.equal((await W.forecast(walk,{refresh:true,onRetry(){retries++;}})).days.length,1);
 assert.equal(count,2);assert.equal(retries,1);
 const cancelled=new AbortController();count=0;
 global.fetch=async()=>{count++;throw TypeError('Network interruption');};
 await assert.rejects(W.forecast(walk,{refresh:true,signal:cancelled.signal,onRetry(){cancelled.abort();}}),{name:'AbortError'});
 assert.equal(count,1);
 count=0;global.fetch=async()=>{count++;return {ok:false,status:429};};
 await assert.rejects(W.forecast(walk,{refresh:true}));assert.equal(count,1);
 const realTimer=global.setTimeout;count=0;
 try{
  global.setTimeout=fn=>realTimer(fn,2);
  global.fetch=async(url,opts)=>{count++;return new Promise((ok,fail)=>opts.signal.addEventListener('abort',()=>fail(new DOMException('Timeout','AbortError'))));};
  await assert.rejects(W.forecast(walk,{refresh:true}));assert.equal(count,2);
 }finally{global.setTimeout=realTimer;}
 console.log('Passed: weather coordinate selection, mph/UK timezone, missing values, past dates, caching, refresh, cancellation and failure handling.');
})().catch(e=>{console.error(e);process.exitCode=1});
