import {hardClear,reserved} from './traverse.js'
import {lane} from './course.js'
import {outerRail,fixtures} from './curbs.js'
import {parkedBodies} from './impact.js'
import {intersectsPatrol,patrolBlocksWalker} from './patrol.js'
import {fixtureLayout,kioskPosts,doorSegment} from './fixture-layout.js'

export const coachSpot={x:lane(51)-10.35,s:51}
const turns=[0,.42,-.42,.84,-.84,1.26,-1.26,1.62,-1.62,2.1,-2.1,Math.PI]
const paths=[[-1,40,29,48],[1,56,31,77],[-1,59,53,88],[1,82,78,121],
 [-1,108,90,149],[1,137,123,172],[-1,171,152,218],[1,201,173,221]]
const hard=[...fixtures.filter(f=>f.kind!=='car'),...kioskPosts]
const nearby=Array.from({length:226},(_,s)=>hard.filter(f=>Math.abs(s-f.s)<f.radius+1.4))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s)
const speed=b=>Math.hypot(b.vx||0,b.vs||0)
const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
const facing=(p,q)=>Math.atan2(q.x-p.x,q.s-p.s)
const toward=(p,a,d)=>({x:p.x+Math.sin(a)*d,s:p.s+Math.cos(a)*d})
function face(p,a,dt){
 p.a+=clamp(Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a)),6*dt)
}
function person(id,role,x,s,a){
 return {id,role,x,s,a,hidden:role==='officer',moving:false,speed:0,action:'idle',reaction:null}
}
export function ensureCitizens(r){
 if(!r.roam)return []
 if(!r.citizens?.length){
  r.citizens=paths.map(([side,s],id)=>{
   const dir=id%3===1?-1:1
   return {...person(id,'walker',lane(s)+side*11.62,s,dir<0?Math.PI:0),dir}
  })
  r.citizens.push(person(8,'officer',0,0,0),person(9,'coach',coachSpot.x,coachSpot.s,Math.PI/2))
  r.response=null
 }
 return r.citizens
}
function obstacles(r){
 const cars=[r.patrol,...parkedBodies(r)]
 if(!r.ride.water)cars.push(r.ride)
 const objects=[]
 for(const item of Object.values(r.objects||fixtureLayout)){
  if(item.kind!=='door')objects.push(item)
  else{
   const d=doorSegment(item)
   for(let i=0;i<=5;i++)objects.push({x:d.x+(d.endX-d.x)*i/5,s:d.s+(d.endS-d.s)*i/5,radius:.075})
  }
 }
 return {room:r,cars:cars.filter(Boolean),objects,people:[...r.citizens,...r.players.filter(p=>p&&!p.ai&&!p.seat)]}
}
function clear(q,p,scene){
 const across=Math.abs(q.x-lane(q.s))
 if(q.s<25.5||q.s>224.35||across>outerRail-.38)return false
 if(p.role==='walker'&&(q.x-lane(q.s))*paths[p.id][0]<8.62)return false
 if(!hardClear(scene.room,q,null,.37))return false
 for(const f of nearby[Math.floor(q.s)])if(distance(q,f)<f.radius+.37)return false
 for(const f of scene.objects)if(Math.abs(q.s-f.s)<f.radius+.37&&distance(q,f)<f.radius+.37)return false
 for(const c of scene.cars)if(Math.abs(q.s-c.s)<3.1&&patrolBlocksWalker(c,q))return false
 for(const other of scene.people)if(other!==p&&!other.hidden){
  if(other.vault&&reserved(other.vault,q))return false
  if(Math.abs(q.s-other.s)<.72&&distance(q,other)<(other.role?.72:.659))return false
 }
 return true
}
function idle(p,action='idle'){
 p.speed=0;p.moving=false;p.action=action
}
// Sample short arcs around a body. Test the actual next step as well as
// both look-ahead distances, so a pole cannot hide between waypoints.
function walk(p,goal,pace,action,dt,scene){
 const a=facing(p,goal)
 const casual=action==='walk'
 const speed=casual?Math.min(pace,(p.speed||0)+4.6*dt):pace
 const step=Math.min(distance(p,goal),speed*dt)
 if(step<.001){idle(p);return false}
 let best=-Infinity,choice
 for(const delta of turns){
  const angle=a+delta,q=toward(p,angle,step)
  if(!clear(q,p,scene))continue
  let score=Math.cos(delta)+.22*Math.cos(angle-p.a)
  if(!clear(toward(p,angle,.38),p,scene))score-=2
  if(!clear(toward(p,angle,.86),p,scene))score-=1.25
  if(score>best){choice={q,angle};best=score}
  if(score>1.1)break
 }
 if(!choice){idle(p);return false}
 face(p,choice.angle,dt)
 // Plant before reversing direction. Do not drag the feet backwards
 // while the body is still facing the previous waypoint.
 if(casual&&Math.cos(p.a-choice.angle)<.27){idle(p,'turn');return true}
 p.x=choice.q.x;p.s=choice.q.s
 p.moving=true;p.speed=step/dt;p.action=action
 return true
}
function react(p,source,t,kind,strength){
 if(p.reaction&&t-p.reaction.t<1.35&&strength<=p.reaction.strength)return
 p.reaction={kind,t,x:source.x,s:source.s,strength}
}
// Attention is separate from the traffic stop state machine. A person
// turning to watch the street cannot issue a warning or start a pursuit.
function notice(p,r,scene){
 const t=r.t,officer=p.role==='officer'
 let best
 function consider(kind,q,radius,priority,source,high=0){
  if(Math.abs(q.s-p.s)>radius)return
  const d=distance(p,q)
  if(d>=radius)return
  const score=priority+.85*(1-d/radius)
  if(!best||score>best.score)best={kind,source,x:q.x,s:q.s,high,d,score}
 }
 for(const [i,q] of r.players.entries()){
  if(!q||q.ai||q.seat||q.board||!Number.isFinite(q.x))continue
  const d=distance(p,q)
  if(d>12)continue
  if(q.jump){
   consider(q.vault?'vault':'jump',q,officer?11:7,3,i,Math.sin(q.jump*Math.PI))
  }else if(q.touch&&t-q.touch.t<.58){
   consider('gesture',q,officer?7:4,2,i)
  }else if(q.moving&&Math.cos(facing(q,p)-q.a)>.3){
   consider('approach',q,officer?8:4.8,1,i)
  }else if(d<(officer?3:1.8)){
   consider('pass',q,officer?3:1.8,.25,i)
  }
 }
 for(const o of scene.objects){
  if(speed(o)<.28)continue
  consider('rolling',o,officer?10:6,3.5,o.kind,-.4)
 }
 for(const c of scene.cars){
  const h=c.hit
  if(!h||h.speed<2.5||t-h.time<0||t-h.time>.31)continue
  consider('impact',Number.isFinite(h.x)&&Number.isFinite(h.s)?h:c,officer?16:10,5,h.time)
 }
 const prev=p.notice
 if(prev&&t>prev.until)p.notice=null
 if(!best){
  if(!p.notice)p.greeted=null
  return p.notice
 }
 const {kind,source,x,s,high,d,score}=best
 const same=prev?.kind===kind&&prev.source===source
 // Glances have a finite duration. Do not retrigger a greeting each
 // tick while someone is standing beside the officer.
 if(same&&p.notice){
  Object.assign(prev,{x,s,high,d})
  if(kind!=='pass')prev.until=t+.76
 }else if((!p.notice||score>prev.score||t>prev.t+.9)&&
    !(kind==='pass'&&p.greeted===source)){
  p.notice={kind,source,x,s,high,d,score,t,until:t+(kind==='pass'?1.42:1.17)}
  if(kind==='pass'||kind==='approach')p.greeted=source
 }
 if(p.notice?.kind==='rolling'&&!officer&&d<2.45&&kind==='rolling')
  react(p,best,t,'brace',.56)
 return p.notice
}

// Step to the open side of an approaching runner, then resume the
// original route. Keep the chosen side until they pass, even on bends.
function yieldPath(p,n,scene,dt,t){
 if(!n||!['approach','vault','jump','pass','rolling'].includes(n.kind))return false
 if(n.d>2.7||t-n.t>.93||t>n.until-.41)return false
 if(!n.space){
  const a=facing(p,n)
  for(const turn of [1.34,-1.34,2.05,-2.05,Math.PI]){
   const q=toward(p,a+turn,.75)
   if(!clear(q,p,scene)||!clear(toward(p,a+turn,.36),p,scene))continue
   n.space=q;break
  }
 }
 face(p,facing(p,n),dt)
 if(!n.space||distance(p,n.space)<.06){idle(p,'watch');return true}
 const next=toward(p,facing(p,n.space),Math.min(1.6*dt,distance(p,n.space)))
 if(!clear(next,p,scene)){idle(p,'watch');return true}
 Object.assign(p,next,{action:'yield',moving:true,speed:distance(next,p)/dt})
 return true
}
function walker(p,r,scene,dt){
 const n=notice(p,r,scene)
 const t=r.t,[side,,low,high]=paths[p.id]
 for(const e of r.bursts||[]){
  if(t-e.t<0||t-e.t>dt+.001||e.kind==='clear'||e.kind==='launch')continue
  let q=e
  if(e.kind!=='orb'&&Number.isFinite(e.fromX)&&Number.isFinite(e.fromS)){
   const dx=e.x-e.fromX,ds=e.s-e.fromS
   const f=Math.max(0,Math.min(1,((p.x-e.fromX)*dx+(p.s-e.fromS)*ds)/(dx*dx+ds*ds||1)))
   q={x:e.fromX+f*dx,s:e.fromS+f*ds}
   const height=(e.fromY??1)+f*((e.y??1)-(e.fromY??1))
   if(height>3.5)continue
  }
  const d=distance(p,q),radius=e.kind==='orb'?7:3.3
  if(d<radius)react(p,q,e.t,d<radius*.42?'stagger':'brace',1-d/radius)
 }
 for(const c of scene.cars){
  if(Math.abs(c.s-p.s)>15)continue
  const v=speed(c),d=distance(p,c)
  if(c.hit&&t-c.hit.time<dt+.001&&d<8&&c.hit.speed>3)
   react(p,c,t,d<3.5?'stagger':'brace',Math.min(1,c.hit.speed/15))
  if(v<1.6)continue
  const ahead=Math.max(0,Math.min(.72,((p.x-c.x)*c.vx+(p.s-c.s)*c.vs)/(v*v)))
  if(Math.hypot(c.x+ahead*c.vx-p.x,c.s+ahead*c.vs-p.s)<3.25)
   react(p,c,t,d<2.2?'stagger':'brace',Math.min(1,.28+v/22))
 }
 // A fast vehicle can cover more than a pedestrian step in one tick.
 // Evacuate an occupied footprint to its closest open edge.
 if(!clear(p,p,scene)){
  escape:for(let radius=.15;radius<4.5;radius+=.18)for(let j=0;j<16;j++){
   const q=toward(p,j*Math.PI/8,radius)
   if(clear(q,p,scene)){p.x=q.x;p.s=q.s;break escape}
  }
 }
 const h=p.reaction
 if(h){
  const age=t-h.t
  if(age<.36&&h.kind==='brace'){idle(p,'brace');face(p,facing(p,h),dt);return}
  if(age<1.3){
   const away=facing(h,p)
   const action=age<.42?'stagger':age<.98?'avoid':'recover'
   walk(p,toward(p,away,2),action==='avoid'?3.6:action==='stagger'?1.85:.82,action,dt,scene)
   return
  }
  p.reaction=null
 }
 if(yieldPath(p,n,scene,dt,t))return
 if(p.pause>t){idle(p);face(p,n?facing(p,n):p.dir>0?0:Math.PI,dt);return}
 if(p.s>=high&&p.dir>0||p.s<=low&&p.dir<0){
  p.dir*=-1;p.pause=t+.8+.15*p.id;idle(p);return
 }
 const s=p.s+2*p.dir
 const old=p.s
 const look=n&&t-n.t<.92&&n.kind!=='pass'
 if(look&&n.kind!=='approach'&&t-n.t<.49){
  idle(p,'watch');face(p,facing(p,n),dt);return
 }
 walk(p,{x:lane(s)+side*11.53,s},(1.15+(p.id%4)*.15)*(look?.75:1),'walk',dt,scene)
 if(!p.sample||t>=p.sample){
  if(Math.abs(old-(p.lastS??old+1))<.35)p.dir*=-1
  p.sample=t+2;p.lastS=old
 }
}

function eligible(r){
 return r.roam&&r.stage==='drive'&&r.job?.status!=='rolling'&&!r.ride.water&&
  r.driver!=null&&r.players[r.driver]?.seat&&!r.players[r.driver].board
}
function caused(r,dt){
 const c=r.ride,h=c.hit
 if(h?.other!=='patrol'||Math.abs(r.t-h.time)>dt*.5||h.speed<5.5||h.impulse<2200)return false
 const v=r.approach
 if(!v)return false
 const sn=Math.sin(c.a),cs=Math.cos(c.a)
 const approach=(v.vx*sn+v.vs*cs)*h.dirF+(v.vx*cs-v.vs*sn)*h.dirR
 return approach>=4.8&&approach>=h.speed*.43
}
function phase(r,name,duration){
 Object.assign(r.response,{phase:name,started:r.t,until:r.t+duration})
}
function dismiss(r,officer){
 const u=r.patrol
 if(r.response?.guided&&u&&!u.detached){
  u.detached=true;u.recoverAt=r.t+.12;u.speed=0;delete u.merge
 }
 if(u){u.until=0;u.lights=false}
 r.response=null;officer.hidden=true;idle(officer)
}
// Return false to leave normal route following, collision coast and recovery
// to the cruiser. Never modify the player vehicle, controls or wallet here.
export function guideResponse(r,dt){
 const q=r.response,u=r.patrol,c=r.ride
 if(!q||!u||!eligible(r)||q.driver!==r.driver||q.phase==='warning'||u.detached||u.merge)return false
 const chase=q.phase==='pursuit',gap=distance(c,u)
 q.guided=true
 // Follow a short section of the boulevard, not the chord between bends.
 const targetS=Math.max(29,Math.min(221,u.s+clamp(c.s-u.s+clamp((c.vs||0)*.4,7),11)))
 const target={s:targetS,x:lane(targetS)+clamp(c.x-lane(c.s),gap>14?1.5:5.5)}
 const ahead=(target.x-u.x)*Math.sin(u.a)+(target.s-u.s)*Math.cos(u.a)
 const reverse=ahead<0&&gap<16
 const desired=facing(u,target)+(reverse?Math.PI:0)
 const angle=Math.atan2(Math.sin(desired-u.a),Math.cos(desired-u.a))
 const limit=reverse?6:18
 const throttle=chase?Math.max(0,Math.min(limit,(gap-6.8)*1.4)):0
 const goal=angle*angle>1.5?Math.min(3,throttle):throttle
 let v=u.v+clamp((reverse?-goal:goal)-u.v,dt*10)
 const a=u.a+clamp(angle,dt*Math.min(1.55,Math.abs(v)*.42))
 const pose=toward(u,a,v*dt)
 pose.a=a
 if(pose.s<27||pose.s>223||Math.abs(pose.x-lane(pose.s))>6.8||intersectsPatrol(pose,c)||
  r.players.some(p=>p&&!p.ai&&!p.seat&&patrolBlocksWalker(pose,p))){
  v=0;pose.x=u.x;pose.s=u.s;pose.a=u.a
 }
 u.yaw=(pose.a-u.a)/dt
 Object.assign(u,pose,{v,vx:v*Math.sin(pose.a),vs:v*Math.cos(pose.a),speed:Math.abs(v),
  mode:'respond',lights:q.phase!=='release',incident:c.s,until:r.t+.15})
 return true
}

function door(car,side,along=0){
 return toward(toward(car,car.a,along),car.a+side*Math.PI/2,1.64)
}
function deploy(r,officer,scene){
 const u=r.patrol,c=r.ride
 let best=Infinity,exit,goal
 // Prefer a door and approach the nearest accessible window. A curb or
 // a parked car may close off one side, so check both before stepping out.
 officer.hidden=false
 for(const side of [-1,1])for(const along of [0,-.84,.84]){
  const p=door(u,side,along)
  if(!clear(p,officer,scene))continue
  for(const window of [-1,1]){
   const q=door(c,window)
   if(!clear(q,officer,scene))continue
   const score=distance(p,q)+Math.abs(along)+(window===1?.8:0)
   if(score<best){best=score;exit=p;goal=q}
  }
 }
 if(!exit){officer.hidden=true;return false}
 Object.assign(officer,exit,{a:facing(exit,goal),action:'approach'})
 Object.assign(r.response,{exit,goal})
 return true
}
function processStop(r,dt,officer,scene){
 const u=r.patrol,c=r.ride,t=r.t
 if(!u||!eligible(r)||r.response&&r.response.driver!==r.driver){
  if(r.response)dismiss(r,officer)
  return false
 }
 if(!r.response){
  if(!caused(r,dt))return false
  r.response={driver:r.driver,deadline:t+14.45,still:0}
  phase(r,'warning',1.45)
  u.light=t
 }
 const q=r.response
 if(q.phase!=='release'){
  u.lights=true;u.until=t+.15;u.incident=c.s
 }
 if(q.phase==='warning'){
  if(t>=q.until)phase(r,'pursuit',13)
 }else if(q.phase==='pursuit'){
  if(t>=q.deadline){dismiss(r,officer);return false}
  q.still=speed(c)<.75?q.still+dt:0
  if(t-q.started>=.65&&q.still>=.45&&!u.detached&&!u.merge&&speed(u)<1.8&&
     distance(c,u)<=16&&deploy(r,officer,scene))phase(r,'stop',9)
 }else if(q.phase==='stop'){
  if(speed(c)>1.1||u.detached){
   officer.hidden=true;q.still=0;phase(r,'pursuit',Math.max(0,q.deadline-t))
  }else if(t>=q.until)dismiss(r,officer)
  else{
   if(distance(officer,q.goal)>.27)walk(officer,q.goal,3.6,'approach',dt,scene)
   else{
    idle(officer,'detain');face(officer,facing(officer,c),dt)
    if(t-q.started>.9&&distance(officer,c)<2.35)phase(r,'arrest',2.4)
   }
  }
 }else if(q.phase==='arrest'){
  idle(officer,'detain');face(officer,facing(officer,c),dt)
  if(t>=q.until){
   phase(r,'release',Math.max(1.5,distance(officer,q.exit)/3.6+.45))
   u.lights=false
  }
 }else if(q.phase==='release'){
  if(distance(officer,q.exit)>.24)walk(officer,q.exit,3.6,'return',dt,scene)
  else officer.hidden=true
  if(t>=q.until){dismiss(r,officer);return true}
 }
 return false
}
// The officer observes from the pavement side of the stationary cruiser.
// Keep this duty local to the bay. Driver incidents still use deploy().
function watchBay(r,p,scene,dt){
 const u=r.patrol
 const active=u?.mode==='park'&&!u.detached&&!u.merge&&!r.response&&
  r.job?.status!=='rolling'&&r.players.some(q=>q&&!q.ai&&!q.seat&&!q.board&&distance(q,u)<24)
 if(!active){
  if(p.onDuty){
   p.onDuty=false;p.hidden=true;p.notice=null;p.reaction=null;idle(p)
  }
  return
 }
 if(!p.onDuty){
  for(const along of [-.28,.56,-1.16,1.37]){
   const q=door(u,1,along)
   if(!clear(q,p,scene))continue
   Object.assign(p,q,{hidden:false,onDuty:true,a:u.a+Math.PI*.72})
   break
  }
 }
 if(!p.onDuty)return
 const n=notice(p,r,scene)
 if(n&&n.kind==='impact'&&n.d<7&&n.t===r.t)react(p,n,r.t,'brace',.64)
 if(p.reaction&&r.t-p.reaction.t>1.23)p.reaction=null
 const heading=n?facing(p,n):u.a+Math.PI*.72+.38*Math.sin(r.t*.8)
 face(p,heading,dt)
 idle(p,n?'watch':'patrol')
}
export function stepCitizens(r,dt){
 if(!r.roam)return false
 const cast=ensureCitizens(r),scene=obstacles(r)
 watchBay(r,cast[8],scene,dt)
 for(const p of cast)if(p.role==='walker')walker(p,r,scene,dt)
 return processStop(r,dt,cast[8],scene)
}
