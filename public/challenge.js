// Neon Circuit is an optional, shared practice round. Only animated beacons
// can receive an energy hit. Neither bystanders nor the other seat are targets.
import {lane} from './course.js'
import {surfaceHeight} from './curbs.js'
import {occluded} from './hands.js'
import {receipt} from './garage.js'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const distance=(p,q)=>Math.hypot(p.x-q.x,p.s-q.s)
const bearing=(p,q)=>Math.atan2(q.x-p.x,q.s-p.s)
const point=(p,y)=>({x:p.x,s:p.s,y:y+surfaceHeight(p.x,p.s)})
const live=r=>r.challenge?.phase==='active'
function emit(r,kind,from,to,owner){
 const e={id:r.serial=(r.serial||0)+1,kind,t:r.t,owner,x:to.x,s:to.s,y:to.y,fromX:from.x,fromS:from.s,fromY:from.y}
 r.bursts.push(e)
 return e
}
// The shared beacon course is on the street. Never start a timed
// round while a crew member is on the opposite side of the rail.
export function onBeach(p){return p.x>lane(p.s)+13.025}
export function canStartCircuit(r,p){
 return !r.response&&p.s<222&&!r.players.some(q=>q&&!q.ai&&(q.s<25.59||q.seat||q.down||q.board||q.vault||onBeach(q)))
}
function start(r,p){
 if(!canStartCircuit(r,p))return
 const dir=p.s>202?-1:1,base=clamp(p.s+dir*8,31,216)
 const drones=[-1,0,1].map((n,id)=>{
  const s=base+dir*(n===0?3:0),x=lane(s)+n*3.6
  return {id,s,x,home:x,y:2.16,hp:100,a:dir>0?Math.PI:0,fireAt:-10,chargeAt:-10,next:r.t+3.45+id*3}
 })
 r.challenge={phase:'active',start:r.t,source:r.players.indexOf(p),drones,round:(r.challenge?.round||0)+1}
 r.bursts=[]
 for(const q of r.players)Object.assign(q,{hp:100,lock:null,circuitHits:0,energy:100,charge:0,result:null,throwing:null})
}
function end(r,phase){
 const j=r.challenge
 j.phase=phase;j.done=r.t
 for(const q of r.players){
  q.lock=null;q.aim=false;q.throwing=null
  if(phase==='won'&&q.circuitHits>0){
   q.result=receipt(q.hp>=60?'S':'A',[{label:'Neon Circuit',amount:250}])
   q.bank+=q.result.total
  }
 }
}
function hit(r,p,d,points){
 if(!live(r)||!d||!d.hp)return
 p.circuitHits++
 d.hp=Math.max(0,d.hp-points);d.hitAt=r.t
 if(!d.hp)emit(r,'clear',d,d,r.players.indexOf(p))
}
function ready(p,t){
 return !p.vault&&!p.down&&!p.seat&&!p.board&&(!p.touch||t-p.touch.t>.75)&&!p.slide
}
function gear(r,p,i,k,tap,cars){
 const t=r.t,active=live(r),list=active?r.challenge.drones.filter(d=>d.hp>0&&distance(d,p)<27):[]
 const hold=x=>k.includes(x)||tap.has(x)
 if(hold('1'))p.mode=1
 if(hold('2'))p.mode=2
 const sorted=list.filter(d=>!occluded(r,p,d,cars))
 const look=Number.isFinite(k.look)?k.look:p.a
 const score=d=>2*Math.cos(bearing(p,d)-look)-distance(p,d)*.02
 let target=sorted.find(d=>d.id===p.lock)
 if(tap.has('t')&&sorted.length){
  target=sorted[(sorted.indexOf(target)+1)%sorted.length]
  p.selection=t+4
 }
 if(!target||t>=(p.selection||0)&&p.aim&&Math.cos((p.aimHeading??look)-look)<Math.cos(.14)){
  target=sorted.slice().sort((a,b)=>score(b)-score(a))[0]
  p.aimHeading=look
 }
 p.aim=hold('q')||hold('f')||hold('b')||!!p.throwing||t-(p.shot??-10)<.35||t<(p.selection||0)
 p.lock=target?.id??null
 if(p.aim)p.a=target?bearing(p,target):look
 const dest=target||{x:p.x+Math.sin(look)*9,s:p.s+Math.cos(look)*9,y:1.45+surfaceHeight(p.x,p.s)}
 p.aimY=dest.y
 if(p.throwing&&t>=p.throwAt+.30){
  const launch=emit(r,'launch',point(p,1.42),p.throwing,i)
  launch.round=r.challenge?.round||0
  p.throwing=null
 }
 if(p.charge>0||p.throwing)return
 if((hold('r')&&p.energy<100)||p.energy<8){p.charge=1.35;return}
 if(p.cd>0)return
 if(hold('b')){
  if(p.energy<32){p.charge=1.35;return}
  p.throwAt=t;p.throwing={x:dest.x,s:dest.s,y:target?1.24:surfaceHeight(dest.x,dest.s)+.16}
  p.cd=1.3;p.energy-=32
 }else if(hold('f')){
  const spread=p.mode===2,cost=spread?20:9
  if(p.energy<cost){p.charge=1.35;return}
  p.cd=spread?.48:.23;p.energy-=cost;p.shot=t
  const from=point(p,1.33)
  emit(r,spread?'scatter':'pulse',from,dest,i)
  if(target)for(const d of sorted){
   if(d===target)hit(r,p,d,spread?47:28)
   else if(spread&&distance(target,d)<5.75)hit(r,p,d,19)
  }
 }
}
export function updateCircuit(r,keys,pressed,cars,dt){
 const t=r.t,ps=r.players
 r.bursts=(r.bursts||[]).filter(e=>t-e.t<1.95)
 const initiator=ps.findIndex((p,i)=>pressed(i)?.has('n')&&ready(p,t))
 if(initiator>=0){
  if(live(r))end(r,'stopped')
  else if(!r.challenge||t-r.challenge.done>.65)start(r,ps[initiator])
 }
 if(live(r)&&ps.some(p=>p.seat||p.board||!p.ai&&(onBeach(p)||p.s<25.59)))end(r,'stopped')
 const j=r.challenge,humans=ps.filter(p=>!p.ai)
 if(live(r))for(const d of j.drones)if(d.hp){
  d.x=d.home+.73*Math.sin((t-j.start)*.93+2*d.id)
  d.y=2.35+.36*Math.sin(t*1.95+d.id)
  const aim=humans[(d.id+(d.volley||0))%humans.length]
  d.a=bearing(d,aim)
  if(d.next-t<.85&&d.chargeAt<d.next-1)d.chargeAt=t
  if(t>=d.next){
   d.next=t+9;d.volley=(d.volley||0)+1
   if(!aim.down&&!aim.seat&&distance(d,aim)<27&&!occluded(r,aim,d,cars)){
    d.fireAt=t
    const e=emit(r,'return',d,point(aim,1.18),-1)
    e.recipient=ps.indexOf(aim)
   }
  }
 }
 for(const [i,p] of ps.entries()){
  if(p.ai)continue
  if(p.down>0){
   p.down=Math.max(0,p.down-dt)
   p.aim=false;p.jump=0;p.moving=false;p.touch=null;p.throwing=null
   if(!p.down)Object.assign(p,{hp:100,energy:100,charge:0,safeUntil:t+3,reaction:{kind:'relief',t,x:p.x,s:p.s,strength:.7}})
   continue
  }
  if(p.charge>0){
   p.charge=Math.max(0,p.charge-dt)
   if(!p.charge)p.energy=100
  }
  p.cd=Math.max(0,p.cd-dt)
  if(p.s>=25.59&&ready(p,t))gear(r,p,i,keys(i),pressed(i)||new Set(),cars)
  else{p.aim=false;p.lock=null;p.throwing=null}
 }
 for(const e of r.bursts.slice())if(!e.resolved){
  if(e.kind==='launch'&&t>=e.t+.86){
   e.resolved=true
   emit(r,'orb',e,e,e.owner)
   if(live(r)&&e.round===j.round)for(const d of j.drones){
    const d0=distance(e,d)
    if(d0<6.2&&!occluded(r,e,d,cars))hit(r,ps[e.owner],d,d0<2?96:45)
   }
   for(const p of ps)if(!p.seat&&!p.down&&distance(e,p)<7)
    p.reaction={kind:'shock',t,x:e.x,s:e.s,strength:1-distance(e,p)/9}
  }
  if(e.kind==='return'&&t>=e.t+.42){
   e.resolved=true
   const p=ps[e.recipient]
   if(!live(r)||p.down||p.vault||p.safeUntil>t||distance(e,p)>1.32||p.jump>.1&&p.jump<.91)continue
   p.hp=Math.max(0,p.hp-20)
   p.reaction={kind:p.hp?'flinch':'defeat',t,x:e.fromX,s:e.fromS,strength:.94}
   if(!p.hp){p.down=3;p.aim=false;p.moving=false;p.lock=null;p.throwing=null}
  }
 }
 if(live(r)){
  if(!j.drones.some(d=>d.hp>0)){end(r,'won');return true}
  if(humans.every(p=>p.down)||t-j.start>48||humans.every(p=>distance(p,j.drones[1])>28))end(r,'lost')
 }
 return false
}
