// Generated release constants are refreshed by scripts/seal-release.cjs.
const RELEASE = {"version":"0.13.0","build":"b22c7c5e94369e5d2d6c0c33300c984e6c561389938b6d7a95d506f7a32f062f","files":{"app-updates.js":"56fec8baf12f25bc341a9bebb1dc0ee5206b620333ab1b89ab1e569bf2d4f602","app.js":"a4d8af7ec603ab7d53acc0145a7eb02c7761be2297230665b5aed4f04b4fae8a","assets/amble-icon.svg":"5c975c9db3ade47e997ddf24e128a910b15132f92c2799cac6324026c5fcca91","assets/image-credit.json":"249a3075db28c7cb06ede77a1d3d2fcfae2e9902b14dcc11dd9a1f485125283a","assets/lake-district-hero.jpg":"81414925649c9beea5fe789770cbb7d7dfc854bc02c279e0d8b67608bc902bde","catalogue-engine.js":"7826fe1db19e9675695c84e8af4eb54282918139f9a68a24a84f8d6c8eb0b108","data/catalogue.json":"25dc78379a9bd93768db98eb39cb662e8c0c19fb0d154d22e5ae815629050676","data/cornwall-guides.json":"e2cfc37ae706ffee06f4b268ee1b4840ac5b7d98e8af98aecbd973abe181f33d","data/cornwall-paths.json":"43afffd338a6d9ac3335e732fd0c95f15cf41f2c6b5c6536f755a138c4865664","data/local-guides.json":"34442627073b9351e372f3651d90188f36450eb5ffc0390918a6e88a5102d36e","data/paths/index.json":"6f7bfa316ec33a0cbe070335656d06ae0be667f4d5051afb0ebe8215e5f0680e","data/paths/outlines.json":"ceb51abf812241fc1300833edb32a0b9ef2cac5ba8115760a832c7ae9e6494e4","data/published-walks.json":"7fd51998ee2feeb0519d42f7541920a76bf4d94c194ef6c382ed8f711f5daf81","index.html":"4f901671e306eb86d43014ba5ce6678382c8458536bb53abc3c7ea6691967b49","manifest.webmanifest":"6f8dad5766d8bd8c0e509c505bbde704d220ae9cd7647b065452b4d1b2ba7487","photo-service.js":"73e1a3291304429dbeafa454c71621667be194d93bba470f2fe59af29ef27635","route-services.js":"e6ef59e6298e98769ca46ccc9f18030689304f762cfa4a9871df9198011dab56","stop-search.js":"15590c23a45214eebfe7c8c85a12ece3155eef588a5b40063df1bbc83591a135","styles.css":"e305b80ba2b647bfc27467a63d07383e6b2bdfd25009c9492002ac233a2bc015","today-weather.js":"53af08c414307805a3f967a7316fcce316332fa0593dcdde83a830324c046526","vendor/leaflet.css":"a7837102824184820dfa198d1ebcd109ff6d0ff9a2672a074b9a1b4d147d04c6","vendor/leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","walk-paths.js":"7e0323f4110d0946280e9faa56f57c5842355baee7718c06876304e86061410b","walkthrough.js":"7a0b08e78e9fe11f65ea8c9e24eff697a173dbb56fb0a55b8483a0ddaaf9916c","weather-service.js":"54c6f32957a7dbff7c7416b7b387710d1345118e3802e6e4e0c2b734f2438748"}}; // release
const scope = self.registration.scope;
const prefix = 'RAMBLE:'+scope+':';
const cacheName = prefix+RELEASE.build;
const key = file => new URL(file,scope).href;
async function verify(response, digest) {
  if (!response || !response.ok) throw Error('Release file unavailable');
  const buffer = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  if (Array.from(new Uint8Array(buffer), b=>b.toString(16).padStart(2,'0')).join('') !== digest) throw Error('Release file mismatch');
}
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  for(const [file,digest] of Object.entries(RELEASE.files)){
    const url=key(file), response=await fetch(url,{cache:'reload'});
    await verify(response.clone(),digest);
    await cache.put(url,response);
  }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName) await caches.delete(name);
})()));
self.addEventListener('message',event=>{
  const port=event.ports[0];if(!port)return;
  event.waitUntil((async()=>{
    try{
      const cache=await caches.open(cacheName);
      for(const [file,digest] of Object.entries(RELEASE.files))await verify(await cache.match(key(file)),digest);
      if(event.data.action==='install'){
        if(event.data.build!==RELEASE.build)throw Error('Update changed. Check again.');
        const tabs=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(tab=>tab.url.startsWith(scope));
        if(tabs.some(tab=>tab.id!==event.source.id))throw Error('Close other RAMBLE tabs and try again.');
        await self.skipWaiting();
      }
      port.postMessage({build:RELEASE.build,version:RELEASE.version});
    }catch(error){port.postMessage({error:error.message});}
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||!url.href.startsWith(scope))return;
  let file=url.pathname.slice(new URL(scope).pathname.length);
  if(!file&&request.mode==='navigate')file='index.html';
  if(!Object.hasOwn(RELEASE.files,file))return;
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(key(file)))||Response.error()));
});
