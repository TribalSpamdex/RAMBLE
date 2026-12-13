/* The Explore forecast uses the active search area, then the saved home area. */
function bindTodayWeather(){
 const dialog=$('today-weather-dialog'),content=$('today-weather-body'),retry=$('today-weather-retry');
 let controller,place;
 function cancel(){controller?.abort();controller=null;}
 async function show(forecastPlace,refresh=false){
  cancel();
  place=forecastPlace;
  if(!dialog.open)dialog.showModal();
  $('today-weather-place').textContent=place?.label||place?.name||'';
  $('today-weather-choose').hidden=!!place;
  retry.hidden=true;
  if(!place){
   content.textContent='Choose the area for today’s forecast.';
   return;
  }
  const request=new AbortController();controller=request;
  content.textContent='Getting today’s forecast…';
  try{
   const result=await RambleWeather.forecast(place,{refresh,signal:request.signal});
   if(request.signal.aborted)return;
   const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const today=result.days.find(day=>day.date===date);
   if(!today)throw Error('No forecast for today');
   const current=result.current;
   const facts=[['High / low',weatherNumber(today.high,'°C')+' / '+weatherNumber(today.low,'°C')],['Chance of rain',weatherNumber(today.rainChance,'%')],['Max wind',weatherNumber(today.wind,' mph')],['Gusts',weatherNumber(today.gusts,' mph')]];
   if(today.sunrise&&today.sunset)facts.push(['Daylight',today.sunrise.slice(11,16)+'–'+today.sunset.slice(11,16)]);
   const title=new Date(today.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/London'});
   content.innerHTML='<p>'+escapeHTML(title)+'</p><div class="weather-now">'+(current.temperature!=null?'<strong>'+weatherNumber(current.temperature,'°C')+'</strong>':'')+'<div>'+escapeHTML(RambleWeather.description(current.code??today.code))+'</div></div><div class="fact-grid">'+facts.map(([label,value])=>'<div class="fact"><span>'+escapeHTML(label)+'</span><strong>'+escapeHTML(value)+'</strong></div>').join('')+'</div><p class="weather-credit">'+link('Open-Meteo','https://open-meteo.com/')+' · '+link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')+'</p>';
  }catch(error){
   if(request.signal.aborted)return;
   content.textContent='Today’s forecast is unavailable. Check your connection and try again.';
   retry.hidden=false;
  }
 }
 $('today-weather').onclick=()=>show(state.location||state.home?.place);
 $('close-today-weather').onclick=()=>dialog.close();
 dialog.addEventListener('close',cancel);
 retry.onclick=()=>show(place,true);
 $('weather-search-place').onclick=()=>{dialog.close();$('location').focus();};
 $('weather-use-location').onclick=()=>{
  if(!navigator.geolocation){content.textContent='Enter a postcode or town to look up the weather.';return;}
  cancel();const request=new AbortController();controller=request;
  content.textContent='Getting your location…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!request.signal.aborted)show({lat:coords.latitude,lon:coords.longitude,name:'Your location'});
  },()=>{if(!request.signal.aborted)content.textContent='Location is unavailable. Search a postcode or town instead.';},{timeout:12000,maximumAge:300000});
 };
}
