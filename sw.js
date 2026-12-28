const version='asad-public-v1';
const files=['/','/app.js','/app.css','/manifest.webmanifest','/favicon.svg','/icons/icon-180.png','/icons/icon-192.png','/icons/icon-512.png',...Array.from({length:9},(_,i)=>'/assets/images/performance-'+(i+1)+'.webp')];
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('asad-public-')&&key!==version)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(u.origin!==self.location.origin||r.method!=='GET')return;
 if(r.mode==='navigate'&&['/admin','/admin.html','/admin/'].includes(u.pathname)){
  e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response('<meta name="viewport" content="width=device-width"><body style="background:#17351f;color:#ffe3a5;padding:10%;font:18px system-ui"><h1>Admin is offline</h1><p>Reconnect to sign in and manage your uploads.</p><a style="color:white" href="/admin.html">Retry</a> · <a style="color:white" href="/">Home</a>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));return
 }
 const key=u.pathname==='/index.html'?'/':u.pathname;
 if(!files.includes(key))return;
 e.respondWith((async()=>{
  const cache=await caches.open(version);
  try{
   const result=await fetch(r);
   if(result.ok&&!result.redirected&&!u.search)await cache.put(key,result.clone()).catch(()=>{});
   return result;
  }catch{return await cache.match(key)||Response.error()}
 })());
});
