(function(root){
 'use strict';
 const KEY='ramble-walkthrough-v1';let index=0;
 const steps=[
  ['Explore','Find a walk that fits','Search by postcode or place. Set a minimum of one mile or more. Leave Max miles blank to include long trails you can walk in sections.','all'],
  ['Your area','Start close to home','Open Settings and save your postcode for nearby walks, nearest first. Search another town to explore away. Today’s weather is at the top of Explore.','pin'],
  ['Your route','Choose the kind of walk','Try Local guides for parish walks and guidebooks, or Ramble ideas for suggested routes. Open a walk for its map, directions and seven-day forecast where available.','route'],
  ['Along the way','Plan a coffee stop','Under Walk filters, open Coffee & other stops. Choose a café, pub or picnic spot, then Anywhere or Near halfway. Open the walk to see the recorded stop.','cup'],
  ['Your walks','Your walk history','Open a walk and tap Mark as completed to log each outing. Your latest photo becomes its cover. Share the app or check for updates in Settings.','save']
 ];
 const $=id=>document.getElementById(id);
 function render(){const s=steps[index];$('tour-step').textContent='STEP '+(index+1)+' OF '+steps.length;$('tour-kicker').textContent=s[0];$('tour-title').textContent=s[1];$('tour-text').textContent=s[2];$('tour-symbol').innerHTML=icon(s[3]);$('tour-back').disabled=index===0;$('tour-next').textContent=index===steps.length-1?'Start exploring':'Next →';$('tour-progress').innerHTML=steps.map((_,i)=>'<span class="'+(i===index?'active':'')+'"></span>').join('');}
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
