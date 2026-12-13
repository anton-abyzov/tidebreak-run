import {newEntry,stepCourt,stepDoor} from './public/bank-link.js'
import {clearPoint,separate,sweep,vaultPlan,advanceVault} from './public/traverse.js'
import {stepCitizens,guideResponse,ensureCitizens} from './public/citizens.js'
import {setupObjects,handleHands,stepCoach,stepProps} from './public/hands.js'
import {updateCircuit} from './public/challenge.js'
import {recordHit,parkedBodies,stepTraffic} from './public/impact.js'
import {floatCar,marinaContact} from './public/immersion.js'
import {advancePatrol,parkedUnit,intersectsPatrol,patrolBlocksWalker} from './public/patrol.js'
import {catalog,priceFor,unavailable,receipt,totalDamage} from './public/garage.js'
import {duration,NPC_SECONDS} from './public/transfer.js'
import {newTake,ready,advanceTake} from './public/relay.js'
import {drivewayOpen,innerCurb,outerRail,fixtures,dockWalk} from './public/curbs.js'
import {tyreGrip,chassis,guideTurn,puddleDepth,wheelOffsets} from './public/road-feel.js'
import {props,filmProps} from './public/traffic.js'
import {lane,gates} from './public/course.js'
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
// Coordinates are metres: +s goes down the route, +x is rider-right.
// The room owns all integration and sends the same contact telemetry to both seats.
const dt=1/30
const clamp=(n,m)=>Math.min(m,Math.max(-m,n))
const damp=(a,b,k,h)=>b+(a-b)*Math.exp(-k*h)
// Keep a shoulder-width margin inside the portico ribs and column feet.
const portalFront=12.86, portalBack=20.16, portalHalfWidth=4.42

function direction(k){
 return k.vector||[+k.includes('d')-k.includes('a'),+k.includes('w')-k.includes('s')]
}
export function moveRunner(p,k,locked){
 const [dx,ds]=direction(k)
 const len=Math.hypot(dx,ds),speed=6/Math.max(1,len)
 const x=p.x,s=p.s
 let nx=clamp(x+dx*speed*dt,7.68),ns=Math.max(-1,Math.min(locked?portalFront:28,s+ds*speed*dt))
 // Sliding contact. The portico has solid wings on either side of the opening.
 // Separate the crossed face, so walking into a pillar cannot teleport a runner.
 if(ns>portalFront&&ns<portalBack&&Math.abs(nx)>portalHalfWidth){
  if(s<=portalFront||Math.abs(x)>portalHalfWidth&&s<16.8)ns=portalFront
  else if(s>=portalBack||Math.abs(x)>portalHalfWidth)ns=portalBack
  else nx=clamp(nx,portalHalfWidth)
 }
 p.x=nx;p.s=ns
 p.moving=Math.hypot(nx-x,ns-s)>.0001
 if(p.moving)p.a=Math.atan2(nx-x,ns-s)
}

// Approximate the footprint with overlapping discs along the keel or chassis.
// Positive offset lies ahead of the centre. The bow narrows and engines project aft.
const coupe=[[-1.35,.95],[0,.95],[1.35,.95]]
const launch=[[-2.45,1.04],[-1.36,1.47],[0,1.47],[1.42,1.27],[2.5,.87],[3.3,.55]]
const freshDamage=()=>({fl:0,fr:0,rl:0,rr:0})
const initialRide=previous=>({
 water:null,y:0,stun:0,hit:null,dents:previous?.dents??{},
 damage:previous?.damage??freshDamage(),broken:previous?.broken??{},braking:false,
 x:0,s:26,v:0,a:0,vx:0,vs:0,steer:0,yaw:0,slip:0,accel:0,
 wet:0,heave:0,springV:0,roll:0,pitch:0,impact:0,hitSide:0,contact:'',boost:false
})

function dent(c,front,right,amount){
 c.damage??=freshDamage()
 const region=(front>=0?'f':'r')+(right>=0?'r':'l')
 c.damage[region]=Math.min(1,c.damage[region]+amount)
 c.dents??={}
 c.dents[region]={front,right}
}
function strikeProps(c,time,objects=props){
 c.broken??={}
 const sin=Math.sin(c.a),cos=Math.cos(c.a)
 for(const [i,o] of objects.entries()){
  if(c.broken[i]||Math.abs(c.s-o.s)>3)continue
  const dx=o.x-c.x,ds=o.s-c.s
  const front=dx*sin+ds*cos,right=dx*cos-ds*sin
  const radius=o.kind==='drum'?.37:o.kind==='cone'?.24:.16
  if(Math.hypot(Math.max(0,Math.abs(front)-1.38),right)>.95+radius)continue
  const speed=Math.hypot(c.vx,c.vs)
  if(speed<.35)continue
  c.broken[i]={time,x:c.vx,s:c.vs}
  const mass=o.kind==='drum'?1:o.kind==='sign'?.8:.52
  const impulse=mass*Math.min(1,.22+speed/22)
  dent(c,front,right,impulse*.6)
  recordHit(c,o.kind,time,front,right,speed,(c.mass||1510)*speed*.16*impulse,c.vx,c.vs)
  c.vx*=1-.16*impulse;c.vs*=1-.16*impulse;c.v*=1-.16*impulse
  if(impulse>c.impact){c.impact=impulse;c.hitSide=right>=0?1:-1;c.contact=o.kind}
 }
}
function contact(time,c,nx,ns,depth,kind,side,offset,boat=false){
 c.x+=depth*nx;c.s+=depth*ns
 const beforeX=c.vx,beforeS=c.vs,normal=c.vx*nx+c.vs*ns
 if(normal>=0)return
 // Lose the inward component, keep most tangential motion and bounce slightly.
 const rebound=kind==='buoy'?.22:.12
 const keep=1-Math.min(.21,-normal*.014)
 c.vx=(c.vx-normal*nx)*keep-normal*nx*rebound
 c.vs=(c.vs-normal*ns)*keep-normal*ns*rebound
 c.yaw=clamp(c.yaw*.6+nx*offset*(-normal)*.025,1.6)
 if(!boat&&(kind==='curb'||kind==='barrier')&&-normal>1.5){
  const sin=Math.sin(c.a),cos=Math.cos(c.a)
  const right=ns*sin-nx*cos,axial=-(nx*sin+ns*cos)
  const front=offset?offset+.95*axial:2.32*axial
  const amount=Math.min(.8,-normal/24)
  if(Math.abs(right)<.15){
   for(const sign of [-1,1])dent(c,front,sign*.49,amount*.5)
  }else dent(c,front,right,amount)
  const dx=beforeX-c.vx,ds=beforeS-c.vs
  recordHit(c,kind,time,front,right,-normal,(c.mass||1510)*Math.hypot(dx,ds),dx,ds)
 }
 const impulse=Math.min(1,-normal/13)
 if(impulse>=c.impact){
  c.impact=impulse;c.hitSide=side;c.contact=kind
 }
}

// Resolve the nearest point on either face of each intact curb, including
// the rounded end of an opening. The street and pavement share the same hull.
const spacing=.25
const edges=Array.from({length:920},(_,n)=>{
 const s=n*spacing
 if(drivewayOpen(s+spacing/2))return null
 const x=lane(s),dx=lane(s+spacing)-x
 return {x,s,dx,len2:dx*dx+spacing*spacing}
})
function roadContact(c,offset,radius,sin,cos,dynamic,touch){
 const x=c.x+offset*sin,s=c.s+offset*cos,dx=x-lane(s)
 const side=Math.sign(dx),across=Math.abs(dx)
 if(across<innerCurb-radius*1.3)return
 if(across>outerRail-radius*1.3){
  const slope=lane(s+.5)-lane(s-.5),length=Math.hypot(1,slope)
  const depth=(across-outerRail)/length+radius
  if(depth>0)touch(c,-side/length,side*slope/length,depth,'barrier',side,offset)
 }
 if(across>innerCurb){
  if(s<25+radius)touch(c,0,1,25+radius-s,'barrier',0,offset)
  if(s>225-radius)touch(c,0,-1,s-225+radius,'barrier',0,offset)
 }
 if(Math.abs(across-innerCurb)<radius*1.3){
  let nearest=radius,nx=0,ns=0
  for(let j=Math.floor((s-radius)/spacing);j<=(s+radius)/spacing;j++){
   const e=edges[j]
   if(!e)continue
   const u=x-e.x-side*innerCurb,v=s-e.s
   const t=Math.min(1,Math.max(0,(u*e.dx+v*spacing)/e.len2))
   const px=u-t*e.dx,ps=v-t*spacing,d=Math.hypot(px,ps)
   if(d<nearest){nearest=d;nx=d?px/d:-side;ns=d?ps/d:0}
  }
  if(nearest<radius)touch(c,nx,ns,radius-nearest,'curb',side,offset)
 }
 for(const f of fixtures){
  if(dynamic&&f.kind==='car')continue
  const reach=radius+f.radius
  const ds=c.s+offset*cos-f.s
  if(Math.abs(ds)>=reach)continue
  const delta=c.x+offset*sin-f.x,d=Math.hypot(delta,ds)
  if(d<reach)touch(c,d?delta/d:-side,d?ds/d:0,reach-d,'barrier',side,offset)
 }
}
function wetWheels(c,sin,cos){
 let water=0
 for(const [right,front] of wheelOffsets)
  water+=puddleDepth(c.x+right*cos+front*sin,c.s+front*cos-right*sin)
 return water/wheelOffsets.length
}

function resolveHull(c,boat,gate,roam,room){
 const touch=(...args)=>contact(room?.t??0,...args)
 const sin=Math.sin(c.a),cos=Math.cos(c.a)
 for(const [offset,radius] of boat?launch:coupe){
  if(!boat){roadContact(c,offset,radius,sin,cos,!!room,touch);continue}
  const s=c.s+offset*cos
  const dx=c.x+offset*sin
  const side=Math.sign(dx)
  const depth=Math.abs(dx)-32+radius
  if(depth>0)touch(c,-side,0,depth,'bank',side,offset)
  // Allow room for both outboards between the landing piers. Resolve the tips too.
  if(boat&&s<236+radius&&Math.abs(dx)>8.64-radius&&Math.abs(dx)<12.3+radius){
   const x=Math.abs(dx),ds=Math.max(0,s-236),sideX=x<10.47?-1:1
   const across=sideX<0?8.64-x:x-12.3
   if(across<0){
    if(ds>0||s>236+across)touch(c,0,1,radius+236-s,'bank',side,offset)
    else touch(c,sideX*side,0,radius-across,'bank',-sideX*side,offset)
   }else{
    const d=Math.hypot(across,ds)
    if(d<radius)touch(c,d?sideX*side*across/d:sideX*side,d?ds/d:0,radius-d,'bank',-sideX*side,offset)
   }
  }
  if(!boat||!gate||Math.abs(s-gate[0])>radius+.66)continue
  for(const pole of [-1,1]){
   const px=c.x+offset*sin-(gate[1]+pole*8),ps=c.s+offset*cos-gate[0]
   const distance=Math.hypot(px,ps)
   const overlap=radius+.66-distance
   if(overlap<=0)continue
   const nx=distance>1e-6?px/distance:-pole,ns=distance>1e-6?ps/distance:0
   touch(c,nx,ns,overlap,'buoy',-Math.sign(nx)||pole,offset)
  }
 }
 if(roam&&room&&c===room.ride&&c.s>222.9)marinaContact(room,c,touch,dent)
 else if(roam&&c.s>223)touch(c,0,-1,c.s-223,'barrier',0,0)
 const min=boat?229.6:roam?27:26
 if(c.s<min)touch(c,0,1,min-c.s,'barrier',0,0,boat)
}

// A loose patrol or parked shell still respects the curbs and both quays.
// Its own bay is no longer an immovable fixture.
function constrainTraffic(b,r){
 resolveHull(b,false,null,true,r)
}
export function moveRide(c,boat,k,boost,gate,roam=false,room=null){
 const skid=Math.min(1,(c.stun||0)*3)
 if(skid)c.stun=Math.max(0,c.stun-dt)
 const turn=direction(k)[0],gas=+k.includes('w')-k.includes('s')
 // Rooms persisted before the upgrade stored forward speed and lateral velocity only.
 c.vs??=c.v*Math.cos(c.a)
 c.steer=damp(c.steer??0,turn,boat?8:13,dt)
 c.impact=(c.impact??0)*Math.exp(-6*dt)
 if(c.impact<.012){c.impact=0;c.hitSide=0;c.contact=''}
 const oldV=c.v
 c.boost=boost
 // At 36 m/s, two substeps travel at most .6 m each, less than a buoy radius.
 for(let step=0;step<2;step++){
  const h=dt/2
  const speed=Math.abs(c.v),authority=clamp(c.v/(boat?4:5),1)
  const rate=(boat?1.74:1.84)/(1+speed*speed*(boat?.00053:.0007))
  const returnRate=(turn?.78:boat?1.86:2.45)*Math.abs(authority)
  const desired=c.steer*authority*rate-(roam?0:c.a*returnRate)
  c.yaw=damp(c.yaw??0,desired*(1-skid),boat?9:15-13.7*skid,h)
  c.a=roam?c.a+c.yaw*h:clamp(c.a+c.yaw*h,1.07)
  const sin=Math.sin(c.a),cos=Math.cos(c.a)
  let u=c.vx*sin+c.vs*cos
  c.wet=boat?0:wetWheels(c,sin,cos)
  const surface=boat?1:tyreGrip(c.x,c.s)*(1-.17*c.wet)
  const grip=boat?3.8:(12-10*skid)*surface
  const slip=(c.vx*cos-c.vs*sin)*Math.exp(-grip*h)
  const braking=gas*u<0,thrust=braking?(boat?12:19):gas<0?6:boost?(boat?18:19):boat?10:11
  const drag=(boat?.25:.11)+(boat?.014:.009)*Math.abs(u)
  u+=h*(gas*(1-.8*skid)*thrust*(boat?1:.64+.36*surface)-drag*u)
  if(!gas)u=Math.sign(u)*Math.max(0,Math.abs(u)-h*(boat?1.3:.65))
  u=Math.min(roam?20:36,Math.max(-6,u))
  c.vx=sin*u+cos*slip;c.vs=cos*u-sin*slip
  c.x+=c.vx*h;c.s+=c.vs*h
  resolveHull(c,boat,gate,roam,room)
  c.v=c.vx*sin+c.vs*cos
  c.slip=c.vx*cos-c.vs*sin
  if(c.water)return
 }
 c.accel=clamp((c.v-oldV)/dt,24)
 if(!boat){
  c.wet=wetWheels(c,Math.sin(c.a),Math.cos(c.a))
  chassis(c,dt)
 }
}

// Roam uses the same road and coupe contacts, with free steering in both directions.
function park(c,s,direction){
 const slope=lane(s+.5)-lane(s-.5)
 Object.assign(c,initialRide(c),{s,x:lane(s),a:Math.atan(slope)+(direction<0?Math.PI:0)})
}
function walkRoad(r,p,k,traffic,tap){
 const [dx,ds]=direction(k),speed=6*dt/Math.max(1,Math.hypot(dx,ds))
 const trying=Math.hypot(dx,ds)>.12
 const plan=()=>vaultPlan(r,p,trying?dx:Math.sin(p.a),trying?ds:Math.cos(p.a),traffic)
 if(tap&&!p.jump&&!p.vault){
  p.vault=plan()||null
  if(!p.vault)p.jump=dt/.8
 }
 if(p.vault){
  p.near=null;p.vaultHint=null
  advanceVault(r,p,traffic,dt)
  return
 }
 sweep(r,p,dx*speed,ds*speed,traffic)
 if(trying&&!p.moving)p.a=Math.atan2(dx,ds)
 p.vaultHint=p.jump?null:plan()?.kind??null
}
// The same board clock drives the local and remote animation. Keep the player
// on the pavement at the door, with the visual rig responsible for the seat arc.
function doorway(c,side){
 return {x:c.x+side*1.62*Math.cos(c.a),s:c.s-side*1.62*Math.sin(c.a)}
}
function exitOnStreet(q){
 return q.s>=25.59&&q.x<lane(q.s)+outerRail-.45
}
function board(p,c,kind,side){
 // Use the opposite door if the usual one would swing across the seafront.
 if(kind==='exit'&&!exitOnStreet(doorway(c,side))&&exitOnStreet(doorway(c,-side)))side=-side
 p.board={kind,t:0,side}
 p.moving=false;p.jump=0
 if(kind==='exit')Object.assign(p,doorway(c,side))
 p.a=c.a-side*Math.PI/2
}
function advanceBoard(p,c){
 const b=p.board
 const target=doorway(c,b.side)
 // A runner arriving on the other side first rounds the nearest bumper.
 // Use the coupe's local coordinates even if it is parked across the road.
 const sin=Math.sin(c.a),cos=Math.cos(c.a)
 const right=(p.x-c.x)*cos-(p.s-c.s)*sin
 const front=(p.x-c.x)*sin+(p.s-c.s)*cos
 const rounding=b.kind!=='exit'&&right*b.side<1.36
 // While rounding the bumper, keep all rendered transfer curves at zero.
 // Door, motorist and seat motion begin together on the assigned side.
 // Finish the walk along the flank before the rig reaches for the latch.
 // A normal entry has a much shorter reach phase than the occupied transfer.
 const nearDoor=Math.abs(front)<(b.kind==='take'?.78:.36)&&Math.abs(right-b.side*1.62)<(b.kind==='take'?1.26:.51)
 if(b.t>0||b.kind==='exit'||(!rounding&&nearDoor))b.t=Math.min(1,b.t+dt/duration(b.kind))
 if(rounding){
  const along=front<0?-2.82:2.82
  const across=Math.abs(front)<2.77&&right*b.side<0?-b.side*1.62:b.side*1.62
  target.x=c.x+along*sin+across*cos
  target.s=c.s+along*cos-across*sin
 }
 const dx=target.x-p.x,ds=target.s-p.s
 const approach=Math.min(1,dt*9/Math.max(.001,Math.hypot(dx,ds)))
 p.x+=dx*approach;p.s+=ds*approach
 p.moving=approach<1||rounding
 p.a=p.moving?Math.atan2(dx,ds):c.a-b.side*Math.PI/2
 if(b.t<1-1e-8)return
 p.seat=b.kind!=='exit';p.board=null;p.moving=false;p.a=c.a
}
function clearExit(r,p,side){
 const c=r.ride,traffic=[c,r.patrol,...parkedBodies(r)]
 const dest=doorway(c,side)
 if(exitOnStreet(dest)&&clearPoint(r,dest,p,traffic,null,true)){Object.assign(p,dest);return}
 for(const offset of [side,side*2,0,Math.PI,-side,-side*2,-side*Math.PI/2]){
  const distance=Math.cos(offset)**2>.7?3:2.2
  const q={x:c.x+distance*Math.sin(c.a+offset),s:c.s+distance*Math.cos(c.a+offset)}
  if(!exitOnStreet(q)||!clearPoint(r,q,p,traffic,null,true))continue
  Object.assign(p,q);return
 }
 Object.assign(p,{x:c.x,s:c.s})
 separate(r,p,traffic,true)
}
function roamHints(r){
 const c=r.ride,stopped=!c.water&&c.s<224.7&&Math.hypot(c.vx,c.vs)<1
 const releasing=r.players.some(p=>p?.board?.kind==='exit')
 const busy=r.players.some(p=>p?.board)||['arrest','release'].includes(r.response?.phase)
 for(const p of r.players)if(p){
  p.canEnter=p.s>=25.59&&p.x<lane(p.s)+13&&!p.ai&&!p.seat&&!p.board&&!p.jump&&stopped&&!releasing&&!dockWalk(p.x,p.s)&&Math.hypot(p.x-c.x,p.s-c.s)<=3.5
  p.canExit=!p.ai&&p.seat&&stopped&&!busy
 }
 r.canEnter=r.players[0]?.canEnter??false;r.canExit=r.players[0]?.canExit??false
}
// Recovery and restaging are discontinuous moves. Keep the cruiser in place
// and use the nearest free section of road behind the requested position.
function stageCoupe(r,s,direction){
 const c=r.ride,cars=[r.patrol,...parkedBodies(r)]
 const at=Math.min(220,Math.max(27,s))
 for(let j=0;j<204;j++){
  const pos=at+(j%2?1:-1)*Math.ceil(j/2)*2
  if(pos<27||pos>221||pos>at&&r.job?.status==='rolling')continue
  park(c,pos,direction)
  if(!cars.some(b=>intersectsPatrol(b,c))&&!r.players.some(p=>p&&!p.ai&&!p.seat&&patrolBlocksWalker(c,p)))return
 }
}
function stepRoam(r,inputs,actions,save){
 setupObjects(r);ensureCitizens(r)
 const c=r.ride,ps=r.players,occupant=r.occupant
 if(occupant?.state==='leaving'){
  occupant.t=Math.min(1,occupant.t+dt/NPC_SECONDS)
  if(occupant.t>1-1e-8)Object.assign(occupant,{state:'gone',t:1,cleared:r.t})
 }
 const pressed=i=>actions.get(r.keys[i])
 const keys=i=>inputs.get(r.keys[i])||''
 const driving=r.driver!==null&&ps[r.driver].seat
 const held=['arrest','release'].includes(r.response?.phase)
 if(!r.response&&driving&&r.job?.status!=='rolling'&&pressed(r.driver)?.has('2')&&
    !ps.some((p,i)=>pressed(i)?.has('e'))&&ready(r)){
  r.breach=null;r.parked={};r.towed=null;r.challenge=null;r.bursts=[];r.objects=null;setupObjects(r)
  Object.assign(c,initialRide());stageCoupe(r,52,1)
  newTake(r)
  for(const p of ps)if(p.seat)Object.assign(p,{x:c.x,s:c.s,a:c.a})
  save()
 }
 // Straighten is a recovery control. It must not act as an instant brake at the finish.
 const recover=r.job?.status!=='rolling'||Math.hypot(c.vx,c.vs)<2||Math.cos(c.a)<0&&c.s<200
 const tow=c.water&&(driving&&pressed(r.driver)?.has('r')||floatCar(c,r.t,dt))
 if(tow){
  stageCoupe(r,197,-1)
  r.towed=r.t
 }else if(!r.response&&!c.water&&driving&&recover&&!ps.some(p=>p.board)&&pressed(r.driver)?.has('r'))stageCoupe(r,c.s,r.job?.status==='rolling'?1:c.s>125?-1:1)
 roamHints(r)
 // Resolve exits first. A departing driver also lets the passenger out.
 if(!held&&driving&&ps[r.driver].canExit&&pressed(r.driver)?.has('e')){
  for(const [i,p] of ps.entries())if(p.seat&&!p.ai)board(p,c,'exit',i===r.driver?-1:1)
  if(ps[0].board?.side===ps[1].board?.side){
   // If the parked car has just one clear door, let its nearest occupant
   // step out first. The other slides across the seat once it is free.
   const side=ps[0].board.side,waiting=ps[side===-1?1-r.driver:r.driver]
   waiting.board.wait=duration('exit')+.1
   Object.assign(waiting,{x:c.x,s:c.s})
  }
 }else for(const [i,p] of ps.entries()){
  if(held||p.down||p.touch||!pressed(i)?.has('e'))continue
  if(p.canExit)board(p,c,'exit',1)
  else if(p.canEnter){
   const first=r.driver===null
   if(first)r.driver=i
   const take=first&&occupant?.state==='seated'
   board(p,c,take?'take':'enter',first?-1:1)
  }
 }
 if(ps.some(p=>p.board)){
  Object.assign(c,initialRide(c),{x:c.x,s:c.s,a:c.a})
 }else if(!tow&&!c.water&&(driving||Math.hypot(c.vx,c.vs,c.yaw)>.001)){
  const raw=driving&&!held?keys(r.driver):''
  // The film unit rolls off its assisted throttle before the finish.
  // Leave the actual stop to the driver even at low frame rates.
  const assisted=r.job?.status==='rolling'&&Math.abs(direction(raw)[0])<.02&&raw.includes('w')
  const previousSpeed=c.v
  const k=assisted?{vector:[guideTurn(c),0],includes:key=>raw.includes(key)}:raw
  if(!k.includes('s'))c.braking=false
  else if(c.v>.1)c.braking=true
  moveRide(c,false,k,false,null,true,r)
  if(assisted&&c.s>178&&c.v>0){
   const cruise=Math.sqrt(81+12*Math.max(0,205-c.s))
   const target=Math.min(c.v,Math.max(previousSpeed-7*dt,cruise))
   const ratio=target/c.v
   c.vx*=ratio;c.vs*=ratio;c.v=target
   c.accel=clamp((target-previousSpeed)/dt,24)
  }
  strikeProps(c,r.t,r.job?filmProps:props)
  if(!c.water&&c.braking&&c.v<.25&&c.v>-.9&&!c.stun)Object.assign(c,{v:0,vs:0,vx:0,yaw:0,slip:0,accel:0})
 }
 if(!guideResponse(r,dt))advancePatrol(r,dt)
 r.approach={vx:c.vx,vs:c.vs}
 stepTraffic(r,dt,constrainTraffic)
 const cars=ps.some(p=>!p.ai&&!p.seat)?parkedBodies(r):[]
 const traffic=[r.patrol,...cars]
 if(!c.water)traffic.push(c)
 stepProps(r,traffic,dt)
 stepCoach(r,traffic,dt)
 for(const [i,p] of ps.entries()){
  if(p.ai)continue
  if(p.board){
   const {kind,side}=p.board
   if(p.board.wait>0){
    p.board.wait=Math.max(0,p.board.wait-dt)
    if(!p.board.wait)Object.assign(p,doorway(c,side))
    continue
   }
   advanceBoard(p,c)
   if(kind==='take'&&p.board?.t>0&&occupant?.state==='seated')
    Object.assign(occupant,{state:'leaving',t:dt/NPC_SECONDS})
   if(!p.board&&kind==='exit'){
    clearExit(r,p,side)
    if(i===r.driver)r.driver=null
   }
  }else if(p.seat)Object.assign(p,{x:c.x,s:c.s,a:c.a})
  else{
   if(!p.vault)separate(r,p,traffic)
   if(p.vault||!p.down&&!p.touch&&!p.slide)walkRoad(r,p,keys(i),traffic,pressed(i)?.has('j'))
   else {p.moving=false;p.vaultHint=null}
   if(!p.vault&&p.s>=25.59)handleHands(r,p,pressed(i)||new Set(),traffic,dt)
  }
 }
 const earned=updateCircuit(r,keys,pressed,traffic,dt)
 const entered=stepCourt(r,keys,dt)
 for(const [i] of ps.entries())pressed(i)?.clear()
 r.stage=r.driver!==null&&ps[r.driver].seat?'drive':'roam'
 const released=stepCitizens(r,dt)
 delete r.approach
 if(released){
  stageCoupe(r,Math.max(33,Math.min(c.s-7,214)),c.s>125?-1:1)
  r.released=r.t
  for(const p of ps)if(p.seat)Object.assign(p,{x:c.x,s:c.s,a:c.a})
 }
 const finished=advanceTake(r,dt)
 if(entered||earned||released||finished||tow||r.breach?.t===r.t||c.water?.t===r.t||c.hit?.time===r.t&&c.hit.speed>2)save()
 roamHints(r)
}

function plazaClear(x,s){
 // Each terminal has a wide plinth. Its 2 m action ring remains accessible.
 return Math.hypot(Math.max(0,Math.abs(Math.abs(x)-4)-.315),Math.max(0,Math.abs(s+7)-.28))>=.39
}
function entryWalk(p,dx,ds){
 const speed=6*dt/Math.max(1,Math.hypot(dx,ds))
 const x=p.x,s=p.s
 const nx=clamp(p.x+dx*speed,7.6),ns=Math.max(-16,Math.min(-6.64,p.s+ds*speed))
 if(plazaClear(nx,ns)){p.x=nx;p.s=ns}
 else if(plazaClear(nx,s))p.x=nx
 else if(plazaClear(x,ns))p.s=ns
 p.moving=Math.hypot(p.x-x,p.s-s)>.0001
 if(p.moving)p.a=Math.atan2(p.x-x,p.s-s)
}
// Keep Rio clear of the runner without changing human input or pad distance.
// Near a corner, choose the nearest clear point on the separation circle.
function spaceCompanion(lead,p){
 const dx=p.x-lead.x,ds=p.s-lead.s,min=1.18
 if(Math.hypot(dx,ds)>=min)return
 const heading=Math.atan2(ds,dx)
 for(let i=0;i<=32;i++){
  const a=heading+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/16
  const x=lead.x+min*Math.cos(a),s=lead.s+min*Math.sin(a)
  if(Math.abs(x)>7.6||s< -16||s> -6.64||!plazaClear(x,s))continue
  p.x=x;p.s=s;p.moving=true
  return
 }
}
const advanceSecond=value=>value+dt>=1-1e-8?1:value+dt
function stepEntry(r,inputs){
 const e=r.entry,ps=r.players
 if(e.progress===1){
  e.open=advanceSecond(e.open)
  const gate=e.route==='gallery'?-4:4
  const reverse=ps[1].ai&&ps[1].x<ps[0].x
  ps.forEach((p,i)=>{
   const dx=gate+(i?.78:-.78)*(reverse?-1:1)-p.x
   entryWalk(p,dx,Math.abs(dx)>.07?0:-6.64-p.s)
  })
  if(ps[1].ai)spaceCompanion(ps[0],ps[1])
  if(e.open===1){
   r.stage='vault';r.t=0
   ps.forEach((p,i)=>Object.assign(p,{x:i?2:-2,s:0,a:0,moving:false}))
  }
  return
 }
 const holding=[]
 for(const [i,p] of ps.entries()){
  if(p.ai){
   // Let the human choose the entrance. Rio follows without operating a relay.
   const lead=ps[0]
   if(lead.x!==-2||lead.s!==-14)entryWalk(p,lead.x+(lead.x>0?-1.6:1.6)-p.x,lead.s-1-p.s)
   else p.moving=false
   spaceCompanion(lead,p)
   continue
  }
  const k=inputs.get(r.keys[i])||''
  entryWalk(p,...direction(k))
  const route=p.x<0?'gallery':'atrium'
  // The original action button also works on the single-step route.
  if((k.includes('e')||route==='gallery'&&k.includes('f'))&&Math.hypot(Math.abs(p.x)-4,p.s+7)<=2)
   holding.push(route)
 }
 if(e.release){
  if(!r.keys.some(key=>inputs.get(key)?.includes('e')))e.release=false
  if(!holding.includes('gallery'))return
  e.release=false
  holding.splice(0,holding.length,'gallery')
 }
 // Concurrent inputs never double the rate or mix progress across terminals.
 const route=holding.includes(e.route)?e.route:holding[0]
 if(!route){e.progress=0;if(!e.step)e.route=null;return}
 if(route!==e.route)Object.assign(e,{route,progress:0,step:0})
 e.progress=advanceSecond(e.progress)
 if(e.progress===1&&route==='atrium'&&!e.step)Object.assign(e,{progress:0,step:1,release:true})
}

export function engine(rooms,save,assigned,wallets=new Map(),makeCode=()=>hex(3).toUpperCase()){
const live=new Map(),inputs=new Map(),actions=new Map()
// A room seat can be resumed independently of a portable wallet. Only one
// live seat may write a wallet. Guests retain room-local credits on reconnect.
const activeWallets=new Map()
// Retain reserved co-op seats. Disconnected solo tabs can reconnect briefly.
// Under pressure reclaim the oldest vacant solo room before refusing a guest.
function idleLimit(r){return r.solo?120000:3600000}
function makeSpace(){
 let oldest=null
 for(const [id,room] of rooms){
  if(room.keys.some(key=>live.has(key)))continue
  if(Date.now()-room.updated>idleLimit(room))rooms.delete(id)
  else if(room.solo&&(!oldest||room.updated<oldest.updated))oldest=room
 }
 if(rooms.size>=200&&oldest)rooms.delete(oldest.code)
}
function syncWallet(r,i){
 const p=r.players[i],key=r.walletKeys?.[i]
 // A new visitor owns nothing. Save only after the first award.
 if(key&&(p.bank||p.owned.length>1||wallets.has(key)))wallets.set(key,{bank:p.bank,gear:p.gear,owned:[...p.owned]})
}
function bindWallet(r,i,requested,fresh,leaving){
 const p=r.players[i]
 p.gear??='stock';p.owned??=['stock']
 r.walletKeys??=[null,null]
 let key=r.walletKeys[i]
 if(!key&&typeof requested==='string'&&!p.temporary){
  // Never turn a caller-supplied unknown ID into a new wallet.
  key=fresh&&(wallets.has(requested)||activeWallets.has(requested))?requested:hex(24)
  // A new page may connect before the browser delivers the old close event.
  // Require both this browser's wallet and the departing tab's private seat.
  if(leaving&&activeWallets.get(key)===leaving&&!r.walletKeys.includes(key)){
   const prior=live.get(leaving)
   prior?.detach();prior?.close(4001)
  }
  if(activeWallets.has(key)||r.walletKeys.includes(key)){
   p.temporary=true
   return
  }
  r.walletKeys[i]=key
 }
 if(!key)return
 const previous=activeWallets.get(key)
 if(previous&&previous!==r.keys[i]){
  const prior=live.get(previous)
  // Local WebSocket close events can arrive after the next simulation tick.
  prior?.detach();prior?.close(4001)
 }
 activeWallets.set(key,r.keys[i])
 const account=wallets.get(key)
 if(account)Object.assign(p,{bank:account.bank,gear:account.gear,owned:[...account.owned]})
 else syncWallet(r,i)
 return key
}
function settle(r){
 for(const [i,p] of r.players.entries())if(p&&!p.ai)syncWallet(r,i)
 save()
}
function purchase(r,i,id){
 const reason=unavailable(r,i,id)
 if(reason)return {ok:false,message:reason}
 const p=r.players[i],cost=priceFor(p,r.ride,id)
 if(id==='repair')Object.assign(r.ride,{damage:freshDamage(),dents:{},hit:null,impact:0,contact:'',hitSide:0})
 else if(id==='energy')Object.assign(p,{energy:100,charge:0})
 else{
  if(!p.owned.includes(id))p.owned.push(id)
  p.gear=id
 }
 p.bank-=cost
 syncWallet(r,i);save()
 return {ok:true,message:catalog.find(item=>item.id===id).name+(cost?' · −'+cost+' CR':' · equipped')}
}
function enterVault(r){
 const entry=r.entry
 // Keep the WebSocket, run, room, players and their earned wallet data.
 for(const key of r.keys){inputs.delete(key);actions.delete(key)}
 Object.assign(r,{roam:false,fromStreet:true,stage:'vault',t:0,sync:0,gate:0,pot:0,
  patrol:null,occupant:null,job:null,parked:{},breach:null,towed:null,driver:null,ride:initialRide(),
  challenge:null,objects:null,bursts:[],response:null,citizens:null,handCue:null,canEnter:false,canExit:false,
  bots:[-1,1].map(k=>({x:k*3,s:9,hp:100})),entry})
 r.players.forEach((p,i)=>Object.assign(p,{...playerStart(i),s:0,ingress:null,touch:null,near:null,
  slide:null,aim:false,shot:null,reaction:null,guard:100,throwing:null,throwAt:null,
  selection:null,aimHeading:null,aimY:null,lock:null,circuitHits:0,safeUntil:0,sparred:0}))
}
function playerStart(i){
 return {result:null,x:i?2:-2,s:-14,a:0,hp:100,energy:100,mode:1,cd:0,charge:0,down:0,hits:0,fire:0,target:0,ready:false,seat:false,moving:false,pad:false,boost:0,nextHit:2.5,jump:0,vault:null,vaultHint:null,board:null,canEnter:false,canExit:false}
}
function start(r){
 if(r.fromStreet)r.roam=true
 r.fromStreet=false
 r.streetVersion=1843;r.streetBuild='1.4.1'
 for(const key of r.keys){inputs.delete(key);actions.delete(key)}
 Object.assign(r,{run:hex(5),breach:null,towed:null,parked:{},job:null,stage:'entry',entry:newEntry(),t:0,sync:0,gate:0,ride:initialRide(),driver:null,bots:[-1,1].map(k=>({x:k*3,s:9,hp:100})),pot:0})
 for(const [i,p] of r.players.entries())if(p)Object.assign(p,playerStart(i))
 if(r.roam){
  park(r.ride,52,1)
  r.patrol=parkedUnit(0)
  Object.assign(r,{challenge:null,objects:null,bursts:[],response:null,citizens:null,handCue:null})
  setupObjects(r);ensureCitizens(r)
  for(const b of r.bots)b.hp=0
  const {x,s,a}=r.ride
  r.occupant={state:'seated',t:0,x,s,a}
  r.stage='roam'
  for(const [i,p] of r.players.entries())if(p){
   const offset=i?3.9:-3.9
   Object.assign(p,{x:x+offset*Math.cos(a),s:s-offset*Math.sin(a),a:a-Math.sign(offset)*Math.PI/2})
  }
  roamHints(r)
 }
}
// The solo partner follows the same movement, damage and interaction rules.
// Wait for the human to engage, then help clear the room and hold the right pad.
function partnerKeys(r,p){
 if(r.stage==='exit')return 'w'
 if(r.stage!=='vault')return ''
 if(!r.players[0].fire&&r.players[0].s<1)return ''
 return (p.s<11.9?'w':'')+(r.players[0].fire?'f':'')
}
function step(r){
 const {players:ps,ride:c,bots}=r
 r.paused=ps.some(p=>!p?.online)
 if(r.paused||['won','lost','lobby'].includes(r.stage))return
 r.t+=dt
 for(const [i,p] of ps.entries()){
  if(p.vault)continue
  const tap=!r.roam&&actions.get(r.keys[i])?.delete('j')
  if(p.seat||p.board||p.down>0||p.ai||p.touch||p.slide)p.jump=0
  else if(p.jump)p.jump=p.jump+dt/.8>=1-1e-8?0:p.jump+dt/.8
  else p.jump=tap?dt/.8:0
 }
 if(r.roam&&r.entry?.progress===1){
  if(stepDoor(r,dt)){enterVault(r);save()}
  return
 }
 if(r.roam)return stepRoam(r,inputs,actions,()=>settle(r))
 if(r.stage==='entry')return stepEntry(r,inputs)
 if(r.t>=150){
  r.stage='lost'
  for(const p of ps)p.result=receipt('F',[{label:'Time expired',amount:0}])
  save();return
 }
 for(const [i,p] of ps.entries()){
  const k=p.ai?partnerKeys(r,p):inputs.get(r.keys[i])||''
  p.cd=Math.max(0,p.cd-dt)
  if(p.charge>0){p.charge=Math.max(0,p.charge-dt);if(p.charge<=0)p.energy=100}
  if(p.down>0){p.down=Math.max(0,p.down-dt);if(p.down<=0){Object.assign(p,{hp:100,x:i?2:-2,s:1,a:0,energy:100,charge:0,cd:0,nextHit:r.t+6})}continue}
  if(k.includes('1'))p.mode=1
  if(k.includes('2'))p.mode=2
  if(k.includes('r')&&p.energy<100&&p.charge<=0)p.charge=1.25
  if(p.board){advanceBoard(p,c);continue}
  if(p.seat)continue
  moveRunner(p,k,r.stage==='vault')
  if(r.stage==='vault'){
   const dist=b=>Math.hypot(b.x-p.x,b.s-p.s)
   const b=bots.filter(b=>b.hp>0).sort((a,b)=>dist(a)-dist(b))[0]
   if(b&&k.includes('f')&&!p.cd&&p.charge<=0){
    const heavy=p.mode===2,cost=heavy?40:15
    if(p.energy>=cost){
     p.energy-=cost;p.cd=heavy?.52:.17;p.fire=r.t;p.target=bots.indexOf(b);b.hp=Math.max(0,b.hp-(heavy?45:19))
    }
    if(p.energy<cost)p.charge=1.25
   }
   // The entry area is safe even if a player takes time learning the controls.
   if(p.s<=4||!bots.some(bot=>bot.hp>0)){
    p.nextHit=Math.max(p.nextHit||0,r.t+1.8)
    if(Math.floor(r.t*6)>Math.floor((r.t-dt)*6))p.hp=Math.min(100,p.hp+1)
   }else if(r.t>=(p.nextHit??0)){
    p.nextHit=r.t+4
    p.hp=Math.max(0,p.hp-10);p.hits++
    if(p.hp<=0){p.down=3;p.moving=false}
   }
  }else if(!p.jump&&Math.hypot(p.x,p.s-26)<3.5){
   r.driver??=r.solo?0:i
   board(p,c,'enter',i===r.driver?-1:1)
  }
 }
 if(r.stage==='vault'){
  ps.forEach((p,i)=>p.pad=!p.jump&&p.down<=0&&p.hp>0&&Math.hypot(p.x-(i?2:-2),p.s-12)<2)
  r.sync=ps.every(p=>p.pad)&&bots.every(b=>!b.hp)?r.sync+dt:0
  if(r.sync>=1){r.stage='exit';r.pot=24000}
 }else if(r.stage==='exit'){
  if(ps.every(p=>p.seat))r.stage='drive'
 }else{
  const boat=r.stage==='sail',k=inputs.get(r.keys[r.driver])||''
  const booster=r.solo?r.driver:1-r.driver,other=inputs.get(r.keys[booster])||''
  const boost=k.includes('w')&&!k.includes('s')&&c.v>=0&&other.includes('f')&&ps[booster].energy>1&&ps[booster].charge<=0
  if(boost){ps[booster].energy-=dt*30;if(ps[booster].energy<2)ps[booster].charge=2}
  // Mission steering recentres toward the docks. Offer the same free
  // recovery as roam if the driver stops on the other side of a curb.
  if(!boat&&k.includes('r')&&Math.abs(c.x-lane(c.s))>=innerCurb&&Math.hypot(c.vx,c.vs)<2)park(c,c.s,1)
  const prevS=c.s
  moveRide(c,boat,k,boost,gates[r.gate],false,r)
  if(!boat)stepTraffic(r,dt,constrainTraffic)
  if(!boat)strikeProps(c,r.t)
  if(!boat&&c.s>=226){
   r.stage='sail';Object.assign(c,initialRide(c),{s:230,v:6,vs:6});if(!r.solo)r.driver=1-r.driver
  }
  if(boat){
   const [s,x]=gates[r.gate]
   if(prevS<s&&c.s>=s&&Math.abs(c.x-x)<8){
    r.gate++;r.pot+=2000
    if(r.gate===gates.length){
     r.stage='won';c.v=c.vs=c.vx=c.yaw=c.slip=0;c.boost=false
     for(const p of ps){
      const score=r.t+p.hits*4+totalDamage(c)*10
      const grade=score<65?'S':score<90?'A':score<120?'B':'C'
      p.result=receipt(grade,[{label:'Vault share',amount:12000},{label:'Four sea gates',amount:4000}])
      p.bank+=p.result.total
      p.badges=[...new Set([...p.badges,'Tidebreak',...(!p.hits?['Untouched']:[]),...(r.t<65?['Night owl']:[])])]
     }
     settle(r)
    }
   }else if(c.s>s+6){
    // Arcade checkpoint after a missed gate. Clear residual spin and point at the opening.
    const side=clamp(c.x-x,10),a=-Math.atan2(side,24)
    Object.assign(c,initialRide(c),{x:x+side,s:s-24,a,v:3,vs:3*Math.cos(a),vx:3*Math.sin(a)})
   }
  }
 }
}
function send(ws,obj){if(ws.readyState===1&&(ws.bufferedAmount||0)<64000)ws.send(JSON.stringify(obj))}
function connect(ws){
 let token,r,i,count=0,last=Date.now(),held='',heldRun
 ws.alive=true;ws.on('error',()=>ws.terminate())
 ws.clearInput=()=>{inputs.delete(token);actions.delete(token);held=''}
 ws.detach=()=>{
  if(!token||live.get(token)!==ws)return
  // A quick reconnect can beat both the pause overlay and the next tick.
  for(const key of r.keys)live.get(key)?.clearInput()
  const key=r.walletKeys?.[i]
  if(key&&activeWallets.get(key)===token)activeWallets.delete(key)
  live.delete(token);r.players[i].online=false;r.updated=Date.now();save()
 }
 ws.on('close',ws.detach)
 ws.on('message',raw=>{
  if(Date.now()-last>1000){last=Date.now();count=0}
  if(++count>90)return ws.terminate()
  let m;try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(!token){
   const reject=error=>{send(ws,{error});ws.close()}
   if(m.create===true){
    makeSpace()
    if(rooms.size>=200)return reject('Room limit reached')
    let code=assigned
    if(code&&rooms.has(code))return reject('Room busy. Create another room.')
    if(!code)do{code=makeCode()}while(rooms.has(code))
    r={code,roam:m.roam===true,solo:m.roam===true?m.solo!==false:m.solo===true,keys:[null,null],players:[null,null],updated:Date.now()};rooms.set(code,r);start(r);r.stage='lobby'
   }else if(typeof m.code==='string')r=rooms.get(m.code);else return reject('Invalid code')
   if(!r)return reject('Room expired or code incorrect')
   i=m.token?r.keys.indexOf(m.token):-1
   const fresh=i<0
   if(fresh){
    i=r.keys.indexOf(null)
    if(r.solo&&i!==0)return reject('Private solo run. Start your own run.')
    if(i<0)return reject('Both seats are reserved')
    r.keys[i]=hex(24)
    r.players[i]={name:String(m.name||'Runner').replace(/[^a-z0-9 _-]/ig,'').trim().slice(0,14)||'Runner',bank:0,badges:[]}
    if(r.solo)r.players[1]={name:'Rio · AI',ai:true,online:true,bank:0,badges:[]}
    start(r);if(!r.players[1])r.stage='lobby'
   }
   token=r.keys[i];const old=live.get(token);live.set(token,ws);old?.close(4001)
   inputs.delete(token);actions.delete(token);r.players[i].online=true
   const wallet=bindWallet(r,i,m.wallet,fresh,m.leaving)
   send(ws,{token,i,code:r.code,wallet,temporary:!!r.players[i].temporary});save();return
  }
  if(live.get(token)!==ws)return
  if(m.leave===true){ws.detach();ws.close();return}
  // Tagged packets cannot bleed into the next run. Keep legacy controls working.
  if(m.run!==undefined&&m.run!==r.run)return
  if(m.garage!==undefined){
   if(m.run===r.run)send(ws,{garage:purchase(r,i,m.garage)})
   return
  }
  if(typeof m.k==='string'){
   ws.at=Date.now()
   // A resumed room can still have its previous paused flag until the next tick.
   if(r.players.some(p=>!p?.online)||['lobby','won','lost'].includes(r.stage))ws.clearInput()
   else{
    const k=m.k.slice(0,12)
    // Preserve brief taps between simulation ticks, without repeating a held key.
    if(heldRun!==r.run){heldRun=r.run;held=''}
    if(r.roam||k.includes('j')){
     if(!actions.has(token))actions.set(token,new Set())
     for(const key of r.roam?['e','r','j','2','1','n','f','b','t','x']:['j'])if(k.includes(key)&&!held.includes(key))actions.get(token).add(key)
    }
    // A render hitch can expire movement, but only an explicit release rearms a tap.
    held=k
    const v=m.vector
    // Preserve discrete actions and enforce the same walking speed and steering limits.
    if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))
     inputs.set(token,{vector:v.map(x=>clamp(x,1)),includes:key=>k.includes(key)})
    else inputs.set(token,k)
    if(r.roam&&Number.isFinite(m.look)){
     const input=inputs.get(token)
     const look=clamp(m.look,Math.PI)
     inputs.set(token,{vector:direction(input),look,includes:key=>k.includes(key)})
    }
   }
  }
  if(m.replay&&['lost','won'].includes(r.stage)){r.players[i].ready=true;if(r.players.every(p=>p.ai||p.ready)){start(r);save()}}
 })
}
// Persisted runs may be older than the jump, car occupancy and damage fields.
for(const r of rooms.values()){
 r.streetVersion=1843;r.streetBuild='1.4.1';r.entry??=newEntry()
 r.ride.damage??=freshDamage();r.ride.broken??={}
 r.parked??={};r.ride.dents??={};r.ride.stun??=0
 for(const p of r.players)if(p){
  p.online=!!p.ai;p.jump??=0;p.vault??=null;p.board??=null;p.canEnter??=false;p.canExit??=false
  if(r.roam&&p.ai)p.seat=false
 }
 if(r.roam){
  const {x,s,a}=r.ride
  r.patrol??=parkedUnit(r.t)
  r.occupant??={state:'gone',t:1,x,s,a}
  roamHints(r)
 }
}
let tick=0,prev=Date.now(),acc=0
function advance(){
 const now=Date.now();acc+=Math.min(.2,(now-prev)/1000);prev=now
 while(acc>=dt){
  tick++;acc-=dt
  for(const [code,r] of rooms){
   if(!r.keys.some(k=>live.has(k))){if(Date.now()-r.updated>idleLimit(r))rooms.delete(code);continue}
   r.updated=Date.now()
   for(const k of r.keys)if(Date.now()-live.get(k)?.at>550)inputs.delete(k)
   step(r)
   if(tick%2===0){const {keys,walletKeys,...state}=r;for(const k of keys)if(live.has(k))send(live.get(k),{state})}
  }
  if(tick%90===0&&[...rooms.values()].some(r=>!r.paused&&['entry','drive','vault','exit','sail','roam'].includes(r.stage)))save()

 }
}
return {connect,advance,live}
}
