const $=id=>document.getElementById(id), body=document.body, M=60000,D=96*M
const paths={checkmark:'M4 12l5 5L20 6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14m0 3v.1',calendar:'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18M7 15h2m4 0h2',gear:'M10 2h4l.6 2.6 2 .9L19 4l2 3-1.4 2.2.8 1.8 2 .5v3l-2.5.5-.9 1.8 1.2 2-2.6 2.2-2.1-1.4-1.8.6-.5 2H10l-.6-2-2-.9-2 1.2L3 18l1.4-2.3-.8-1.8-2-.5v-3l2.2-.6.8-2L3.4 6 6 3.5l2 1.1 1.6-.5zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',watch:'M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 14l3-4M9 2h6M19 7l2-2',go:'M4 2v6q0 3 3 3t3-3V2M7 2v20M19 22V2q-5 2-5 12h5',edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',sound:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5q6 7 0 14',moon:'M21 14A10 10 0 0 1 10 3a10 10 0 1 0 11 11Z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2'}
function icon(k,off=false){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+(off?'M2 2l20 20':'')+'"/></svg>'}
document.querySelectorAll('i').forEach(i=>i.outerHTML=icon(i.dataset.i))
const zone='America/Fortaleza',fmt=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'}),dateFmt=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,weekday:'long',day:'numeric',month:'long'})
const hm=t=>fmt.format(t).slice(0,5),day=t=>new Date(t-180*M).toISOString().slice(0,10),parse=(s,t)=>Date.parse(day(t)+'T'+s+':00-03:00')
function warn(s){$('notice').textContent=s}
function read(k){try{return JSON.parse(localStorage.getItem('auge:'+k))}catch{return null}}
function save(k,v){try{localStorage.setItem('auge:'+k,JSON.stringify(v))}catch{warn('Armazenamento indisponível. Mantenha esta página aberta.')}}
let r=read('meal'),prefs=read('prefs')||{sound:true,bell:true,dark:false},audio,reg,oldSeen,task
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(x=>reg=x).catch(()=>warn('Acesso offline indisponível neste navegador.'))
const media=matchMedia('(prefers-color-scheme: dark)')
function defaults(p){
 return {mode:p.dark?'dark':'light',volume:80,buzz:true,bell:true,lead:0,custom:3,size:'100',reduce:false,...p,alertVersion:1}
}
prefs=defaults(prefs)
const lead=()=>prefs.lead===-1?prefs.custom:prefs.lead
function setting(k,v){prefs[k]=v;save('prefs',prefs);paint();tick();syncPush()}
media.onchange=()=>paint()
$('gear').onclick=()=>{renderHistory();$('settings').showModal();$('settings').scrollTop=0}
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>{
 const d=b.closest('dialog')
 if(d.id!=='editor'||prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)return d.close()
 d.classList.add('leaving');setTimeout(()=>{d.classList.remove('leaving');d.close()},130)
})
for(const k of ['buzz'])$(k).onchange=()=>setting(k,$(k).checked)
$('volume').oninput=()=>{prefs.volume=+$('volume').value;$('level').textContent=prefs.volume+'%';save('prefs',prefs);if(master)master.gain.value=prefs.volume/100}
$('mode').onchange=()=>setting('mode',$('mode').value)
$('lead').onchange=()=>setting('lead',+$('lead').value)
$('custom').oninput=()=>{if($('custom').validity.valid)setting('custom',+$('custom').value)}
$('custom').onchange=()=>{$('custom').value=prefs.custom}
function controls(){
 document.documentElement.style.fontSize=prefs.size+'%'
 $('size').value=prefs.size;$('reduce').checked=prefs.reduce;body.classList.toggle('reduce',prefs.reduce)
 for(const k of ['mode','lead','volume','custom'])$(k).value=prefs[k]
 for(const k of ['buzz'])$(k).checked=prefs[k]
 $('customRow').hidden=prefs.lead!==-1
 $('level').textContent=prefs.volume+'%'
 $('sound').checked=prefs.sound
 syncPermission()
}
if(!navigator.vibrate){
 $('buzz').disabled=true;$('support').textContent='Vibração indisponível neste dispositivo ou navegador.'
}
const returnPattern=Array.from({length:17},(_,i)=>i%2?170:960)
let alarmTimeout
function stopReturn(){
 clearTimeout(alarmTimeout)
 $('stopAlarm').hidden=true
 silence()
 navigator.vibrate?.(0)
}
$('stopAlarm').onclick=()=>{stopReturn();if(r)reg?.getNotifications?.({tag:'auge-'+r.start+'-0'}).then(all=>all.forEach(n=>n.close())).catch(()=>{})}
function startReturn(){
 notify(0)
 ring()
 if(!document.hidden||!prefs.bell||window.Notification?.permission!=='granted'||!reg)vibrate(returnPattern)
 if(master&&prefs.volume||prefs.buzz&&navigator.vibrate){
  $('stopAlarm').hidden=false
  clearTimeout(alarmTimeout)
  alarmTimeout=setTimeout(()=>{$('stopAlarm').hidden=true},10000)
 }
}
function vibrate(pattern){if(prefs.buzz)navigator.vibrate?.(pattern)}
let master,testing=false,stopTimer
function silence(){
 if(testing)navigator.vibrate?.(0);clearTimeout(stopTimer);master?.disconnect();master=null;testing=false;$('test').textContent='Testar som e vibração'
}
$('settings').onclose=()=>{if(testing)silence()}
function ring(test=false,short=false){
 if(!test&&!prefs.sound)return
 silence()
 const msg=test?$('audioMsg'):$('notice')
 msg.textContent=''
 if(!audio||audio.state!=='running'){msg.textContent='Áudio bloqueado. Toque na página e confira as permissões de som.';return}
 if(test){testing=true;$('test').textContent='Parar teste';if(!prefs.volume)msg.textContent='Aumente o volume para ouvir o teste.'}
 master=audio.createGain();master.gain.value=prefs.volume/100;master.connect(audio.destination)
 const notes=short?[660,880]:Array(10).fill([660,880,1100]).flat()
 const origin=audio.currentTime
 notes.forEach((f,i)=>{let o=audio.createOscillator(),g=audio.createGain(),t=origin+i*.32+Math.floor(i/6)*.1;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.36,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.31);o.connect(g).connect(master);o.start(t);o.stop(t+.32)})
 stopTimer=setTimeout(silence,short?660:10000)
}
$('test').onclick=async()=>{
 if(testing)return silence()
 unlock()
 try{await Promise.race([audio.resume(),new Promise(resolve=>setTimeout(resolve,450))])}catch{}
 if(!$('settings').open)return
 const sound=prefs.sound&&prefs.volume>0
 if(sound)ring(true)
 else $('audioMsg').textContent=''
 if(prefs.buzz&&navigator.vibrate){
 navigator.vibrate([180,100,240])
 if(!testing){testing=true;$('test').textContent='Parar teste';stopTimer=setTimeout(silence,600)}
 }else if(!sound)$('audioMsg').textContent='Ative o som com volume acima de zero ou a vibração para testar.'

}
let promptInstall
const standalone=matchMedia('(display-mode: standalone)')
function installation(){ $('quickInstall').hidden=$('install').hidden=!!(navigator.standalone||standalone.matches||read('installed')&& !promptInstall);if($('install').hidden)$('help').hidden=true }
installation();standalone.onchange=installation
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstall=e;save('installed',false);installation()})
window.addEventListener('appinstalled',()=>{promptInstall=null;save('installed',true);installation()})
$('quickInstall').onclick=async()=>{
 if(promptInstall){
  const p=promptInstall;promptInstall=null
  try{await p.prompt();await p.userChoice;return}catch{}
 }
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 $('installSteps').textContent=ios?'Abra o site no Safari, toque em Compartilhar, escolha “Adicionar à Tela de Início” e toque em “Adicionar”.':/Android/.test(navigator.userAgent)?'Abra o site no Chrome, toque nos três pontos ⋮ e escolha “Adicionar à tela inicial” ou “Instalar aplicativo”. Confirme para concluir.':'No Chrome ou Edge, procure a opção de instalar o aplicativo na barra de endereço ou no menu do navegador.'
 $('installInfo').showModal()
}
$('install').onclick=async()=>{
 if(!promptInstall){$('help').hidden=!$('help').hidden;$('help').scrollIntoView({block:'nearest'});return}
 const p=promptInstall;promptInstall=null
 try{await p.prompt();await p.userChoice}catch{$('help').hidden=false}
}
let lastDay
function list(){
 const cutoff=day(Date.now()-6*86400000),all=read('history')||[]
 const rows=all.filter(x=>day(x.start)>=cutoff).sort((a,b)=>b.start-a.start)
 if(rows.length!==all.length)save('history',rows)
 return rows
}
function archive(finished=true){
 if(!r)return
 const id=r.id||String(r.start)
 const rows=list().filter(x=>x.id!==id)
 if(day(r.start)>=day(Date.now()-6*86400000))rows.push({id,start:r.start,end:r.end,done:finished?Date.now():null})
 save('history',rows);reset()
}
function renderHistory(){
 const rows=list(),root=$('entries')
 root.textContent=rows.length?'':'Nenhum intervalo registrado nos últimos sete dias.'
 for(const b of document.querySelectorAll('.clear'))b.disabled=!rows.length
 for(const x of rows){
 const el=document.createElement('div');el.className='entry'
 const d=x.done?Math.floor(x.done/M)-Math.floor(x.end/M):null
 const label=d===null?'Registro incompleto':d===0?'No horário':d<0?'Antecipado · −'+Math.abs(d)+' min':'Após o horário · +'+d+' min'
 const date=new Date(x.start).toLocaleDateString('pt-BR',{timeZone:zone,weekday:'long',day:'2-digit',month:'2-digit'})
 el.innerHTML='<div class="row"><b>'+date+'</b><button class="remove" aria-label="Excluir registro de '+date+'">×</button></div><section>'+
 [['Saída',hm(x.start)],['Previsto',hm(x.end)],['Finalizado',x.done?hm(x.done):'—'],['Duração',x.done?duration(Math.max(0,Math.floor((x.done-x.start)/1000))):'—']].map(([k,v])=>'<div><small>'+k+'</small>'+v+'</div>').join('')+'</section><em style="--dot:'+(d===null?'#a4abb6':d===0?'#11a763':d<0?'#dfae00':'#e23939')+'">'+label+'</em>'
 el.querySelector('button').onclick=()=>dialog('Excluir registro?',date+' · Saída às '+hm(x.start),'Excluir',()=>{save('history',list().filter(y=>y.id!==x.id));renderHistory()})
 root.append(el)
 }
}
$('records').onclick=()=>{renderHistory();$('historyPanel').showModal();$('historyPanel').scrollTop=0}
document.querySelectorAll('.clear').forEach(b=>b.onclick=()=>dialog('Limpar histórico?','Todos os intervalos salvos serão excluídos. O almoço em andamento será mantido.','Limpar histórico',()=>{save('history',[]);renderHistory()}))
function alerts(left,old){
 const personal=lead(),key=r.start
 const due=[...new Set([0,5,10,personal])].sort((a,b)=>a-b).find(n=>left<=n*M)
 const seen=r.sent||[10,5,0].filter(n=>n>=r.stage)
 const ready=personal>0&&left>0&&left<=personal*M&&left>(personal-1)*M
 $('prepare').hidden=!ready
 if(ready&&$('prepare').textContent!=='Está na hora de se preparar para voltar!')$('prepare').textContent='Está na hora de se preparar para voltar!'
 $('early').textContent=personal&&r?'Aviso pessoal às '+hm(r.end-personal*M):''
 if(due===undefined||seen.includes(due))return
 const fire=()=>{
 if(!r||r.start!==key)return
 const stored=read('meal')
 if(stored&&(stored.start!==key||stored.id!==r.id))return
 if(stored?.sent?.includes(due)){r.sent=stored.sent;return}
 r.sent=[...new Set([...seen,...(stored?.sent||[]),due])]
 r.stage=due;r.state=due?'ativo':'retorno';save('meal',r)
 if(!due){if(left>-M){document.querySelectorAll('dialog[open]').forEach(d=>d.close());startReturn()}}
 else if(left>(due-1)*M){notify(due);if(!document.hidden||!prefs.bell||window.Notification?.permission!=='granted'||!reg)vibrate(180);if(due===personal&&![5,10].includes(due))ring(false,true)}
 }
 if(navigator.locks)navigator.locks.request('auge-alert',fire);else fire()
}

function paint(){
 prefs.dark=prefs.mode==='auto'?media.matches:prefs.mode==='dark'

 body.classList.toggle('dark',prefs.dark)
 controls()}
function toggle(k){prefs[k]=!prefs[k];save('prefs',prefs);paint()}

function unlock(){try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{})}catch{}}
document.addEventListener('click',unlock)
$('sound').onclick=()=>{unlock();silence();toggle('sound');syncPush();warn('')}
let feedbackTimer,asking=false
function message(text){
 clearTimeout(feedbackTimer)
 $('feedback').textContent=text;$('feedback').hidden=false
 feedbackTimer=setTimeout(()=>$('feedback').hidden=true,5500)
}
function permissionState(){
 const api=window.Notification
 return typeof api?.requestPermission==='function'?api.permission:'unsupported'
}
function syncPermission(){
 const state=permissionState()
 const blocked=state==='denied',unsupported=state==='unsupported'
 $('bell').checked=prefs.bell&&state==='granted'
 $('bell').disabled=asking||blocked||unsupported
 $('allow').disabled=asking
 $('permission').textContent=unsupported?'Notificações indisponíveis. Abra no navegador do celular. No iPhone, adicione o app à tela inicial pelo Safari e abra pelo ícone.':blocked?'O navegador bloqueou os avisos. Nas permissões deste site, permita notificações e volte aqui.':''
}
function offer(){
 if(!r||r.end<=Date.now()||!prefs.bell)return
 const state=permissionState()
 if(state==='granted'&&prefs.remote!==undefined)return
 if(state!=='default'&&state!=='granted')return
 if(state==='default'&&read('reminderChoice')==='off')return
 if(state==='granted'&&!pushConfig?.ready){
  if(!pushChecked)pendingInvite=r.id
  return
 }
 const both=prefs.remote!==false&&(!pushChecked||!!pushConfig?.ready)
 $('closedHint').hidden=!both
 $('pushNote').textContent=both?'O servidor recebe os horários e o endereço de notificação.':'Mantenha o app aberto para receber os avisos.'
 $('inviteTime').textContent=hm(r.end)
 $('invite').showModal()
}
function decline(){
 save('reminderChoice','later')
 $('invite').close()
}
$('skip').onclick=decline
$('invite').oncancel=e=>{e.preventDefault();decline()}
async function enable(){
 if(asking)return
 asking=true
 const both=$('invite').open&&!$('closedHint').hidden
 try{
 const state=permissionState()
 const result=state==='default'?await window.Notification.requestPermission():state
 save('reminderChoice',result)
 if(result==='granted'&&both){prefs.remote=true;save('pushAck',null)}
 setting('bell',result==='granted')
 const msg=result==='granted'?(both?'Ativando lembretes…':'Notificações ativadas. Mantenha o app aberto.'):result==='denied'?'Avisos bloqueados. Confira as permissões do site no navegador.':'Lembretes desativados. Você pode ativá-los em Avisos e alarmes.'
 if($('settings').open){if(result!=='denied')$('permission').textContent=msg}
 else message(msg)
 }catch{
 save('reminderChoice','unavailable')
 const err='Não foi possível ativar os lembretes. Confira as permissões do navegador.'
 if($('settings').open)$('audioMsg').textContent=err
 else message(err)
 }finally{
 asking=false;syncPermission();$('invite').close()
 }
}
$('allow').onclick=enable
$('bell').onchange=()=>{
 if($('bell').checked)return enable()
 prefs.remote=false;save('reminderChoice','off');setting('bell',false)
}
window.addEventListener('focus',syncPermission)
async function notify(n){
 if(!prefs.bell||!window.Notification||Notification.permission!=='granted')return
 const title=n===0?'Hora de bater o ponto!':n===1?'Falta 1 minuto para bater o ponto!':'Faltam '+n+' minutos para bater o ponto!',options={...(document.hidden&&(prefs.buzz||prefs.sound&&prefs.volume>0)?{vibrate:prefs.buzz?(n?[180]:returnPattern):[]}:{silent:true}),body:returnText(r.start,hm(r.end)),icon:'almoco192.png',tag:'auge-'+r.start+'-'+n}
 const start=r.start
 if(prefs.remote&&typeof claimReminder==='function'&&!await claimReminder(r.start,n).catch(()=>true))return
 try{if(reg)await reg.showNotification(title,options);else new Notification(title,options)}catch{if(prefs.remote)await releaseReminder(start,n).catch(()=>{});if(reg&&document.hidden)vibrate(n?180:returnPattern);warn('Este navegador não permite enviar o lembrete.')}}
const rule=window.location.origin
$('share').onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent('Meu Almoço '+rule),'_blank','noopener,noreferrer')
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(rule);$('copied').textContent='Link copiado!'}catch{$('copied').textContent='Selecione e copie este link: '+rule}}
$('guide').onclick=$('tutorial').onclick=()=>{$('how').showModal();$('how').scrollTop=0}
$('size').onchange=()=>setting('size',$('size').value)
$('reduce').onchange=()=>setting('reduce',$('reduce').checked)
$('restore').onclick=()=>dialog('Restaurar configurações?','Seu histórico e seu almoço atual serão mantidos.','Restaurar',()=>{prefs=defaults({dark:false,sound:true,bell:true});save('reminderChoice',null);save('prefs',prefs);paint();tick();syncPush()})
function dialog(q,d,b,fn){
 task=fn;$('question').textContent=q;$('detail').textContent=d;$('accept').textContent=b
 $('returnNote').hidden=b!=='Sim, já voltei'
 $('cancel').textContent=$('returnNote').hidden?'Cancelar':'Ainda estou almoçando'
 $('modal').showModal()
}
$('cancel').onclick=()=>$('modal').close()
$('action').onsubmit=e=>{e.preventDefault();$('modal').close();task()}
function focusMode(on){
 body.classList.toggle('focus',on);$('exit').hidden=!on;if(r)tick()
 if(on){document.documentElement.requestFullscreen?.().catch(()=>{});$('exit').focus({preventScroll:true});window.scrollTo(0,0)}
 else if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{})
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)focusMode(false)})
$('full').onclick=()=>focusMode(true)
$('exit').onclick=()=>{focusMode(false);$('full').focus()}
onkeydown=e=>{if(e.key==='Escape')focusMode(false)}
function reset(){
 stopReturn()
 const prefix='auge-'+r?.start+'-'
 reg?.getNotifications?.().then(all=>all.forEach(x=>{if(x.tag.startsWith(prefix))x.close()})).catch(()=>{})
 r=null;save('meal',null);syncPush();$('time').value='';warn('');focusMode(false);tick();$('punch').value='';$('invalid').textContent='';$('punch').setAttribute('aria-invalid','false');window.scrollTo(0,0)
}
function words(s){
 const parts=[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map((x,i)=>x?x+' '+['hora','minuto','segundo'][i]+(x===1?'':'s'):'').filter(Boolean)
 const end=parts.pop()||'0 segundos'
 return parts.length?parts.join(', ')+' e '+end:end
}
function remaining(s){return (s===1||s===60||s>=3600?'Falta ':'Faltam ')+words(s)}
function confirmText(){
 const t=Date.now(),left=Math.ceil((r.end-t)/1000)
 return 'Retorno previsto às '+hm(r.end)+'. Agora são '+hm(t)+'.'+(left>60?'\n\nAinda '+remaining(left).toLowerCase()+'. Deseja encerrar mesmo assim?':'')
}
$('finish').onclick=()=>dialog('Você já voltou do almoço?',confirmText(),'Sim, já voltei',()=>{archive();$('done').showModal()})
$('discard').onclick=()=>dialog('Cancelar este almoço?','A saída não será salva no histórico.','Sim, cancelar almoço',()=>{$('editor').close();reset()})
function previousMeal(meal,now){
 return !!meal&&day(meal.start)!==day(now)&&meal.end<=now&&(day(meal.end)!==day(now)||now-meal.end>60*M)
}
$('review').onclick=()=>{
 $('oldInfo').hidden=!$('oldInfo').hidden
 $('review').setAttribute('aria-expanded',String(!$('oldInfo').hidden))
 $('review').textContent=$('oldInfo').hidden?'Ver registro anterior':'Ocultar registro anterior'
}
function register(t,undo=true){
 if(!$('stopAlarm').hidden)stopReturn()
 if(!Number.isFinite(t)||day(t)!==day(r?.start??Date.now()))return warn('Confira o horário de saída.')
 const end=t+D,left=end-Date.now()
 warn('')
 if(r?.start!==t)r={id:r?.id||String(Date.now()),start:t,end,state:left<=0?'retorno':'ativo',undoUntil:undo?Date.now()+10000:0,sent:[0,5,10,lead()].filter(n=>left<n*M),stage:left<=0?0:left<=5*M?5:left<=10*M?10:96}
 save('meal',r);tick();syncPush();$('headline').focus({preventScroll:true});window.scrollTo(0,0)
 if(undo)offer();else message(left>0?'Saída atualizada. Ajuste também o despertador para '+hm(end)+'.':'Horário de saída atualizado.')
}

const field=$('time')
let editing=false
function parseField(input=field){
 let v=input.value.replace(':','')
 if(!/^\d{3,4}$/.test(v))return NaN
 v=v.padStart(4,'0')
 if(+v.slice(0,2)>23||+v.slice(2)>59)return NaN
 return parse(v.slice(0,2)+':'+v.slice(2),input===field?r?.start??Date.now():Date.now())
}
function checkTime(show=true,input=field){
 const t=parseField(input),err=!Number.isFinite(t)?'Esse horário não é válido. Digite um horário como 12:00.':''
 $(input===field?'error':'invalid').textContent=show?err:''
 $('preview').textContent=editing&&!err?'Seu novo horário de retorno será '+hm(t+D)+'.':''
 input.setAttribute('aria-invalid',String(show&&!!err))
 return err?null:t
}
function editor(edit){
 editing=edit;field.value=edit?hm(r.start):''
 $('editTitle').textContent=edit?'Corrigir horário de saída':'Que horas você saiu para almoçar?'
 $('original').textContent=edit?'Você informou que saiu às '+hm(r.start)+'. Ajuste os minutos abaixo.':'Exemplo: 12:00. Você também pode digitar 1200.'
 $('timeLabel').textContent=edit?'Ou digite o horário correto':'Horário de saída'
 $('submitTime').textContent=edit?'Salvar alteração':'Ver horário de volta'
 $('discard').hidden=document.querySelector('#editor .tools').hidden=!edit
 checkTime(false);$('editor').showModal();field.focus();field.select()
}

$('edit').onclick=()=>editor(true)
const punch=$('punch')
for(const input of [field,punch]){
 input.oninput=()=>{
 const v=input.value.replace(/\D/g,'').slice(0,4)
 const split=v.length===3&&Number(v.slice(0,2))>23?1:2
 input.value=v.length<3?v:v.slice(0,split)+':'+v.slice(split)
 checkTime(false,input)
 }
 input.onblur=()=>{const t=checkTime(input===field,input);if(t!==null)input.value=hm(t)}
}
$('entry').onsubmit=e=>{
 e.preventDefault()
 if(r&&!previousMeal(r,Date.now()))return
 const t=checkTime(true,punch)
 if(t===null){punch.focus();return}
 if(r)archive(false)
 punch.value=''
 register(t)
}
document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{
 const t=parseField()+Number(b.dataset.d)*M
 if(!Number.isFinite(t))return checkTime()
 if(day(t)!==day(r.start)){$('error').textContent='O ajuste precisa ficar no mesmo dia.';return}
 field.value=hm(t);checkTime()
})
$('manual').onsubmit=e=>{
 e.preventDefault();const t=checkTime()
 if(t===null){field.focus();return}
 $('editor').close();register(t,!editing)
}
function duration(s){return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')}
function tick(){
 const now=Date.now(),date=dateFmt.format(now)
 if(lastDay!==day(now)){lastDay=day(now);renderHistory()}
 $('clock').textContent=fmt.format(now);$('date').textContent=date[0].toUpperCase()+date.slice(1)
 const past=previousMeal(r,now)
 $('idle').hidden=!!r&&!past;$('active').hidden=!r||past;body.classList.toggle('running',!!r&&!past)
 $('actions').hidden=!r||past||now<r.start
 $('alarmTip').hidden=!r||now>=r.end
 if(r&&$('alarmTime').textContent!==hm(r.end))$('alarmTime').textContent=hm(r.end)
 if(!r){body.classList.remove('due');if($('invite').open)$('invite').close()}
 $('past').hidden=!past
 if(!r){$('early').textContent='';return}
 const left=r.end-now,n=left<=0?0:left<=5*M?5:left<=10*M?10:96,late=left<=-10000,old=day(now)!==day(r.start)
 if(past){
 if($('invite').open)$('invite').close()
 body.classList.remove('due')
 if($('oldInfo').dataset.start!==String(r.start)){
 $('oldInfo').dataset.start=String(r.start)
 $('oldInfo').textContent=day(r.start).split('-').reverse().join('/')+' · Saída às '+hm(r.start)+' · Retorno previsto às '+hm(r.end)+'. Sem finalização.'
 }
 if(body.classList.contains('focus'))focusMode(false)
 return
 }
 if($('modal').open&&!$('returnNote').hidden)$('detail').textContent=confirmText()
 body.classList.toggle('due',!n)
 if(!n&&$('invite').open)$('invite').close()
 alerts(left,old)

 const tone=({96:['#087F5B','#51df98'],10:['#805e00','#ffda53'],5:['#ab4300','#ffa351'],0:['#cd0007','#ff6969']})[n]
 body.style.setProperty('--tone',tone[+prefs.dark])
 body.style.setProperty('--wash',({96:'#087F5B',10:'#E5A000',5:'#EA580C',0:'#DC2626'})[n])
 const msg=now<r.start?'Saída programada':late?'Seu horário passou':!n?'Hora de voltar!':n===96?'Almoço em andamento':n===10?'Seu intervalo está terminando':'Prepare-se para voltar'
 if($('status').textContent!==msg)$('status').textContent=msg
 $('headline').textContent=late?'O horário de volta era':!n?'BATA O PONTO AGORA!':'Bata o ponto de volta às'
 $('back').textContent=hm(r.end);$('start').textContent=hm(r.start)
 const seconds=Math.abs(Math.ceil(left/1000))
 const expanded=body.classList.contains('focus')
 const mins=late?Math.floor(seconds/60):Math.ceil(seconds/60)
 const short=mins>=60?Math.floor(mins/60)+'h'+String(mins%60).padStart(2,'0')+'min':mins+' min'
 const compact=seconds<60?'Falta menos de 1 min':(mins===1||mins===60?'Falta ':'Faltam ')+short
 $('timer').textContent=late?'Você está '+(expanded?words(seconds):mins?short:'há menos de 1 min')+' em atraso':n?(expanded?remaining(seconds):compact):'Seu intervalo terminou.'
 const pct=Math.max(0,Math.min(100,100*(1-left/D)))
 $('road').setAttribute('aria-valuenow',Math.floor(pct));$('fill').style.width=pct+'%'
}
onstorage=e=>{if(e.key==='auge:meal'&&read('meal')?.start!==r?.start){$('editor').close();$('modal').close()}r=read('meal');prefs=defaults(read('prefs')||prefs);renderHistory();if(!r){focusMode(false);$('modal').close()}if(read('reminderChoice'))$('invite').close();paint();tick()}
document.addEventListener('visibilitychange',tick);onpageshow=tick;paint();tick();setInterval(tick,500)

let pushConfig=null, serial=Promise.resolve(), pushChecked=false, pendingInvite=null
const pushInfo=$('remoteStatus')
async function checkPush(){
 try{await loadPushConfig()}finally{
  pushChecked=true
  if(!pushConfig?.ready&&$('invite').open&&!asking){
   $('closedHint').hidden=true
   $('pushNote').textContent='Mantenha o app aberto para receber os avisos.'
  }
  if(pendingInvite&&pendingInvite===r?.id&&!document.querySelector('dialog[open]'))offer()
  pendingInvite=null
  syncPush()
 }
}
async function loadPushConfig(){
 if(!('serviceWorker'in navigator)||!window.indexedDB){
  pushInfo.textContent='Neste navegador, mantenha o app aberto.'
  return
 }
 if(!reg){
  try{reg=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),4500))])}catch{}
 }
 if(!reg?.pushManager){
  pushInfo.textContent=reg?'Neste navegador, mantenha o app aberto.':'Reabra o site no navegador.'
  return
 }
 try{
  const reply=await fetch('/api/push',{cache:'no-store',signal:AbortSignal.timeout(7000)})
  if(!reply.ok)throw Error()
  pushConfig=await reply.json()
 }catch{pushConfig=null}
 const available=!!pushConfig?.ready
 $('remoteBox').hidden=!available&&!prefs.remote
 $('remote').checked=!!prefs.remote&&prefs.bell
 pushInfo.textContent=available?'':'Por enquanto, mantenha o app aberto.'
}
let subscribing
function ensureSubscription(){
 if(!subscribing)subscribing=pushSubscription().finally(()=>{subscribing=null})
 return subscribing
}
async function pushSubscription(){
 const data=pushConfig.key.replaceAll('-','+').replaceAll('_','/')
 const applicationServerKey=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const old=await reg.pushManager.getSubscription()
 if(old){
  const key=old.options?.applicationServerKey
  const valid=!key||applicationServerKey.every((byte,i)=>new Uint8Array(key)[i]===byte)
  if(read('expiredPush')!==old.endpoint&&valid&&(!old.expirationTime||old.expirationTime>Date.now()))return old
  await old.unsubscribe()
  save('expiredPush',null)
 }
 return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
}
$('remote').onchange=async()=>{
 const yes=$('remote').checked
 if(yes&&(!prefs.bell||!pushConfig?.ready)){$('remote').checked=false;pushInfo.textContent='Ative primeiro “Receber notificações”.';return}
 if(yes&&permissionState()!=='granted'){await enable();if(permissionState()!=='granted'){$('remote').checked=false;return}}
 prefs.remote=yes;save('prefs',prefs)
 syncPush()
}
let retrySync,failures=0
function syncPush(){
 clearTimeout(retrySync)
 if(!pushChecked||(!prefs.remote&&!read('remoteEndpoint')))return
 serial=serial.then(async()=>{
  const allowed=prefs.remote&&prefs.bell&&permissionState()==='granted'
  const active=allowed&&r&&r.end>Date.now()
  const plan=active?{start:r.start,end:r.end,time:hm(r.end),extra:lead(),buzz:prefs.buzz,sound:prefs.sound&&prefs.volume>0,seen:[...(r.sent||[])]}:null
  await reminderStore(old=>[plan&&old?.start===plan.start?{...plan,seen:[...new Set([...old.seen,...plan.seen])]}:plan])
  const post=async data=>{
   const response=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json','X-Meal':'1'},body:JSON.stringify(data),keepalive:true,signal:AbortSignal.timeout(10000)})
   if(!response.ok||!(await response.json()).ok)throw Error()
  }
  const prev=read('remoteEndpoint')
  if(!plan&&prev){await post({endpoint:prev,cancel:true});save('remoteEndpoint',null)}
  $('remote').checked=!!allowed
  if(!allowed){pushInfo.textContent='';return}
  if(!pushConfig?.ready)throw Error()
  const registration=reg||await navigator.serviceWorker.ready
  reg=registration
  const sub=await ensureSubscription()
  if(!plan){pushInfo.textContent='Ativado.';return}
  if(prev&&prev!==sub.endpoint)await post({endpoint:prev,cancel:true})
  save('remoteEndpoint',sub.endpoint)
  await post({endpoint:sub.endpoint,end:plan.end,extra:plan.extra,packets:await pushPackets(sub,plan.end,plan.extra)})
  failures=0
  pushInfo.textContent='Lembretes agendados.'
  if(plan.end===r?.end&&read('pushAck')!==plan.end){save('pushAck',plan.end);message('Lembretes agendados. A entrega depende do celular e da internet.')}
 }).catch(()=>{
  pushInfo.textContent='Mantenha o app aberto por enquanto.'
  if(r&&r.end>Date.now()&&prefs.remote){
   if(!failures)message('Mantenha o app aberto para receber os avisos.')
   if(failures<3)retrySync=setTimeout(checkPush,[5000,15000,45000][failures++])
  }
 })
}
window.addEventListener('online',checkPush)
window.addEventListener('focus',()=>{if(prefs.remote){if(permissionState()!=='granted')syncPush();else if(failures||!pushConfig?.ready){failures=0;checkPush()}}})
$('gear').addEventListener('click',checkPush)
checkPush()

$('showQR').onclick=()=>$('qrDialog').showModal()
$('pushTest').onclick=async()=>{
 const button=$('pushTest'),info=$('pushTestInfo')
 if(!prefs.bell||permissionState()!=='granted'){
  info.textContent='Ative “Receber notificações” para fazer o teste.'
  return
 }
 if(!pushConfig?.ready||!reg?.pushManager){
  info.textContent='Teste indisponível. Confira a internet e tente novamente.'
  return
 }
 if(!prefs.remote){
  info.textContent='Ative “Avisar com o app fechado” para testar.'
  return
 }
 button.disabled=true
 info.textContent='Preparando o teste… Aguarde antes de fechar o app.'
 try{
  const sub=await ensureSubscription()
  if(r)syncPush()
  const started=Date.now()
  const ok=await reminderStore(old=>{
   if(old&&old.expires>started)return [undefined,false]
   return [{after:started+28000,expires:started+100000,sound:prefs.sound&&prefs.volume>0,buzz:prefs.buzz},true]
  },'test')
  if(!ok){info.textContent='Já existe um teste agendado. Aguarde o aviso.';return}
  const result=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json','X-Meal':'1'},body:JSON.stringify({endpoint:sub.endpoint,test:true,packets:await pushPackets(sub)}),signal:AbortSignal.timeout(18000),keepalive:true})
  const receipt=result.ok?await result.json():null
  if(!receipt?.ok){
   await reminderStore(()=>[null],'test')
   throw Error()
  }
  save('testReceipt',{started,due:receipt.due})
  setTimeout(reportTest,Math.max(0,started+43000-Date.now()))
  info.textContent='Teste agendado. Feche o app agora e aguarde a notificação. Pode haver atraso.'
 }catch{
  info.textContent='Não foi possível confirmar o teste. Verifique as permissões e a conexão.'
 }finally{button.disabled=false}
}

async function reportTest(){
 const receipt=read('testReceipt')
 if(!receipt||!prefs.remote||$('pushTest').disabled)return
 const {started,due}=receipt,age=Date.now()-started
 if(age>30*M){save('testReceipt',null);return}
 const show=text=>{
  if(read('testReceipt')?.started===started&&!$('pushTest').disabled)$('pushTestInfo').textContent=text
 }
 try{
  const shown=await reminderStore(t=>[undefined,t],'testShown')
  if(shown>=started)return show('O navegador exibiu o último teste. Se não viu o aviso, confira as notificações nas configurações do celular.')
  if(age<32000)return show('Teste agendado. Aguarde a notificação.')
  const registration=await navigator.serviceWorker.ready
  const sub=await registration.pushManager.getSubscription()
  if(sub){
   const res=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json','X-Meal':'1'},body:JSON.stringify({endpoint:sub.endpoint,status:due}),signal:AbortSignal.timeout(6000)})
   const {result}=await res.json()
   if(result==='expired'){
    save('expiredPush',sub.endpoint)
    return show('O celular precisa renovar os avisos. Faça o teste novamente.')
   }
   if(result==='failed'){
    await reminderStore(t=>t?.after===started+28000?[null]:[undefined],'test')
    return show('Falha ao enviar o teste. Mantenha o app aberto e use o despertador.')
   }
   if(result==='accepted')return show('Teste enviado, mas sem confirmação no celular. Confira a internet e as permissões de notificação.')
  }
 }catch{}
 show(age<95000?'Aguardando confirmação do teste.':'Teste sem confirmação. Mantenha o app aberto e use o despertador.')
}
$('gear').addEventListener('click',reportTest)
window.addEventListener('focus',reportTest)
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='testShown')reportTest()})
