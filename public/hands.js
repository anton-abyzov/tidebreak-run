import {lane} from './course.js'
import {parkSolids} from './terrain.js'
import {hardClear,reserved} from './traverse.js'
// Contact in the street uses the same positions for the hand, object and walkers.
// An action is a wind-up followed by one host-side test and a recovery interval.
import {fixtures,surfaceHeight} from './curbs.js'
import {fixtureLayout,doorSegment,kioskPosts} from './fixture-layout.js'
import {parkedBodies} from './impact.js'
import {patrolBlocksWalker} from './patrol.js'
import {coachSpot} from './citizens.js'
const hard=[...parkSolids,...kioskPosts,...fixtures.filter(f=>f.kind!=='car')]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s)
const direction=(a,b)=>Math.atan2(b.x-a.x,b.s-a.s)
const toward=(p,a,d)=>({x:p.x+d*Math.sin(a),s:p.s+d*Math.cos(a)})
const raised=(p)=>surfaceHeight(p.x,p.s)
const closest=(p,a,b)=>{
 const x=b.x-a.x,s=b.s-a.s,u=clamp(((p.x-a.x)*x+(p.s-a.s)*s)/(x*x+s*s||1),0,1)
 return {x:a.x+x*u,s:a.s+s*u}
}
function panel(p,o){
 const leaf=doorSegment(o)
 return closest(p,leaf,{x:leaf.endX,s:leaf.endS})
}
export function setupObjects(r){
 r.objects??=fixtureLayout.map(o=>({...o,vx:0,vs:0}))
}
export function insideObject(r,p,margin=.315,ignore){
 return kioskPosts.some(o=>dist(p,o)<margin+o.radius)||r.objects?.some(o=>o!==ignore&&
  (o.kind==='door'?dist(p,panel(p,o))<margin+.055:dist(p,o)<margin+o.radius))
}
export function vehicles(r){
 return [r.ride,r.patrol,...parkedBodies(r)].filter(b=>b&&!b.water)
}
function blocked(r,q,margin,cars,ignore){
 return !hardClear(r,q,null,margin)||
  hard.some(f=>Math.abs(q.s-f.s)<2&&dist(f,q)<margin+f.radius)||
  cars.some(b=>Math.abs(q.s-b.s)<4&&patrolBlocksWalker(b,q))||insideObject(r,q,margin,ignore)
}
export function occluded(r,p,q,cars,ignore){
 // A pulse is blocked at waist height by solid street furniture and vehicle bodies.
 if((p.x>lane(p.s)+13.025)!==(q.x>lane(q.s)+13.025))return true
 const d=dist(p,q),n=Math.ceil(d/.25)
 for(let j=1;j<n;j++){
  const f=j/n,v={x:p.x+(q.x-p.x)*f,s:p.s+(q.s-p.s)*f}
  if(cars.some(b=>Math.abs(v.s-b.s)<3.5&&patrolBlocksWalker(b,v))||
    hard.some(o=>Math.abs(o.s-v.s)<1&&dist(o,v)<o.radius+.02)||insideObject(r,v,.025,ignore))return true
 }
 return false
}
function candidates(r,p,cars){
 const coach=r.citizens?.find(c=>c.role==='coach')
 const options=[]
 for(const o of [...r.objects,coach]){
  if(!o||Math.abs(o.s-p.s)>2)continue
  const kind=o.kind||'coach',near=kind==='door'?panel(p,o):o
  const radius=kind==='coach'?.19:kind==='door'?0:o.radius
  const gap=dist(p,near)-radius,a=direction(p,near)
  if(gap>1.14||Math.cos(a-p.a)<.29||occluded(r,p,near,cars,o))continue
  const point=toward(near,a,-radius)
  if(r.players.some(h=>h!==p&&!h.ai&&!h.seat&&dist(closest(h,p,point),h)<.32))continue
  options.push({o,kind,gap,a,point})
 }
 return options.sort((a,b)=>a.gap-b.gap)[0]
}
function motion(p,o,kind,t,point){
 const a=direction(p,point)
 const y=raised(p)+(kind==='spar'?1.31:kind==='reach'?1.14:o?.kind==='cooler'?.72:1.01)
 const reach=dist(p,point)
 const step=clamp(reach-.72,-.17,.38)
 p.touch={kind,t,side:o?.kind==='door'?-1:1,x:point.x,s:point.s,y,
  target:o?.kind||o?.role||null,startX:p.x,startS:p.s,step,a}
 p.a=a;p.moving=false;p.jump=0
}
function coachHit(r,p,c){
 p.reaction={kind:'stagger',t:r.t,x:c.x,s:c.s,strength:.72}
 p.slide={a:direction(c,p),start:r.t,weight:.39}
 p.guard=Math.max(0,(p.guard??100)-25)
 if(!p.guard){p.slide=null;p.down=3;p.reaction.kind='defeat';p.guard=100;c.returnAt=r.t+2.3}
}
function moveHand(r,p,other,cars){
 const h=p.touch
 if(!h)return
 const a=r.t-h.t
 if(a>=.77){p.touch=null;return}
 p.a=h.a;p.moving=false
 if(h.result)return
 const q=toward({x:h.startX,s:h.startS},h.a,h.step*clamp(a/.22,0,1))
 if(!blocked(r,q,.315,cars)&&(!other||dist(q,other)>.68)&&!r.players.some(x=>x!==p&&!x.ai&&!x.seat&&dist(x,q)<.63))Object.assign(p,q)
 if(a<.27)return
 // Test again at contact. Walking away or interposing another solid cancels it.
 h.result='miss'
 if(!other||h.kind==='miss'||p.down)return
 const point=h.target==='door'?panel(p,other):other
 const radius=(other.role||!other.kind)?.19:other.kind==='door'?0:other.radius
 const gap=dist(p,point)-radius
 if(gap>.88||gap<.27||Math.cos(direction(p,point)-h.a)<.79||occluded(r,p,point,cars,other))return
 if(r.players.some(x=>x!==p&&x!==other&&!x.ai&&!x.seat&&dist(closest(x,p,h),x)<.32))return
 if(p.role==='coach'){
  if(other.seat||other.board||other.down||other.vault)return
  coachHit(r,other,p)
 }else if(h.target==='coach'){
  if(other.reaction&&r.t-other.reaction.t<.48)return
  other.a=direction(other,p);other.reaction={kind:'stagger',t:r.t,x:p.x,s:p.s,strength:.77}
  other.slide={a:h.a,start:r.t,weight:.34}
  other.counter=r.players.indexOf(p);other.returnAt=r.t+.72
  p.sparred=(p.sparred||0)+1
 }else if(h.target==='door'){
  other.goal=other.goal?0:1
 }else{
  const v=other.kind==='cart'?1.17:2.57
  other.vx+=v*Math.sin(h.a);other.vs+=v*Math.cos(h.a)
  other.spin=(other.kind==='cart'?.44:1.23)*Math.sin(other.a-h.a)
 }
 h.result='contact';h.contactAt=r.t
 r.handCue={kind:h.target||'coach',t:r.t,x:h.x,s:h.s}
}
function slide(r,p,cars,dt){
 const k=p.slide
 if(!k)return
 const f=(r.t-k.start)/.43
 if(f>=1){p.slide=null;return}
 const q=toward(p,k.a,k.weight*(1-f)*2*dt/.43)
 if(!blocked(r,q,.315,cars)&&!r.players.some(b=>b!==p&&!b.ai&&!b.seat&&dist(b,q)<.7))Object.assign(p,q)
}
export function stepProps(r,cars,dt){
 const humans=[...r.players,...r.citizens].filter(p=>p&&!p.seat&&!p.ai&&!p.hidden)
 for(const o of r.objects){
  if(o.kind==='door'){
   const goal=o.goal||0
   if(goal===o.open)continue
   const next={...o,open:o.open+clamp(goal-o.open,-1.58*dt,1.58*dt)}
   if(!humans.some(p=>p.vault?reserved(p.vault,panel(p,next)):dist(p,panel(p,next))<.401)&&!r.objects.some(k=>k!==o&&dist(k,panel(k,next))<k.radius+.07))o.open=next.open
   continue
  }
  for(const b of cars){
   if(Math.abs(b.s-o.s)>4)continue
   const axis=closest(o,toward(b,b.a,-1.38),toward(b,b.a,1.38))
   const d=dist(axis,o),limit=.96+o.radius
   if(d>=limit||d<.001)continue
   const x=(o.x-axis.x)/d,s=(o.s-axis.s)/d
   const v=clamp((b.vx||0)*x+(b.vs||0)*s,0,6)
   o.vx=x*Math.max(v,2);o.vs=s*Math.max(v,2)
   o.spin=clamp((o.spin||0)+v*.27,-4,4)
  }
  const v=Math.hypot(o.vx,o.vs)
  if(!v)continue
  const q={x:o.x+o.vx*dt,s:o.s+o.vs*dt}
  if(blocked(r,q,o.radius,[],o)||humans.some(p=>p.vault?reserved(p.vault,q,o.radius+.44):!p.board&&dist(p,q)<o.radius+.35&&dist(p,q)<dist(p,o))||
     Math.abs(raised(o)-raised(q))>.16){o.vx*=-.18;o.vs*=-.18}
  else Object.assign(o,q)
  const drag=o.kind==='cooler'?2.05:1.17
  const factor=Math.max(0,1-drag*dt/v)
  o.vx*=factor;o.vs*=factor;o.a+=(o.spin||0)*dt;o.spin*=Math.exp(-dt*3)
 }
}
export function handleHands(r,p,press,cars,dt){
 const c=r.citizens.find(x=>x.role==='coach')
 if(p.seat||p.board||p.down){p.touch=null;p.near=null;return}
 slide(r,p,cars,dt)
 const next=candidates(r,p,cars)
 p.near=next?.kind||null
 if(!p.touch&&!p.jump&&!p.slide&&!p.throwing&&press.has('x')){
  const kind=next?.kind==='coach'?'spar':next?.kind==='door'?'reach':next?'push':'miss'
  motion(p,next?.o,kind,r.t,next?.point||toward(p,p.a,.7))
 }
 moveHand(r,p,p.touch?.target==='coach'?c:r.objects.find(o=>o.kind===p.touch?.target),cars)
}
export function stepCoach(r,cars,dt){
 const c=r.citizens.find(x=>x.role==='coach')
 if(!c)return
 slide(r,c,cars,dt)
 if(c.counter!=null&&r.t>=c.returnAt){
  const p=r.players[c.counter]
  c.counter=null
  if(!p.seat&&!p.board&&!p.down&&dist(c,p)<1.36&&!occluded(r,c,p,cars)){
   const a=direction(c,p)
   c.opponent=r.players.indexOf(p)
   motion(c,p,'spar',r.t,toward(p,a,-.19))
  }
 }
 if(c.touch)moveHand(r,c,r.players[c.opponent],cars)
 const speed=c.speed||0
 c.moving=false;c.speed=0
 if(c.touch||c.slide||c.counter!=null){c.action='training';return}
 const gap=dist(c,coachSpot)
 const target=gap>.015?direction(c,coachSpot):Math.PI/2
 const turn=Math.atan2(Math.sin(target-c.a),Math.cos(target-c.a))
 c.a+=clamp(turn,-4.8*dt,4.8*dt)
 c.action='idle'
 if(gap<=.015||Math.abs(turn)>1.06)return
 // Short recovery steps, easing into the stance at the training mark.
 const pace=Math.min(.98,speed+4.8*dt,Math.sqrt(7*gap),gap/dt)
 const q=toward(c,target,dt*pace)
 if(blocked(r,q,.31,cars)||r.players.some(p=>p&&!p.ai&&!p.seat&&(p.vault?reserved(p.vault,q):dist(p,q)<.72)))return
 if(r.citizens.some(o=>o!==c&&!o.hidden&&dist(o,q)<.72))return
 Object.assign(c,q,{action:'return',moving:true,speed:pace})
}
