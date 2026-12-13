/* Search the static place index only after a walker selects a stop type. */
const RambleStops = (() => {
 const requests=new Map(),indices=new Map();
 async function load(kind){
  if(!['coffee','pub','food','shop','picnic'].includes(kind))throw Error('Unknown stop type');
  if(!requests.has(kind)){
   const request=fetchCatalogue('data/stops/'+kind+'.json?v=0.10.0').then(data=>{
    if(data.version!==1||data.kind!==kind||!Array.isArray(data.places)||!data.matches)throw Error('Invalid stop index');
    indices.set(kind,data);
   }).catch(error=>{requests.delete(kind);throw error;});
   requests.set(kind,request);
  }
  return requests.get(kind);
 }
 function match(walk,kind,middle){
  const guideStop=!middle && walk.guideStops?.find(stop=>stop.kind===kind);
  if(guideStop)return guideStop;
  const index=indices.get(kind),hit=index?.matches[walk.id];
  if(!hit)return null;
  const [place,position,offset]=hit;
  if(middle&&(position<334||position>666))return null;
  const [name,lat,lon]=index.places[place];
  return {name,lat,lon,position,offset};
 }
 return {load,match};
})();
