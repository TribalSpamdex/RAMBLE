'use strict';
const WALK_LOG_PREFIX = 'ramble-visit-v1-';
function walkVisits() {
  const byWalk = new Map();
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(WALK_LOG_PREFIX)) continue;
      let visit;
      try { visit = JSON.parse(localStorage.getItem(key)); } catch { continue; }
      if (!visit || typeof visit.walk !== 'string' || !Number.isFinite(visit.time)) continue;
      if (!byWalk.has(visit.walk)) byWalk.set(visit.walk, []);
      byWalk.get(visit.walk).push({key, time:visit.time});
    }
  } catch {}
  for (const visits of byWalk.values()) visits.sort((a,b)=>b.time-a.time);
  return byWalk;
}
let historyByWalk = walkVisits();
function visitSummary(id) {
  const entries = historyByWalk.get(id);
  if (!entries?.length) return '';
  return entries.length+' '+(entries.length===1?'completion':'completions')+' · Last walked '+new Date(entries[0].time).toLocaleDateString('en-GB');
}
function bindVisit(id) {
  const visits = historyByWalk.get(id) || [];
  const host = document.getElementById('walk-visits');
  host.innerHTML = '<button class="secondary" id="log-walk"></button><p class="muted" role="status"></p>';
  host.querySelector('p').textContent = visitSummary(id);
  const log = host.querySelector('button');
  log.textContent = visits.length?'Record another walk':'Mark as completed';
  function refresh() { historyByWalk=walkVisits(); bindVisit(id); render(); }
  log.onclick = () => {
    try { localStorage.setItem(WALK_LOG_PREFIX+crypto.randomUUID(), JSON.stringify({walk:id,time:Date.now()})); }
    catch { toast('Could not save this completion on this device.'); return; }
    refresh();
  };
  if (visits.length) {
    const undo = document.createElement('button');
    undo.className='text-button'; undo.textContent='Undo last completion';
    undo.onclick=()=>{try {localStorage.removeItem(visits[0].key);refresh();} catch {toast('Could not remove this completion.');}};
    host.append(undo);
  }
}
window.addEventListener('storage',event=>{
  if(event.key && !event.key.startsWith(WALK_LOG_PREFIX))return;
  historyByWalk=walkVisits();
  if(document.getElementById('walk-visits') && state.active)bindVisit(state.active.id);
  render();
});
async function shareRamble() {
  const url = new URL('./', location.href).href;
  const status=document.getElementById('share-status');
  status.textContent='';
  if(navigator.share) {
    try {await navigator.share({title:'RAMBLE',url}); return;}
    catch(error){if(error.name==='AbortError')return;}
  }
  try {await navigator.clipboard.writeText(url);status.textContent='App link copied.';}
  catch {status.textContent='Copy this app link: '+url;}
}
function exportVisits() {
  return [...historyByWalk].flatMap(([walk,visits])=>visits.map(({key,time})=>({id:key.slice(WALK_LOG_PREFIX.length),walk,time})));
}
function importVisits(visits) {
  if(!Array.isArray(visits)||!visits.every(v=>v && /^[a-f0-9-]{36}$/i.test(v.id) && typeof v.walk==='string' && /^[a-z0-9_-]{1,100}$/i.test(v.walk) && Number.isSafeInteger(v.time) && v.time>0 && v.time<=8640000000000000)) throw Error('Invalid walk history in backup.');
  for(const {id,walk,time} of visits){
    const key=WALK_LOG_PREFIX+id;
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({walk,time}));
  }
  historyByWalk=walkVisits();
}
