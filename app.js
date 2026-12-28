(()=>{
 const admin=/\/admin(?:\.html|\/)?$/.test(location.pathname);
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 const dock=document.createElement('nav');dock.id='appDock';dock.setAttribute('aria-label','App navigation');
 const icons=[
 ['Home','home','M3 10 12 3 21 10 V21 H15 V14 H9 V21 H3 Z'],
 ['Videos','videos','M3 5 H21 V19 H3 Z M10 9 L15 12 10 15 Z'],
 ['Gallery','gallery','M3 3 H21 V21 H3 Z M3 16 9 10 14 15 17 12 21 16 M16 7h1'],
 ['Booking','booking','M4 5 H20 V21 H4 Z M8 3V7 M16 3V7 M4 10H20 M9 15L11 17 15 13'],
 ['Admin','admin','M5 10 H19 V21 H5 Z M8 10V7 A4 4 0 0 1 16 7V10 M12 14V17']
 ];
 for(const [name,id,path] of icons){
  const a=document.createElement('a');a.href=id==='admin'?'./admin.html':(admin?'./':'')+'#'+id;
  a.dataset.page=id;a.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+name;
  a.onclick=()=>document.querySelector('#navlinks')?.classList.remove('open');
  dock.append(a);
 }
 document.body.append(dock);
 function highlight(id){for(const el of dock.children){if(el.dataset.page===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}}
 highlight(admin?'admin':'home');
 if(!admin){
  const track=()=>{let active='home';for(const id of ['gallery','videos','planning','booking'])if(document.getElementById(id).getBoundingClientRect().top<innerHeight*.45)active=id==='planning'?'booking':id;highlight(active)};
  addEventListener('scroll',track,{passive:true});track();
 }
 const offline=document.createElement('div');offline.id='appOffline';offline.role='status';
 offline.textContent=admin?'Offline · Reconnect to manage posts':'Offline · Videos and new posts need internet';
 document.body.append(offline);
 function network(){offline.hidden=navigator.onLine}
 network();addEventListener('online',network);addEventListener('offline',network);
 const install=document.createElement('button');install.id='appInstall';install.type='button';install.textContent='Install App';
 document.querySelector(admin?'main':'.footer-inner').prepend(install);
 const help=document.createElement('dialog');help.id='appHelp';
 help.innerHTML='<h2>Install Asad Qawwali</h2><p>Open the live HTTPS website in your browser.</p><p><b>Android · Chrome</b><br>Tap ⋮ → Add to Home screen → Install.</p><p><b>iPhone · Safari</b><br>Tap Share → Add to Home Screen → Add.</p><form method="dialog"><button>Close</button></form>';
 document.body.append(help);
 let event;
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();event=e});
 install.hidden=!!installed();
 install.onclick=async()=>{if(!event){help.showModal();return}try{await event.prompt();await event.userChoice}catch{help.showModal()}finally{event=null}};
 addEventListener('appinstalled',()=>{install.hidden=true;event=null});
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(console.warn);
})();
