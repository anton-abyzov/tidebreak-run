import * as T from 'three'
import {createRunner} from './runner.js'
import {duration,NPC_SECONDS,doorAngle,handlePoint,steeringAngle} from './transfer.js'
import {setupPose,stepHeight} from './pose.js'

const ease=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp,halfTurn=Math.PI/2
const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t

// Seat positions are in the coupe's local space. The steering column is on
// +X, forward is +Z and the door swings out from the front hinge.
const seatX=.399,seatZ=-.229
function makeOccupant(scene,npcModel,low){
 const body=npcModel.scene
 body.name='Ocean Court • motorist'
 body.traverse(m=>{
  if(!m.isMesh)return
  // SkeletonUtils shares the rendering data. Keep the eyelids, animated
  // iris UVs and fabric dye independent of the second player's model.
  m.material=m.material.clone()
  const mat=m.material
  // Stable dither fade. Do not rebuild transparent variants as the car departs.
  mat.alphaHash=true
  if(['Material_0','Cornea','Complexion','Lashes','Brows'].includes(mat.name))m.geometry=m.geometry.clone()
  if(mat.name==='Material_0')mat.color.set(0xe9a134)
  if(mat.name==='Hair'||mat.name==='Fibers')mat.color.multiplyScalar(2.6)
  if(mat.name==='Complexion')mat.color.set(0xf2d4bd)
  m.castShadow=!low
 })
 body.visible=false
 scene.add(body)
 const npc=createRunner(npcModel,1)
 npc.pose=setupPose(body,-1)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64
 const ctx=canvas.getContext('2d'),fade=ctx.createRadialGradient(32,32,0,32,32,32)
 fade.addColorStop(0,'#fff');fade.addColorStop(1,'#ffffff00')
 ctx.fillStyle=fade;ctx.fillRect(0,0,64,64)
 const shadow=new T.Mesh(new T.PlaneGeometry(1.4,1.2),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(canvas),color:0x110d19,transparent:true,opacity:.7,depthWrite:false
 }))
 shadow.rotation.x=-halfTurn;shadow.visible=false;scene.add(shadow)
 return {npc,shadow}
}

// Footprints in the parked coupe's frame. Each hold represents a planted
// shoe, each change a step with an independent toe arc. Angles turn the
// toes with the stance instead of twisting the ankle under a planted foot.
const playerLeft=[
 [0,1.65,.18,-1.56],[.042,1.65,.18,-1.56],[.123,1.31,-.56,-1.49,.118],
 [.182,1.31,-.56,-1.49],[.24,2.28,-.18,-1.16,.106],
 [.342,2.28,-.18,-1.16],[.404,2.04,-.94,-.78,.111],
 [.477,2.04,-.94,-.78],[.547,1.45,-.42,-.37,.107],
 [.612,1.45,-.42,-.37],[.765,.54,.405,0,.29]
]
const playerRight=[
 [0,1.66,-.19,-1.56],[.065,1.49,-.93,-1.44,.098],
 [.132,1.49,-.93,-1.44],[.18,1.94,-.74,-1.27,.085],
 [.24,1.94,-.74,-1.27],[.286,2.4,-.32,-1.15,.095],
 [.29,2.4,-.32,-1.15],[.347,1.84,-1.12,-.87,.13],
 [.404,1.84,-1.12,-.87],[.476,1.31,-.83,-.63,.105],
 [.54,1.31,-.83,-.63],[.661,.25,.392,0,.259]
]
const ordinaryLeft=[
 [0,1.63,.18,-1.56],[.129,1.46,.035,-1.56,.04],
 [.171,1.46,.035,-1.56],[.239,2.38,.385,-1.44,.12],
 [.299,2.38,.385,-1.44],[.416,1.73,-.33,-.62,.155],
 [.546,1.73,-.33,-.62],playerLeft.at(-1)]
const ordinaryRight=[
 [0,1.66,-.19,-1.56],[.134,1.66,-.19,-1.56],[.192,1.94,-.32,-1.55,.074],
 [.235,1.94,-.32,-1.55],[.291,2.42,-.12,-1.52,.093],
 [.349,2.42,-.12,-1.52],[.454,1.51,-.79,-.65,.122],
 [.486,1.51,-.79,-.65],playerRight.at(-1)]
const motoristLeft=[
 [0,.54,.405,0],[.215,.54,.405,0],[.305,1.224,-.45,1.51,.255],
 [.38,1.224,-.45,1.51],[.45,2.31,-.54,1.16,.147],
 [.513,2.31,-.54,1.16],[.584,3.13,-.12,.84,.125],
 [.732,3.13,-.12,.84],[.825,3.31,.51,.37,.145]
]
const motoristRight=[
 [0,.25,.39,0],[.295,.25,.39,0],[.38,1.78,-.235,1.36,.29],
 [.45,1.78,-.235,1.36],[.513,2.65,.035,.86,.145],
 [.584,2.65,.035,.86],[.666,2.86,.35,.42,.098],
 [.814,2.86,.35,.42],[.905,3.18,1.07,.21,.16]
]
function footprint(track,t){
 let i=1
 while(i<track.length-1&&t>track[i][0])i++
 const a=track[i-1],b=track[i],k=ease(t,a[0],b[0])
 const lift=4*k*(1-k)*(b[4]||0)
 return {x:lerp(a[1],b[1],k),z:lerp(a[2],b[2],k),
  y:.19+lift,heading:lerp(a[3],b[3],k),pitch:lift*(1-k)*1.85}
}
// Share choreography across normal entry and its reverse. The occupied
// transfer has a longer pause behind the doorway for the motorist to clear.
function transferPhase(kind,t){
 if(kind==='take')return t
 if(kind==='exit')t=1-t
 if(t<.05)return t*.13/.05
 if(t<.28)return lerp(.13,.29,(t-.05)/.23)
 if(t<.76)return lerp(.29,.78,(t-.28)/.48)
 if(t<.98)return lerp(.78,.95,(t-.76)/.22)
 return lerp(.95,1,(t-.98)/.02)
}

export function setupBoarding({scene,people,car,low,npcModel}){
 const {npc,shadow}=makeOccupant(scene,npcModel,low)
 const point=new T.Vector3(),origin=new T.Vector3(),rotation=new T.Quaternion()
 const shortfall=new T.Vector3()
 const response=people.map(()=>({bank:0,brake:0,look:0}))
 const still={mode:1,energy:100,moving:false}
 let past=0,runId,departing=false
 function feet(person,t,left,right,side,heading,weight){
  if(weight<=0)return
  for(const sign of [1,-1]){
   const a=footprint(sign===1?left:right,t)
   point.set(side*a.x,a.y,a.z).applyQuaternion(rotation).add(origin)
   // Outboard shoes load the actual pavement. Across the sill, blend back
   // to the tilted footwell rather than extending the cabin's bank forever.
   const outside=ease(a.x,.69,1.13)
   if(outside>0)point.y=lerp(point.y,a.y+stepHeight(point.x,-point.z),outside)
   person.pose.plant(side*sign,point,heading+side*a.heading,weight,a.pitch)
  }
 }
 // The wheel lies in a plane tilted 0.33 radians away from vertical.
 // Keep both palms on that plane as lock and body roll change.
 function steering(person,side,steer,weight){
  if(weight<=0)return
  const theta=steeringAngle(steer),dy=side*.156*Math.sin(theta)
  point.set(.40+side*.156*Math.cos(theta),.79+dy*Math.cos(.33),.23+dy*Math.sin(.33))
  person.pose.grip(side,point.applyQuaternion(rotation).add(origin),weight)
 }
 function driver(r,dt){
  const o=r.occupant,body=npc.body
  if(runId!==r.run||o?.state==='seated'){departing=false;runId=r.run}
  if(o?.state!=='gone')past=0
  if(o?.state==='leaving')departing=true
  // The room releases the original car location once the motorist is
  // clear. Carry on for several strides, but never replay a departure.
  if(o?.state==='gone')past=Number.isFinite(o.cleared)?Math.max(0,r.t-o.cleared):departing?past+dt:3
  body.visible=!!(r.roam&&o&&past<2.3)
  shadow.visible=false
  if(!body.visible)return
  const seconds=(o.state==='seated'?0:o.t*NPC_SECONDS)+past
  const t=seconds/duration('take')
  const release=ease(t,.218,.329),rise=ease(t,.31,.404)
  const stepOut=ease(t,.31,.477),hurry=ease(t,.792,.92)
  const brace=pulse(t,.451,.549,.591,.76)
  const check=pulse(t,.50,.65,.713,.87)
  const duck=pulse(t,.176,.245,.308,.414)
  const seat=1-rise
  const reach=pulse(t,.163,.227,.29,.363)
  const balance=pulse(t,.35,.495,.572,.759)
  const heading=Math.PI-o.a
  const yaw=1.56*ease(t,.188,.335)-.68*ease(t,.396,.568)-.55*ease(t,.62,.85)
  // A step over the sill, a second step to catch weight, and a deliberate
  // counterstep. Acceleration into the run begins after both feet land.
  const runTime=Math.max(0,seconds-.808*duration('take'))
  const distance=3.37*(runTime<.4?runTime*runTime/.8:runTime-.2)
  const x=seatX+.694*release+1.165*stepOut+.77*ease(t,.438,.582)
   -.094*check+.26*ease(t,.756,.92)+.324*distance
  const z=seatZ-.154*release-.063*stepOut+.424*ease(t,.428,.579)
   +.286*ease(t,.549,.687)+.341*ease(t,.742,.881)+.946*distance
  const stumble=pulse(t,.319,.38,.409,.51)
  const pelvis=.485+.424*rise-.033*stumble-.181*brace+.096*ease(t,.745,.87)
  origin.set(o.x,0,-o.s)
  rotation.setFromAxisAngle(T.Object3D.DEFAULT_UP,heading)
  body.position.set(x,.014,z).applyQuaternion(rotation).add(origin)
  body.rotation.set(0,heading+yaw,0)
  still.moving=hurry>.1
  still.surprised=pulse(t,.105,.176,.483,.711)
  npc.run.weight=hurry;npc.run.timeScale=.79;npc.idle.weight=1-hurry
  npc.mixer.update(dt);npc.update(dt,still)
  npc.pose(dt,still,seconds,'roam')
  if(hurry<1){
   npc.pose.action({seat,duck,step:stumble,twist:.31*duck-.22*brace+.17*check,
    rock:.096*stumble-.095*brace+.048*check,reach,weight:1-hurry,
    balance,pelvis,lean:.23*brace+.07*stumble,bank:-.23*duck+.18*brace,
    look:.58*pulse(t,.078,.164,.226,.327)-.63*check,
    nod:.195*brace-.1*check})
   steering(npc,1,0,1-ease(t,.107,.181))
   steering(npc,-1,0,1-ease(t,.164,.248))
   // Press the outside glove against the rear edge of the opening as
   // the leading leg clears the threshold, then let go before standing.
   const support=pulse(t,.15,.221,.304,.353)
   point.set(.884,.904,-.636).applyQuaternion(rotation).add(origin)
   npc.pose.grip(1,point,support)
   feet(npc,t,motoristLeft,motoristRight,1,heading,ease(t,.182,.224)*(1-hurry))
  }
  shadow.visible=release>.59
  shadow.position.set(body.position.x,.023,body.position.z)
  const opacity=1-ease(past,1.75,2.3)
  shadow.material.opacity=opacity*(.58+.32*brace)
  if(past>1.75||body.userData.fading){
   body.userData.fading=opacity<1
   body.traverse(m=>{
    if(!m.isMesh)return
    m.material.opacity=opacity
   })
  }
 }
 function board(person,p,index,r,dt){
  const {body,pose}=person,b=p.board
  const kind=b?.kind||'enter',clock=b?.t??1
  const take=kind==='take',side=b?-b.side:index===r.driver?1:-1
  const t=transferPhase(kind,clock)
  if(t<=0){
   if(r.roam&&b?.kind==='exit')body.position.y=.014+stepHeight(body.position.x,-body.position.z)
   return
  }
  const a=doorAngle(kind,clock,side),opened=Math.abs(a)/1.16
  const handle=handlePoint(kind,clock,side)
  // A normal latch opens quickly. Continue shifting weight through its
  // first swing instead of snapping the entire body to the first grip.
  const approach=ease(t,0,take?.125:.189),release=ease(t,.29,take?.398:.461)
  const tuck=ease(t,take?.383:.425,.546),inside=ease(t,.536,.738)
  const grip=pulse(t,.001,.126,.291,.378)
  const interior=pulse(t,.688,.775,.951,.997)
  const stretch=interior*opened
  const load=pulse(t,.347,.415,.464,.565)
  const duck=pulse(t,.462,.58,.661,.782)
  const settle=pulse(t,.651,.729,.752,.84)
  const step=pulse(t,.465,.546,.63,.724)
  const heading=Math.PI-r.ride.a
  // Stay outside the sweeping trailing edge. Release the latch, back up
  // along the rear quarter, then turn the lead knee through the aperture.
  let x=lerp(side*handle.x+(take?.367:.443-.067*opened),take?1.85:1.58,take?release:ease(t,.338,.471))
  let z=lerp(handle.z+(take?-.218-.103*opened:.361-.412*opened),take?-1.108:-.554,take?release:ease(t,.287,.424))
  let yaw=lerp(take?-halfTurn+.212*opened:-1.675+.20*opened,take?-.785:-.88,release)
  x=lerp(lerp(x,1.274,tuck),seatX,inside)+.165*stretch
  z=lerp(lerp(z,-.379,tuck),seatZ,inside)+.124*stretch
  yaw=lerp(lerp(yaw,-.371,tuck),0,inside)
  const seat=ease(t,.527,.664)
  const crouch=take?.852:.868-.059*ease(t,.128,.218)
  const pelvis=lerp(lerp(crouch,.902,release)-.045*load-.084*duck,.485,seat)-.024*settle
  origin.copy(car.position)
  rotation.copy(car.quaternion)
  const across=kind==='exit'&&b.wait!=null?1-ease(clock,0,.26):0
  point.set(side*(x-2*seatX*across),.014,z).applyQuaternion(rotation).add(origin)
  if(r.roam&&b){
   body.position.y=.014+stepHeight(body.position.x,-body.position.z)
   const pavement=.014+stepHeight(point.x,-point.z)
   point.y=lerp(pavement,point.y,ease(t,.443,.682))
  }
  body.position.lerp(point,approach)
  body.rotation.set(0,turn(body.rotation.y,heading+side*yaw,approach),0)
  if(t>.55)body.quaternion.slerp(car.quaternion,ease(t,.55,.735))
  body.visible=true
  const steer=r.ride.steer||0
  const corner=T.MathUtils.clamp((r.ride.yaw||0)*(r.ride.v||0)/20,-1,1)*seat
  const braking=T.MathUtils.clamp(-(r.ride.accel||0)/24,-1,1)*seat
  // The hands stay on the wheel while the chest takes up inertia and the
  // gaze leads into a turn. Keep suspension noise out of the neck.
  const motion=response[index]
  motion.bank=T.MathUtils.damp(motion.bank,corner,7.8,dt)
  motion.brake=T.MathUtils.damp(motion.brake,braking,10.4,dt)
  motion.look=T.MathUtils.damp(motion.look,steer*seat,13,dt)
  // The belt arrests the chest first. The head follows, then settles
  // through a smaller return. Both seats use the same contact direction.
  const hit=r.ride.hit,age=hit?r.t-hit.time:Infinity
  const impulse=age>=0&&age<1?Math.min(1,hit.impulse/((r.ride.mass||1510)*8))*seat:0
  const loadBelt=impulse?impulse*Math.sin(age*16)*Math.exp(-5.9*age):0
  const headLag=impulse?impulse*Math.sin(Math.max(0,age-.043)*18)*Math.exp(-5*age):0
  const forward=T.MathUtils.clamp(hit?.dirF??(hit?.front||0)/1.65,-1,1)
  const lateral=T.MathUtils.clamp(hit?.dirR??(hit?.right||0)/.86,-1,1)
  const lean=loadBelt*forward*.32+.412*pulse(t,0,.12,.29,.426)+.145*duck+.405*stretch+.086*motion.brake
  const bank=loadBelt*lateral*.31+side*(.204*duck-.468*stretch)-.112*motion.bank
  const nod=headLag*forward*.29+.251*grip+.16*step+.12*stretch-.055*motion.brake
  const look=-headLag*lateral*.19+side*(.43*load+.185*duck+.47*interior)-.14*motion.look
  pose.action({seat,duck,reach:.26*grip,step,driver:side>0,side,weight:approach,
   steer,twist:side*(-.11*grip+.27*step-.138*stretch),
   rock:side*(.094*duck-.044*settle),pelvis,lean,bank,nod,look})
  if(side>0){
   steering(person,-1,steer,ease(t,.632,.739))
   steering(person,1,steer,ease(t,.958,1))
  }
  if(b){
   if(grip>0){
    point.copy(handle).applyQuaternion(rotation).add(origin)
    // On a bank the latch can fall outside the arm's reach. Shift the
    // weight toward it before planting the boots, without stretching bones.
    pose.grip(take?side:-side,point,grip,shortfall)
    body.position.add(shortfall.clampLength(0,.265))
   }
   feet(person,t,take?playerLeft:ordinaryLeft,take?playerRight:ordinaryRight,
    side,heading,ease(t,0,.094)*(1-ease(t,.724,.797)))
   if(interior>0){
    // The inner pull is a separate part on the hinge, in front of the
    // seat. Use its actual pivot instead of reaching through the window.
    const x=side*(.74-.878),z=.205-.68
    point.set(.878*side+x*Math.cos(a)+z*Math.sin(a),.678,.68-x*Math.sin(a)+z*Math.cos(a))
    point.applyQuaternion(rotation).add(origin)
    pose.grip(side,point,interior)
   }
  }
 }
 return (r,dt)=>{
  driver(r,dt)
  if(r.stage==='sail')return
  for(const [i,p] of r.players.entries()){
   const person=people[i]
   if(!p||!person)continue
   if(r.roam&&p.ai){person.body.visible=false;continue}
   if(p.board||p.seat)board(person,p,i,r,dt)
   else if(p.jump>0)person.pose.jump(p.jump,p.vault)
  }
 }
}
