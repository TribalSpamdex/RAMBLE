/* RAMBLE — source-backed discovery, private walk photos and preserved favourites. */
'use strict';
const $=id=>document.getElementById(id), S=window.AmbleServices, E=window.AmbleCatalogueEngine, P=window.AmblePhotos;
const KEY='amble-uk-saved-v1', PAGE=18;
const fmt=new Intl.NumberFormat('en-GB',{maximumFractionDigits:1}), num=new Intl.NumberFormat('en-GB');
const icons={
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  arrow:'<path d="m9 6 6 6-6 6"/>',
  all:'<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5Z"/>',
  coast:'<path d="M2 16c3-4 5 4 9 0s6 4 11 0M2 20c3-4 5 4 9 0s6 4 11 0M6 11l4-7 4 7M10 4v9"/>',
  river:'<path d="M8 3c12 5-10 8 3 12s-2 6-2 6M15 3c12 5-10 8 3 12s-2 6-2 6"/>',
  waterfall:'<path d="M3 6h8v9m3-9h7M7 6v7m10-7v9M3 20c3-4 5 4 9 0s6 4 9 0M11 17v1m6-1v1"/>',
  tree:'<path d="m12 3-6 7h3l-5 7h7v4h2v-4h7l-5-7h3Z"/>',
  hill:'<path d="m2 20 9-16 11 16ZM7 12l4 3 4-4"/>',
  camera:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m8 6 2-3h4l2 3"/><circle cx="12" cy="13" r="4"/>',
  save:'<path d="M6 3h12v18l-6-4-6 4Z"/>',
  route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h7"/>',
  loop:'<path d="M19 9a8 8 0 1 0 1 7M19 3v6h-6"/>',
  pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  cup:'<path d="M4 8h12v7a5 5 0 0 1-10 0V8m10 0h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2M3 22h16"/>',
  shop:'<path d="M3 9 5 3h14l2 6v3a3 3 0 0 1-5 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0H3ZM5 15v6h14v-6M10 21v-5h4v5"/>',
  hut:'<path d="m2 12 10-9 10 9M5 10v11h14V10M10 21v-7h4v7"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.pin)+'</svg>';
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>{try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)?u.href:'#';}catch{return '#';}};
const link=(label,url,cls='')=>'<a class="'+cls+'" href="'+escapeHTML(safeURL(url))+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(label)+'</a>';
const placeholder=(text='Add a walk photo')=>'<div class="photo-placeholder">'+icon('camera')+'<span>'+text+'</span></div>';
const state={home:null,areaBusy:false,wholeUK:false,collection:'all',outlines:null,routes:[],byId:new Map(),meta:{},view:'explore',scene:'all',shown:[],limit:PAGE,saved:new Set(),location:null,locationQuery:'',distances:null,photos:[],covers:new Map(),photoError:'',layout:'cards',active:null,geometry:null,pois:null,poiGroup:'All',poiLimit:40,searchToken:0,detailToken:0};
try{const saved=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(saved))state.saved=new Set(saved.filter(x=>typeof x==='string'));}catch{}
let toastTimer,searchController,detailController;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4000);}
function searchStatus(message){$('search-status').textContent=message;$('search-status').hidden=!message;}
const miles=w=>Number.isFinite(w.miles)?w.miles:Number.isFinite(w.km)?w.km/1.609344:null;
function distanceText(w){const m=miles(w);return m==null?'Distance not recorded':fmt.format(m)+(Math.abs(m-1)<.001?' mile':' miles');}
function shapeText(w){return !w.type||/not recorded/i.test(w.type)?'Shape not recorded':w.type;}
function scenery(w){return [...new Set([w.theme,...(w.searchTags||[])].filter(Boolean))].slice(0,3);}
function toggleSaved(id){state.saved.has(id)?state.saved.delete(id):state.saved.add(id);try{localStorage.setItem(KEY,JSON.stringify([...state.saved]));}catch{toast('Your browser could not save this change. Export a backup from Settings.');}render();if(state.active?.id===id){const b=$('save-detail');if(b){b.innerHTML=icon('save')+(state.saved.has(id)?'Saved':'Save walk');b.setAttribute('aria-pressed',state.saved.has(id));}}}
function filterOptions(){return {collection:state.collection,minMiles:Number($('min-miles').value)||1,maxMiles:$('max-miles').value===''?null:Number($('max-miles').value),scene:state.scene,shape:$('shape').value,nation:$('nation').value,keywords:$('keywords').value,localOnly:$('local-guides-only').checked,mappedOnly:$('mapped-only').checked,sort:$('sort').value,view:state.view,saved:state.saved,location:state.location,radiusMiles:$('radius').value==='all'?Infinity:Number($('radius').value),distances:state.distances};}
const HOME_KEY='ramble-home-v1';
try{
 const h=JSON.parse(localStorage.getItem(HOME_KEY)||'null');
 if(h&&typeof h.postcode==='string'&&h.place&&Number.isFinite(h.place.lat)&&Number.isFinite(h.place.lon)&&[10,25,50,100].includes(h.radius))state.home=h;
}catch{}
function homeFields(prefix){
 return '<div class="home-fields"><label for="'+prefix+'-postcode">Your postcode<input id="'+prefix+'-postcode" type="text" autocomplete="postal-code" maxlength="10" placeholder="e.g. EX31 1AA" value="'+escapeHTML(state.home?.postcode||'')+'"></label><label for="'+prefix+'-radius">Search within<select id="'+prefix+'-radius">'+[10,25,50,100].map(n=>'<option value="'+n+'" '+((state.home?.radius||25)===n?'selected':'')+'>'+n+' miles</option>').join('')+'</select></label><button id="'+prefix+'-save" class="primary">Save postcode</button><p id="'+prefix+'-status" class="map-note" role="status"></p></div>';
}
function bindHome(prefix){
 const button=$(prefix+'-save'),input=$(prefix+'-postcode'),radius=$(prefix+'-radius'),status=$(prefix+'-status');
 button.onclick=async()=>{
  const postcode=input.value.trim().toUpperCase();
  if(!/^(?:GIR\s?0AA|[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2})$/.test(postcode)){status.textContent='Enter a full UK postcode.';return;}
  button.disabled=true;status.textContent='Checking your postcode…';
  try{
   const places=await S.geocode(postcode);
   const place=places.find(p=>p.kind==='postcode');
   if(!place)throw Error('That postcode was not found.');
   const home={postcode:place.name,place,radius:Number(radius.value)};
   localStorage.setItem(HOME_KEY,JSON.stringify(home));state.home=home;
   input.value=home.postcode;status.textContent='Saved. Walks will open around '+home.postcode+'.';
   $('clear-home').hidden=false;
   useHome();
  }catch(error){status.textContent=error.message||'Could not save the postcode. Try again.';}
  finally{button.disabled=false;}
 };
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();button.click();}});
}
function browseUK(){
 cancelSearch();state.areaBusy=false;state.wholeUK=true;state.location=null;state.distances=null;state.locationQuery='';$('location').value='';state.limit=PAGE;render();
}
function useHome({radius=state.home?.radius,scroll=false}={}){
 if(!state.home)return;
 cancelSearch();searchController=new AbortController();
 $('location').value='';$('radius').value=String(radius);
 return selectLocation(state.home.place,state.searchToken,scroll);
}
function render(){
 document.querySelectorAll('.saved-count').forEach(el=>{
   el.textContent=state.saved.size;
   el.hidden=!state.saved.size;
 });
 if(!state.routes.length)return;
 const completed=state.view==='completed';
 state.shown=completed?[...historyByWalk.keys()].map(id=>state.byId.get(id)).filter(Boolean).sort((a,b)=>historyByWalk.get(b.id)[0].time-historyByWalk.get(a.id)[0].time):E.filter(state.routes,filterOptions());
 if(state.view==='explore'&&$('stop-kind').value){
  const kind=$('stop-kind').value,middle=$('stop-position').value==='middle';
  state.shown=state.shown.filter(w=>RambleStops.match(w,kind,middle));
 }
 $('today-weather').disabled=state.areaBusy;
 $('today-weather').hidden=state.view!=='explore';
 const filters=[$('keywords').value.trim(),$('nation').value,$('shape').value,$('sort').value!=='nearest',$('mapped-only').checked,$('local-guides-only').checked,$('stop-kind').value].filter(Boolean).length;
 $('filter-count').hidden=!filters;
 $('filter-count').textContent=filters;
 $('directory-total').textContent=num.format(state.routes.length)+' UK walks & ideas';
 if(state.view==='explore'&&(state.areaBusy||(!state.location&&!state.wholeUK)))state.shown=[];
 const isSaved=state.view==='saved'||completed, isPhotos=state.view==='photos';
 for(const id of ['hero','search-panel','browse-bar'])$(id).hidden=state.view!=='explore';
 $('extra-filters').hidden=state.view!=='explore'||$('more-filters').getAttribute('aria-expanded')!=='true';
 $('results').hidden=isPhotos;$('photo-library').hidden=!isPhotos;
 document.querySelectorAll('[data-view]').forEach(el=>{
   const active=el.dataset.view===state.view;
   el.classList.toggle('active',active);
   if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 });
 if(isPhotos){renderPhotoLibrary();return;}
 $('results-title').textContent=completed?'Completed walks':isSaved?'Your saved walks':state.location?'Walks around '+state.location.name:state.wholeUK?'Explore the UK':'Walks near you';
 $('results-kicker').textContent=completed?'Walk history':isSaved?'Bookmarks':state.location?'Nearby':state.wholeUK?'Walk directory':'Your area';
 const ideaCount=state.shown.reduce((n,r)=>n+(r.idea?1:0),0);
 $('count').textContent=completed?num.format(state.shown.length)+' routes · '+num.format(state.shown.reduce((sum,w)=>sum+historyByWalk.get(w.id).length,0))+' completions':isSaved?num.format(state.shown.length)+(state.shown.length===1?' saved walk':' saved walks'):
  [state.collection!=='ideas'?num.format(state.shown.length-ideaCount)+' published':null,
   state.meta.paths&&state.collection!=='published'?num.format(ideaCount)+(ideaCount===1?' Ramble idea':' Ramble ideas'):null].filter(Boolean).join(' · ');
 $('collection').hidden=isSaved||!state.meta.paths;
 $('idea-note').hidden=state.collection==='published'||!ideaCount;
 document.querySelectorAll('[data-collection]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.collection===state.collection));
 $('location-note').hidden=!state.location||isSaved;
 if(state.location)$('location-note').textContent=(state.collection==='ideas'?'Distances are to the suggested start pin.':state.collection==='published'?'Distances are to the trail or recorded start area.':'Distance is to the trail or start area for published walks, and the start pin for ideas.')+(state.distances?.failures?.length?' Some route maps did not load; retry the search when connected.':'');
 $('area-controls').hidden=isSaved;
 $('near-home').hidden=!state.home;
 $('near-home').textContent=state.home?'Near '+state.home.postcode:'Near home';
 $('browse-uk').hidden=state.wholeUK;
 $('choose-area').hidden=!!state.home;
 $('collection').hidden=isSaved||!state.meta.paths||state.areaBusy||(!state.location&&!state.wholeUK);
 $('grid').classList.toggle('compact',state.layout==='compact');
 $('grid').innerHTML=state.shown.slice(0,state.limit).map(cardHTML).join('');
 $('empty-state').hidden=state.shown.length>0;
 if(!state.shown.length)$('empty-state').innerHTML=icon(completed?'route':isSaved?'save':'all')+'<h3>'+(completed?'No completed walks yet':isSaved?'No saved walks yet':'No walks match these filters')+'</h3><p>'+(completed?'Open a route and tap Mark as completed after your walk.':isSaved?'Tap the bookmark on a walk to save it here.':$('stop-kind').value?'No recorded stop matches this search. Try Anywhere, another stop type or a wider area. Some walks have incomplete stop information.':'Try a wider area, a longer maximum distance or fewer scenery filters. Some routes are listed in the directory without a mapped location yet.')+'</p><button id="empty-reset" class="secondary">'+(isSaved?'Explore walks':'Reset filters')+'</button>';
 if(!isSaved&&!state.shown.length&&(state.areaBusy||(!state.location&&!state.wholeUK))){
  $('empty-state').innerHTML=state.areaBusy?'<span class="spinner"></span><h3>Finding walks nearby…</h3>':icon('pin')+'<h3>Walks near you</h3><p>Save a home postcode to see local walks here every time you open RAMBLE.</p><button class="secondary" id="setup-area">Set my postcode</button>';
  $('setup-area')?.addEventListener('click',showSettings);
  $('count').textContent=state.areaBusy?'Matching walks to your area…':'Choose your area to start';
 }
 const needsArea=!isSaved&&!state.location&&!state.wholeUK&&!state.areaBusy;
 $('view-tabs').hidden=!state.shown.length;
 $('surprise').hidden=!state.shown.length;
 $('results').classList.toggle('needs-area',needsArea);
 $('empty-reset')?.addEventListener('click',()=>isSaved?setView('explore'):resetFilters());
 $('load-more-wrap').hidden=state.shown.length<=state.limit;
 $('page-count').textContent='Showing '+num.format(Math.min(state.limit,state.shown.length))+' of '+num.format(state.shown.length);
 $('surprise').disabled=!state.shown.some(w=>!w.warning);
 document.querySelectorAll('.chip').forEach(el=>{el.classList.toggle('active',el.dataset.scene===state.scene);el.setAttribute('aria-pressed',el.dataset.scene===state.scene);});
}
function walkCover(w, detail=false){
 const photo=state.covers.get(w.id);
 if(photo){
  const attrs=detail?'class="detail-cover"':'loading="lazy"';
  return '<img '+attrs+' src="'+escapeHTML(photo.url)+'" alt="'+escapeHTML(photo.caption||'Photo from '+w.name)+'">';
 }
 return RamblePaths.outline(w.outline||state.outlines?.[w.id])||placeholder();
}
async function loadOutlines(){
 try{
  const r=await fetch('data/paths/outlines.json?v=0.6.0',{priority:'low'});
  if(!r.ok)return;
  state.outlines=await r.json();
  if(state.active&&!state.covers.has(state.active.id))updateDetailCover(state.active);
  for(const card of document.querySelectorAll('.walk-card[data-id]')){
   const prompt=card.querySelector('.walk-media .photo-placeholder'),code=state.outlines[card.dataset.id];
   if(prompt&&code)prompt.outerHTML=RamblePaths.outline(code);
  }
 }catch{/* The photo prompt remains usable when thumbnails are unavailable. */}
}
function stopMatchHTML(w,detail=false){
 if(state.view!=='explore')return '';
 const stop=RambleStops.match(w,$('stop-kind').value,$('stop-position').value==='middle');
 if(!stop)return '';
 if(stop.url)return '<p class="stop-match">'+(detail?link(stop.name,stop.url):escapeHTML(stop.name))+'<small>Listed in the walking guide</small></p>';
 const along=stop.position<0?'':Math.round(stop.position/10)+'% along the mapped walk · ';
 const label=escapeHTML(stop.name);
 return '<p class="stop-match">'+(detail?link(stop.name,S.googleMapsPlace(stop)):label)+'<small>'+along+stop.offset+' m from the mapped path</small></p>';
}
function cardHTML(w){
 const saved=state.saved.has(w.id),tags=scenery(w),d=state.distances?.get(w.id);
 const area=w.area&&w.area!=='United Kingdom'?w.area:w.nation||'United Kingdom';
 const distance=d?((w.book?'Guide area ≈ ':d.kind==='approximate-start-locality'?'Start area ≈ ':['start','suggested-start'].includes(d.kind)?'Start ': 'Route ')+fmt.format(d.miles)+' mi away'):(w.idea?'Suggested walk':w.geometryFile?'Mapped route':'Route guide');
 return '<article class="walk-card" data-id="'+escapeHTML(w.id)+'"><div class="media-wrap"><button class="walk-media" data-open="'+escapeHTML(w.id)+'" aria-label="View '+escapeHTML(w.name)+'">'+walkCover(w)+'</button><div class="media-badges"><span class="badge">'+escapeHTML(w.book?'Print guide':w.idea?'Ramble idea':w.theme||(w.source==='Forestry England'?'Forest trail':w.kind==='National trail'?'National trail' :'Published'))+'</span></div><button class="card-save" data-save="'+escapeHTML(w.id)+'" aria-label="'+(saved?'Unsave ':'Save ')+escapeHTML(w.name)+'" aria-pressed="'+saved+'">'+icon('save')+'</button></div><div class="card-body"><p class="card-area">'+escapeHTML(area)+'</p><h3 class="card-title">'+escapeHTML(w.name)+'</h3><div class="card-meta"><span>'+icon('route')+distanceText(w)+(miles(w)>15?' · full trail':'')+'</span><span>'+icon('loop')+escapeHTML(shapeText(w))+'</span></div>'+(state.view==='completed'?'<p>'+escapeHTML(visitSummary(w.id))+'</p>':'')+(w.summary?'<p class="card-summary">'+escapeHTML(w.summary)+'</p>':'')+stopMatchHTML(w)+'<div class="card-tags">'+tags.map(t=>'<span>'+escapeHTML(t)+'</span>').join('')+'</div><div class="card-bottom"><span>'+(w.idea?'<b class="idea-badge">Idea</b> ':'')+escapeHTML(distance)+'</span><button class="card-open" data-open="'+escapeHTML(w.id)+'">Explore walk'+icon('arrow')+'</button></div></div></article>';
}
function cancelSearch(){state.areaBusy=false;searchController?.abort();++state.searchToken;$('find-walks').disabled=false;$('find-walks').innerHTML=icon('search')+'Find walks';$('location-choices').hidden=true;searchStatus('');}
function setView(view){cancelSearch();state.view=view;state.limit=PAGE;render();if(view==='photos')loadPhotoLibrary();window.scrollTo({top:0});}
function resetFilters(){state.wholeUK=false;state.areaBusy=false;cancelSearch();state.collection='all';state.scene='all';state.location=null;state.distances=null;state.locationQuery='';$('location').value='';$('min-miles').value='1';$('max-miles').value='';$('radius').value='25';for(const id of ['keywords','shape','nation'])$(id).value='';$('sort').value='nearest';$('mapped-only').checked=false;$('local-guides-only').checked=false;$('stop-kind').value='';$('stop-position').value='';$('stop-position').disabled=true;$('stop-status').hidden=true;$('retry-stops').hidden=true;$('stop-filters').open=false;state.limit=PAGE;searchStatus('');render();if(state.home)useHome();}
function validDistance(){const low=Number($('min-miles').value),high=$('max-miles').value===''?Infinity:Number($('max-miles').value);if(!Number.isFinite(low)||low<1||!(high>=low)){searchStatus('Enter a minimum of 1 mile and an upper distance at least as large. Leave the upper box empty for any distance.');return false;}return true;}
async function selectLocation(place,token,scroll=true){
 if(token!==state.searchToken)return;
 state.wholeUK=false;state.areaBusy=true;render();
 const query=$('location').value.trim();$('find-walks').disabled=true;$('location-choices').hidden=true;searchStatus('Matching walks to '+place.name+'…');
 try{const distances=await E.nearby(state.routes,place,$('radius').value==='all'?Infinity:Number($('radius').value),S,{signal:searchController?.signal});if(token!==state.searchToken)return;state.areaBusy=false;state.location=place;state.locationQuery=query;state.distances=distances;state.limit=PAGE;state.view='explore';searchStatus('');render();if(scroll)$('results').scrollIntoView({block:'start'});}catch(error){if(token===state.searchToken&&error.name!=='AbortError')searchStatus('The nearby route search could not finish. '+error.message);}finally{if(token===state.searchToken){state.areaBusy=false;render();$('find-walks').disabled=false;$('find-walks').innerHTML=icon('search')+'Find walks';}}
}
async function search(){
 if(!state.routes.length||!validDistance())return;
 searchController?.abort();searchController=new AbortController();const token=++state.searchToken,query=$('location').value.trim();$('location-choices').hidden=true;
 if(!query){
  if(state.home){await useHome({radius:$('radius').value,scroll:true});return;}
  if(state.wholeUK||$('radius').value==='all'){browseUK();$('results').scrollIntoView({block:'start'});return;}
  searchStatus('Enter a postcode or place, use your location or explore the whole UK.');$('location').focus();return;
 }
 $('find-walks').disabled=true;$('find-walks').innerHTML='<span class="spinner"></span>Finding';searchStatus('Finding '+query+'…');
 try{
  if(state.location&&query===state.locationQuery){await selectLocation(state.location,token);return;}
  const places=await S.geocode(query,{signal:searchController.signal});if(token!==state.searchToken)return;
  if(!places.length){searchStatus('That location was not found. Try a full postcode, a nearby town, or Use my location.');return;}
  if(places.length===1||places[0].kind==='postcode'||places[0].kind==='outcode'){await selectLocation(places[0],token);return;}
  searchStatus('Choose the location you mean:');$('location-choices').innerHTML='';$('location-choices').hidden=false;
  for(const place of places){const b=document.createElement('button');b.type='button';b.textContent=place.label||place.name;b.addEventListener('click',()=>selectLocation(place,token));$('location-choices').append(b);}
 }catch(error){if(token===state.searchToken&&error.name!=='AbortError')searchStatus('Location lookup is unavailable right now. Try again when connected, or browse the UK directory.');}
 finally{if(token===state.searchToken){state.areaBusy=false;render();$('find-walks').disabled=false;$('find-walks').innerHTML=icon('search')+'Find walks';}}
}
function navigateToPosition(){if(!navigator.geolocation){searchStatus('Location access is unavailable. Enter a postcode or town.');return;}cancelSearch();const token=state.searchToken;searchStatus('Waiting for your location…');navigator.geolocation.getCurrentPosition(position=>{if(token!==state.searchToken)return;searchController=new AbortController();const place={name:'your location',label:'Your location',lat:position.coords.latitude,lon:position.coords.longitude};$('location').value='Your location';selectLocation(place,token);},()=>token===state.searchToken&&searchStatus('Location was not available. Enter a postcode or place instead.'),{enableHighAccuracy:false,timeout:12000,maximumAge:300000});}
function factsHTML(w){return '<div class="fact-grid"><div class="fact"><span>Walk distance</span><strong>'+distanceText(w)+'</strong></div><div class="fact"><span>Route shape</span><strong>'+escapeHTML(shapeText(w))+'</strong></div><div class="fact"><span>Starting place</span><strong>'+escapeHTML(w.start||(w.book?'See the start in the print guide':'Check the route publisher for the trailhead'))+'</strong></div><div class="fact"><span>Route source</span><strong>'+escapeHTML(w.source||'Route publisher')+'</strong></div></div>';}
async function openWalk(id,photoFocus=false){
 if(state.map){state.map.remove();state.map=null;}
 let w=state.byId.get(id);if(!w)return;if(w.idea&&!w.councilPath)w=RamblePaths.describe(w);id=w.id;state.active=w;state.geometry=null;state.pois=null;state.poiGroup='All';state.poiLimit=40;detailController?.abort();detailController=new AbortController();const token=++state.detailToken,google=S.googleMapsLinks(w);
 $('detail-body').innerHTML='<div class="detail-top" id="detail-top">'+walkCover(w,true)+'<div><p class="eyebrow">'+(w.idea?'Ramble idea · ':'')+escapeHTML(w.area||w.nation||'United Kingdom')+'</p><h2 id="detail-title">'+escapeHTML(w.name)+'</h2><div class="card-meta"><span>'+icon('route')+distanceText(w)+(miles(w)>15?' · full trail':'')+'</span><span>'+icon('loop')+escapeHTML(shapeText(w))+'</span></div></div></div><div class="detail-content"><div class="detail-actions">'+link(miles(w)>15&&!w.book?'Full trail start':google.startLabel,google.startURL,'primary')+(w.idea?link(w.councilPath?'Council path map':'OpenStreetMap',w.url,'secondary'):link(w.book?'Book details':w.fromMap?(w.sourceFeatureId?'Forest information':'Route source'):'Walking guide',w.publisher||w.url,'secondary'))+'<button id="save-detail" class="save-detail" aria-pressed="'+state.saved.has(id)+'">'+icon('save')+(state.saved.has(id)?'Saved':'Save walk')+'</button></div><section id="walk-visits"></section>'+(w.summary?'<p class="detail-intro">'+escapeHTML(w.summary)+'</p>':'')+(w.idea?'<p class="inline-notice">'+escapeHTML(w.warning)+'</p>':'')+factsHTML(w)+stopMatchHTML(w,true)+(miles(w)>15?'<p class="map-note">This distance covers the full trail. Use the walking guide to choose a shorter section, with a suitable start and finish.</p>':'')+'<section class="detail-section weather-section" aria-labelledby="weather-title"><div class="weather-heading"><h3 id="weather-title">Weather at this walk</h3><button id="refresh-weather" class="text-button">Refresh</button></div><div id="walk-weather" role="status"></div></section>'+(w.note?'<p class="map-note">'+escapeHTML(w.note)+'</p>':'')+(w.warning&&!w.idea?'<p class="inline-notice">'+escapeHTML(w.warning)+'</p>':'')+'<section class="detail-section"><h3>The route</h3><div id="route-map-area"><div class="map-unavailable">'+(w.geometryFile?'<span class="spinner"></span>Loading the mapped route…':w.book?'Use the print guide for the route map and directions. The map link shows the local area.':'A route line is not available for this entry yet. The walking guide above has the publisher’s directions.')+'</div></div></section><section class="detail-section"><h3>Along the way</h3><p class="section-sub">Food stops, shops, picnic sites and recorded natural features near the walk.</p>'+(w.guideStops?.length?'<p class="map-note">In the walking guide · '+w.guideStops.map(stop=>link(stop.name,stop.url)).join(' · ')+'</p>':'')+'<div class="poi-toolbar"><button id="find-stops" class="secondary">'+icon('pin')+'Find stops near this route</button><button id="extra-stops" class="text-button">Check extra map features</button></div><p id="poi-status" class="map-note">'+(w.geometryFile?'Places are matched to the trail line. Opening hours and walking access may need checking.':'The route line is needed to place stops along this walk. Use the walking guide for facilities and points of interest.')+'</p><div id="poi-filters" class="poi-filter"></div><div id="poi-list" class="poi-list"></div></section><section class="detail-section" id="photos-section"><h3>Photos from your walk</h3><p class="section-sub">Add the view, the waterfall, the café stop. Your photos stay with this walk on this device.</p><div id="photo-gallery" class="photo-gallery"></div><div class="photo-caption"><label for="photo-caption">Caption <span class="muted">(optional)</span><input id="photo-caption" maxlength="240" placeholder="A good spot for a coffee and a view"></label></div><div class="upload-box"><div><h4>Add your own photo</h4><p>Your latest photo becomes the walk cover on this device. Up to 12 photos per walk.</p></div><button id="upload-photo" class="secondary upload-trigger">'+icon('camera')+'Add a photo</button><input id="photo-file" type="file" accept="image/*" hidden></div><p id="photo-status" class="photo-status" role="status"></p></section><details class="detail-section source-details"><summary>Route details &amp; sources</summary><p>'+(w.idea?'Suggested by Ramble using ':'Published route from ')+link(w.source||'View source',w.url)+'. '+(w.publisher&&w.publisher!==w.url?link('Publisher’s page',w.publisher)+'.':'')+'</p><p>'+escapeHTML(w.lengthSource?'Distance source: '+w.lengthSource+'.':'Distance is recorded by the route publisher.')+'</p><p>'+escapeHTML(w.locationSource||'Start information is supplied by the route guide.')+'</p><p>'+(w.councilPath?'Cornwall Council public rights of way. Contains Ordnance Survey data © Crown copyright and database right 2026. Open Government Licence v3.0.':w.idea?'This itinerary was generated from connected OpenStreetMap paths. A feature close to the path may be behind a fence or across water. Stay on permitted paths.':'Mapped lines can be incomplete or have separate sections. Check current access and the original route information.')+'</p>'+(w.idea&&w.featureId?'<p>'+link('Mapped feature · '+w.sight,'https://www.openstreetmap.org/'+(w.featureId[0]==='n'?'node':'way')+'/'+w.featureId.slice(1))+'</p>':'')+(w.source==='Forestry and Land Scotland'?'<p>'+link('Forestry and Land Scotland source record',w.sourceFeatureUrl)+'</p>':'')+(w.osmRelations?.length?'<p>'+w.osmRelations.map(osm=>link('OpenStreetMap route '+osm,'https://www.openstreetmap.org/relation/'+osm)).join(' · ')+'</p>':'')+'</details></div>';
 bindVisit(id);
 $('save-detail').addEventListener('click',()=>toggleSaved(id));$('find-stops').disabled=!w.geometryFile;$('find-stops').addEventListener('click',()=>loadStops(w,token));$('extra-stops').disabled=!w.geometryFile;$('extra-stops').addEventListener('click',()=>loadExtraStops(w,token));$('upload-photo').addEventListener('click',()=>$('photo-file').click());$('photo-file').addEventListener('change',()=>uploadPhoto(w,token));
 if(!$('detail').open)$('detail').showModal();$('detail').scrollTop=0;
 loadWeather(w,token);loadPhotoLibrary();if(photoFocus)$('photos-section').scrollIntoView({behavior:'smooth'});
 if(w.geometryFile){try{const geom=await S.getGeometry(w,{signal:detailController.signal});if(token!==state.detailToken)return;state.geometry=geom;renderRouteMap(w,geom);}catch(error){if(token===state.detailToken)$('route-map-area').innerHTML='<div class="map-unavailable">The mapped line could not load. Check your connection and reopen the walk.</div>';}}
}
function weatherNumber(n,suffix=''){return Number.isFinite(n)?fmt.format(n)+suffix:'—';}
async function loadWeather(w,token,refresh=false){
 const box=$('walk-weather'),button=$('refresh-weather');
 button.onclick=()=>loadWeather(w,token,true);
 if(!RambleWeather.point(w)){box.innerHTML='<p class="map-note">A forecast needs a recorded walk location. This route does not have one yet.</p>';button.hidden=true;return;}
 box.innerHTML='<p class="map-note"><span class="spinner"></span>Checking the forecast at this walk…</p>';button.disabled=true;
 try{
  const result=await RambleWeather.forecast(w,{signal:detailController.signal,refresh,onRetry(){
   if(token===state.detailToken)box.innerHTML='<p class="map-note"><span class="spinner"></span>Still checking the forecast. Trying once more…</p>';
  }});if(token!==state.detailToken)return;
  const c=result.current,day=result.days[0],time=new Date(result.fetchedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'});
  const area=w.book?'Forecast for the guide area':w.idea?'Forecast at the suggested start':['approximate-start-locality','publisher-location'].includes(w.coordinateType)?'Forecast for the recorded start area':w.coordinateType==='publisher-start-grid'?'Forecast near the published start':'Forecast at the recorded route point';
  box.innerHTML='<p class="section-sub">'+area+' · '+w.lat.toFixed(3)+', '+w.lon.toFixed(3)+'</p>'+(c.temperature!==null?'<div class="weather-now"><strong>'+weatherNumber(c.temperature,'°C')+'</strong><div>'+escapeHTML(RambleWeather.description(c.code))+'<span>Feels like '+weatherNumber(c.feels,'°C')+' · Wind '+weatherNumber(c.wind,' mph')+'</span></div></div>':'')+'<div class="weather-days">'+result.days.map(d=>'<article class="weather-day"><h4>'+escapeHTML(new Date(d.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/London'}))+'</h4><p>'+escapeHTML(RambleWeather.description(d.code))+'</p><strong>'+weatherNumber(d.high,'°')+' <span>/ '+weatherNumber(d.low,'°')+'</span></strong><p>Rain '+weatherNumber(d.rainChance,'%')+'<br>'+weatherNumber(d.rain,' mm')+' total</p><p>Wind '+weatherNumber(d.wind,' mph')+'<br>Gusts '+weatherNumber(d.gusts,' mph')+'</p></article>').join('')+'</div>'+(typeof day.sunrise==='string'&&typeof day.sunset==='string'?'<p class="map-note">Today’s daylight: '+escapeHTML(day.sunrise.slice(11,16))+'–'+escapeHTML(day.sunset.slice(11,16))+' (UK time).</p>':'')+'<p class="weather-credit">'+link('Open-Meteo','https://open-meteo.com/')+' · '+link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')+' · Retrieved '+time+' UK time. Forecast conditions vary along longer routes and at elevation.</p>';
 }catch(error){if(token===state.detailToken&&!detailController.signal.aborted)box.innerHTML='<p class="map-note">Weather is unavailable right now. Check your connection and tap Refresh to try again.</p>';}
 finally{if(token===state.detailToken)button.disabled=false;}
}
function renderRouteMap(w,geometry){
 const nearbyPoint=miles(w)>15&&state.location?S.projectPoint(state.location,geometry):null;
 const nearbyLink=nearbyPoint&&state.distances?.get(w.id)?.kind==='mapped-route'?link('View nearby route point',S.googleMapsPlace({lat:nearbyPoint.point[1],lon:nearbyPoint.point[0]}),'secondary'):'';
 const info=S.routeInfo(geometry);if(!info.parts){$('route-map-area').innerHTML='<div class="map-unavailable">A usable route line is not available. Open the walking guide for directions.</div>';return;}
 $('route-map-area').innerHTML='<div class="route-map" id="walk-map" aria-label="Mapped route for '+escapeHTML(w.name)+'"></div><p class="map-note">'+(info.parts>1?'The source has '+num.format(info.parts)+' separate line sections. Gaps are left visible. ':'')+''+(w.councilCredit?'<details><summary>Path data credits</summary>'+w.councilCredit.map(escapeHTML).join('<br>')+'</details>':w.councilPath?'Cornwall Council. Contains Ordnance Survey data © Crown copyright and database right 2026. '+link('Open Government Licence v3.0','https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/')+'. ':'')+(w.idea?'Green marks the suggested start.'+(geometry.turn?' Gold marks the turn back.':'')+' Check path access locally.':'Check the trailhead and route instructions with the source before walking.')+'</p><div class="detail-actions">'+nearbyLink+'<button id="download-gpx" class="secondary">Download GPX</button>'+link('Open map source',w.osmRelations?.length?'https://hiking.waymarkedtrails.org/#route?id='+w.osmRelations[0]:w.url,'secondary')+'</div>';
 if(window.L){
  const map=state.map=L.map($('walk-map'),{scrollWheelZoom:false,attributionControl:true});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map);
  const route=L.geoJSON(geometry,{style:{color:'#6a9c37',weight:5,opacity:1}}).addTo(map);map.fitBounds(route.getBounds(),{padding:[25,25],maxZoom:16});
  if(w.idea){
   const mark=(p,color,title)=>L.circleMarker([p[1],p[0]],{radius:7,color:'#17261c',weight:2,fillColor:color,fillOpacity:1}).addTo(map).bindTooltip(title);
   mark(info.first,'#c4f28e','Suggested start');
   if(geometry.turn)mark(geometry.turn,'#ffbf46','Turn back');
  }
  setTimeout(()=>{if(state.map===map)map.invalidateSize();},60);
 }else{
  const lines=S.routeLines(geometry),b=info.bbox,c=Math.cos((b[1]+b[3])/2*Math.PI/180),width=(b[2]-b[0])*c,height=b[3]-b[1],scale=Math.min(620/Math.max(width,.000001),245/Math.max(height,.000001));
  const project=p=>[(700-width*scale)/2+(p[0]-b[0])*c*scale,(300-height*scale)/2+(b[3]-p[1])*scale];
  $('walk-map').innerHTML='<svg viewBox="0 0 700 300" role="img" aria-label="Route outline">'+lines.map(line=>'<polyline points="'+line.map(project).map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')+'" fill="none" stroke="#c4e5a5" stroke-width="3"/>').join('')+'</svg><span class="map-label">Route outline</span>';
 }
 $('download-gpx').addEventListener('click',()=>{const xml='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Ramble" xmlns="http://www.topografix.com/GPX/1/1"><metadata><desc>'+(w.councilCredit?escapeHTML(w.councilCredit.join(' ')):w.councilPath?'Cornwall Council. Contains Ordnance Survey data © Crown copyright and database right 2026, OGL v3.0.':w.idea?'Ramble idea from mapped paths. Access unverified. © OpenStreetMap contributors, ODbL 1.0.':'Source route preview. Check access and completeness before walking.')+'</desc></metadata><trk><name>'+escapeHTML(w.name)+'</name>'+S.routeLines(geometry).map(line=>'<trkseg>'+line.map(p=>'<trkpt lat="'+p[1]+'" lon="'+p[0]+'"></trkpt>').join('')+'</trkseg>').join('')+'</trk></gpx>';download(w.id+'.gpx',xml,'application/gpx+xml');});
}
async function loadStops(w,token){
 $('find-stops').disabled=true;$('find-stops').innerHTML='<span class="spinner"></span>Finding stops';$('poi-status').textContent='Checking places close to the mapped route…';
 try{const result=await S.lookupPOIs(w,{signal:detailController.signal});if(token!==state.detailToken)return;state.pois=result;state.poiLimit=40;renderStops();}catch(error){if(token===state.detailToken&&error.name!=='AbortError')$('poi-status').textContent='Stops could not be loaded right now. Please try again.';}
 finally{if(token===state.detailToken){$('find-stops').disabled=false;$('find-stops').innerHTML=icon('pin')+'Check stops again';}}
}

async function loadExtraStops(w,token){
 const button=$('extra-stops');button.disabled=true;$('poi-status').textContent='Checking additional mapped huts, viewpoints, rivers and facilities…';
 try{const extra=await S.lookupPOIs(w,{live:true,signal:detailController.signal});if(token!==state.detailToken)return;
  if(!['ready','no-mapped-stops'].includes(extra.status)){$('poi-status').textContent=(extra.message||'Extra map features are unavailable.')+' Previously loaded stops remain below.';return;}
  const merged=[...(state.pois?.items||[])];for(const item of extra.items||[]){const match=merged.findIndex(p=>p.id===item.id||(S.normalise(p.name)===S.normalise(item.name)&&S.haversine(p,item)<50));if(match>=0)merged[match]={...merged[match],...item};else merged.push(item);}
  state.pois={...extra,items:merged.sort((a,b)=>(a.partIndex||0)-(b.partIndex||0)||(a.alongPartM||0)-(b.alongPartM||0)),message:'Bundled places plus additional OpenStreetMap features near the route. Coverage and opening information may be incomplete.'};state.poiLimit=40;renderStops();
 }catch(error){if(token===state.detailToken&&error.name!=='AbortError')$('poi-status').textContent='Extra map features could not be checked. Previously loaded stops remain below.';}
 finally{if(token===state.detailToken)button.disabled=false;}
}

const poiGroups=['All','Food & drink','Shops','Nature','Photo spots','Huts & shelters','Facilities','Sights'];
function poiIcon(p){return p.category==='shop'?'shop':['cafe','pub','restaurant','food','takeaway'].includes(p.category)?'cup':p.category==='hut'?'hut':p.photo?'camera':p.category==='water'?'river':'pin';}
function renderStops(){
 const result=state.pois;if(!result)return;const all=result.items||[];
 $('poi-status').textContent=(result.message||'Mapped places close to the route.')+(result.fetchedAt?' Data checked '+new Date(result.fetchedAt).toLocaleDateString('en-GB')+'.':'');
 const groups=poiGroups.filter(g=>g==='All'||all.some(p=>p.group===g||(g==='Photo spots'&&p.photo)));
 $('poi-filters').innerHTML=all.length?groups.map(g=>'<button class="'+(state.poiGroup===g?'active':'')+'" data-poi-group="'+escapeHTML(g)+'">'+escapeHTML(g)+'</button>').join(''):'';
 $('poi-filters').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{state.poiGroup=b.dataset.poiGroup;state.poiLimit=40;renderStops();}));
 const items=all.filter(p=>state.poiGroup==='All'||p.group===state.poiGroup||(state.poiGroup==='Photo spots'&&p.photo));
 $('poi-list').innerHTML=items.slice(0,state.poiLimit).map(p=>'<article class="poi-row"><div class="poi-icon">'+icon(poiIcon(p))+'</div><div class="poi-info"><h4>'+escapeHTML(p.name)+'</h4><p>'+escapeHTML(p.label||p.category)+' · '+num.format(Math.round(p.distanceM))+' m from mapped line</p><p>'+(p.orderReliable?'Near mile '+fmt.format(p.alongM/1609.344)+' of the mapped line':'Near route section '+((p.partIndex||0)+1))+'</p>'+(p.openingHours?'<p class="poi-opening">Listed hours: '+escapeHTML(p.openingHours)+'</p>':'')+(p.website?link('Website',p.website):'')+(p.sourceURL?' <span class="muted">·</span> '+link(p.source||'Source',p.sourceURL):'')+'</div>'+link('Maps',S.googleMapsPlace(p))+'</article>').join('');
 if(items.length>state.poiLimit){const b=document.createElement('button');b.className='secondary';b.textContent='Show more stops · '+num.format(state.poiLimit)+' of '+num.format(items.length);b.addEventListener('click',()=>{state.poiLimit+=40;renderStops();});$('poi-list').append(b);}
 if(all.length){const note=document.createElement('p');note.className='map-note';note.textContent='Distances are straight-line proximity to the trail. A nearby place can be on the far side of a river, fence or road; a walkable detour and opening status are not confirmed.';$('poi-list').append(note);}
 if(state.map){if(state.poiLayer)state.map.removeLayer(state.poiLayer);state.poiLayer=L.layerGroup().addTo(state.map);for(const p of items.slice(0,150)){const marker=L.circleMarker([p.lat,p.lon],{radius:5,color:'#243d16',weight:2,fillColor:'#c4e5a5',fillOpacity:1}).addTo(state.poiLayer);const text=document.createElement('span');text.textContent=p.name+' · '+(p.label||'Place');marker.bindPopup(text);}}
}
let photoRead=0;
async function loadPhotoLibrary(){
 if(!P)return;
 const read=++photoRead;
 try{
  const {photos}=await P.library();
  if(read!==photoRead)return;
  state.photos=photos.map(photo=>({...photo,routeId:state.meta.aliases?.[photo.routeId]||photo.routeId}));
  state.covers.clear();
  for(const photo of state.photos){
   if(!state.covers.has(photo.routeId))state.covers.set(photo.routeId,photo);
  }
  state.photoError='';
  if(state.active){
   const w=state.active;
   updateDetailCover(w);
   renderGallery(state.photos.filter(photo=>photo.routeId===w.id),w,state.detailToken);
  }
  render();
 }catch(error){
  if(read!==photoRead)return;
  state.photoError=error.message;
  if(state.active)$('photo-status').textContent=state.photoError;
  if(state.view==='photos')renderPhotoLibrary();
 }
}
function renderPhotoLibrary(){
 const host=$('photo-library-grid');
 if(!state.photos.length){host.innerHTML='<div class="empty-state" style="grid-column:1/-1">'+icon('camera')+'<h3>Your walks, through your eyes</h3><p>'+escapeHTML(state.photoError||'Open a walk and choose Add a photo. Your uploads are saved on this device and appear here.')+'</p><button class="secondary" id="photos-explore">Explore walks</button></div>';$('photos-explore').addEventListener('click',()=>setView('explore'));return;}
 host.innerHTML=state.photos.map(p=>'<article class="library-photo"><img src="'+escapeHTML(p.url)+'" loading="lazy" alt="'+escapeHTML(p.caption||'Your walk photo')+'"><div class="card-body"><h3 class="card-title">'+escapeHTML(state.byId.get(p.routeId)?.name||'Walk photo')+'</h3><p>'+escapeHTML(p.caption||new Date(p.createdAt).toLocaleDateString('en-GB'))+'</p><button class="card-open" data-open="'+escapeHTML(p.routeId)+'">Open walk</button></div></article>').join('');
}
function updateDetailCover(w){
 const cover=$('detail-top')?.firstElementChild;
 if(cover)cover.outerHTML=walkCover(w,true);
}
function renderGallery(photos,w,token){
 $('photo-gallery').innerHTML=photos.map(p=>'<figure class="gallery-item" style="margin:0"><a href="'+escapeHTML(p.url)+'" target="_blank" rel="noopener"><img src="'+escapeHTML(p.url)+'" alt="'+escapeHTML(p.caption||'Photo from '+w.name)+'" loading="lazy"></a>'+(p.canDelete?'<button class="delete-photo" data-delete-photo="'+escapeHTML(p.id)+'" aria-label="Delete photo">×</button>':'')+'<p>'+escapeHTML(p.caption||new Date(p.createdAt).toLocaleDateString('en-GB'))+'</p></figure>').join('');
 $('photo-gallery').querySelectorAll('[data-delete-photo]').forEach(button=>button.addEventListener('click',async()=>{
  if(!confirm('Delete this photo from your walk?'))return;
  button.disabled=true;
  try{
   await P.remove(button.dataset.deletePhoto);
   await loadPhotoLibrary();
   toast('Photo deleted');
  }catch(error){
   if(token===state.detailToken)$('photo-status').textContent=error.message;
  }finally{button.disabled=false;}
 }));
}
async function uploadPhoto(w,token){
 const file=$('photo-file').files[0];if(!file)return;
 const caption=$('photo-caption').value;
 $('upload-photo').disabled=true;
 $('photo-status').textContent='Preparing and saving your photo…';
 try{
  await P.upload(w.id,file,{caption});
  await loadPhotoLibrary();
  if(token===state.detailToken){
   $('photo-caption').value='';$('photo-file').value='';
   $('photo-status').textContent=state.photoError||'Photo saved as the walk cover on this device.';
  }
  toast('Photo added to '+w.name);
 }catch(error){
  if(token===state.detailToken)$('photo-status').textContent=error.message;
 }finally{if(token===state.detailToken)$('upload-photo').disabled=false;}
}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function showSettings(){
 const located=state.routes.filter(w=>Number.isFinite(w.lat)&&Number.isFinite(w.lon)).length;
 $('settings-body').innerHTML='<section class="preference"><h3>'+icon('pin')+'Your local area</h3>'+homeFields('home')+'<p>Your postcode stays on this device. We use it to show nearby walks when you open RAMBLE.</p><button id="clear-home" class="text-button">Remove saved postcode</button></section><section class="preference"><h3>'+icon('all')+'Getting started</h3><button id="replay-tour" class="secondary">Replay walkthrough</button><p>On iPhone, use Share → Add to Home Screen for an app shortcut.</p></section><section class="preference"><h3>'+icon('save')+'Walk backups</h3><div class="settings-actions"><button id="export-saved" class="secondary">Export backup</button><button id="import-saved" class="secondary">Import backup</button><input type="file" id="backup-file" accept="application/json,.json" hidden></div><p>Back up bookmarks and completed walks. Import merges your history, including repeat visits. Photos stay on this device.</p></section><details class="preference"><summary>About the catalogue</summary><div class="settings-stats"><div><strong>'+num.format(state.meta.paths?.published||state.routes.length)+'</strong><span>published walks</span></div><div><strong>'+num.format(state.meta.paths?.ideas||0)+'</strong><span>Ramble ideas</span></div><div><strong>'+num.format(located)+'</strong><span>located entries</span></div></div><p>Published walks include named trails and published stages. Ramble ideas are suggested circuits and out-and-back walks created from OpenStreetMap paths and council rights-of-way records. The suggested start is marked on each map. Access, parking and conditions are unverified. Coverage varies by area. Nearby search requires a recorded location.</p><p>Scenery filters match the route’s name, description and recorded tags. They do not confirm every feature or facility. Food-business categories can be broad; a “restaurant / café” listing is not a confirmed café or a guarantee of public access.</p></details><details class="preference" id="sources"><summary>Sources and licences</summary><ul><li>Ramble ideas and additional route lines © '+link('OpenStreetMap contributors','https://www.openstreetmap.org/copyright')+' · '+link('ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/')+'. Regional extracts from Geofabrik.</li><li>'+link('Forestry and Land Scotland recreation routes','https://www.arcgis.com/home/item.html?id=ec0710139a764ed4b46fc802f07308b5')+' · Open Government Licence v3.0. Contains Forestry and Land Scotland data.</li><li>'+link('Natural Resources Wales forest trails','https://datamap.gov.wales/layers/inspire-nrw:NRW_GB_RECREATION_ROUTES')+' · OGL. Contains Natural Resources Wales information © Natural Resources Wales and Database Right. All rights Reserved.</li><li>'+link('Discover Brightwater walking routes','https://www.arcgis.com/sharing/rest/content/items/9e91a36cf18344cb82ba86b6c9071f20?f=pjson')+' · OGL / Open Database Licence. © Crown copyright and database rights 2024 Ordnance Survey; © Durham County Council 2024; © OpenStreetMap contributors 2024. Modified for Ramble.</li><li>Weather: '+link('Open-Meteo','https://open-meteo.com/')+' · '+link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')+'. Forecast at the recorded walk location, refreshed on request and cached for 30 minutes.</li><li>'+link('Adventure On Foot route registry','https://adventureonfoot.co.uk/registry/releases')+' and '+link('OpenStreetMap contributors','https://www.openstreetmap.org/copyright')+' · ODbL 1.0.</li><li>'+link('Source hiking geometries','https://drawonamap.com/datasets/uk-named-hiking-routes/')+' · OpenStreetMap / Draw on a Map.</li><li>'+link('Forestry England recreation routes','https://www.data.gov.uk/dataset/4009cf63-476d-4b9d-a1a3-feee67963491/forestry-england-recreation-routes')+' · Open Government Licence.</li><li>'+link('Food Standards Agency open business data','https://ratings.food.gov.uk/open-data')+' · Open Government Licence. Contains public sector information licensed under the Open Government Licence v3.0.</li><li>'+link('Postcodes.io','https://postcodes.io')+' · ONS and OS Open Names. '+link('GeoNames','https://www.geonames.org/')+' · CC BY 4.0.</li></ul><p>'+link('Base directory','data/catalogue.json')+' · '+link('Additional maps and ideas','data/paths/index.json')+' · '+link('Full data acknowledgements','data-licence.txt')+'</p><h3>Artwork and type</h3><p>The mountain scene is an AI-generated illustration. Walk covers show your own photos or a route outline where available.</p><p>'+link('Inter', 'assets/ui/Inter-OFL.txt')+' and '+link('Barlow Condensed','assets/ui/Barlow-OFL.txt')+' · SIL Open Font Licence</p></details><details class="preference"><summary>Your walk photos</summary><p>Your photos are private to this device. Store up to 12 per walk and 300 in total. Camera location metadata is removed on upload. You can delete a photo from its walk.</p></details>';
 bindHome('home');
 $('clear-home').hidden=!state.home;
 $('clear-home').onclick=()=>{
  try{localStorage.removeItem(HOME_KEY);state.home=null;$('clear-home').hidden=true;$('home-postcode').value='';$('home-status').textContent='Saved postcode removed.';browseUK();state.wholeUK=false;render();}
  catch{$('home-status').textContent='Could not remove the postcode.';}
 };
 $('replay-tour').addEventListener('click',()=>{$('settings-dialog').close();RambleTour.open();});
 $('export-saved').addEventListener('click',()=>download('amble-saved-walks-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({app:'Ramble',version:2,saved:[...state.saved],visits:exportVisits()},null,2),'application/json'));
 $('import-saved').addEventListener('click',()=>$('backup-file').click());$('backup-file').addEventListener('change',async()=>{const file=$('backup-file').files[0];if(!file)return;try{if(file.size>2000000)throw Error('Backup file is too large.');const data=JSON.parse(await file.text()),ids=Array.isArray(data)?data:data.saved;if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)))throw Error('That file is not a valid saved-walk backup.');importVisits(data.visits??[]);ids.forEach(id=>state.saved.add(state.meta.aliases?.[id]||id));localStorage.setItem(KEY,JSON.stringify([...state.saved]));render();toast('Saved walks imported');}catch(error){toast(error.message);}});
 $('settings-dialog').showModal();$('settings-dialog').scrollTop=0;
}
async function filterStops(){
 const kind=$('stop-kind').value,position=$('stop-position'),status=$('stop-status');
 position.disabled=!kind;
 if(!kind)position.value='';
 status.hidden=!kind;$('retry-stops').hidden=true;state.limit=PAGE;
 if(!kind){render();return;}
 status.textContent='Checking recorded stops…';
 render();
 try{
  await RambleStops.load(kind);
  if($('stop-kind').value!==kind)return;
  status.textContent='Shows stops recorded within 150 m of the path or named in the walking guide. Check access and opening times. Coverage varies.'+(position.value==='middle'?' Near halfway covers the middle third of a continuous mapped walk.':'');
 }catch{
  if($('stop-kind').value!==kind)return;
  status.textContent='Stop data could not load.';$('retry-stops').hidden=false;
 }
 render();
}
function bind(){
 bindTodayWeather();
 for(const id of ['stop-kind','stop-position'])$(id).addEventListener('change',filterStops);
 $('retry-stops').onclick=filterStops;
 RambleTour.bind();
 $('near-home').onclick=()=>{state.view='explore';useHome({scroll:true});};
 $('browse-uk').onclick=()=>{browseUK();$('results').scrollIntoView({block:'start'});};
 $('choose-area').onclick=showSettings;
 $('retry-paths').addEventListener('click',()=>location.reload());
 $('collection').addEventListener('click',event=>{
  const button=event.target.closest('[data-collection]');if(!button)return;
  state.collection=button.dataset.collection;if(state.collection==='ideas')$('local-guides-only').checked=false;state.limit=PAGE;render();
 });
 const scenes=[['all','All','all'],['Coast','Coast','coast'],['Rivers','Rivers & lakes','river'],['Waterfalls','Waterfalls','waterfall'],['Woodland','Woodland','tree'],['Hills','Hills','hill'],['Photo spots','Photo spots','camera']];
 $('scenery-chips').innerHTML=scenes.map(([value,label,i])=>'<button type="button" class="chip '+(value==='all'?'active':'')+'" data-scene="'+value+'" aria-pressed="'+(value==='all')+'">'+icon(i)+'<span>'+label+'</span></button>').join('');
 $('scenery-chips').addEventListener('click',event=>{const b=event.target.closest('[data-scene]');if(b){state.scene=b.dataset.scene;state.limit=PAGE;render();}});
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
 document.querySelectorAll('[data-layout]').forEach(b=>b.addEventListener('click',()=>{state.layout=b.dataset.layout;document.querySelectorAll('[data-layout]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b);});render();}));
 $('location').addEventListener('input',()=>{cancelSearch();if(!$('location').value.trim()&&state.home)useHome();});
 $('radius').addEventListener('change',()=>{if(state.location&&$('location').value.trim()===state.locationQuery)search();});
 $('search-form').addEventListener('submit',event=>{event.preventDefault();search();});$('use-location').addEventListener('click',navigateToPosition);
 $('more-filters').addEventListener('click',()=>{const open=$('more-filters').getAttribute('aria-expanded')!=='true';$('more-filters').setAttribute('aria-expanded',open);$('extra-filters').hidden=!open;});
 $('local-guides-only').addEventListener('change',()=>{if($('local-guides-only').checked&&state.collection==='ideas')state.collection='published';state.limit=PAGE;render();});
 for(const id of ['shape','nation','sort','mapped-only'])$(id).addEventListener('change',()=>{state.limit=PAGE;render();});
 let debounce;$('keywords').addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{state.limit=PAGE;render();},160);});
 $('clear-filters').addEventListener('click',resetFilters);$('load-more').addEventListener('click',()=>{state.limit+=PAGE;render();});
 $('surprise').addEventListener('click',()=>{const pool=state.shown.filter(w=>!w.warning);if(pool.length)openWalk(pool[Math.floor(Math.random()*pool.length)].id);});
 for(const id of ['grid','photo-library-grid'])$(id).addEventListener('click',event=>{const save=event.target.closest('[data-save]'),open=event.target.closest('[data-open]');if(save)toggleSaved(save.dataset.save);else if(open)openWalk(open.dataset.open);});
 $('settings').addEventListener('click',showSettings);$('data-info').addEventListener('click',()=>{showSettings();$('sources').open=true;$('sources').scrollIntoView({block:'start'});});$('close-settings').addEventListener('click',()=>$('settings-dialog').close());$('close-detail').addEventListener('click',()=>$('detail').close());
 $('detail').addEventListener('close',()=>{if($('detail').open)return;detailController?.abort();++state.detailToken;state.active=null;if(state.map){state.map.remove();state.map=null;}});
 window.addEventListener('storage',event=>{if(event.key===KEY){try{const a=JSON.parse(event.newValue||'[]');if(Array.isArray(a)){state.saved=new Set(a.filter(x=>typeof x==='string').map(id=>state.meta.aliases?.[id]||id));render();}}catch{}}});
}
async function fetchCatalogue(url){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const r=await fetch(url,{signal:controller.signal});
  if(!r.ok)throw Error('Catalogue unavailable');
  return await r.json();
 }finally{clearTimeout(timeout);}
}
async function fetchCouncilReturns(){
 const directory=await fetchCatalogue('data/council-returns.json?v=0.14.0');
 const chunks=await Promise.all(directory.indexes.map(name=>fetchCatalogue('data/'+name)));
 return {...directory,rows:chunks.flat()};
}
async function init(){
 bind();bindAppUpdates();$('share-app').onclick=shareRamble;$('grid').innerHTML='<div class="loading-state"><span class="spinner"></span>Opening the walking directory…</div>';
 try{
  const [base,extra,published,localGuides,cornwallGuides,council,national,dorset]=await Promise.all([
   fetchCatalogue('data/catalogue.json'),
   fetchCatalogue('data/paths/index.json?v=0.6.0').catch(()=>null),
   fetchCatalogue('data/published-walks.json?v=0.8.0').catch(()=>null),
   fetchCatalogue('data/local-guides.json?v=0.10.0').catch(()=>null),
   fetchCatalogue('data/cornwall-guides.json?v=0.12.0').catch(()=>null),
   fetchCatalogue('data/cornwall-paths.json?v=0.13.0').catch(()=>null),
   fetchCouncilReturns().catch(()=>null),
   fetchCatalogue('data/dorset-guides.json?v=0.14.0').catch(()=>null)
  ]);
  let data=base;
  try{data=RamblePaths.merge(base,extra);loadOutlines();}catch{$('paths-offline').hidden=false;}
  for(const supplement of [published,localGuides,cornwallGuides,dorset]){
   try{data=RamblePaths.addPublished(data,supplement);}catch{$('paths-offline').hidden=false;}
  }
  if(council){
   const walks=council.rows.map(([id,parish,ref,kind,lat,lon,metres,tile])=>({
    id,name:parish+' '+kind.toLowerCase()+' '+ref,area:parish+' · Cornwall',nation:'England',
    source:'Cornwall Council',url:'https://www.cornwall.gov.uk/environment/countryside/public-rights-of-way-mapping/',
    idea:true,councilPath:true,type:'Out and back',lat,lon,km:metres/1000,miles:metres/1609.344,
    geometryFile:'data/paths/'+council.files[tile],start:'Mapped endpoint of '+kind.toLowerCase()+' '+ref,
    summary:'Follow the mapped '+kind.toLowerCase()+' to its other end and retrace it.',
    warning:'Check access to the start and current closures. Parking is unconfirmed.',
    lengthSource:'Council path length including the return',locationSource:'Endpoint of the council right-of-way line'
   }));
   data.routes.push(...walks);
   if(data.meta.paths)data.meta.paths={...data.meta.paths,ideas:(data.meta.paths.ideas||0)+walks.length,total:data.routes.length};
  }else $('paths-offline').hidden=false;
  if(national){
   const welsh=new Set('B1 MM NP NE BG FL GY BE TF PB VG PW CF IA CD RH CT CE CW WX DE MT SS'.split(' '));
   for(const [code,suffix,label,kind,lat,lon,metres,tile,outline] of national.rows){
    const authority=national.authorities[code],path=kind===3?'circuit':kind===1?'footpath':'bridleway';
    data.routes.push({id:'row-'+code+'-'+suffix,name:authority.area+' '+path+' '+label,area:authority.area,
     nation:welsh.has(code)?'Wales':'England',source:authority.area+' rights of way',url:'https://www.rowmaps.com/jsons/'+code+'/',
     idea:true,outline,councilPath:true,councilCredit:authority.credit,type:kind===3?'Circular':'Out and back',lat,lon,miles:metres/1609.344,km:metres/1000,
     geometryFile:'data/paths/'+national.files[tile],start:kind===3?'Marked point on the circuit':'Mapped endpoint of '+path+' '+label,
     summary:kind===3?'Follow the connected rights of way back to the marked start.':'Follow the mapped '+path+' to the turnaround and retrace it.',warning:'Check access to the start and current closures. Parking is unconfirmed.'});
   }
   if(data.meta.paths)data.meta.paths={...data.meta.paths,ideas:(data.meta.paths.ideas||0)+national.rows.length,total:data.routes.length};
  }else $('paths-offline').hidden=false;
  state.routes=data.routes;state.meta=data.meta;state.byId=new Map(state.routes.map(w=>[w.id,w]));for(const [alias,canonical] of Object.entries(state.meta.aliases||{})){const route=state.byId.get(canonical);if(route)state.byId.set(alias,route);}const aliases=state.meta.aliases||{};state.saved=new Set([...state.saved].map(id=>aliases[id]||id));try{localStorage.setItem(KEY,JSON.stringify([...state.saved]));}catch{}render();if(state.home)useHome();loadPhotoLibrary();const selected=new URLSearchParams(location.search).get('walk');if(selected&&state.byId.has(selected))openWalk(selected);else RambleTour.startIfNeeded();}
 catch(error){$('count').textContent='The walking directory could not be loaded.';$('grid').innerHTML='<div class="empty-state" style="grid-column:1/-1"><h3>Let’s try that again</h3><p>Check your connection, then reload the walking catalogue.</p><button id="retry-load" class="primary">Retry</button></div>';$('retry-load').addEventListener('click',()=>location.reload());}

}
init();
