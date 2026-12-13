(function(root){
 'use strict';
 const KEY='ramble-walkthrough-v1';let index=0;
 const steps=[
  ['Your next good day out','Find your kind of outdoors','Search UK walks from a quick mile to a full day out. Choose your distance and scenery, then save the ones you want to try.','◎'],
  ['Start somewhere','A postcode, a town, or right here','Open Settings and save your postcode under Your local area. Choose a search radius to see nearby walks every time you open Ramble. You can also search another place or choose Explore whole UK.','⌖'],
  ['Make it your walk','Coast, rivers, waterfalls and more','Choose Published for named routes or Ramble ideas for suggested loops and return walks. Open a located walk for its seven-day forecast.','☀'],
  ['Plan the stops','Follow the route. Find a good stop.','Find stops shows cafés, pubs, shops and sights near the route. Open the pin in Google Maps. Check local access before walking, especially on suggested routes.','↝'],
  ['Keep the good ones','Save walks. Add your own photos.','Tap a bookmark to save a walk. Photos stay on this device, attached to the walk. Export saved walks from Settings for a backup, and replay this tour there any time.','♡']
 ];
 const $=id=>document.getElementById(id);
 function render(){const s=steps[index];$('tour-step').textContent='STEP '+(index+1)+' OF '+steps.length;$('tour-kicker').textContent=s[0];$('tour-title').textContent=s[1];$('tour-text').textContent=s[2];$('tour-symbol').textContent=s[3];$('tour-back').disabled=index===0;$('tour-next').textContent=index===steps.length-1?'Start exploring':'Next →';$('tour-progress').innerHTML=steps.map((_,i)=>'<span class="'+(i===index?'active':'')+'"></span>').join('');}
 function finish(){try{if($('tour-remember').checked)localStorage.setItem(KEY,'done');else localStorage.removeItem(KEY);}catch{}$('walkthrough').close();}
 function open(){index=0;try{$('tour-remember').checked=localStorage.getItem(KEY)==='done';}catch{}render();$('walkthrough').showModal();$('tour-next').focus();}
 function startIfNeeded(){try{if(localStorage.getItem(KEY)==='done')return;}catch{}$('tour-remember').checked=true;index=0;render();$('walkthrough').showModal();$('tour-next').focus();}
 function bind(){
  $('tour-back').addEventListener('click',()=>{if(index>0){index--;render();}});
  $('tour-next').addEventListener('click',()=>{if(index===steps.length-1)finish();else{index++;render();}});
  $('tour-skip').addEventListener('click',finish);
  $('walkthrough').addEventListener('cancel',e=>{e.preventDefault();finish();});
  $('walkthrough').addEventListener('keydown',e=>{if(e.target.matches('input'))return;if(e.key==='ArrowRight'){e.preventDefault();$('tour-next').click();}if(e.key==='ArrowLeft'&&index>0){e.preventDefault();index--;render();}});
 }
 root.RambleTour={open,startIfNeeded,bind};
})(globalThis);
