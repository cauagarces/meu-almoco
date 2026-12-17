import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {generateKeyPairSync,verify} from 'node:crypto'
import worker from './dist/server/index.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_reminders.sql','utf8'))
db.exec(readFileSync('drizzle/0001_test_results.sql','utf8'))
db.exec(readFileSync('drizzle/0002_push_packet.sql','utf8'))
const DB={prepare(sql){
 const s=db.prepare(sql)
 return {bind(...args){return {run:()=>s.run(...args),first:()=>s.get(...args),all:()=>({results:s.all(...args)})}},first:()=>s.get()}
},batch:q=>q.map(x=>x.all())}
const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const env={DB,PUSH_VAPID:JSON.stringify(keys.privateKey.export({format:'jwk'}))}
const M=60000,base=Math.floor(Date.now()/M)*M
let now=base
Date.now=()=>now
const call=(path,data)=>worker.fetch(new Request('https://example.test/'+path,data?{method:'POST',headers:{'content-type':'application/json','x-meal':'1'},body:JSON.stringify(data)}:{}),env)
const wake=async()=>assert.equal((await call('api/despertar')).status,200)
const config=async()=>await (await call('api/push')).json()
const pending=()=>db.prepare('SELECT COUNT(*) AS n FROM reminders').get().n
const api=data=>call('api/push',data)
const sent=[]
globalThis.fetch=async(url,opt)=>{
 const [h,p,s]=opt.headers.authorization.split(' ')[1].split(',')[0].slice(2).split('.')
 assert(verify('sha256',Buffer.from(h+'.'+p),{key:keys.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url')))
 assert.equal(JSON.parse(Buffer.from(p,'base64url')).aud,new URL(url).origin)
 sent.push([url,now])
 return new Response('',{status:201})
}
for(const path of ['','index.html','app.js','sw.js','app.webmanifest','reminders.js','almoco192.png','almoco512.png','maskable.png'])assert.equal((await call(path)).status,200)
const a={endpoint:'https://fcm.googleapis.com/fcm/send/test:example',end:base+20*M,extra:5}
assert.equal((await api(a)).status,503)
now=base+33000;await wake();now=base+M+4000;await wake()
assert.equal((await config()).ready,true)
assert.equal((await api({...a,endpoint:'https://example.com'})).status,400)
assert.equal((await api(a)).status,200)
await api(a);assert.equal(pending(),3)
const b={...a,endpoint:'https://web.push.apple.com/test'}
await api(b);assert.equal(pending(),6)
await api({...b,cancel:true});assert.equal(pending(),3)
await api({...a,end:base+16*M,extra:3});assert.equal(pending(),4)
for(let i=2;i<=18;i++){now=base+i*M;await wake();await wake()}
assert.deepEqual(sent.map(([url,t])=>[url,(t-base)/M]),[6,11,13,16].map(n=>[a.endpoint,n]))
assert.equal(pending(),0)
now+=3*M;assert.equal((await config()).ready,false)
console.log('PASS assets, schedule health, VAPID, duplicate, custom, edit, cancel, cleanup')
// Simulate the short worker delay and the independent minute sweep.
await wake();now+=M;await wake()
const meal={...a,end:now+20*M}
assert.equal((await api(meal)).status,200)
const trial={endpoint:a.endpoint,test:true}
const mark=now
const timer=globalThis.setTimeout
let background
globalThis.setTimeout=(fn,ms)=>{now+=ms;fn()}
const request=new Request('https://example.test/api/push',{method:'POST',headers:{'content-type':'application/json','x-meal':'1'},body:JSON.stringify(trial)})
const response=await worker.fetch(request,env,{waitUntil:p=>{background=p}})
await background
globalThis.setTimeout=timer
assert.equal(response.status,200)
assert.equal(sent.at(-1)[1],mark+30000)
assert.equal(pending(),3)
assert.equal((await api(trial)).status,200)
assert.equal((await api(trial)).status,409)
await api(meal)
assert.equal(pending(),4)
now+=M;await wake()
assert.equal(pending(),3)
assert.equal(sent.length,6)
assert.equal((await call('qr.png')).headers.get('Content-Type'),'image/png')
const {runInNewContext}=await import('node:vm')
const code=readFileSync('client/reminders.js','utf-8')
assert.equal(runInNewContext(code+"\nreturnText(Date.parse('2026-12-17T15:00:00Z'),'13:36')"),'Você saiu às 12:00. Bata o ponto às 13:36.')
let out=[],push,stored={test:{after:now-100,expires:now+5000},plan:null}
const ctx={importScripts(){},self:{addEventListener:(name,fn)=>push=fn,registration:{showNotification:async(...x)=>out.push(x)}},clients:{matchAll:async()=>[]},Date}
runInNewContext(code+'\n'+readFileSync('client/sw.js','utf8'),ctx)
ctx.reminderStore=async(fn,key='plan')=>{const [value,result]=fn(stored[key]);if(value!==undefined)stored[key]=value;return result}
const fire=async()=>{let done;push({waitUntil:p=>done=p});await done}
await fire();await fire();assert.equal(out.length,1)
assert.equal(out[0][0],'Teste do Meu Almoço')
stored.plan={start:now-91*M,end:now+5*M,seen:[],time:'13:36',extra:5}
await fire();await fire();assert.equal(out.length,2)
assert.match(out[1][1].body,/Você saiu às .*Bata o ponto às 13:36/)
console.log('PASS 30s, fallback, QR, notification body, duplicate test and real alerts')
const status=async due=>(await (await api({endpoint:a.endpoint,status:due})).json()).result
assert.equal(await status(mark+60000),'accepted')
assert.equal(await status(mark+61000),'unknown')
let attempts=0
globalThis.fetch=async(url,opt)=>{
 assert.equal(opt.body.length,0)
 return new Response(null,{status:++attempts===1?503:201})
}
const retry=await (await api(trial)).json()
now+=M;await wake()
assert.equal(attempts,2)
assert.equal(await status(retry.due),'accepted')
for(const [code,outcome] of [[410,'expired'],[403,'failed']]){
 globalThis.fetch=async()=>new Response(null,{status:code})
 const {due}=await (await api(trial)).json()
 now+=M;await wake()
 assert.equal(await status(due),outcome)
}
assert.equal(stored.testShown>0,true)
console.log('PASS test feedback, retry, expiry and rejection')
const client=readFileSync('client/app.js','utf8')
const tipContext={Date,M,body:{classList:{toggle(){},remove(){}}},dateFmt:{format:()=> 'segunda'},lastDay:1,day:()=>1,fmt:{format:()=>''},hm:t=>new Date(t).toISOString().slice(11,16)}
tipContext.previousMeal=runInNewContext('('+client.slice(client.indexOf('function previousMeal'),client.indexOf("$('review').onclick"))+')',tipContext)
const elements={}
tipContext.$=id=>elements[id]??={}
const render=runInNewContext('('+client.slice(client.indexOf('function tick()'),client.indexOf(" if(past){"))+'})',tipContext)
now=Date.UTC(2026,11,17,12)
tipContext.r={start:now,end:now+96*M}
render()
assert.equal(elements.alarmTip.hidden,false)
assert.equal(elements.alarmTime.textContent,'13:36')
tipContext.r.end+=5*M
render()
assert.equal(elements.alarmTime.textContent,'13:41')
now=tipContext.r.end
render()
assert.equal(elements.alarmTip.hidden,true)
tipContext.r=null
render()
assert.equal(elements.alarmTip.hidden,true)
console.log('PASS alarm tip, correction, deadline, reset')
// A stale lunch must not hide today's entry field, including after midnight.
tipContext.renderHistory=()=>{}
tipContext.day=t=>Math.floor(t/86400000)
tipContext.r={start:now-1440*M,end:now-1344*M}
render()
assert.equal(elements.idle.hidden,false)
assert.equal(elements.past.hidden,false)
assert.equal(elements.actions.hidden,true)
tipContext.r={start:Date.UTC(2026,11,17,23),end:Date.UTC(2026,11,18,0,36)}
now=Date.UTC(2026,11,18,0,15)
render()
assert.equal(elements.active.hidden,false)
assert.equal(elements.past.hidden,true)
console.log('PASS previous day and overnight lunch')
// Interoperate with a separately implemented receiver.
const {createECDH,hkdfSync,randomBytes,createDecipheriv}=await import('node:crypto')
const ua=createECDH('prime256v1'),receiverKey=ua.generateKeys(),secret=randomBytes(16)
const packetsFor=runInNewContext(code+'\npushPackets',{crypto,TextEncoder,btoa})
const testSub={getKey:name=>name==='auth'?secret:receiverKey}
function decrypt(data){
 const b=Buffer.from(data)
 assert.equal(b.readUInt32BE(16),4096)
 assert.equal(b[20],65)
 const pub=b.subarray(21,86),salt=b.subarray(0,16)
 const ikm=hkdfSync('sha256',ua.computeSecret(pub),secret,Buffer.concat([Buffer.from('WebPush: info\0'),receiverKey,pub]),32)
 const derive=(name,len)=>Buffer.from(hkdfSync('sha256',ikm,salt,'Content-Encoding: '+name+'\0',len))
 const dec=createDecipheriv('aes-128-gcm',derive('aes128gcm',16),derive('nonce',12))
 dec.setAuthTag(b.subarray(-16))
 const plain=Buffer.concat([dec.update(b.subarray(86,-16)),dec.final()])
 assert.equal(plain.at(-1),2)
 return plain.subarray(0,-1).toString()
}
await wake();now+=M;await wake()
const end=now+11*M, got=[]
const packets=await packetsFor(testSub,end,5)
assert.equal(Object.keys(packets).length,3)
let drop=true
globalThis.fetch=async(url,opt)=>{
 if(drop){drop=false;throw new TypeError('offline')}
 assert.equal(opt.headers['Content-Encoding'],'aes128gcm')
 got.push(decrypt(opt.body))
 return new Response(null,{status:201})
}
await api({...a,end,packets})
await api({...trial,packets:await packetsFor(testSub)})
for(let i=0;i<11;i++){now+=M;await wake()}
assert.deepEqual(got.sort(),['test',end+'/10',end+'/5',end+'/0'].sort())
stored.plan={start:end-96*M,end,seen:[],time:'00:27',extra:5}
const receive=async marker=>{let done;push({data:{text:()=>marker},waitUntil:p=>done=p});await done}
const before=out.length
for(const n of [10,5,0]){
 now=end-n*M
 await receive((end-60000)+'/'+n)
 await receive(end+'/'+n)
 await receive(end+'/'+n)
}
assert.equal(out.length,before+3)
console.log('PASS encrypted test, retry, 10/5/return, stale and duplicate suppression')
