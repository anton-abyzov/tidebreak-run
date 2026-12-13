import {lane} from './course.js'
import {patrolBay} from './traffic.js'

// Officer visibility and departure share one boundary. A pedestrian who
// can still see the officer on duty also keeps the cruiser in its bay.
export function watchingBay(r,u=r.patrol){
 return u?.mode==='park'&&u.d===0&&!u.detached&&!u.merge&&!r.response&&
  r.job?.status!=='rolling'&&r.players.some(p=>p&&!p.ai&&!p.seat&&!p.board&&
   Math.hypot(p.x-u.x,p.s-u.s)<24)
}

// A continuous two-way circuit. Parameter d measures progress from the bay.
// Even when a take restages the hero, the picture car stays on this path.
const radius=3.15,arc=Math.PI*radius,lo=33,hi=214,home=patrolBay.s
const span=hi-lo,loop=2*(span+arc)
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
// Broad occupancy test for route planning and safe staging. Real contact
// impulses are applied to both cars by the traffic solver.
const halfWidth=.99,halfLength=2.39
export function intersectsPatrol(u,c){
 if(!u||Math.abs(u.s-c.s)>5.2||Math.abs(u.x-c.x)>5.2)return false
 const dx=c.x-u.x,ds=c.s-u.s,a=c.a||0
 const cos=Math.abs(Math.cos(a-u.a)),sin=Math.abs(Math.sin(a-u.a))
 const length=halfLength*(1+cos)+halfWidth*sin
 const width=halfWidth*(1+cos)+halfLength*sin
 for(const angle of [u.a,a]){
  const sx=Math.sin(angle),sz=Math.cos(angle)
  if(Math.abs(dx*sx+ds*sz)>=length||Math.abs(dx*sz-ds*sx)>=width)return false
 }
 return true
}
export function patrolBlocksWalker(u,p){
 if(!u)return false
 const dx=p.x-u.x,ds=p.s-u.s,sx=Math.sin(u.a),sz=Math.cos(u.a)
 const front=Math.max(0,Math.abs(dx*sx+ds*sz)-halfLength)
 const side=Math.max(0,Math.abs(dx*sz-ds*sx)-halfWidth)
 return front*front+side*side<.36*.36
}
function route(d){
 const u=(d+home-lo+loop)%loop
 if(u<span){
  const s=lo+u
  const fade=smooth(1-Math.abs(s-home)/9)
  return {s,side:radius+(patrolBay.x-lane(home)-radius)*fade,dir:1}
 }
 if(u<span+arc){
  const theta=(u-span)/radius
  return {s:hi+radius*Math.sin(theta),side:radius*Math.cos(theta),dir:0}
 }
 if(u<2*span+arc)return {s:hi-(u-span-arc),side:-radius,dir:-1}
 const theta=(u-2*span-arc)/radius
 return {s:lo-radius*Math.sin(theta),side:-radius*Math.cos(theta),dir:0}
}
export function parkedUnit(t){
 return {...patrolBay,mode:'park',lights:false,light:0,v:0,vx:0,vs:0,yaw:0,d:0,speed:0,
  pullOut:t+10,until:0,lastImpact:0,shift:0}
}
function still(u){
 u.v=u.vx=u.vs=u.yaw=0
}
function setPose(u,x,s,a,dt){
 u.vx=(x-u.x)/dt;u.vs=(s-u.s)/dt;u.yaw=(a-u.a)/dt
 u.v=Math.hypot(u.vx,u.vs)
 u.x=x;u.s=s;u.a=a
}
function routePoint(d){
 const p=route(d)
 return {x:lane(p.s)+p.side,s:p.s}
}
function rejoin(r,u,dt){
 // First let sliding friction, curbs and yaw damping act without any AI
 // corrections. Reacquire a reachable nearby stretch, not the old waypoint.
 if(u.detached){
  u.mode='coast'
  if(r.t<u.recoverAt||Math.hypot(u.vx,u.vs)>.4||Math.abs(u.yaw)>.15)return
  let best=Infinity,goal
  for(let delta=-50;delta<=50;delta++){
   const d=(u.d+loop+delta)%loop
   const q=routePoint(d),ahead=routePoint(d+.1)
   const turn=Math.atan2(ahead.x-q.x,ahead.s-q.s)-u.a
   const da=Math.atan2(Math.sin(turn),Math.cos(turn))
   const dist=Math.hypot(q.x-u.x,q.s-u.s)
   const cost=dist+.8*Math.abs(da)+.02*Math.abs(delta)
   if(cost>=best||!r.ride.water&&Math.hypot(q.x-r.ride.x,q.s-r.ride.s)<5.6)continue
   best=cost;goal={d,dx:q.x-u.x,ds:q.s-u.s,da,duration:Math.max(.6,dist*.4,Math.abs(da)*.88)}
  }
  if(!goal)return
  u.detached=false;u.merge={...goal,x:u.x,s:u.s,a:u.a,t:0}
 }
 u.mode='return'
 const m=u.merge,t=Math.min(1,m.t+dt/m.duration),f=smooth(t)
 const pose={x:m.x+m.dx*f,s:m.s+m.ds*f,a:m.a+m.da*f}
 if((!r.ride.water&&intersectsPatrol(pose,r.ride))||
    r.players.some(p=>p&&!p.ai&&!p.seat&&patrolBlocksWalker(pose,p))){
  still(u);return
 }
 setPose(u,pose.x,pose.s,pose.a,dt)
 m.t=t
 if(t===1){
  u.d=m.d;u.shift=u.speed=0;delete u.merge
  if(u.d<.01)u.pullOut=r.t+10
 }
}
export function advancePatrol(r,dt){
 const u=r.patrol??=parkedUnit(r.t)
 const c=r.ride,t=r.t,rolling=r.job?.status==='rolling'
 const escort=rolling&&!!r.job.patrol
 if(!rolling&&c.impact>=.2&&c.impact>u.lastImpact+.04&&r.driver!=null){
  u.until=t+6
  // Attend the scene of the impact, never track a driver's subsequent route.
  u.incident=c.s
 }
 u.lastImpact=c.impact||0
 if(rolling)u.until=0
 // Allow a pedestrian already at the bay to pass the open door before
 // pulling out. Normal patrol timing elsewhere and call-outs are unchanged.
 if(watchingBay(r,u))
  u.pullOut=Math.max(u.pullOut,t+1.8)
 const mode=escort?'escort':u.until>t?'respond':
  u.d===0&&(t<u.pullOut||rolling)?'park':
  u.lights||u.mode==='return'?'return':'cruise'
 const signal=mode==='escort'||mode==='respond'
 if(signal&&!u.lights)u.light=t
 u.lights=signal;u.mode=mode
 if(u.detached||u.merge){rejoin(r,u,dt);return}
 const track=route(u.d)
 const gap=c.s-u.s
 let target=mode==='park'?0:6.5
 if(mode==='respond'){
  const ahead=(u.incident-u.s)*track.dir
  target=ahead>6?Math.min(12,(ahead-6)*1.4):u.d===0?0:4
 }else if(escort&&track.dir===1){
  target=gap<8&&gap>-6?0:gap>=8?clamp(c.vs+1.1*(gap-11),0,22):7
 }
 // Slow before U-turns and the bay. Wait for a clear merge out of the pocket.
 const corner=track.dir===1?hi-u.s:track.dir===-1?u.s-lo:0
 target=Math.min(target,Math.sqrt(15+11*Math.max(0,corner)),Math.sqrt(12*(loop-u.d)))
 if(u.d===0&&Math.abs(gap)<9)target=0
 let shift=0
 if(track.dir){
  const separation=(gap+(c.vs||0)*.55)*track.dir
  const lateral=c.x-lane(c.s)
  const conflict=Math.abs(lateral-track.side)<2.85
  if(rolling){
   // Leave the guided centre line clear. Cutting across it to evade an
   // approaching car is more dangerous than holding the outside lane.
   shift=track.dir*Math.max(0,3.92-Math.abs(track.side))*smooth(corner/10)
  }else if(conflict&&Math.min(Math.abs(gap),Math.abs(separation))<17){
   const space=smooth((17-Math.min(Math.abs(gap),Math.abs(separation)))/10)
   shift=-track.dir*Math.min(4.8,Math.max(0,3.35+Math.abs(track.side)-track.dir*lateral))*space
  }
  // Pedestrians receive the same right of way, even if they stop in the lane.
  for(const p of r.players)if(p&&!p.ai&&!p.seat){
   const ahead=(p.s-u.s)*track.dir
   const off=p.x-lane(p.s)
   if(Math.abs(ahead)<24&&Math.abs(off-track.side)<1.85){
    if(!conflict||Math.abs(gap)>18)shift=-track.dir*6.3*smooth((24-Math.abs(ahead))/12)
    if(ahead>=0&&Math.abs(off-track.side-u.shift)<1.65)
     target=Math.min(target,Math.max(0,(ahead-4)*1.4))
   }
  }
  if(gap*track.dir>0&&gap*track.dir<9&&Math.abs(u.x-lane(u.s)-lateral)<2.7)
   target=Math.min(target,Math.max(0,(Math.abs(gap)-5.8)*2))
 }
 u.speed+=clamp(target-u.speed,-12*dt,8*dt)
 const delta=Math.min(loop-u.d,dt*u.speed)
 if(delta<1e-7){still(u);return}
 const next=route(u.d+delta)
 const lateralStep=u.shift+clamp(shift-u.shift,-delta*.5,delta*.5)
 const x=lane(next.s)+next.side+lateralStep
 const dx=x-u.x,ds=next.s-u.s
 const turn=Math.atan2(dx,ds)-u.a
 const a=u.a+clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-1.95*dt,1.95*dt)
 const pose={x,s:next.s,a}
 if(r.players.some(p=>p&&!p.ai&&!p.seat&&patrolBlocksWalker(pose,p))){
  still(u);u.speed=0
  return
 }
 setPose(u,x,next.s,a,dt)
 u.d+=delta;u.shift=lateralStep
 if(u.d>=loop){
  u.d=0;u.speed=0;u.pullOut=t+10
 }
}
