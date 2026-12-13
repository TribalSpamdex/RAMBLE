'use strict';

function bindAppUpdates(){
  const installed=document.querySelector('meta[name="ramble-version"]').content;
  const check=document.getElementById('check-update'),apply=document.getElementById('install-update'),status=document.getElementById('update-status');
  document.getElementById('installed-version').textContent=installed;
  if(!navigator.serviceWorker){status.textContent='Open RAMBLE over HTTPS to enable in-place updates.';check.disabled=true;return;}
  const service=navigator.serviceWorker;
  const register=()=>service.register('./sw.js',{scope:'./',updateViaCache:'none'});
  register().catch(()=>{status.textContent='Reconnect and check for updates.';});
  let candidate=null;
  function inspect(worker,action,build){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(Error('Update timed out. Try again.'));},30000);
      channel.port1.onmessage=({data})=>{clearTimeout(timer);channel.port1.close();if(data.error)reject(Error(data.error));else resolve(data);};
      worker.postMessage({action,build},[channel.port2]);
    });
  }
  async function run(install){
    check.disabled=true;apply.hidden=true;
    status.textContent=install?'Installing verified update…':'Checking for updates…';
    try{
      const response=await fetch('./release.json?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error('Release information unavailable.');
      const release=await response.json(),reg=await register();
      await reg.update();
      const deadline=Date.now()+45000;
      while(reg.installing&&Date.now()<deadline)await new Promise(r=>setTimeout(r,120));
      const worker=reg.waiting||reg.active;
      if(!worker||reg.installing)throw Error('Download still preparing. Check again shortly.');
      const verified=await inspect(worker,'check');
      if(verified.version!==release.version||verified.build!==release.build)throw Error('Release files are still publishing. Try again shortly.');
      if(verified.version===installed){status.textContent='You’re up to date. Installed files verified.';return;}
      if(verified.version.localeCompare(installed,'en',{numeric:true})<0)throw Error('Published version is older. Keeping this version.');
      if(!install||candidate!==verified.build){candidate=verified.build;apply.hidden=false;status.textContent='Version '+verified.version+' is ready to install.';return;}
      if(reg.waiting){
        await inspect(worker,'install',candidate);
        while(service.controller!==worker&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
        if(service.controller!==worker)throw Error('Close and reopen RAMBLE to finish the update.');
      }
      location.reload();
    }catch(error){status.textContent=navigator.onLine?error.message:'You’re offline. Reconnect and check again.';}
    finally{check.disabled=false;}
  }
  check.onclick=()=>run(false);apply.onclick=()=>run(true);
}
