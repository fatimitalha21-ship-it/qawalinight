(()=>{
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 const toggle=document.getElementById('previewToggle'),preview=document.getElementById('preview'),manage=document.getElementById('manage'),frame=document.getElementById('website');
 function display(){
  const viewing=location.hash==='#preview';
  preview.hidden=!viewing;manage.hidden=viewing;
  toggle.textContent=viewing?'Back to admin':'Website preview';
  if(viewing)frame.src='./#home';else frame.removeAttribute('src');
 }
 toggle.onclick=()=>{location.hash=preview.hidden?'preview':'manage'};
 addEventListener('hashchange',display);display();
 const install=document.getElementById('appInstall');
 if(installed())document.getElementById('installPanel').hidden=true;
 const help=document.createElement('dialog');help.id='appHelp';
 help.innerHTML='<h2>Install Asad Admin</h2><p>Open the live HTTPS website in your browser.</p><p><b>Android · Chrome</b><br>Tap ⋮ → Add to Home screen → Install.</p><p><b>iPhone · Safari</b><br>Tap Share → Add to Home Screen → Add.</p><form method="dialog"><button>Close</button></form>';
 document.body.append(help);
 let event;
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();event=e});
 install.hidden=!!installed();
 install.onclick=async()=>{if(!event){help.showModal();return}try{await event.prompt();await event.userChoice}catch{help.showModal()}finally{event=null}};
 addEventListener('appinstalled',()=>{document.getElementById('installPanel').hidden=true;event=null});
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(console.warn);
})();
