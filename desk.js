(()=>{
 const $=id=>document.getElementById(id),base='https://asad-hayat-qawwali-media.talha-waheed-7178.chatgpt.site';
 let token='',local='';
 function screen(active){$('desk').hidden=!active;$('gate').hidden=active}
 async function api(path,data,part=false){
  const headers={};if(token)headers.Authorization='Bearer '+token;
  if(data)headers['Content-Type']=part?'application/octet-stream':'application/json';
  const r=await fetch(base+path,{credentials:'omit',cache:'no-store',method:part?'PUT':data?'POST':'GET',headers,body:part?data:JSON.stringify(data)});
  const res=await r.json().catch(()=>({error:'Connection failed. Please retry.'}));
  if(!r.ok||res.error){
   if(r.status===401){token='';screen(false);$('error').textContent=res.error}
   throw Error(res.error||'Unable to complete this request.')
  }
  return res
 }
 $('login').onsubmit=async e=>{
  e.preventDefault();$('error').textContent='Signing in…';const btn=e.submitter||$('login').querySelector('button');btn.disabled=true;
  try{const result=await api('/login',{username:$('name').value.trim().toLowerCase(),password:$('pass').value});
   token=result.token;$('pass').value='';$('error').textContent='';screen(true);refresh();
  }catch(err){$('error').textContent=err.message}finally{btn.disabled=false}
 };
 function clearSample(){if(local)URL.revokeObjectURL(local);local='';$('sample').replaceChildren()}
 $('logout').onclick=async()=>{const end=api('/logout',{});token='';screen(false);$('post').reset();clearSample();$('status').textContent='';$('list').replaceChildren();try{await end}catch{$('error').textContent='Signed out on this device. Server session expires automatically.'}};
 $('file').onchange=()=>{
  clearSample();$('status').textContent='';const file=$('file').files[0];if(!file)return;
  if(file.size>2*1024**3||file.size===0){$('file').value='';$('status').textContent='Choose a file up to 2 GiB.';return}
  const el=document.createElement(file.type.startsWith('video/')?'video':'img');el.controls=true;el.playsInline=true;el.src=local=URL.createObjectURL(file);$('sample').append(el)
 };
 $('post').onsubmit=async e=>{
  e.preventDefault();const f=$('file').files[0];if(!f)return;
  const msg=$('status'),meter=$('meter'),controls=[...$('post').elements,$('logout')];
  let id='',finishing=false;
  controls.forEach(c=>c.disabled=true);meter.value=0;meter.hidden=false;msg.textContent='Preparing upload…';
  try{
   const init=await api('/start',{size:f.size,type:f.type,title:$('title').value,caption:$('caption').value});id=init.id;
   const parts=[];
   for(let offset=0,n=1;offset<f.size;offset+=init.chunk,n++){
    const block=f.slice(offset,offset+init.chunk);
    for(let attempt=1;attempt<=3;attempt++){
     try{msg.textContent=(attempt===1?'Uploading':'Retrying')+' · '+Math.floor(offset*100/f.size)+'%';parts.push(await api('/part?id='+id+'&n='+n,block,true));break}
     catch(err){if(attempt===3||!token)throw err;await new Promise(resolve=>setTimeout(resolve,1000*attempt))}
    }
    meter.value=(offset+block.size)*100/f.size
   }
   finishing=true;msg.textContent='Publishing…';await api('/finish?id='+id,{parts});
   msg.textContent='Published. Open Website preview to see your post.';$('post').reset();clearSample();await refresh();
  }catch(err){if(id&&!finishing&&token)api('/cancel?id='+id,{}).catch(()=>{});msg.textContent=finishing?'Could not confirm publication. Check Website preview before retrying.':err.message}
  finally{meter.hidden=true;controls.forEach(c=>c.disabled=false)}
 };
 async function refresh(){
  const list=$('list');list.textContent='Loading…';
  try{
   const posts=await api('/posts');list.textContent=posts.length?'':'No uploads yet.';
   for(const p of posts){
    const row=document.createElement('div'),thumb=document.createElement(p.kind==='image'?'img':'video'),text=document.createElement('div'),btn=document.createElement('button');
    row.className='item';thumb.className='thumb';thumb.src=p.url;thumb.preload='none';thumb.loading='lazy';if(p.kind==='video')thumb.controls=true;
    text.className='meta';text.textContent=p.title+'\n'+p.caption;btn.className='btn ghost';btn.textContent='Remove';
    btn.onclick=async()=>{if(!confirm('Remove this post from the public website?'))return;btn.disabled=true;try{await api('/remove?id='+p.id,{});await refresh()}catch(err){btn.disabled=false;alert(err.message)}};
    row.append(thumb,text,btn);list.append(row)
   }
  }catch(err){list.textContent=err.message}
 }
})();
