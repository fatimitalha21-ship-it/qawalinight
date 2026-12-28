async function existingPosts(){
 const r=await fetch('./media.json',{cache:'no-store'});
 if(!r.ok)throw Error('Could not load published posts.');
 const files=await r.json();
 const safe=files.filter(f=>typeof f.name==='string'&&!/[\\/]/.test(f.name));
 const media=safe.filter(f=>/\.(jpe?g|png|webp|gif|mp4|webm|mov)$/i.test(f.name));
 const captions=new Map();
 await Promise.all(safe.filter(f=>/^caption-\d+(?: ?\(\d+\))?\.json$/i.test(f.name)).map(async f=>{
  try{
   const d=await (await fetch('./uploads/'+encodeURIComponent(f.name),{cache:'no-store'})).json();
   if(typeof d.file==='string'&&typeof d.caption==='string'&&Number.isSafeInteger(d.time)&&(!captions.has(d.file)||captions.get(d.file).time<d.time))captions.set(d.file,d)
  }catch{}
 }));
 return media.map(f=>{
  const d=captions.get(f.name)||{};
  return {kind:/\.(mp4|webm|mov)$/i.test(f.name)?'video':'image',name:f.name,title:String(d.title||'Asad Hayat Khan').slice(0,150),caption:(d.caption||'').slice(0,1200),createdAt:d.time||f.date,url:'./uploads/'+encodeURIComponent(f.name)};
 }).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
}

async function loadPosts(){
 const [fresh,old]=await Promise.all([fetch('https://asad-hayat-qawwali-media.talha-waheed-7178.chatgpt.site/posts',{cache:'no-store',credentials:'omit'}).then(r=>r.json()).catch(()=>[]),existingPosts().catch(()=>[])]);
 return [...(Array.isArray(fresh)?fresh:[]),...old];
}
