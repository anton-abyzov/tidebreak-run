import {lane} from './course.js'
import {pavements,parkingOffset} from './traffic.js'
import {chassis} from './road-feel.js'

// Metres, seconds, kg. The long axis is (sin a, cos a). Increasing yaw
// turns +s toward +x, so angular contact velocity is (yaw*ds,-yaw*dx).
const width=.99,length=2.39
const clamp=(x,cap)=>Math.max(-cap,Math.min(cap,x))
const shells=pavements.flatMap(({side,parking})=>parking.map(s=>({
 x:lane(s)+side*parkingOffset,s,a:Math.atan(lane(s+.5)-lane(s-.5))+(side<0?Math.PI:0)
})))
function prepare(b,mass){
 b.mass=mass;b.inertia=mass*(width*width+length*length)/3
 b.v??=0;b.vx??=b.v*Math.sin(b.a);b.vs??=b.v*Math.cos(b.a);b.yaw??=0
 b.impact??=0;b.hitSide??=0;b.contact??='';b.stun??=0
 b.damage??={fl:0,fr:0,rl:0,rr:0}
 return b
}
export function parkedBodies(r){
 return shells.map((pose,i)=>r.parked?.[i]??prepare({...pose},1580))
}
function span(b,x,s){
 const sn=Math.sin(b.a),cs=Math.cos(b.a)
 return length*Math.abs(x*sn+s*cs)+width*Math.abs(x*cs-s*sn)
}
// Separating axes of both rectangles. Clip the incident face to the
// reference segment. A square bumper hit acts at the middle of the patch,
// while corner impacts have a real lever arm and turn the chassis.
function patch(a,b){
 const dx=b.x-a.x,ds=b.s-a.s
 if(dx*dx+ds*ds>27)return
 let depth=Infinity,nx=0,ns=0,ref
 for(const body of [a,b]){
  const sin=Math.sin(body.a),cos=Math.cos(body.a)
  for(const [x,s] of [[sin,cos],[cos,-sin]]){
   const d=x*dx+s*ds
   const overlap=span(a,x,s)+span(b,x,s)-Math.abs(d)
   if(overlap<=0)return
   if(overlap<depth){const k=d<0?-1:1;nx=x*k;ns=s*k;depth=overlap;ref=body}
  }
 }
 const incident=ref===a?b:a,k=ref===a?1:-1
 const tx=-ns,ts=nx,sn=Math.sin(incident.a),cs=Math.cos(incident.a)
 const f=k*(nx*sn+ns*cs),r=k*(nx*cs-ns*sn)
 const end=Math.abs(f)>Math.abs(r)
 const ox=end?-Math.sign(f)*length*sn:-Math.sign(r)*width*cs
 const os=end?-Math.sign(f)*length*cs:Math.sign(r)*width*sn
 const tangent=(incident.x+ox-ref.x)*tx+(incident.s+os-ref.s)*ts
 const edge=end?width*(cs*tx-sn*ts):length*(sn*tx+cs*ts)
 const scale=span(ref,tx,ts)
 const low=Math.max(-scale,tangent-Math.abs(edge)),high=Math.min(scale,tangent+Math.abs(edge))
 const skew=end?r:f
 const tangentPoint=Math.abs(skew)<.025?(low+high)/2:skew*edge>0?low:high
 const distance=k*(span(ref,nx,ns)-depth/2)
 return {nx,ns,depth,x:ref.x+distance*nx+tangentPoint*tx,s:ref.s+distance*ns+tangentPoint*ts}
}
// The belt reacts to change in momentum, independently of which panel bent.
// Keep the strongest event in a tick, even for a simultaneous fence contact.
export function recordHit(b,other,time,front,right,speed,impulse,dx,ds,friction=0){
 if(b.hit?.time===time&&b.hit.impulse>=impulse)return false
 const sn=Math.sin(b.a),cs=Math.cos(b.a),len=Math.hypot(dx,ds)||1
 const dirF=(dx*sn+ds*cs)/len,dirR=(dx*cs-ds*sn)/len
 const x=b.x+front*sn+right*cs,s=b.s+front*cs-right*sn
 b.hit={time,other,speed,impulse,friction,x,s,front,right,dirF,dirR}
 return true
}
function record(b,other,t,h,speed,impulse,friction,sign){
 const dx=h.x-b.x,ds=h.s-b.s,sn=Math.sin(b.a),cs=Math.cos(b.a)
 const front=dx*sn+ds*cs,right=dx*cs-ds*sn
 const delta=impulse/b.mass
 // A light touch still pushes both cars, but does not repeatedly bill a
 // stationary bumper while the driver holds the accelerator.
 if(delta<.32)return
 const severity=Math.min(1,delta/9)
 b.stun=Math.max(b.stun,.07+.73*severity)
 const jx=sign*(h.nx*impulse-h.ns*friction),js=sign*(h.ns*impulse+h.nx*friction)
 if(recordHit(b,other,t,front,right,speed,impulse,jx,js,friction)){
  b.impact=Math.max(b.impact,severity);b.hitSide=right>=0?1:-1;b.contact=other.split(':')[0]
 }
 const crush=Math.min(.92,Math.max(0,delta-.8)*.088)
 const forward=.5+.5*clamp(front/.92,1),starboard=.5+.5*clamp(right/.65,1)
 for(const [key,weight] of [['fl',forward*(1-starboard)],['fr',forward*starboard],
  ['rl',(1-forward)*(1-starboard)],['rr',(1-forward)*starboard]]){
  if(crush*weight<=0)continue
  b.damage[key]=Math.min(1,b.damage[key]+crush*weight)
  b.dents??={}
  b.dents[key]={front,right}
 }
 b.springV=(b.springV||0)+severity*.32
}
function strike(a,b,keyA,keyB,t){
 const h=patch(a,b)
 if(!h)return false
 const {nx,ns,x,s,depth}=h
 const ax=x-a.x,as=s-a.s,bx=x-b.x,bs=s-b.s
 const inverse=1/a.mass+1/b.mass
 const relative=(x,s)=>(b.vx+bs*b.yaw-a.vx-as*a.yaw)*x+(b.vs-bx*b.yaw-a.vs+ax*a.yaw)*s
 const speed=-relative(nx,ns)
 function apply(x,s,amount,limit){
  const ra=as*x-ax*s,rb=bs*x-bx*s
  const j=clamp(amount/(inverse+ra*ra/a.inertia+rb*rb/b.inertia),limit)
  a.vx-=j*x/a.mass;a.vs-=j*s/a.mass;a.yaw-=j*ra/a.inertia
  b.vx+=j*x/b.mass;b.vs+=j*s/b.mass;b.yaw+=j*rb/b.inertia
  return j
 }
 if(speed>0){
  const rebound=speed<.7?0:.1+.16*Math.exp(-speed/7)
  const impulse=apply(nx,ns,speed*(1+rebound),Infinity)
  const friction=apply(-ns,nx,-relative(-ns,nx),.52*impulse)
  record(a,keyB,t,h,speed,impulse,friction,1)
  record(b,keyA,t,h,speed,impulse,friction,-1)
 }
 const correction=(depth+.0001)/inverse
 a.x-=nx*correction/a.mass;a.s-=ns*correction/a.mass
 b.x+=nx*correction/b.mass;b.s+=ns*correction/b.mass
 return true
}
function coast(b,h,patrol){
 const speed=Math.hypot(b.vx,b.vs)
 const fall=Math.max(0,1-h*(patrol?4.3:6.2)/Math.max(.01,speed))
 b.vx*=fall;b.vs*=fall
 b.x+=b.vx*h;b.s+=b.vs*h;b.a+=b.yaw*h
 b.yaw*=Math.exp(-h*(b.stun>0?1.45:4))
 if(Math.abs(b.yaw)<.008)b.yaw=0
}
function updateSpeed(b){
 const sn=Math.sin(b.a),cs=Math.cos(b.a)
 b.v=b.vx*sn+b.vs*cs;b.slip=b.vx*cs-b.vs*sn
}
export function stepTraffic(r,dt,constrain=()=>{}){
 const player=prepare(r.ride,1510),unit=r.roam&&r.patrol
 const bodies=[player],keys=['player']
 if(unit){bodies.push(prepare(unit,1840));keys.push('patrol')}
 const first=bodies.length
 for(const [i,b] of parkedBodies(r).entries()){
  bodies.push(r.parked?.[i]?prepare(b,1580):b)
  keys.push('parked:'+i)
 }
 const active=i=>i<first||!!r.parked?.[i-first]
 const speeds=bodies.map(b=>b.v)
 for(let i=1;i<bodies.length;i++)if(active(i)){
  const b=bodies[i]
  b.stun=Math.max(0,b.stun-dt);b.impact*=Math.exp(-6*dt)
  if(b.impact<.012){b.impact=0;b.contact='';b.hitSide=0}
 }
 // Player and AI movement have already run. Only free bodies take extra
 // integration steps. Iterate contacts again after a curb or secondary hit.
 const free=bodies.map((b,i)=>b===unit?!!b.detached:active(i))
 for(let pass=0;pass<3;pass++){
  for(let i=1;i<bodies.length;i++)if(active(i)){
   const b=bodies[i]
   if(!free[i])continue
   coast(b,dt/3,b===unit)
   constrain(b,r)
  }
  for(let i=player.water?1:0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
   if(!active(i)&&!active(j))continue
   const a=bodies[i],b=bodies[j]
   if(!strike(a,b,keys[i],keys[j],r.t))continue
   for(const index of [i,j]){
    const body=bodies[index]
    if(index>=first)(r.parked??={})[index-first]=body
    if(body===unit){
     body.detached=true;body.mode='coast';body.speed=0;delete body.merge
     body.recoverAt=r.t+Math.max(.35,body.stun)
    }
    if(index)constrain(body,r)
   }
  }
 }
 if(!player.water)updateSpeed(player)
 for(let i=1;i<bodies.length;i++)if(active(i)){
  const b=bodies[i]
  updateSpeed(b)
  b.accel=clamp((b.v-speeds[i])/dt,24)
  chassis(b,dt)
 }
}
