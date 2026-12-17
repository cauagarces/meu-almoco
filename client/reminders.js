// Shared by the page and service worker. An empty push wakes the worker.
// Alert content, preferences and the duplicate check stay on this device.
async function reminderStore(update,key="plan"){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('meal-notifications',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('current')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('current','readwrite'),store=tx.objectStore('current')
   let answer
   const read=store.get(key)
   read.onsuccess=()=>{
    const [next,value]=update(read.result)
    if(next!==undefined)store.put(next,key)
    answer=value
   }
   tx.oncomplete=()=>{db.close();resolve(answer)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
async function claimReminder(start,n){
 return reminderStore(plan=>{
  if(!plan||plan.start!==start)return [undefined,true]
  if(plan.seen.includes(n))return [undefined,false]
  plan.seen.push(n)
  return [plan,true]
 })
}

function returnText(start,time){
 const departure=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Fortaleza',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(start)
 return 'Você saiu às '+departure+'. Bata o ponto às '+time+'.'
}

// RFC 8291. Only the encrypted wake-up marker leaves the browser.
// Never send the subscription's authentication secret to the scheduler.
async function sealReminder(sub,marker){
 const subtle=crypto.subtle
 const concat=(...parts)=>Uint8Array.from(parts.flatMap(p=>Array.from(new Uint8Array(p))))
 const bytes=s=>new TextEncoder().encode(s)
 const curve={name:'ECDH',namedCurve:'P-256'}
 const ua=sub.getKey('p256dh'),auth=sub.getKey('auth')
 const peer=await subtle.importKey('raw',ua,curve,false,[])
 const sender=await subtle.generateKey(curve,true,['deriveBits'])
 const pub=await subtle.exportKey('raw',sender.publicKey)
 const shared=await subtle.deriveBits({name:'ECDH',public:peer},sender.privateKey,256)
 const derive=async(key,salt,info,length)=>{
  const base=await subtle.importKey('raw',key,'HKDF',false,['deriveBits'])
  return subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},base,length)
 }
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const ikm=await derive(shared,auth,concat(bytes('WebPush: info\0'),ua,pub),256)
 const cek=await derive(ikm,salt,bytes('Content-Encoding: aes128gcm\0'),128)
 const nonce=await derive(ikm,salt,bytes('Content-Encoding: nonce\0'),96)
 const key=await subtle.importKey('raw',cek,'AES-GCM',false,['encrypt'])
 const data=await subtle.encrypt({name:'AES-GCM',iv:nonce},key,concat(bytes(marker),[2]))
 return btoa(String.fromCharCode(...concat(salt,[0,0,16,0,65],pub,data)))
}
async function pushPackets(sub,end,extra){
 const markers=end?[...new Set([10,5,0,extra])]:['test']
 try{
  return Object.fromEntries(await Promise.all(markers.map(async n=>[n,await sealReminder(sub,end?end+'/'+n:'test')])))
 }catch{return {}}
}
async function releaseReminder(start,n){
 return reminderStore(plan=>{
  if(plan?.start!==start)return [undefined]
  plan.seen=plan.seen.filter(x=>x!==n)
  return [plan]
 })
}
