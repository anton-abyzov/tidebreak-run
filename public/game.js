import {lane} from './course.js'
import {atReader,routeFor,together,courtX,readerS} from './bank-link.js'
import {encounterUI} from './encounter-ui.js'
import {towSeconds} from './immersion.js'
import {garagePanel,breakdown} from './pit.js'
import {marks,names,ready,zone} from './relay.js'
import {installMap} from './map.js'
import {controller} from './controls.js'
import {createSound} from './sound.js'
const $=id=>document.getElementById(id)
const set=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
let joining=/^#[a-g0-9][a-f0-9]{5}$/i.test(location.hash),ws,me,code=location.hash.slice(1).toUpperCase()
let padKeys='',music=localStorage.music!=='off'
let state,world,ctx,audio,muted=false,ended=false,prev='',flashUntil=0,lastHp=100
const money=n=>n.toLocaleString('en-US')+' CR'
const homeUrl=new URL('/',location.href).href
$('alias').value=localStorage.callsign||''
$('room').value=code
function mode(){
 $('duo').hidden=$('roam').hidden=$('solo').hidden=joining
 set('roam','Free Roam · Alone');set('duo','Co-op Roam')
 $('exitInvite').hidden=$('codebox').hidden=!joining
 set('solo','Heist with Rio AI')
 set('go',joining?'Join room':'Host heist')
 set('toggle',joining?'Back to menu':'Join with code')
}
mode()
$('toggle').onclick=()=>{joining=!joining;mode();set('error','')}
function unlockAudio(){
 if(!window.AudioContext||muted||document.hidden)return
 ctx??=new AudioContext()
 if(!audio){audio=createSound(ctx);audio.setMusic(music)}
 if(ctx.state==='suspended')ctx.resume().catch(()=>{})
 audio.enable(true)
}
function tone(...args){audio?.tone(...args)}
// Returning to a saved room can bypass the lobby gesture required by mobile browsers.
function resumeAudio(){if(state&&(!audio||ctx.state==='suspended'))unlockAudio()}
window.addEventListener('pointerdown',resumeAudio)
window.addEventListener('keydown',resumeAudio)
window.addEventListener('controllerinput',resumeAudio)
$('sound').onclick=()=>{
 muted=!muted
 if(muted)audio?.enable(false);else unlockAudio()
 $('sound').setAttribute('aria-pressed',String(!muted))
 set('sound',muted?'♫   Sound off':'♫   Sound on');tone()
}
$('play').onsubmit=e=>{
 e.preventDefault();code=joining?$('room').value.trim().toUpperCase():''
 if(joining&&!/^[A-G0-9][A-F0-9]{5}$/.test(code))return set('error','Enter a six-character room code.')
 document.activeElement?.blur()
 unlockAudio();tone()
 localStorage.callsign=$('alias').value.trim()||'Runner'+Math.floor(Math.random()*900+100)
 const roam=!joining&&(e.submitter===$('roam')||e.submitter===$('duo'))
 audio?.preloadMusic(roam)
 connect(!joining,!joining&&(e.submitter===$('solo')||e.submitter===$('roam')),roam)
}

// Invite links open a room. Results always send the public entry point only.
$('share').hidden=!navigator.share
async function share(button,url,text,native){
 if(native&&navigator.share){
  try{await navigator.share({title:'Tidebreak Run',text,url});return}
  catch(e){if(e.name==='AbortError')return}
 }
 const copy=button==='shareResult'?text+'\n'+url:url
 try{
  await navigator.clipboard.writeText(copy)
  const original=$(button).textContent
  $(button).disabled=true
  set(button,button==='shareResult'?'Result copied':'Link copied')
  setTimeout(()=>{set(button,original);$(button).disabled=false},1800)
 }catch{prompt(button==='shareResult'?'Copy result':'Copy invite link',copy)}
}
$('copy').onclick=()=>share('copy',homeUrl+'#'+code,'',false)
$('share').onclick=()=>share('share',homeUrl+'#'+code,'Join my two-player room in Tidebreak Run.',true)
$('shareResult').onclick=()=>{
 if(!state||!['won','lost'].includes(state.stage))return
 const message=state.solo
  ?state.stage==='won'?'I finished Tidebreak Run solo in '+state.t.toFixed(2)+' s. Can you beat my time?':'I ran out of time in Tidebreak Run. Try a solo run.'
  :state.stage==='won'
  ?'We finished Tidebreak Run in '+state.t.toFixed(2)+' s and earned '+money(state.pot/2)+' each. Can you beat our time?'
  :'We ran out of time in Tidebreak Run. Try the two-player challenge.'
 share('shareResult',homeUrl,message,true)
}
function releaseSeat(){
 if(!code||!sessionStorage['seat'+code]||ws?.readyState!==1)return
 sessionStorage.tideLeaving=sessionStorage['seat'+code]
 send({leave:true})
}
function leaveRoom(next){
 releaseSeat()
 ended=true;resetControls();audio?.stop()
 if(ws){ws.onclose=ws.onmessage=null;ws.close()}
 if(code){sessionStorage.removeItem('seat'+code);sessionStorage.removeItem('seatIndex'+code)}
 location.replace(next)
}
$('leave').onclick=$('exitRoom').onclick=$('exitInvite').onclick=()=>leaveRoom(homeUrl)
addEventListener('hashchange',()=>location.reload())
$('again').onclick=()=>{resetControls();send({replay:true,run:state.run})}
$('portrait').onclick=()=>{window.dispatchEvent(new Event('portraitview'));$('portrait').blur()}
$('camera').onclick=()=>{window.dispatchEvent(new Event('cycleview'));$('camera').blur()}

const send=m=>{if(ws?.readyState===1)ws.send(JSON.stringify(m))}
const keys=new Set(),fingers=new Map()
const stick=$('stick'),thumb=stick.firstElementChild
let stickId=null,stickKeys=''
let padVector=null,lastPacket=0,lastHeading=0,walkBasis=null,priorCourt=false
function control(){
 const held=new Set([...keys,...fingers.values(),...stickKeys,...padKeys])
 let vector
 const seated=state?.roam?state.players[me]?.seat:['drive','sail'].includes(state?.stage)
 const dx=+held.has('d')-held.has('a'),ds=+held.has('w')-held.has('s')
 if(dx||ds||padVector){
  const [x,s]=padVector||[dx,ds],court=world?.courtFacing||false
  // Preserve the direction held through a vault. After neutral, pushing
  // forward walks toward the door as shown by the new camera angle.
  if(walkBasis===null||seated||!court&&!priorCourt)walkBasis=seated?0:world?.heading||0
  // Hold through both the inward and outward pans until the stick returns to neutral.
  priorCourt=court||priorCourt&&!seated
  const a=walkBasis
  const length=seated?1:Math.max(1,Math.hypot(x,s))
  lastHeading=a
  vector=[x*Math.cos(a)+s*Math.sin(a),s*Math.cos(a)-x*Math.sin(a)].map(v=>Math.round(v*1000/length)/1000)
 }
 const look=world?.heading||0
 if(!vector){walkBasis=null;priorCourt=false}
 send({k:[...held].join(''),vector,run:state?.run,look:Math.atan2(Math.sin(look),Math.cos(look))})
 lastPacket=performance.now()
}
function resetControls(clearKeys=true){
 if(clearKeys){keys.clear();padKeys='';padVector=null}
 fingers.clear();stickKeys='';stickId=null
 thumb.style.transform='';stick.classList.remove('held')
 document.querySelectorAll('#actions .held').forEach(b=>b.classList.remove('held'))
 control()
}
const districtMap=installMap(()=>state,()=>me,resetControls)
const pit=garagePanel(()=>state,()=>me,send,resetControls)
function key(e,on){
 if($('garage').open)return
 if($('districtMap').open||$('guide').open||!state||state.stage==='lobby'||e.repeat||!$('veil').hidden)return
 const k=e.key===' '?'f':e.key==='Shift'?'q':e.code==='Digit1'?'1':e.code==='Digit2'?'2':e.key.toLowerCase()
 if(k==='q'&&e.key!=='Shift')return
 if(!/^[wasdefj12rqnbtx]$/.test(k))return
 e.preventDefault()
 if(on)keys.add(k);else keys.delete(k)
 control()
}
onkeydown=e=>{
 if(e.code==='KeyG'&&!e.repeat&&state&&!$('hud').hidden){e.preventDefault();$('wallet').click();return}
 if($('garage').open)return
 if(e.code==='Escape'&&!document.querySelector('dialog[open]')&&!e.repeat){e.preventDefault();$('help').click();return}
 if(!e.repeat&&e.code==='KeyH'&&e.target.tagName!=='INPUT'){$('help').click();return}
 key(e,true)
}
$('dismiss').onclick=()=>$('guide').close()
$('street').onclick=()=>$('leave').click()
$('menu').onclick=()=>leaveRoom(homeUrl+'?menu')
$('music').onclick=()=>{
 music=!music;localStorage.music=music?'on':'off';audio?.setMusic(music);set('music',music?'Music on':'Music off')
}
$('master').onclick=()=>{$('sound').click();set('master',muted?'Sound off':'Sound on')}
$('help').onclick=()=>{
 districtMap.close()
 if($('guide').open)return $('guide').close()
 resetControls();set('master',muted?'Sound off':'Sound on');set('music',music?'Music on':'Music off')
 $('destinations').hidden=!state&&!joining;$('guide').showModal();$('guide').scrollTop=0
}
controller(()=>state,()=>me,(value,vector=null)=>{
 const changed=value!==padKeys||!!padVector!==!!vector
 padVector=vector;padKeys=value
 const turning=world&&world.heading!==lastHeading&&(keys.size||stickKeys)
 if(changed||(turning||vector)&&performance.now()-lastPacket>33)control()
})
onkeyup=e=>key(e,false)
onblur=resetControls
document.addEventListener('visibilitychange',()=>{
 audio?.enable(!document.hidden&&!muted)
 if(document.hidden)resetControls()
})
window.addEventListener('pagehide',()=>{audio?.enable(false);releaseSeat()})
window.addEventListener('pageshow',()=>audio?.enable(!document.hidden&&!muted))
for(const b of document.querySelectorAll('#actions button')){
 b.onpointerdown=e=>{
  b.setPointerCapture(e.pointerId)
  b.classList.add('held')
  fingers.set(e.pointerId,b.dataset.k)
  control()
 }
 b.onlostpointercapture=e=>{
  b.classList.remove('held')
  const k=fingers.get(e.pointerId)
  if(!k)return
  fingers.delete(e.pointerId)
  // A tap may be shorter than a simulation tick. Retain mode/recharge for one packet.
  if('12r'.includes(k)){
   const tap=Symbol();fingers.set(tap,k)
   setTimeout(()=>{fingers.delete(tap);control()},90)
  }else control()
 }
}
function moveStick(e){
 if(e.pointerId!==stickId)return
 const r=stick.getBoundingClientRect(),radius=r.width*.36
 const x=e.clientX-r.left-r.width/2,y=stick.dataset.steer==='yes'?0:e.clientY-r.top-r.height/2
 const f=Math.min(1,radius/Math.max(1,Math.hypot(x,y))),u=x*f,v=y*f,dead=radius*.33
 thumb.style.transform='translate('+u+'px,'+v+'px)'
 const next=(u>dead?'d':u< -dead?'a':'')+(v>dead?'s':v< -dead?'w':'')
 if(next!==stickKeys){stickKeys=next;control()}
}
stick.onpointerdown=e=>{
 if(stickId!==null)return
 stickId=e.pointerId;stick.setPointerCapture(stickId);stick.classList.add('held');moveStick(e)
}
stick.onpointermove=moveStick
stick.onlostpointercapture=e=>{
 if(stickId!==e.pointerId)return
 stickId=null;stickKeys='';thumb.style.transform='';stick.classList.remove('held');control()
}
$('touch').oncontextmenu=e=>e.preventDefault()
setInterval(()=>{if(state)control()},130)

async function prepareWorld(seat){
 const [{init},{DefaultLoadingManager:manager}]=await Promise.all([import('./world.js'),import('three')])
 // Keep the default manager open while the scene queues its texture and GLB requests.
 const saved=manager.onLoad
 const loaded=new Promise(resolve=>{manager.onLoad=()=>{saved?.();resolve()}})
 const marker='tidebreak-preload'
 manager.itemStart(marker)
 let built
 try{built=await init(()=>state,seat)}
 finally{manager.itemEnd(marker);await loaded;manager.onLoad=saved}
 const {renderer,scene,cam}=built
 cam.position.set(0,2.4,4)
 cam.lookAt(0,1.2,-4)
 renderer.render(scene,cam)
 // One readback fences the first draw. No gameplay time elapses while shaders compile.
 const gl=renderer.getContext()
 gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
 if(gl.isContextLost())throw Error('WebGL context lost')
 return built
}
async function connect(create,solo=false,roam=false){
 ended=false;$('duo').disabled=$('roam').disabled=$('solo').disabled=$('go').disabled=$('toggle').disabled=true
 if(!world){
  set(roam?solo?'roam':'duo':solo?'solo':'go','Loading scene…')
  set('error','')
  const previous=document.querySelector('canvas')
  try{world=await prepareWorld(create?0:Number(sessionStorage['seatIndex'+code]??1))}
  catch(error){
   console.error(error)
   const canvas=document.querySelector('canvas')
   if(canvas&&canvas!==previous)canvas.remove()
   $('markers').replaceChildren()
   $('duo').disabled=$('roam').disabled=$('solo').disabled=$('go').disabled=$('toggle').disabled=false
   mode()
   set('error','Could not load the scene. Check WebGL 2 and your connection, then try again.')
   return
  }
 }
 mode()
 set('error','Connecting…')
 ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/ws?room='+(create?'new':encodeURIComponent(code)))
 const shared=create||code.startsWith('G')||!location.hostname.endsWith('.workers.dev')
 ws.onopen=()=>send({create,solo,roam,leaving:sessionStorage.tideLeaving,wallet:shared?(localStorage.tideWallet||''):undefined,name:localStorage.callsign,code,token:sessionStorage['seat'+code]})
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.garage){pit.reply(m.garage);return}
  if(m.wallet&&!m.temporary)localStorage.tideWallet=m.wallet
  if(m.error){
   audio?.stop();ended=true;$('duo').disabled=$('roam').disabled=$('solo').disabled=$('go').disabled=$('toggle').disabled=false;set('error',m.error)
   $('home').hidden=false;$('veil').hidden=true;$('lobby').hidden=true;$('play').hidden=false
   $('hud').hidden=true;$('sound').hidden=false;state=null
   return
  }
  if(m.token){
   sessionStorage.removeItem("tideLeaving")
   me=m.i;code=m.code;world.setSeat(me);sessionStorage['seatIndex'+code]=String(me);sessionStorage['seat'+code]=m.token;history.replaceState(null,'',(solo||state?.solo)?'/':'/#'+code)
   set('error','');set('invite',code);$('play').hidden=true;$('lobby').hidden=solo||!!state?.solo

  }
  if(m.state){
   const changedRun=state&&state.run!==m.state.run
   state=m.state;state.localOnly=!shared;window.matchState=state
   if(state.solo&&location.hash)history.replaceState(null,'','/')
   if(changedRun){resetControls();prev='';lastHp=100}
   audio?.update(state,me)
   render()
  }
 }
 ws.onclose=e=>{
  if(ended)return
  resetControls()
  if(e.code===4002){ended=true;overlay('Room idle','Return to the menu to start a new run.');return}
  if(e.code===4001){ended=true;overlay('Seat moved','This seat is open in another tab.');return}
  if(!state&&!sessionStorage['seat'+code]){$('duo').disabled=$('roam').disabled=$('solo').disabled=$('go').disabled=$('toggle').disabled=false;set('error','Connection failed. Try again.');return}
  overlay('Reconnecting','Your seat is reserved.');setTimeout(()=>{if(!ended)connect(false)},1200)
 }
}
function overlay(title,desc,end=false){
 pit.close()
 districtMap.close()
 audio?.stop()
 if($('veil').hidden)resetControls()
 $('veil').hidden=false;set('headline',title);set('details',desc)
 $('again').hidden=$('shareResult').hidden=!end
 set('result',end?state.solo?'BISCAYNE  /  SOLO REPORT':'BISCAYNE  /  CREW REPORT':'TIDEBREAK RUN')
}
let wasRiding=false,lastDoor=0,lastJump=0,lastRun
function actionAudio(r,p){
 if(lastRun!==r.run){lastRun=r.run;lastDoor=lastJump=0}
 const door=p.board?.t||0,jump=p.jump||0
 if(door>.09&&lastDoor<=.09){
  tone(430,.05,'triangle',.046,0,150);tone(175,.082,'triangle',.06,.055,83)
 }
 if(door>.91&&lastDoor<=.91){
  tone(133,.16,'triangle',.085,0,37);tone(310,.066,'triangle',.046,.02,87)
 }
 if(jump>.77&&lastJump<=.77)tone(139,.12,'triangle',.049,0,54)
 lastJump=jump;lastDoor=door
}
let soundCue=''
function streetJob(r,p,pad,pilot){
 const j=r.job,active=j?.status==='rolling'
 const button=$('job'),can=pilot&&ready(r)&&!active
 const prefix=pad?'R1   /   ':matchMedia('(pointer:coarse)').matches?'':'2   /   '
 button.hidden=!can
 const latest=j&&!active&&r.t-j.notice<7
 const balance=money(p.bank)
 const cue=j?[r.run,j.take,j.index,j.status].join('/'):null
 if(cue&&soundCue!==cue){
  tone(j.status==='cut'?1140:active?660:210,.19,'sine',.055)
  if(j.status==='cut'||active)tone(j.status==='cut'?1520:880,.26,'sine',.044,.13)
  if(active&&j.index===1)tone(580,.55,'triangle',.026,.26,940)
 }
 soundCue=cue
 if(can)set('job',prefix+(j?'Replay Last Light':'Last Light  ·  1,200 CR'))
 if(!active){
  if(latest){
   set('phase','LAST LIGHT   /   '+(j.status==='cut'?'CUT!':'TAKE ENDED'))
   set('task',j.paid?'+'+money(j.paid)+'   ·   '+balance+' total':j.status==='submerged'?'Splashdown  ·  No payout':j.status==='late'?'Out of time  ·  No payout':'Crew left  ·  No payout')
   set('hint',p.result?breakdown(p):j.paid?'Mara  /  Roll the credits. Patrol clear.':'Stop together in the coupe to retry')
  }else if(p.seat){
   set('phase',(r.solo?'FREE ROAM':'CO-OP ROAM')+'   /   '+balance)
   if(!can&&pilot&&!r.solo&&!r.players.every(q=>q.seat))set('hint','Last Light  ·  Stop and pick up your partner')
  }
  return
 }
 const i=j.index,d=Math.ceil(marks[i]-r.ride.s)
 const stop=i===2&&d<=2&&r.ride.s<=marks[2]+zone
 const turn=i===2&&r.ride.s>marks[2]+zone
 const reversing=Math.cos(r.ride.a)<0
 const status=turn?'Reverse to the gold zone':stop?'Brake to finish':reversing?(r.ride.s>=200&&Math.hypot(r.ride.vx,r.ride.vs)>=2?'Slow to straighten':'Straighten  ·  '+(pad?'Square':'R')):names[i]+'   ·   '+Math.max(0,d)+' m'
 set('phase','LAST LIGHT   /   '+(i+1)+' OF 3   ·   '+Math.ceil(j.left)+' S')
 set('task',!pilot?names[i]+'   ·   '+Math.max(0,d)+' m':stop?(pad?'L2  ·  Brake to finish':'S  ·  Brake to finish'):status)
 set('hint',!pilot?'Your partner is driving  ·  '+(pad?'D-pad up':'V')+' for rear view':i===0?(pad?'Hold R2  ·  Steer to override':'Hold W  ·  Steer to override'):i===1?'Patrol in pursuit  ·  Keep the reel intact':'Mara  /  Stop in the gold zone')
 set('gear',money(j.prize)+'   /   '+(j.patrol?'Pursuit':'On set'))
 set('flash',r.t-j.notice<1.8?['Action!','Patrol in pursuit','Stop at Pier Cinema'][i]:'')
 $('phase').classList.toggle('urgent',j.left<10)
}
$('job').onclick=()=>{
 if(!state?.roam||!ready(state)||state.driver!==me)return
 send({k:'2',run:state.run});control();$('job').blur()
}
function render(){
 const r=state,ps=r.players,p=ps[me],s=r.stage,ride=r.roam?p.seat:s==='drive'||s==='sail',boat=s==='sail',pilot=r.driver===me
 pit.update()
 $('exitRoom').hidden=!!(r.solo&&r.roam);$('home').hidden=s!=='lobby';$('hud').hidden=s==='lobby'
 $('sound').hidden=s!=='lobby'
 $('look').hidden=s!=='vault'||r.t>12
 if(s==='lobby'){$('veil').hidden=true;return}
 if(r.roam){
  if(wasRiding!==ride)resetControls(false)
  wasRiding=ride
 }else if(prev!==s){
  if(prev==='roam'&&s==='vault')resetControls()
  else if(prev==='drive'||s==='drive')resetControls(false)
  tone(760,.35);flashUntil=performance.now()+2100
 }
 prev=s
 if(s==='won'||s==='lost'){
  overlay(s==='won'?'Clean getaway':'Time ran out',ps.map(x=>x.name).join(' + ')+'   •   '+r.t.toFixed(2)+' s   •   '+Math.max(0,150-r.t).toFixed(2)+' s left'+(s==='won'?'\n+'+money(r.pot/2)+' each   /   Balance '+money(p.bank)+'\n'+p.badges.join('  ✦  '):''),true)
  if(p.result)set('details',$('details').textContent+'\n'+breakdown(p))
  set('again',p.ready?'Waiting for partner…':r.fromStreet?'Back to Ocean Drive':'Run it back');$('again').disabled=p.ready;return
 }
 if(r.paused){overlay('Run paused','Waiting for your partner to reconnect.');return}
 $('veil').hidden=true
 actionAudio(r,p)
 if(!r.roam)$('job').hidden=true
 $('jump').hidden=!!(ride||p.board||p.seat||p.down||r.entry?.open&&s==='entry')
 districtMap.update(r)
 if(s==='entry'){
  if(document.body.classList.contains('controller'))set('hint','Left stick move · ↓ map · Triangle unlock')
  set('time','∞');$('time').classList.remove('urgent');set('pot','PLAZA')
  $('boost').hidden=$('mode').hidden=$('charge').hidden=$('gas').hidden=$('brake').hidden=true
  stick.hidden=$('action').hidden=false;stick.dataset.steer='no';$('action').dataset.k='e'
  ps.forEach((x,i)=>{set('name'+i,(i===me?'◆ ':'◇ ')+x.name);set('role'+i,x.ai?'PARTNER':i===me?'YOU':'CREW')})
  return
 }
 if(r.roam){
  const pad=document.body.classList.contains('controller'),use=pad?'Triangle':'E'
  const canEnter=p.canEnter??r.canEnter,canExit=p.canExit??r.canExit
  const occupied=r.occupant?.state==='seated'
  const action=ride?'Exit':r.driver!=null?'Ride along':occupied?'Take wheel':'Enter'
  const reach=Math.ceil(Math.hypot(p.x-r.ride.x,p.s-r.ride.s))
  const board=p.board
  set('phase',r.solo?'MIAMI   /   FREE ROAM':'MIAMI   /   CO-OP ROAM')
  set('time',ride?Math.round(Math.abs(r.ride.v)*3.6)+'':'∞')
  set('pot',ride?'KM/H':'EXPLORE')
  set('task',board?board.kind==='exit'?'Stepping out':board.kind==='take'?'Taking the wheel':'Getting in':
   ride?pilot?'Cruise Ocean Drive':'Riding with '+ps[r.driver]?.name:
   canEnter?action:reach>4?'Red coupe  ·  '+reach+' m':'Approach the door')
  const driving=pilot?(pad?'R2 gas · L2 brake · □ straighten':'W gas · S brake · R straighten'):'Your partner is driving'
  const walking=pad?'Left stick run · Right look · ↓ map · Options help':'WASD run · Drag look · M map · H modes'
  const marina=(ride?r.ride:p).s>204
  set('hint',marina&&r.job?.status!=='rolling'?
   ride?r.breach?'Open slip · Stop here to walk the docks':'Amber rail · 45 km/h straight on to break through':p.s>225?'Pier walk · Return along the decking':'Follow either sidewalk to the pier':
   ride?driving:walking)
  const damage=Object.entries(r.ride.damage||{}).sort((a,b)=>b[1]-a[1])[0]
  const dent=damage?.[1]>.02?({fl:'Front left',fr:'Front right',rl:'Rear left',rr:'Rear right'})[damage[0]]+'  ·  '+Math.round(damage[1]*100)+'% damage':''
  set('gear',board?'Door in motion':ride&&!canExit?dent||'Stop to exit':canEnter||canExit?use+'   /   '+action:'Find the red coupe')
  $('crew').hidden=r.solo
  ps.forEach((x,i)=>{set('name'+i,(i===me?'◆ ':'◇ ')+x.name);set('role'+i,x.seat?r.driver===i?'DRIVER':'PASSENGER':'ON FOOT')})
  $('boost').hidden=$('mode').hidden=true
  $('charge').hidden=!ride||!pilot||!!board;set('charge','Straighten')
  $('gas').hidden=$('brake').hidden=!ride||!pilot||!!board
  $('action').hidden=!!board||(ride?!canExit:!canEnter)
  $('action').dataset.k='e';set('action',action)
  stick.hidden=!!board||ride&&!pilot;stick.dataset.steer=ride?'yes':'no'
  set('flash','');$('phase').classList.remove('urgent');streetJob(r,p,pad,pilot)
  const c=r.ride,w=c.water
  if(w){
   const left=Math.max(1,Math.ceil(towSeconds-(r.t-w.t)))
   set('phase','MARINA   /   '+money(p.bank))
   set('task','Free tow in '+left+' s')
   set('hint',pilot?(pad?'□ Tow now':'R · Tow now')+'   /   Damage stays until repaired':ride?'Your driver can call the tow':'The coupe will return to Ocean Drive')
   set('gear',dent||'Recovery in progress')
   set('charge','Tow now')
   $('gas').hidden=$('brake').hidden=$('job').hidden=true
   if(ride)stick.hidden=true
  }else if(r.towed!=null&&r.t-r.towed<2.8){
   set('flash','Back on land  ·  Free tow')
   if(pilot)set('hint',pad?'L3 · Garage and repairs':'G · Garage and repairs')
  }else if(c.hit&&r.t-c.hit.time<1.6&&c.hit.speed>=2&&ride&&r.job?.status!=='rolling'&&
     (c.hit.other==='patrol'||c.hit.other?.startsWith('parked:'))){
   const unit=c.hit.other==='patrol'?r.patrol:r.parked?.[c.hit.other.split(':')[1]]
   const pct=v=>Math.round(100*Math.max(0,...Object.values(v?.damage||{})))
   if(unit){
    set('flash',(unit===r.patrol?'Patrol':'Parked car')+' '+pct(unit)+'%   /   Coupe '+pct(c)+'%')
    set('hint','Worst panel damage  ·  '+(pad?'L3':'G')+' for repairs at rest')
   }
  }
  encounterUI(r,p,pad)
  if(!ride&&!board&&!p.down&&!w&&!r.response&&r.challenge?.phase!=='active'&&r.job?.status!=='rolling'&&p.x<=lane(p.s)+13.025){
   const jump=pad?'Cross':matchMedia('(pointer:coarse)').matches?'Jump':'J'
   const key=pad?'Triangle':matchMedia('(pointer:coarse)').matches?'Unlock':'E'
   const e=r.entry||{},route=routeFor(p),name=route==='gallery'?'Gallery':'Atrium'
   if(p.s<25.59||p.vault?.court){
    const inRing=atReader(p),ready=inRing&&together(r,route)
    const dist=Math.ceil(Math.hypot(Math.abs(p.x)-courtX,p.s-readerS))
    set('phase','TIDE BANK   /   '+name.toUpperCase())
    set('task',e.open?'Entering '+name:!inRing?'Reach the ring · '+dist+' m':!ready?'Meet on the same ring':e.release?'Release '+key:e.progress?'Unlocking · '+Math.round(e.progress*100)+'%':'Hold '+key+' to enter')
    set('hint',e.open?'Get ready to sync the vault':!inRing?'Move toward the lit door · '+jump+' to vault back':!ready?'Both players must be at this entrance':route==='gallery'?'One seal · Keep holding to unlock':e.release?'Then hold again for the second seal':'Relay '+(e.step+1)+' / 2 · Hold, release, hold again')
    set('gear','Heist · 16,000 CR each')
    $('hands').hidden=true;$('action').hidden=!ready||!!e.open
    set('action',e.release?'Release':'Unlock')
    if(e.open){stick.hidden=true;$('jump').hidden=true}
   }else if(p.s<34&&!p.near&&!p.touch&&!p.aim&&!p.vault){
    set('task','Tide Bank · '+name)
    set('hint',Math.abs(p.x)<8.8?'Take either sidewalk south · '+(pad?'↓':'M')+' for map':'Face the low bank fence · '+jump+' to vault')
    set('gear','Heist · 16,000 CR each')
   }else if(!p.near&&!p.aim&&!p.vaultHint&&!p.jump&&p.s<63&&!canEnter)set('gear','Tide Bank · South '+Math.ceil(p.s-25)+' m')
  }
  return
 }
 for(const id of ['circuit','hands','cycle','orb','project','job'])$(id).hidden=true
 $('action').dataset.k='f'
 const left=Math.ceil(150-r.t),bots=r.bots.filter(b=>b.hp).length
 set('time',Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));$('time').classList.toggle('urgent',left<=10);set('pot',money(r.pot))
 set('phase',({vault:'01   /   TIDE BANK',exit:'02   /   GETAWAY',drive:'03   /   OCEAN DRIVE',sail:'04   /   BISCAYNE BAY'})[s])
 set('task',s==='vault'?bots?'Clear the drones  ·  '+bots:r.solo?p.pad?'Hold your pad':'Reach the coral pad':'Sync both pads  ·  '+ps.filter(x=>x.pad).length+'/2':s==='exit'?'Reach the coupe  ·  '+ps.filter(x=>x.seat).length+'/2':boat?'Cross the gates  ·  '+r.gate+'/4':'Reach the marina  ·  '+Math.ceil(226-r.ride.s)+' m')
 set('hint',ride?pilot?'W accelerate   /   A D steer   /   S brake'+(r.solo?'   /   F boost':''):'Hold F to boost your partner':s==='vault'&&bots?'WASD move   /   Hold F to pulse   /   R recharge':s==='vault'?r.solo?'Rio covers the teal pad':'Stand on your color together':'Run into the gold ring')
 if(document.body.classList.contains('controller'))set('hint',ride?pilot?'R2 gas · L2 brake · Left stick steer'+(r.solo?' · Cross boost':''):'Hold Cross to boost':s==='exit'?'Left stick · Reach the gold ring':'Left stick · Stand on your ring')
 if(s==='vault'&&bots){
  const pad=document.body.classList.contains('controller')
  set('hint',pad?'Hold R2 · L1 / R1 modes · Square recharge':'Hold F to pulse · 1 / 2 modes · R recharge · H help')
  set('task',p.down?'Recovering':p.s<=4?'Safe zone  ·  '+bots+' drones':'Clear the drones  ·  '+bots)
 }
 ps.forEach((x,i)=>{
  set('name'+i,(me===i?'◆ ':'◇ ')+x.name)
  set('role'+i,ride?i===r.driver?boat?'PILOT':'DRIVER':r.solo?'CREW':'BOOST':x.seat?'IN CAR':x.hp+' HP')
 })
 $('boost').hidden=!ride||!r.ride.boost
 set('gear',ride&&pilot?Math.round(Math.abs(r.ride.v)*3.6)+' KM/H'+(r.solo?'   ·   '+(p.charge>0?'Recharging':'Boost '+Math.round(p.energy)+'%'):''):p.charge>0?'RECHARGING…':(ride?'BOOST':p.mode===1?'1 Pulse':'2 Surge')+'   ·   '+Math.round(p.energy)+'%')
 set('flash',p.down>0?'Recovering  '+Math.ceil(p.down):performance.now()<flashUntil&&ride?
  (boat&&!r.solo?'Pilot swap  /  ':'')+(pilot?boat?'You pilot':'You drive':'You boost'):'')
 stick.hidden=ride&&!pilot||p.seat&&!ride
 stick.dataset.steer=ride?'yes':'no'
 $('mode').hidden=$('charge').hidden=s!=='vault'||!bots
 $('gas').hidden=$('brake').hidden=!ride||!pilot
 $('action').hidden=ride?pilot&&!r.solo:s!=='vault'||!bots
 $('mode').dataset.k=p.mode===1?'2':'1'
 set('mode',p.mode===1?'Surge':'Pulse')
 set('charge','Refill');set('action',ride?'Boost':p.mode===1?'Pulse':'Surge')
 if(p.fire&&r.t-p.fire<.07)tone(p.mode===1?460:225,.16,'triangle')
 if(p.hp<lastHp)tone(75,.35,'sawtooth');lastHp=p.hp
}
// Only invite links can resume a saved room. Bare URLs always enter a fresh street.
if(joining&&sessionStorage['seat'+code])connect(false)
else if(!joining&&!new URLSearchParams(location.search).has('menu')){
 $('roam').click()
}
