import {Vector3,MathUtils} from 'three'
import {parkSolids} from './terrain.js'
import {fixtures,outerRail,surfaceHeight} from './curbs.js'
const clamp=MathUtils.clamp
export function orbitControls(canvas,read,seat){
 let rest=0,active=false,yaw=0,pitch=.16,distance=4,ride=false,head=0,rear=false
 const fingers=new Map(),held=new Set()
 function reset(){active=false;rear=false;fingers.clear();held.clear();head=0}
 function begin(){
  rear=false
  if(active)return
  active=true;distance=ride?8:4;pitch=ride?.23:.16;yaw=ride?-read().ride.a:-rest
 }
 function turn(x,y){
  begin();yaw-=x;pitch=clamp(pitch+y,-.48,1.25)
 }
 function zoom(f){begin();distance=clamp(distance*f,ride?4.1:.54,ride?14:7)}
 function portrait(){
  const r=read(),p=r?.players[seat()]
  if(!p)return
  if(ride){const show=!rear;reset();rear=show;return}
  if(active&&distance<1.1){reset();return}
  active=true;yaw=Math.PI-p.a-.21;pitch=.055;distance=.83
 }
 const gap=()=>{const [a,b]=fingers.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 canvas.onpointerdown=e=>{
  if(!read()||e.button!==0)return
  canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)
 }
 canvas.onpointermove=e=>{
  const prev=fingers.get(e.pointerId)
  if(!prev)return
  const pinch=fingers.size>1,old=pinch&&gap()
  fingers.set(e.pointerId,e)
  if(pinch)zoom(old/gap())
  else turn((e.x-prev.x)*.006,(e.y-prev.y)*.005)
 }
 canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1),-200,200)*.0018))},{passive:false})
 addEventListener('portraitview',portrait)
 addEventListener('padzoom',e=>zoom(Math.exp(e.detail)))
 addEventListener('padlook',e=>turn(...e.detail))
 addEventListener('keydown',e=>{
  if(!read()||e.repeat||document.querySelector('dialog[open]'))return
  if(e.code==='KeyV')portrait()
  held.add(e.code)
 })
 addEventListener('keyup',e=>held.delete(e.code))
 addEventListener('blur',()=>held.clear())
 const diff=(a,b)=>Number(held.has(a))-Number(held.has(b))
 const target=new Vector3(),offset=new Vector3()
 function apply(cam,center,r,dt,isRide,aim=target){
  if(ride!==isRide){ride=isRide;reset()}
  if(document.querySelector('dialog[open]'))held.clear()
  const x=diff('ArrowLeft','ArrowRight'),y=diff('ArrowDown','ArrowUp')
  if(x||y)turn(x*dt*2,y*dt*1.45)
  const z=diff('Minus','Equal')
  if(z)zoom(Math.exp(z*dt*1.6))
  const p=r.players[seat()]
  head=MathUtils.damp(head,diff('KeyQ','KeyZ')*.69,9,dt)
  if(ride&&rear){
   const a=r.ride.a
   cam.position.set(center.x+Math.sin(a)*6,center.y+2.05,center.z-Math.cos(a)*6)
   aim.set(center.x-3*Math.sin(a),center.y+1.02,center.z+3*Math.cos(a))
   cam.lookAt(aim)
   cam.fov=51
   return false
  }
  if(!active)return false
  const close=ride?0:1-MathUtils.smoothstep(distance,.9,3)
  target.copy(center);target.y+=ride?1.03:1.14+.47*close-(p.down?.49:0)
  offset.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw)
  if(!ride&&!r.roam){
   let t=1
   for(let j=1;j<=36;j++){
    const a=j/36,u=Math.abs(center.x+offset.x*a),s=-center.z-offset.z*a
    if(r.stage==='entry'?(s> -5.75||u>8.4):s< -4.6||u>8.1||(s>13.15&&s<20&&u>4.43)||(s>16&&r.stage==='vault')){t=(j-1)/36;break}
   }
   offset.multiplyScalar(Math.max(t,.06))
  }
  cam.position.copy(target).add(offset);cam.position.y=Math.max(.24,cam.position.y)
  aim.copy(target);cam.lookAt(aim);cam.fov=ride?56:59-close*19
  return close>.4
 }
 return {reset,apply,setRestHeading(angle){rest=angle},get heading(){return active?-yaw:0},get active(){return active||rear},get head(){return head}}
}

// Sweep the boom in physical space. Cars use oriented bounds so the camera
// can still slip past a bumper on a curve. Only test nearby parked cars.
const correctedAim=new Vector3()
const obstacles=fixtures.filter(o=>o.kind!=='car').concat(parkSolids)
const fixtureTops={pavilion:5.2,stair:2.8,parasol:3.2,lamp:6.6,beacon:6.6,signal:7.6,palm:10,bed:1.6,bollard:1.46,bench:1.49,bin:1.43}
export function safeBoom(cam,focus,cars,lane,aim=focus,breached=false){
 const dx=cam.position.x-focus.x,dz=cam.position.z-focus.z
 // For a high boom, lift the ray over the guardrail before contracting it.
 // This keeps rear view pointed at the road as the car nears either end.
 const gate=dz>0?-24.29:-225.71
 const crossing=dz?(gate-focus.z)/dz:Infinity
 if(!(breached&&dz<0&&Math.abs(focus.x+dx*crossing)<4.35)&&crossing>0&&crossing<1&&cam.position.y>1.3&&focus.y<1.3){
  const clearance=focus.y+(1.31-focus.y)/crossing
  if(clearance>cam.position.y){
   cam.position.y=Math.min(5,clearance)
   cam.lookAt(aim)
  }
 }
 const dy=cam.position.y-focus.y,distance=Math.hypot(dx,dy,dz)
 if(distance<.25)return
 let end=1
 for(const o of cars){
  if(!o.visible||Math.abs(o.position.z-focus.z)>distance+3.2)continue
  const sn=Math.sin(o.rotation.y),cs=Math.cos(o.rotation.y)
  const x=focus.x-o.position.x,z=focus.z-o.position.z
  const start=[x*cs-z*sn,focus.y-o.position.y,z*cs+x*sn]
  const delta=[dx*cs-dz*sn,dy,dz*cs+dx*sn]
  const lo=[-1.04,-.08,-2.48],hi=[1.04,1.42,2.48]
  let near=-Infinity,far=Infinity
  for(let i=0;i<3;i++){
   if(Math.abs(delta[i])<.00001){
    if(start[i]<lo[i]||start[i]>hi[i]){far=-Infinity;break}
    continue
   }
   const a=(lo[i]-start[i])/delta[i],b=(hi[i]-start[i])/delta[i]
   near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
  }
  if(near>0&&near<=far&&near<end)end=Math.max(.02,near-.13/distance)
 }
 // Sweep actual furniture rather than treating the whole footway as a
 // wall. The camera can follow a driver through the dropped curbs.
 const reach=dx*dx+dz*dz
 if(reach>.001)for(const o of obstacles){
  const x=focus.x-o.x,z=focus.z+o.s
  if(Math.abs(z)>distance+1||Math.abs(x)>distance+1)continue
  const radius=o.radius+.14
  const b=x*dx+z*dz,c=x*x+z*z-radius*radius
  const disc=b*b-reach*c
  if(disc<=0||b>=0||c<=0)continue
  const near=(-b-Math.sqrt(disc))/reach
  if(near<end&&focus.y+dy*near<fixtureTops[o.kind])end=Math.max(.02,near)
 }
 function blocked(t){
  const x=focus.x+dx*t,s=-focus.z-dz*t,y=focus.y+dy*t
  const lateral=Math.abs(x-lane(s))
  // Overhang the water on a high orbit. A low sweep stays on the deck
  // until the lens clears the rail, on either side of the launch ramp.
  if(s>224.82){
   if(breached&&Math.abs(x)<4.35)return y<.18
   const edge=Math.abs(Math.abs(x)-10.5)
   if(y<surfaceHeight(x,s)+.14)return true
   if(s>235.18||edge>1.46&&lateral>8.1)return y<1.64
   if(edge<=1.46)return false
   return s>225.69&&y<1.32
  }
  // Above the rail the boom can follow a vault in either direction.
  // Only the inland side ends in a continuous building wall.
  const east=x-lane(s)
  if(s<25.14&&Math.abs(x)>8.14&&Math.abs(x)<13.16)return s<16.53||y<1.57&&Math.abs(s-25)<.26||y<.58||y<1.68&&Math.abs(Math.abs(x)-10.65)>2.07
  if(east< -outerRail+.13||y<surfaceHeight(x,s)+.14)return true
  if(Math.abs(east-outerRail-.125)<.31&&y<1.58)return true
  if(lateral>8.12&&(s<25.14||s>224.86)&&y<1.56)return true
  return s<22||s>228||((s<24.29||s>225.71)&&y<1.3)||
   (y<.46&&(s<24.8||s>225.2))
 }
 // Refine the first blocked interval so the lens does not jump by a
 // full sample when the camera rotates beside a wall or a dock gate.
 for(let n=1;n<=40;n++){
  let hi=end*n/40
  if(!blocked(hi))continue
  let lo=end*(n-1)/40
  for(let j=0;j<7;j++){
   const mid=(lo+hi)/2
   if(blocked(mid))hi=mid
   else lo=mid
  }
  end=lo;break
 }
 if(end<1){
  // Lift over a very short occlusion instead of putting the lens inside
  // the player's back. No collision correction is applied to the seascape view.
  cam.position.copy(focus)
  cam.position.x+=dx*end;cam.position.z+=dz*end
  cam.position.y=Math.max(.28,focus.y+dy*end+Math.max(0,1.45-distance*end)*.93)
  // Keep looking down the road when the boom clips a curb. Only
  // redirect the gaze toward the body as the short-boom lift takes over.
  const lift=1-MathUtils.smoothstep(distance*end,.35,1.45)
  cam.lookAt(correctedAim.copy(aim).lerp(focus,lift))
 }
}
