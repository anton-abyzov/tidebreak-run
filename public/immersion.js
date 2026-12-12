// Vehicle coordinates use metres and seconds. Marine chart zero is 72 cm below
// the apron. The four buoyant volumes approximate an initially sealed cabin.
import {recordHit} from './impact.js'
import {wave} from './course.js'
export {wave}
export const gateStation=225.55,gateHalfWidth=4.5,breakSpeed=12.5,towSeconds=8
const clamp=(x,m)=>Math.min(m,Math.max(-m,x))
const extent=(a,w,l)=>Math.abs(Math.sin(a))*l+Math.abs(Math.cos(a))*w

// Every corner has to fit through the moving leaf. Use the normal component
// of speed. Scraping along the end at high speed cannot tear out a solid post.
export function marinaContact(r,c,contact,dent){
 const sn=Math.sin(c.a),cs=Math.cos(c.a)
 const reach=extent(c.a,2.39,.99)
 const overlap=c.s+reach-gateStation
 if(overlap<=0)return
 const half=extent(c.a,.99,2.39)
 const outward=Math.sign(c.x)||1
 const clear=Math.abs(c.x)+half<gateHalfWidth-.08
 if(!r.breach&&clear&&c.vs>=breakSpeed){
  r.breach={t:r.t,x:c.x,vx:c.vx,vs:c.vs}
  // ~34 kJ goes into the two shear pins, bending the rail and launching debris.
  const before=c.vs
  c.vs=Math.sqrt(before*before-68000/(c.mass||1510))
  const nose=Math.sign(cs)||1
  for(const side of [-1,1])dent(c,2.32*nose,side*.62,.16+.16*Math.max(0,nose*sn*side))
  recordHit(c,'rail',r.t,nose*2.32,0,before,(c.mass||1510)*(before-c.vs),0,1)
  c.contact='rail';c.impact=Math.min(1,before/22);c.hitSide=Math.sign(sn)
  c.yaw+=clamp(sn*.35,.28)
 }
 if(!r.breach||(!clear&&c.s<=gateStation-reach+.68)){
  contact(c,0,-1,overlap,'barrier',0,0)
  return
 }
 if(!clear){
  contact(c,-outward,0,Math.abs(c.x)+half-gateHalfWidth+.08,'barrier',outward,0)
 }
 if(c.s<226)return
 // Once the centre of mass goes over the lip the wheels have no traction.
 // At low speed gravity tips the last axle off the apron.
 const nose=Math.sign(cs)||1
 c.water={t:r.t,speed:Math.hypot(c.vx,c.vs),x:c.x,s:226,vx:c.vx,vs:c.vs,
  depth:0,vy:-.1,pitchRate:.32*nose,rollRate:clamp(c.slip*.04,.3)}
 c.y=c.heave||0;c.braking=false;c.stun=0;c.boost=false
}

export function floatCar(c,t,dt){
 const w=c.water
 const speedBefore=c.v
 const mass=c.mass||1510
 const weight=mass*9.81
 const h=dt/4
 // Average flotation area ~3.45 m² at first. Water leaks in slowly,
 // increasing draft until the tow. Each corner has separate wet damping.
 for(let n=0;n<4;n++){
  const time=t-dt+(n+1)*h
  const sn=Math.sin(c.a),cs=Math.cos(c.a)
  const draft=.43+Math.min(.27,Math.max(0,time-w.t-1)*.043)
  let lift=0,mx=0,mz=0,depth=0
  for(const right of [-.74,.74])for(const front of [-1.46,1.46]){
   const x=c.x+right*cs+front*sn,s=c.s+front*cs-right*sn
   const dy=c.y-front*Math.sin(c.pitch)-right*Math.sin(c.roll)
   const vy=w.vy-front*w.pitchRate-right*w.rollRate
   const immersed=Math.max(0,wave(x,s,time)-.72-dy)
   depth+=immersed*.25
   const wet=Math.min(1,immersed/.25)
   const buoyancy=weight*.25*Math.min(2.65,immersed/draft)
   const drag=mass*.25*wet*vy*(2.6+.74*Math.abs(vy))
   // The back axle can still bear weight when the nose has cleared the quay.
   const lip=s<226&&dy<0?Math.max(0,-dy*42000-vy*3600):0
   const f=buoyancy-drag+lip
   lift+=f;mx-=front*f;mz-=right*f
  }
  w.depth=depth
  w.vy+=h*(lift-weight)/mass
  c.y+=w.vy*h
  w.pitchRate=clamp((w.pitchRate+h*mx/(mass*1.98))*Math.exp(-1.65*h),1.8)
  w.rollRate=clamp((w.rollRate+h*mz/(mass*.65))*Math.exp(-1.85*h),1.6)
  c.pitch=clamp(c.pitch+h*w.pitchRate,.48)
  c.roll=clamp(c.roll+h*w.rollRate,.37)
  const wet=Math.min(1,depth/.42)
  const drag=(v,k)=>v/(1+h*wet*(.45+k*Math.abs(v)))
  const forward=drag(c.vx*sn+c.vs*cs,.12)
  const side=drag(c.vx*cs-c.vs*sn,.42)
  c.vx=sn*forward+cs*side;c.vs=cs*forward-sn*side
  c.yaw*=Math.exp(-h*(.58+wet*2.4));c.a+=h*c.yaw
  c.x+=h*c.vx;c.s+=h*c.vs
  if(c.s<228.5){c.vs=Math.max(c.vs,1.25);c.s=Math.max(226,c.s)}
  // Keep the submerged body clear of both dock piles and the seawall.
  const edge=(c.s<238.2?8.53:31.8)-extent(c.a,.99,2.39)
  if(Math.abs(c.x)>edge){
   const sign=Math.sign(c.x)
   c.x=sign*edge;c.vx=-sign*Math.abs(c.vx)*.13;c.yaw*=.56
  }
 }
 c.v=c.vx*Math.sin(c.a)+c.vs*Math.cos(c.a)
 c.slip=c.vx*Math.cos(c.a)-c.vs*Math.sin(c.a)
 c.accel=clamp((c.v-speedBefore)/dt,30)
 c.steer*=Math.exp(-dt*6);c.impact*=Math.exp(-dt*5)
 c.heave=0;c.wet=0
 if(!w.splash&&w.depth>.025){
  w.splash=t;w.splashX=c.x;w.splashS=c.s;c.impact=Math.min(1,.22+w.speed/23);c.contact='water'
 }
 return t-w.t>=towSeconds
}
