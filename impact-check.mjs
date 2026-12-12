import assert from 'node:assert/strict'
import {parkedBodies,stepTraffic} from './public/impact.js'
import {advancePatrol,parkedUnit} from './public/patrol.js'
import {pavements,parkingOffset} from './public/traffic.js'
import {lane} from './public/course.js'
const dt=1/30
const damage=b=>Object.values(b.damage).reduce((n,x)=>n+x,0)
const close=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const speed=b=>Math.hypot(b.vx,b.vs)
const energy=b=>.5*(b.mass*speed(b)**2+b.inertia*b.yaw**2)
const rounded=x=>Number(x.toFixed(3))
function impact(label,forward,oncoming,x=0,slide=0){
 const r={roam:true,t:10,players:[],ride:{x,s:98,a:0,v:forward,vx:slide,vs:forward},
  patrol:{...parkedUnit(0),x:0,s:102.7,a:Math.PI,v:oncoming,vs:-oncoming}}
 stepTraffic(r,dt)
 const a=r.ride,b=r.patrol,h=a.hit
 assert(a.mass<b.mass&&a.inertia<b.inertia)
 close(h.speed,forward+oncoming)
 close(a.vs*a.mass+b.vs*b.mass,forward*a.mass-oncoming*b.mass)
 close(a.vx*a.mass+b.vx*b.mass,slide*a.mass)
 assert(energy(a)+energy(b)<.5*(a.mass*(forward**2+slide**2)+b.mass*oncoming**2))
 assert(Math.abs(h.friction)<=.52*h.impulse)
 assert(b.detached&&a.stun>0&&b.stun>0)
 assert(!r.parked)
 assert(Number.isFinite(a.yaw+b.yaw))
 console.log(label,{speed:h.speed,mass:[a.mass,b.mass],inertia:[a.inertia,b.inertia].map(rounded),
  impulse:rounded(h.impulse),friction:rounded(h.friction),yaw:[a.yaw,b.yaw].map(rounded),
  finalVS:[a.vs,b.vs].map(rounded),crush:[damage(a),damage(b)].map(rounded)})
 return r
}
const low=impact('low stationary',1.2,0),high=impact('high stationary',19,0)
assert(damage(low.ride)<damage(high.ride)&&damage(low.patrol)<damage(high.patrol))
assert(high.patrol.vs>high.ride.vs&&high.ride.damage.fl&&high.ride.damage.fr)
const head=impact('moving head-on',17,13)
assert(head.ride.vs<0&&head.patrol.vs>0)
close(head.ride.yaw,0)
const side=impact('oblique left',16,5,1.22,3.5)
assert(Math.abs(side.ride.yaw)>.2&&Math.abs(side.patrol.yaw)>.2)
assert(side.ride.damage.fl>side.ride.damage.fr&&side.ride.dents.fl.right<0)
assert(Math.abs(side.ride.hit.friction)>100)
const mirror=impact('oblique right',16,5,-1.22,-3.5)
close(side.ride.yaw,-mirror.ride.yaw)
close(side.ride.damage.fl,mirror.ride.damage.fr)
const stock=parkedBodies({})
assert.equal(stock.length,12)
let i=0
for(const {side,parking} of pavements)for(const s of parking){
 const target=stock[i],sn=Math.sin(target.a),cs=Math.cos(target.a)
 close(target.x,lane(s)+side*parkingOffset);close(target.s,s)
 close(target.a,Math.atan(lane(s+.5)-lane(s-.5))+(side<0?Math.PI:0))
 const r={t:3,ride:{x:target.x-sn*4.68,s:s-cs*4.68,a:target.a,v:13}}
 stepTraffic(r,dt)
 assert.deepEqual(Object.keys(r.parked),[String(i)])
 const moved=r.parked[i]
 assert(moved.damage.rl&&moved.damage.rr&&moved.v>5)
 assert.equal(r.ride.hit.other,'parked:'+i)
 r.ride.water=true
 for(let j=0;j<90;j++)stepTraffic(r,dt)
 assert(Math.hypot(moved.x-target.x,moved.s-s)>1)
 assert.equal(speed(moved),0)
 assert.deepEqual(parkedBodies(JSON.parse(JSON.stringify(r)))[i].damage,moved.damage)
 i++
}
console.log('PASS all 12 poses, sparsity, rear damage, inertia, settling and serialized state')
{
 const a={...stock[0],x:0,s:110,a:0},b={...stock[1],x:0,s:115.1,a:0}
 const r={t:2,parked:{0:a,1:b},ride:{x:0,s:105.3,a:0,v:17}}
 stepTraffic(r,dt);assert(speed(a)>5);assert(!b.hit)
 r.ride.water=true
 stepTraffic(r,dt)
 assert.equal(b.hit.other,'parked:0');assert(b.v>1&&damage(b)>0)
 const copy=JSON.parse(JSON.stringify(r))
 assert.deepEqual(copy.parked[1].dents,b.dents)
 console.log('PASS secondary collision',rounded(b.hit.impulse),'N s')
}
{
 const r={roam:true,t:1,players:[],patrol:parkedUnit(0)}
 const u=r.patrol
 r.ride={x:u.x-4.7*Math.sin(u.a),s:u.s-4.7*Math.cos(u.a),a:u.a,v:12}
 stepTraffic(r,dt)
 const initial=speed(u)
 assert(u.detached&&initial>5)
 r.ride.water=true
 let coast=0,merge=0,resumed=false,peak=0
 for(let n=0;n<2700;n++){
  const x=u.x,s=u.s,a=u.a
  r.t+=dt
  advancePatrol(r,dt)
  if(n===0){close(u.x,x);close(u.s,s);close(speed(u),initial)}
  stepTraffic(r,dt)
  if(u.detached)coast++
  if(u.merge)merge++
  if(merge&&!u.merge&&u.mode==='cruise')resumed=true
  peak=Math.max(peak,Math.hypot(u.x-x,u.s-s))
  assert(Math.abs(u.a-a)<.12)
 }
 assert(resumed&&coast>10&&merge>10&&peak<.35)
 console.log('PASS independent momentum, recovery and cruise',{coast,merge,maxStep:rounded(peak)})
}
{
 // Strike the moving unit at an angle. Its route step supplies real linear
 // and angular velocity. The subsequent tick must carry the impulse forward.
 const r={t:11,players:[],roam:true,ride:{x:0,s:52,a:0,vs:0,vx:0},patrol:parkedUnit(0)}
 const u=r.patrol
 for(let i=0;i<70;i++){r.t+=dt;advancePatrol(r,dt);stepTraffic(r,dt)}
 assert(speed(u)>6)
 const forward=Math.sin(u.a),along=Math.cos(u.a)
 const heading=u.a+1
 Object.assign(r.ride,{x:u.x-3.25*along-.5*forward,s:u.s+3.25*forward-.5*along,a:heading,vx:18*Math.sin(heading),vs:18*Math.cos(heading)})
 const before=speed(u)
 stepTraffic(r,dt)
 assert(u.detached&&u.hit&&Math.abs(u.hit.right)>.75&&damage(u)>0)
 const vx=u.vx,vs=u.vs,yaw=u.yaw
 assert(Math.abs(yaw)>.05)
 r.t+=dt;advancePatrol(r,dt)
 close(u.vx,vx);close(u.vs,vs);close(u.yaw,yaw)
 console.log('PASS moving patrol angled impact',{before:rounded(before),after:rounded(speed(u)),yaw:rounded(yaw)})
}
{
 const r={t:1,roam:true,ride:{x:0,s:230,a:0,v:11,water:true},patrol:{x:0,s:230,a:0,v:0}}
 stepTraffic(r,dt)
 assert(!r.ride.hit&&!r.patrol.hit)
 close(r.ride.s,230);close(r.patrol.s,230)
 console.log('PASS floating player excluded from vehicle contacts')
}
