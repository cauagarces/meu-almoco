const M=60000
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}})
const fail=n=>json({ok:false},n)
const enc=new TextEncoder()
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const unpack=x=>Uint8Array.from(atob(x.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const pub=k=>b64([4,...unpack(k.x),...unpack(k.y)])
const encode=x=>b64(enc.encode(JSON.stringify(x)))
function endpoint(raw){
 try{
  if(typeof raw!=='string'||raw.length>2048)return false
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.search)return false
  return (u.hostname==='fcm.googleapis.com'&&/^\/(fcm\/send|wp)\/[\w:-]+$/.test(u.pathname))||
   (u.hostname==='updates.push.services.mozilla.com'&&/^\/wpush\/v[12]\/[\w-]+$/.test(u.pathname))||
   (u.hostname==='web.push.apple.com'&&/^\/[\w-]+$/.test(u.pathname))||
   (/^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname)&&u.pathname.startsWith('/w/'))
 }catch{return false}
}
async function auth(k,aud,site){
 const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:k.x,y:k.y,d:k.d},{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const raw=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud,exp:Math.floor(Date.now()/1000)+3600,sub:site})
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(raw))
 return 'vapid t='+raw+'.'+b64(new Uint8Array(sig))+', k='+pub(k)
}
async function ready(db,now){
 const row=await db.prepare('SELECT * FROM heartbeat WHERE id=1').first()
 return !!row&&row.previous>0&&now-row.last<95000&&row.last-row.previous<=95000
}
async function wake(db,k,now,site){
 // Claim each pending reminder only once, even on overlapping scheduler requests.
 const [pulse,,jobs]=await db.batch([
 db.prepare('INSERT INTO heartbeat VALUES(1,?,0) ON CONFLICT(id) DO UPDATE SET previous=last,last=excluded.last WHERE excluded.last/60000 > last/60000 RETURNING last').bind(now),
 db.prepare('DELETE FROM reminders WHERE due<=?').bind(now-M),
 db.prepare('DELETE FROM reminders WHERE due<=? AND (SELECT last FROM heartbeat WHERE id=1)=? RETURNING id,endpoint,due,packet').bind(now,now)])
 await db.prepare('DELETE FROM test_results WHERE due<?').bind(now-30*M).run()
 return deliver(jobs.results,k,db,site)
}
async function deliver(rows,k,db,site){
 const tokens=new Map()
 let failed=0
 const send=async job=>{
  let stage='signature',result='failed',provider='other'
  try{
   const aud=new URL(job.endpoint).origin
   provider=aud==='https://fcm.googleapis.com'?'fcm':'other'
   if(!tokens.has(aud))tokens.set(aud,auth(k,aud,site))
   const authorization=await tokens.get(aud)
   stage='network'
   let payload=job.packet?unpack(job.packet):null
   for(let attempt=0;attempt<2;attempt++){
    const ttl=Math.floor((job.due+M-Date.now())/1000)
    if(ttl<1){stage='expired';break}
    const headers={authorization,TTL:String(ttl),Urgency:'high'}
    if(payload){headers['Content-Encoding']='aes128gcm';headers['Content-Type']='application/octet-stream'}
    let res
    try{
     res=await fetch(job.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),headers,body:payload||new Uint8Array(0)})
    }catch(e){
     if(!attempt&&ttl>5)continue
     throw e
    }
    stage='http-'+res.status
    await res.body?.cancel().catch(()=>{})
    if(res.ok){result='accepted';break}
    if([404,410].includes(res.status)){result='expired';break}
    if(!attempt&&payload&&[400,413,415].includes(res.status)){payload=null;continue}
    if(attempt||![429,500,502,503,504].includes(res.status))break
    const delay=Math.max(1,Number(res.headers.get('Retry-After')||1))
    if(!(delay<=2&&delay<ttl))break
    await new Promise(resolve=>setTimeout(resolve,delay*1000))
   }
  }catch(e){stage+='-'+(['TypeError','TimeoutError','DataError','NotSupportedError'].includes(e.name)?e.name:'error')}
  if(result!=='accepted'){failed++;console.warn('push',provider,stage)}
  if(job.id.startsWith('test:')){
   await db.prepare('INSERT OR REPLACE INTO test_results VALUES(?,?,?)').bind(job.id,job.due,result==='failed'?result+':'+stage:result).run()
  }
 }
 for(let i=0;i<rows.length;i+=6)await Promise.all(rows.slice(i,i+6).map(send))
 if(failed)console.warn('Falhas de entrega Web Push',failed)
 return json({ok:true})
}
async function scheduleTest(db,key,url,now,ctx,status,packet=null,site){
 const id='test:'+b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(url))))
 if(status){
  const last=await db.prepare('SELECT due,result FROM test_results WHERE id=? AND due=?').bind(id,status).first()
  const [result,reason]=(last?.result||'unknown').split(':')
  return json({ok:true,result,reason})
 }
 const due=now+30000
 const row=await db.prepare('INSERT OR IGNORE INTO reminders(id,endpoint,due,packet) VALUES(?,?,?,?) RETURNING due').bind(id,url,due,packet).first()
 if(!row)return fail(409)
 // Keep 11 seconds of the 30-second background window for push delivery.
 // The normal minute sweep can claim the same row if this worker stops.
 if(ctx?.waitUntil){
  await new Promise(resolve=>setTimeout(resolve,11000))
  ctx.waitUntil((async()=>{
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,due-Date.now())))
   const job=await db.prepare('DELETE FROM reminders WHERE id=? AND due=? RETURNING id,endpoint,due,packet').bind(id,due).first()
   if(job)await deliver([job],key,db,site)
  })())
 }
 return json({ok:true,due})
}
async function api(req,env,path,ctx){
 if(!env.PUSH_VAPID||!env.DB)return fail(503)
 const key=JSON.parse(env.PUSH_VAPID),db=env.DB,now=Date.now(),site=env.VAPID_SUBJECT||new URL(req.url).origin
 if(path==='/api/despertar'&&req.method==='GET')return wake(db,key,now,site)
 if(path==='/api/push'&&req.method==='GET')return json({key:pub(key),ready:await ready(db,now)})
 if(path!=='/api/push'||req.method!=='POST'||req.headers.get('content-type')!=='application/json'||req.headers.get('x-meal')!=='1')return fail(403)
 if(Number(req.headers.get('content-length'))>4096)return fail(413)
 const data=await req.json().catch(()=>null)
 if(!data||!endpoint(data.endpoint))return fail(400)
 if(Number.isSafeInteger(data.status))return scheduleTest(db,key,data.endpoint,now,ctx,data.status)
 const packet=n=>{
  const v=data.packets?.[n]
  return typeof v==='string'&&/^[A-Za-z0-9+/]{136,180}={0,2}$/.test(v)&&v.length%4===0?v:null
 }
 if(data.test===true){
  if(!await ready(db,now))return fail(503)
  return scheduleTest(db,key,data.endpoint,now,ctx,null,packet('test'),site)
 }
 const clear=db.prepare("DELETE FROM reminders WHERE endpoint=? AND id NOT LIKE 'test:%'").bind(data.endpoint)
 if(data.cancel===true){await clear.run();return json({ok:true})}
 const {end,extra}=data
 if(!Number.isSafeInteger(end)||end%M||end<=now||end>now+26*60*M||!Number.isInteger(extra)||extra<0||extra>30)return fail(400)
 if(!await ready(db,now))return fail(503)
 const due=[...new Set([10,5,0,extra])].map(n=>end-n*M).filter(t=>t>now)
 await db.batch([clear,...due.map(t=>db.prepare('INSERT INTO reminders(id,endpoint,due,packet) VALUES(?,?,?,?)').bind(crypto.randomUUID(),data.endpoint,t,packet((end-t)/M)))])
 return json({ok:true})
}
export default {async fetch(request,env,ctx){
 const path=new URL(request.url).pathname
 if(path.startsWith('/api/')){
  try{return await api(request,env,path,ctx)}catch{return fail(503)}
 }
 const file=files[path==='/'?'/index.html':path]
 if(!file)return fail(404)
 const [type,encoded]=file
 return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),{headers:{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}})
}}
