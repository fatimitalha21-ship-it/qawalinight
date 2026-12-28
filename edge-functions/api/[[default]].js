import { getStore } from "@edgeone/pages-blob";

const PART=8*1024*1024;
const MAX_BYTES=2*1024**3;
const enc=new TextEncoder();
const DEFAULT_USER="admin";
const ALLOWED = new Set(["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime"]);

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff", ...headers } });
}
function b64u(bytes) {
  let s=""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function unb64u(s) {
  const v=s.replace(/-/g,"+").replace(/_/g,"/"); const raw=atob(v + "=".repeat((4-v.length%4)%4));
  return Uint8Array.from(raw, c=>c.charCodeAt(0));
}
export async function onRequest({request,env={}}) {
  const store=getStore({name:"best-qawali-media",consistency:"strong"});
  const SESSION_SECRET=env.SESSION_SECRET||"";
  const DEFAULT_PASSWORD=env.ADMIN_PASSWORD||"";
  const connected=!!(env.PUBLISHER_TOKEN && /^https:\/\//.test(env.PUBLISHER_URL||""));
async function sign(value) {
  const key=await crypto.subtle.importKey("raw",enc.encode(SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value))));
}
async function makeSession(user) {
  const payload=b64u(enc.encode(JSON.stringify({u:user,exp:Date.now()+12*60*60*1000})));
  return payload+"."+await sign(payload);
}
function cookie(request,name) {
  const line=request.headers.get("Cookie")||"";
  const part=line.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return part ? decodeURIComponent(part.slice(name.length+1)) : "";
}
async function isAdmin(request) {
  if(SESSION_SECRET.length<32)return false; const token=cookie(request,"ah_admin"); if(!token) return false;
  const parts=token.split("."); if(parts.length!==2) return false;
  const expected=await sign(parts[0]); if(expected!==parts[1]) return false;
  try { const p=JSON.parse(new TextDecoder().decode(unb64u(parts[0]))); return p.u===DEFAULT_USER && p.exp>Date.now(); } catch(e) { return false; }
}
function cookieHeader(value,maxAge=43200) { return "ah_admin="+encodeURIComponent(value)+"; Path=/; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite=Strict"; }
async function rows() { return (await store.get("media/index.json",{type:"json"})) || []; }
async function saveRows(items) { await store.setJSON("media/index.json",items); }
async function passwordConfig() { return (await store.get("settings/admin.json",{type:"json"})) || null; }
async function hashPassword(password,saltText) {
  const salt=saltText ? unb64u(saltText) : crypto.getRandomValues(new Uint8Array(16));
  const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:150000,hash:"SHA-256"},key,256);
  return {salt:b64u(salt),hash:b64u(new Uint8Array(bits))};
}
async function verifyPassword(password,config) {
  if(!config || !config.passwordHash) return DEFAULT_PASSWORD.length>=12 && password===DEFAULT_PASSWORD;
  const h=await hashPassword(password,config.salt); return h.hash===config.passwordHash;
}
function originOK(request) {
  const origin=request.headers.get("Origin"); if(!origin) return true;
  try { return new URL(origin).host===new URL(request.url).host; } catch(e) { return false; }
}
function safeKey(key) { return typeof key==="string" && key.startsWith("uploads/") && !key.includes("..") && key.length<300; }


  const url=new URL(request.url); const path=url.pathname.replace(/\/+$/ ,"") || "/"; const method=request.method.toUpperCase();
  if(path.startsWith("/api/") && method!=="GET" && !originOK(request)) return json({error:"Request origin rejected."},403);

  if(path==="/api/me" && method==="GET") return json({authenticated:await isAdmin(request),connected});

  if(path==="/api/login" && method==="POST") {
    let body={}; try { body=await request.json(); } catch(e) { return json({error:"Invalid login details."},400); }
    const cfg=await passwordConfig(); const user=cfg?.username || DEFAULT_USER;
    if(SESSION_SECRET.length<32||(!cfg?.passwordHash&&DEFAULT_PASSWORD.length<12))return json({error:"Admin sign-in requires server configuration."},503); const good=body.username===user && await verifyPassword(String(body.password||""),cfg);
    if(!good) return json({error:"Username or password is incorrect."},401);
    const token=await makeSession(user);
    return json({ok:true},200,{"Set-Cookie":cookieHeader(token)});
  }

  if(path==="/api/logout" && method==="POST") return json({ok:true},200,{"Set-Cookie":cookieHeader("",0)});

  if(path==="/api/change-password" && method==="POST") {
    if(!await isAdmin(request)) return json({error:"Please sign in first."},401);
    let body={}; try { body=await request.json(); } catch(e) { return json({error:"Invalid request."},400); }
    const cfg=await passwordConfig();
    if(!await verifyPassword(String(body.current||""),cfg)) return json({error:"Current password is incorrect."},400);
    const next=String(body.next||""); if(next.length<8) return json({error:"New password must be at least 8 characters."},400);
    const h=await hashPassword(next); await store.setJSON("settings/admin.json",{username:cfg?.username||DEFAULT_USER,salt:h.salt,passwordHash:h.hash});
    return json({ok:true});
  }

  if(path==="/api/upload-url" && method==="POST") {
    if(!await isAdmin(request)) return json({error:"Please sign in first."},401);
    let body={}; try { body=await request.json(); } catch(e) { return json({error:"Invalid upload request."},400); }
    const mime=String(body.contentType||""); const size=Number(body.size||0);
    if(!ALLOWED.has(mime)) return json({error:"Only JPG, PNG, WebP, GIF, MP4, MOV and WebM are allowed."},415);
    if(!Number.isSafeInteger(size) || size<=0 || size>MAX_BYTES) return json({error:"Choose a file up to 2 GiB."},413);
    const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"})[mime];
    const part=body.part;
    if(!Number.isInteger(part)||part<0||part>=Math.ceil(size/PART))return json({error:"Invalid part."},400);
    const key=part===0?"uploads/"+crypto.randomUUID()+"."+ext:body.key;
    if(!safeKey(key)||!/^uploads\/[a-f0-9-]{36}\.[a-z0-9]+$/.test(key)||!key.endsWith("."+ext))return json({error:"Invalid upload."},400);
    const signed=await store.createUploadUrl(key+"-"+part,{expireSeconds:900,contentType:mime});
    return json({url:signed.url,key});
  }
  if(path==="/api/register" && method==="POST") {
    if(!await isAdmin(request)) return json({error:"Please sign in first."},401);
    const body=await request.json();
    const {key,size,mimeType}=body;
    if(!safeKey(key)||!ALLOWED.has(mimeType)||!Number.isSafeInteger(size)||size<=0||size>MAX_BYTES)return json({error:"Invalid upload."},400);
    const parts=Math.ceil(size/PART);
    const last=await store.get(key+"-"+(parts-1),{type:"blob"});
    if(!last||last.size!==size-(parts-1)*PART)return json({error:"Final part missing. Retry upload."},409);
    const items=await rows();
    if(items.some(i=>i.key===key))return json({error:"Already published."},409);
    const item={id:crypto.randomUUID(),key,parts,kind:mimeType.startsWith("image/")?"image":"video",mimeType,title:String(body.title||"Asad Hayat Khan").slice(0,150),caption:String(body.caption||"").slice(0,1200),size,createdAt:new Date().toISOString(),url:"/api/media-file?key="+encodeURIComponent(key)};
    items.unshift(item); await saveRows(items);return json({ok:true,item});
  }
  if(path==="/api/schedule" && method==="POST"){
    if(!await isAdmin(request))return json({error:"Please sign in first."},401);
    if(!connected)return json({error:"Social accounts are not connected."},409);
    const {id,channel}=await request.json();
    const item=(await rows()).find(x=>x.id===id);
    if(!item||!["YouTube","Instagram","Facebook"].includes(channel)||channel==="YouTube"&&item.kind!=="video")return json({error:"Unsupported post."},400);
    const jobKey="jobs/"+id+"/"+channel;
    const prior=await store.get(jobKey,{type:"json"});
    if(prior)return json(prior);
    const publishAt=new Date(Date.now()+4*86400000).toISOString();
    try{
      const result=await fetch(env.PUBLISHER_URL,{method:"POST",redirect:"error",headers:{"Authorization":"Bearer "+env.PUBLISHER_TOKEN,"Content-Type":"application/json","Idempotency-Key":id+"-"+channel},body:JSON.stringify({channel,publishAt,title:item.title,caption:item.caption,mediaUrl:new URL(item.url,url.origin).href,mimeType:item.mimeType})});
      if(!result.ok)throw Error();
      const data=await result.json();
      if(!data.jobId||data.status!=="scheduled")throw Error();
      const job={jobId:String(data.jobId),publishAt,channel};
      await store.setJSON(jobKey,job);return json(job);
    }catch{return json({error:"Schedule unconfirmed. Check your publishing service before retrying."},502)}
  }
  if(path==="/api/media" && method==="GET") {
    const items=await rows(); return json(items.map(({id,kind,title,caption,createdAt,url})=>({id,kind,title,caption,createdAt,url})));
  }

  if(path==="/api/media-admin" && method==="GET") {
    if(!await isAdmin(request)) return json({error:"Please sign in first."},401);
    const items=await rows();
    if(connected)await Promise.all(items.map(async x=>{x.jobs=(await Promise.all(["YouTube","Instagram","Facebook"].map(c=>store.get("jobs/"+x.id+"/"+c,{type:"json"})))).filter(Boolean)}));
    return json({items,connected});
  }

  if(path==="/api/delete" && method==="POST") {
    if(!await isAdmin(request)) return json({error:"Please sign in first."},401);
    let body={}; try { body=await request.json(); } catch(e) { return json({error:"Invalid request."},400); }
    const items=await rows(); const found=items.find(x=>x.id===body.id);
    if(!found) return json({error:"Item not found."},404);
    if(safeKey(found.key)){
      if(found.parts){for(let n=0;n<found.parts;n++)await store.delete(found.key+"-"+n)}
      else await store.delete(found.key);
    }
    await saveRows(items.filter(x=>x.id!==body.id)); return json({ok:true});
  }

  if(path==="/api/media-file" && method==="GET") {
    const key=url.searchParams.get("key")||""; if(!safeKey(key)) return new Response("Not found",{status:404});
    const item=(await rows()).find(x=>x.key===key); if(!item) return new Response("Not found",{status:404});
    if(item.parts){
      const total=item.size,range=request.headers.get("range");
      let start=0,end=total-1;
      const headers={"Content-Type":item.mimeType,"Accept-Ranges":"bytes","X-Content-Type-Options":"nosniff","Cache-Control":"public,max-age=300"};
      if(range){
        const m=/^bytes=(\d*)-(\d*)$/.exec(range);
        if(!m||!(m[1]||m[2]))return new Response(null,{status:416});
        start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2]));
        if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
        if(start>end)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+total}});
        headers["Content-Range"]="bytes "+start+"-"+end+"/"+total;
      }
      headers["Content-Length"]=String(end-start+1);
      let n=Math.floor(start/PART);
      const stream=new ReadableStream({async pull(controller){
        const offset=n*PART;
        const buf=await store.get(key+"-"+n,{type:"arrayBuffer"});
        if(!buf||buf.byteLength!==Math.min(PART,total-offset))throw Error("Missing part");
        controller.enqueue(new Uint8Array(buf,Math.max(0,start-offset),Math.min(end+1,offset+PART)-Math.max(start,offset)));
        if(++n*PART>end)controller.close();
      }});
      return new Response(stream,{status:range?206:200,headers});
    }
    const blob=await store.get(key,{type:"blob"}); if(!blob) return new Response("Not found",{status:404});
    const bytes=await blob.arrayBuffer(); const total=bytes.byteLength; const headers={"Content-Type":item.mimeType||"application/octet-stream","Accept-Ranges":"bytes","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"};
    const range=request.headers.get("Range");
    if(range) {
      const m=/bytes=(\d*)-(\d*)/.exec(range); if(!m) return new Response(null,{status:416});
      let start=m[1]?Number(m[1]):0; let end=m[2]?Number(m[2]):total-1;
      if(!m[1] && m[2]) { const suffix=Number(m[2]); start=Math.max(0,total-suffix); end=total-1; }
      if(start>=total || end<start) return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+total}});
      end=Math.min(end,total-1); headers["Content-Range"]="bytes "+start+"-"+end+"/"+total; headers["Content-Length"]=String(end-start+1);
      return new Response(bytes.slice(start,end+1),{status:206,headers});
    }
    headers["Content-Length"]=String(total); return new Response(bytes,{status:200,headers});
  }

  return json({error:"Not found."},404);
}
