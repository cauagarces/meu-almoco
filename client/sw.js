importScripts('./reminders.js')
const cache='auge-v24'
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['./','./index.html','./qr.png','./app.js','./reminders.js','./app.webmanifest','./almoco192.png','./almoco512.png','./maskable.png'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('auge-v')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET'&&!new URL(e.request.url).pathname.startsWith('/api/'))e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request)))}
self.onnotificationclick=e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(list=>list[0]?.focus()||clients.openWindow('./')))}
self.addEventListener('push',event=>event.waitUntil((async()=>{
 const marker=event.data?.text()||''
 const test=marker&&marker!=='test'?null:await reminderStore(t=>{
  const now=Date.now()
  if(!t||(!marker&&now<t.after))return [undefined,null]
  return [null,now<t.expires?t:null]
 },'test')
 if(test){
  const options={body:'Seu celular recebeu o aviso de teste.',icon:'almoco192.png',tag:'meal-test'}
  if(!test.sound&&!test.buzz)options.silent=true
  else options.vibrate=test.buzz?[180]:[]
  await self.registration.showNotification('Teste do Meu Almoço',options)
  await reminderStore(()=>[Date.now()],'testShown')
  for(const w of await clients.matchAll({type:'window'}))w.postMessage('testShown')
 }
 if(marker==='test')return
 const p=await reminderStore(plan=>[undefined,plan])
 if(!p)return
 const left=p.end-Date.now()
 const times=[0,5,10,p.extra].sort((a,b)=>a-b)
 const n=marker?times.find(m=>marker===p.end+'/'+m&&left<=m*60000+3000&&left>(m-1)*60000):times.find(m=>left<=m*60000&&left>(m-1)*60000)
 if(n===undefined||!await claimReminder(p.start,n))return
 const visible=(await clients.matchAll({type:'window'})).some(w=>w.visibilityState==='visible')
 const title=!n?'Hora de bater o ponto!':n===1?'Falta 1 minuto para voltar':'Faltam '+n+' minutos para voltar'
 const options={tag:'auge-'+p.start+'-'+n,icon:'almoco192.png',body:returnText(p.start,p.time)}
 if(visible||(!p.sound&&!p.buzz))options.silent=true
 else if(p.buzz)options.vibrate=n?[180]:[900,200,900,200,900]
 else options.vibrate=[]
 try{await self.registration.showNotification(title,options)}
 catch{
  try{await self.registration.showNotification(title,{body:options.body,tag:options.tag,silent:!!options.silent})}
  catch{await releaseReminder(p.start,n)}
 }
})()))
