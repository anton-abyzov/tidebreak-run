import * as T from 'three'
import {surfaceHeight,innerCurb} from './curbs.js'
import {lane} from './course.js'

const smooth=T.MathUtils.smoothstep
// The body follows the same short step-up as the chase camera. Ankle
// targets follow the actual paving instead of hovering over the gutter.
export function stepHeight(x,s){
 const dx=x-lane(s),edge=Math.abs(dx)-innerCurb
 if(edge>=0||edge<-.38)return surfaceHeight(x,s)
 return surfaceHeight(lane(s)+Math.sign(dx)*(innerCurb+.01),s)*smooth(edge,-.38,0)
}
const V=T.Vector3,Q=T.Quaternion
const right=new V(1,0,0),up=new V(0,1,0)

// The imported armature uses centimetres and each bone points along local +Y.
function wearable(forearm,index){
 const band=new T.Group()
 band.name='Tide • pulse bracelet'
 band.position.y=21.4
 forearm.add(band)
 const trim=new T.MeshStandardMaterial({color:0x334359,metalness:.65,roughness:.26})
 const shell=new T.MeshStandardMaterial({color:index?0x0a8b82:0xc43828,roughness:.41})
 const light=new T.MeshBasicMaterial({toneMapped:false})
 function hoop(radius,thickness,y,material){
  const mesh=new T.Mesh(new T.TorusGeometry(radius,thickness,6,28),material)
  mesh.rotation.x=Math.PI/2;mesh.position.y=y
  band.add(mesh)
  return mesh
 }
 const strap=new T.Mesh(new T.CylinderGeometry(6.4,7.1,6.7,28),shell)
 band.add(strap)
 for(const i of [-1,1])hoop(6.72-i*.3,.6,i*3,trim)
 hoop(6.99,.78,0,light)
 const rings=[hoop(6.75,.34,1.56,light),hoop(7.08,.34,-1.56,light)]
 const wave=hoop(7.1,.23,0,new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}))
 let previous=1,change=0
 return (dt,p,time,pulse)=>{
  const gold=p.gear==='gold',blue=p.gear==='aqua'
  shell.color.set(gold?0xe8a127:blue?0x128ada:index?0x0a8b82:0xc43828)
  shell.metalness=gold?.79:.13
  trim.color.set(gold?0xffecad:blue?0x86ffff:0x334359)
  if(p.mode!==previous){change=1;previous=p.mode}
  change=Math.max(0,change-dt*3.2)
  const surge=p.mode===2
  light.color.set(p.down?0xc02e28:p.charge?0xb570ff:surge?0xffaa27:0x29edff)
  light.color.multiplyScalar(.58+.42*p.energy/100+1.8*pulse+change+(p.charge?.38*Math.sin(time*19):0))
  for(const ring of rings)ring.visible=surge||p.charge>0
  const power=Math.max(change,pulse)
  wave.visible=power>0
  wave.scale.setScalar(1+(1-power)*1.65)
  wave.material.color.copy(light.color);wave.material.opacity=power*.85
 }
}

export function setupPose(body,index,civilian=false){
 const get=name=>body.getObjectByName(name)
 const gloves=get('char1')?.morphTargetInfluences??[0,0]
 const hips=get('Hips'),spine=get('Spine02'),chest=get('Spine')
 const wrist=get('RightHand'),display=index<0||civilian?null:wearable(get('RightForeArm'),index)
 // Independent pivots leave the original clip channels intact. Three's
 // property mixer may skip identical samples, including a stationary idle.
 const pivots=new Map()
 for(const bone of [hips,spine,chest,get('neck'),...['Left','Right'].flatMap(side=>
  ['UpLeg','Leg','Foot','Arm','ForeArm','Hand'].map(part=>get(side+part)))]){
  const pivot=new T.Group()
  bone.parent.add(pivot);pivot.add(bone);pivots.set(bone,pivot)
 }
 const base=new Q(),inverse=new Q(),q=new Q(),delta=new Q()
 const dir=new V(),target=new V(),origin=new V()
 const legs=['Left','Right'].map(side=>({
  thigh:get(side+'UpLeg'),shin:get(side+'Leg'),foot:get(side+'Foot'),
  arm:get(side+'Arm'),elbow:get(side+'ForeArm'),hand:get(side+'Hand')
 }))
 // Apply in character space around the joint centre, keeping the authored
 // length and twist of each limb regardless of its bind rotation.
 function apply(bone,rotation){
  const pivot=pivots.get(bone)
  pivot.parent.getWorldQuaternion(q).invert().multiply(base)
  pivot.quaternion.copy(q).multiply(rotation).multiply(q.invert())
  pivot.position.copy(bone.position).applyQuaternion(pivot.quaternion).negate().add(bone.position)
 }
 function angle(bone,axis,rad){apply(bone,delta.setFromAxisAngle(axis,rad))}
 function aim(bone,end,x,y,z,weight){
  end.getWorldPosition(dir).sub(bone.getWorldPosition(origin)).applyQuaternion(inverse).normalize()
  delta.setFromUnitVectors(dir,target.set(x,y,z).normalize())
  delta.slerp(identity,1-weight)
  apply(bone,delta)
 }
 const identity=new Q(),ankle=new Q(),current=new Q()
 // The rig has no finger joints. Treat the centre of the glove, 11 cm
 // along +Y from the wrist, as the end of the forearm during a grasp.
 // Apply world-space deltas to the independent pivots, leaving clip keys
 // and the lengths of all bones intact.
 const start=new V(),joint=new V(),end=new V(),axis=new V(),pole=new V()
 const bendPoint=new V(),goal=new V(),from=new V(),toward=new V()
 const parentQ=new Q(),localQ=new Q(),fix=new Q(),handQ=new Q()
 const boot=legs.map(({foot})=>foot.getWorldQuaternion(new Q()).premultiply(body.getWorldQuaternion(new Q()).invert()))
 function correct(bone,rotation,weight){
  const pivot=pivots.get(bone)
  pivot.parent.getWorldQuaternion(parentQ)
  localQ.copy(parentQ).invert().multiply(rotation).multiply(parentQ).slerp(identity,1-weight)
  pivot.quaternion.premultiply(localQ)
  pivot.position.copy(bone.position).applyQuaternion(pivot.quaternion).negate().add(bone.position)
 }
 function solve(upper,lower,tip,anchor,extra,weight){
  upper.getWorldPosition(start)
  lower.getWorldPosition(joint)
  tip.getWorldPosition(end)
  const a=start.distanceTo(joint),b=joint.distanceTo(end)+extra
  const distance=T.MathUtils.clamp(axis.subVectors(anchor,start).length(),Math.abs(a-b)+.0005,a+b-.0005)
  axis.normalize()
  const projection=(a*a-b*b+distance*distance)/(2*distance)
  const offset=Math.sqrt(Math.max(0,a*a-projection*projection))
  pole.addScaledVector(axis,-axis.dot(pole))
  if(pole.lengthSq()<1e-6)pole.crossVectors(axis,right)
  bendPoint.copy(start).addScaledVector(axis,projection).addScaledVector(pole.normalize(),offset)
  goal.copy(start).addScaledVector(axis,distance)
  fix.setFromUnitVectors(from.subVectors(joint,start).normalize(),toward.subVectors(bendPoint,start).normalize())
  correct(upper,fix,weight)
  lower.getWorldPosition(joint)
  tip.getWorldPosition(end)
  fix.setFromUnitVectors(from.subVectors(end,joint).normalize(),toward.subVectors(goal,joint).normalize())
  correct(lower,fix,weight)
 }
 update.grip=(side,anchor,weight,shortfall)=>{
  if(weight<=0)return
  const i=side>0?0:1,{arm,elbow,hand}=legs[i]
  gloves[i]=T.MathUtils.lerp(gloves[i],.92,weight)
  pole.set(side*.78,-.62,-.56).applyQuaternion(base)
  solve(arm,elbow,hand,anchor,.11,weight)
  if(shortfall)shortfall.subVectors(anchor,goal).multiplyScalar(weight)
  hand.getWorldQuaternion(handQ)
  from.copy(up).applyQuaternion(handQ)
  toward.subVectors(goal,hand.getWorldPosition(end)).normalize()
  correct(hand,fix.setFromUnitVectors(from,toward),weight)
 }
 update.plant=(side,anchor,heading,weight,pitch=0,sweep=0,knee=0)=>{
  if(weight<=0)return
  const i=side>0?0:1,{thigh,shin,foot}=legs[i]
  pole.set(.14*side+sweep,knee,1).applyAxisAngle(up,heading)
  solve(thigh,shin,foot,anchor,0,weight)
  foot.getWorldQuaternion(current)
  fix.setFromAxisAngle(up,heading).multiply(handQ.setFromAxisAngle(right,pitch))
  fix.multiply(boot[i]).multiply(current.invert())
  correct(foot,fix,weight)
 }
 const plants=legs.map(()=>({target:new V(),lock:new V(),last:new V(),tracked:false,held:false,yaw:0}))
 const restPoint=new V(),restLift=[0,0]
 function locomotion(gait,stage,heading,jump,rest,dt){
  const walk=gait.weight*(1-smooth(jump,0,.09)*(1-smooth(jump,.87,1)))
  // Blend targets, not sequential IK solves on the same chain.
  const weight=T.MathUtils.lerp(walk,1,rest)
  const blend=weight>0?rest/weight:0
  if(weight<.001){for(const foot of plants)foot.held=foot.tracked=false;return}
  const {phase,stride,speed}=gait
  const fast=smooth(speed,1,5.8)
  const stance=Math.min(.56,.606/Math.max(.1,stride))
  const outside=stage==='roam'||stage==='drive'
  const level=outside?stepHeight(body.position.x,-body.position.z):0
  // A short compression over the loaded leg, followed by a modest flight
  // phase. The soles remain stationary until the ankle starts to roll.
  const beat=.5+.5*Math.cos((phase-.205)*Math.PI*4)
  const pelvis=.976+(.017+.046*fast)*(1-beat)-.033*fast*beat
  lift((T.MathUtils.lerp(pelvis,1.006,blend)-hips.getWorldPosition(root).y)*weight)
  for(let i=0;i<2;i++){
   const foot=plants[i],side=i?-1:1
   const f=(phase-.205-i*.5+stance*.5+1)%1
   const swing=Math.max(0,(f-stance)/(1-stance))
   const arc=Math.sin(Math.PI*swing)
   const span=stride*stance
   const z=f<stance?span*.5-stride*f:span*(swing*swing*(3-2*swing)-.5)-.15*fast*Math.sin(2*Math.PI*swing)
   const rise=arc*arc*(.095+.28*fast)*(1.22-.76*swing)
   const pitch=arc*arc*(.39+fast*.76)*(1.31-1.7*swing)
   // Keep the torso facing the selected beacon while the feet travel
   // sideways or backward. Never let the ankles cross during a side step.
   const lateral=gait.side||0
   const spread=.129-.037*fast+Math.abs(lateral)*.093
   const point=foot.target.set(side*spread+z*lateral*.51,0,z*(gait.forward??1)).applyQuaternion(base).add(body.position)
   if(!foot.held&&f<stance){
    foot.lock.copy(point);foot.yaw=heading
   }
   foot.held=f<stance&&blend<.99
   if(foot.held&&point.distanceToSquared(foot.lock)<.16)point.copy(foot.lock)
   let yaw=foot.held?foot.yaw:heading
   if(blend){
    const a=pivotsAtRest[i],delta=a-yaw
    point.lerp(restPoint.set(side*.157,0,.038*side).applyAxisAngle(up,a).add(body.position),blend)
    yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*blend
   }
   // A locked shoe can lag behind the new swing path after a sidestep.
   // Let it catch up at swing speed instead of teleporting on release.
   if(civilian){
    const distance=Math.hypot(point.x-foot.last.x,point.z-foot.last.z)
    const reach=dt*(3.7+1.2*fast)
    if(foot.tracked&&distance>reach)point.lerp(foot.last,1-reach/distance)
    foot.last.copy(point)
    foot.tracked=true
   }
   const floor=outside?surfaceHeight(point.x,-point.z)-level:0
   point.y=.19+T.MathUtils.lerp(rise,restLift[i],blend)+floor
   update.plant(side,point,yaw,weight,T.MathUtils.lerp(pitch,.8*restLift[i],blend))
  }
 }
 // When a stationary pedestrian turns to face an event, transfer weight
 // to the other leg before pivoting each shoe. The torso can lead a step.
 const pivotsAtRest=[0,0]
 let stepping=-1,phase=0,resting=0,fromYaw
 function shiftFeet(dt,p,yaw){
  const still=!p.moving&&!p.touch&&!p.slide
  if(!resting||p.fresh){
   stepping=-1
   pivotsAtRest.fill(yaw)
   if(p.fresh){
    resting=still?1:0
    for(const foot of plants)foot.held=foot.tracked=false
   }
  }
  resting=T.MathUtils.damp(resting,still?1:0,16,dt)
  if(resting<.001)return resting=0
  const delta=a=>Math.atan2(Math.sin(yaw-a),Math.cos(yaw-a))
  if(stepping===-1){
   const left=delta(pivotsAtRest[0]),right=delta(pivotsAtRest[1])
   if(Math.max(Math.abs(left),Math.abs(right))>.265){
    stepping=Math.abs(left)>Math.abs(right)?0:Math.abs(right)>Math.abs(left)?1:left>0?0:1
    phase=0;fromYaw=pivotsAtRest[stepping]
   }
  }
  if(stepping>=0){
   phase=Math.min(1,phase+dt/.16)
   const intoYaw=fromYaw+delta(fromYaw)
   pivotsAtRest[stepping]=T.MathUtils.lerp(fromYaw,intoYaw,smooth(phase,0,1))
   if(phase===1)stepping=-1
  }
  restLift.fill(0)
  if(stepping>=0)restLift[stepping]=.054*Math.sin(phase*Math.PI)
  return resting
 }
 const tilt=new Q()
 let lastFire=0,flash=0,reach=0,hold=0,pace=0,turnRate=0,momentum=0,priorYaw
 let previousStage
 function update(dt,p,elapsed,stage){
  update.air=0
  for(const pivot of pivots.values()){pivot.quaternion.identity();pivot.position.set(0,0,0)}
  body.getWorldQuaternion(base);inverse.copy(base).invert()
  if(p.fire&&p.fire!==lastFire&&stage==='vault'){flash=1;hold=.24}
  lastFire=p.fire
  reach=T.MathUtils.damp(reach,hold>0?1:0,hold>0?22:9,dt)
  if(reach<.001)reach=0
  const collapse=p.down?smooth(3-p.down,0,.48)*smooth(p.down,0,.64):0
  const breath=Math.sin(elapsed*2.9+index*1.7)
  // Distinguish a direction change from crossing the ±pi seam. The
  // shoulders bank into a turn and the head counterbalances the trunk.
  const yaw=body.rotation.y
  if(priorYaw===undefined||previousStage!==stage||p.seat||p.board){
   priorYaw=yaw;turnRate=0;momentum=0
  }
  previousStage=stage
  const turn=Math.atan2(Math.sin(yaw-priorYaw),Math.cos(yaw-priorYaw))
  priorYaw=yaw
  const gait=index>=0?body.userData.gait:null
  const running=p.moving&&!p.seat&&!p.down&&!p.board?.t
  pace=T.MathUtils.damp(pace,gait?Math.min(1,gait.speed/5.8):running?1:0,running?12:9,dt)
  momentum=T.MathUtils.damp(momentum,pace,5.8,dt)
  const surge=pace-momentum
  gloves[0]=.08+.29*pace+.04*breath
  gloves[1]=.12+.34*pace+.24*reach-.03*breath
  turnRate=T.MathUtils.damp(turnRate,T.MathUtils.clamp(turn/Math.max(dt,.008),-5,5),9,dt)
  const bank=turnRate*.029*pace*(1-collapse)
  // The half-second run clip has two weight transfers per stride. Measure
  // the actual swing, keeping the extra shoulder motion in phase after blends.
  legs[0].shin.getWorldPosition(dir).sub(legs[1].shin.getWorldPosition(origin)).applyQuaternion(inverse)
  const stride=T.MathUtils.clamp(dir.z*2.2,-1,1)*pace
  if(!p.seat){
   const lean=.02*breath-.13*pace+.19*surge+collapse*(.57+.042*breath)
   tilt.setFromAxisAngle(roll,-bank).multiply(delta.setFromAxisAngle(right,lean))
   apply(spine,tilt)
   angle(chest,up,.075*stride-.16*collapse+.09*reach+.39*bank)
   tilt.setFromAxisAngle(roll,.62*bank).multiply(delta.setFromAxisAngle(right,-.12*surge-.022*stride))
   const glance=(1-collapse)*(.036*Math.sin(elapsed*1.37+index)*(1-pace)+.45*bank)
   apply(neck,tilt.multiply(delta.setFromAxisAngle(up,glance)))
   const shift=pivots.get(hips).position
   shift.set(-4*collapse+.78*stride,.45*breath*(1-pace)-2.1*Math.abs(surge),-3*collapse)
   if(collapse>0){
    const height=legs[0].foot.getWorldPosition(origin).y
    for(const [i,{thigh,shin,foot}] of legs.entries()){
     foot.getWorldQuaternion(ankle)
     aim(thigh,shin,i?-.08:.14,i?-1:.25,i?.03:1,collapse)
     aim(shin,foot,i?-.04:.06,i?.46+.22*(1-collapse):-1,i?-1:-.08,collapse)
     // Keep the forward sole level. Roll the rear foot onto its toes.
     foot.getWorldQuaternion(current)
     delta.setFromAxisAngle(right,i?collapse*.83:0).multiply(inverse).multiply(ankle).multiply(current.invert()).multiply(base)
     apply(foot,delta)
    }
    // Rotation follows an arc rather than a linear drop. Correct the pelvis
    // against the supporting ankle through the entire weight transfer.
    shift.y+=(height-legs[0].foot.getWorldPosition(origin).y)*100
   }
   for(const [i,{arm,elbow,hand}] of legs.entries()){
    const side=i?-1:1
    angle(arm,right,side*(.098*stride+.023*breath))
    angle(elbow,right,-.09*pace)
    const help=collapse||(!i&&p.charge?smooth(1.25-p.charge,0,.25)*smooth(p.charge,0,.24):0)
    if(help){
     aim(arm,elbow,side*.35,-1,.28,help)
     aim(elbow,hand,-side*.61,collapse?-.59:.61,1,help)
    }else if(i&&reach>0){
     aim(arm,elbow,-.18,-.48,.89,reach)
     aim(elbow,hand,.22,.31+.12*flash,1,reach)
    }
   }
  }
  if(gait&&!p.seat&&!p.down&&!p.board?.t){
   const stance=civilian&&(p.role!=='coach'||p.action==='idle'||p.action==='return')
   if(!stance)resting=0
   locomotion(gait,stage,yaw,p.jump||0,stance?shiftFeet(dt,p,yaw):0,dt)
  }else for(const foot of plants)foot.held=foot.tracked=false
  display?.(dt,p,elapsed,flash)
  flash=Math.max(0,flash-dt*4.7)
  hold=Math.max(0,hold-dt)
  return wrist.getWorldPosition(origin)
 }
 // Pose adjustments run after the walk mixer. Keeping the root on the road
 // prevents airborne offsets from feeding back into network interpolation.
 const neck=get('neck'),roll=new V(0,0,1),root=new V()
 const toes=legs.map(({foot})=>foot.children.find(o=>o.isBone))
 const grounded=()=>{
  let floor=Infinity
  for(const [i,{foot}] of legs.entries()){
   floor=Math.min(floor,foot.getWorldPosition(origin).y-.179,
    toes[i].getWorldPosition(origin).y-.051)
  }
  return floor
 }
 function reset(){
  for(const pivot of pivots.values()){pivot.quaternion.identity();pivot.position.set(0,0,0)}
  body.getWorldQuaternion(base);inverse.copy(base).invert()
 }
 function lift(height){
  // Parent of the Hips pivot is the centimetre-scale Armature.
  pivots.get(hips).position.y+=height*100
 }
 function sole(foot,angleX,weight){
  foot.getWorldQuaternion(current)
  delta.setFromAxisAngle(right,angleX).multiply(inverse).multiply(ankle).multiply(current.invert()).multiply(base)
  delta.slerp(identity,1-weight)
  apply(foot,delta)
 }
 // A vault advances the actor on the host. Keep all height in the rig,
 // compensating for the road elevation that world applies after boarding.
 const supportPalm=new V(),error=new V(),anklePoint=new V(),fingers=new V()
 update.jump=(t,v)=>{
  const launch=v?.14:.15,landing=v?.82:.79
  const flight=T.MathUtils.clamp((t-launch)/(landing-launch),0,1)
  const arc=4*flight*(1-flight)
  update.air=arc
  const wind=smooth(t,0,launch*.69)*(1-smooth(t,launch*.69,launch+.065))
  const land=smooth(t,landing-.045,landing+.048)*(1-smooth(t,landing+.048,1))
  const weight=smooth(t,0,.103)*(1-smooth(t,landing+.04,1))
  const hand=v?.hand===-1?1:-1
  const level=v?T.MathUtils.lerp(stepHeight(v.x,v.s),stepHeight(v.ex,v.es),smooth(t,.14,.82)):0
  const top=v?v.top-level:0
  const supported=v&&(v.kind==='rail'||v.kind==='bench')
  const cross=supported?smooth(t,.14,.345)*(1-smooth(t,.57,.79)):0
  const reach=supported?smooth(t,.121,.35)*(1-smooth(t,.58,.71)):0
  const rock=.19*wind+.24*land
  const swing=smooth(t,.085,.295)*(1-smooth(t,.51,landing))
  const fold=.34*wind+.39*land+.12*arc+.67*cross
  angle(spine,right,fold-.09*pace*(1-weight))
  angle(chest,up,-hand*(.26*cross+.09*swing))
  angle(neck,right,-fold*.64+.115*land)
  // The hips pass on the free side while the upper body leans back
  // toward the planted arm. Feet solve after the hand bears weight.
  if(v){
   additive(spine,roll,-hand*.6*cross)
   additive(neck,roll,hand*.24*cross)
  }
  const shift=pivots.get(hips).position
  const rise=v?Math.max(.36,top+(supported?.405:.576)-1.015):.51
  const height=1.015+rise*arc-rock
  lift((height-hips.getWorldPosition(root).y)*weight)
  shift.x-=100*hand*.206*cross
  shift.z+=100*(.066*wind-.041*land+.064*cross)
  for(const [i,{arm,elbow,hand:wristBone}] of legs.entries()){
   const s=i?-1:1,lead=s!==hand
   const free=lead?cross:0
   aim(arm,elbow,s*(.22+.27*arc+.67*free),-1+(lead?1.19:.65)*swing,
    -.76*wind+(lead?.77:-.21)*swing-.91*free+.4*land,weight)
   aim(elbow,wristBone,-s*.134,-1+(lead?1.69:1.16)*swing-.64*free,
    .16+.68*swing+.57*land,weight)
   gloves[i]=T.MathUtils.lerp(gloves[i],.16+.24*wind,weight)
  }
  if(reach>0){
   // Press a flat hand along the bar, fingers out and wrist slightly
   // raised. Solve to the wrist rather than extending a straight forearm.
   const {arm,elbow,hand:glove}=legs[hand>0?0:1]
   fingers.set(hand,-.169,.13).normalize().applyQuaternion(base)
   const leave=smooth(t,.57,.68)
   supportPalm.set(v.hx,top+.029+.29*leave,-v.hs).addScaledVector(fingers,-.11)
   pole.set(hand*.81,.11,-.76).applyQuaternion(base)
   solve(arm,elbow,glove,supportPalm,0,reach)
   error.subVectors(supportPalm,goal).multiplyScalar(reach)
   from.copy(up).applyQuaternion(glove.getWorldQuaternion(handQ))
   correct(glove,fix.setFromUnitVectors(from,fingers),reach)
   // Rotate the glove about its long axis. The mirrored bind poses have
   // opposite palm normals. A flat palm avoids clipping the rail.
   from.copy(right).applyQuaternion(glove.getWorldQuaternion(handQ))
   toward.copy(up).multiplyScalar(hand)
   toward.addScaledVector(fingers,-fingers.dot(toward)).normalize()
   correct(glove,fix.setFromUnitVectors(from,toward),reach)
   // Residual extension comes from a small transfer through the shoulder
   // and pelvis. Do not stretch the forearm or slide the support palm.
   error.clampLength(0,.363).applyQuaternion(inverse)
   shift.addScaledVector(error,100*reach)
   gloves[hand>0?0:1]=.084
  }
  for(const [i] of legs.entries()){
   const s=i?-1:1,lead=s!==hand
   const delay=lead?0:.047
   const tuck=smooth(t,launch+delay,.41+delay)*(1-smooth(t,.501+delay,landing+delay*.5))
   const wide=v&&v.kind!=='rail'
   const clear=v?smooth(t,(wide?.098:.127)+delay,(wide?.278:.298)+delay)
    *(1-smooth(t,(wide?.623:.591)+delay,.804+delay*.28)):0
   const liftFoot=v?Math.max(.57*arc,(top+.216)*clear):.51*arc+(lead?.32:.172)*tuck
   const z=v?(lead?.023:-.166)+(lead?.201:-.089)*tuck-.129*wind-.27*arc*(1-clear)-.109*land
    :(lead?.145:-.162)+(lead?.12:-.184)*tuck+.102*wind-.105*land
   const x=s*.139-hand*(lead?.43:.19)*clear
   anklePoint.set(x,.176+liftFoot,z).applyQuaternion(base).add(body.position)
   const pitch=arc*(lead?.108:.39)+(lead?0:.27)*tuck*(1-clear)
   update.plant(s,anklePoint,body.rotation.y,weight,pitch,-hand*(lead?.24:-1.86)*clear,.74*clear)
  }
  if(wind||land)lift(Math.max(0,.024-grounded())*smooth(weight,0,.15))
 }
 // Normalised channels can overlap, for example one leg can lead through
 // the doorway before the hips settle, or a hand can brace during a stumble.
 update.action=({seat=0,duck=0,reach=0,side=1,driver=true,brace=0,
  step=0,walk=0,phase=0,twist=0,steer=0,weight=1,rock=0,
  lean=0,look=0,nod=0,balance=0,pelvis,bank=0})=>{
  reset()
  const gait=Math.sin(phase)*walk
  for(let i=0;i<2;i++)gloves[i]=T.MathUtils.lerp(gloves[i],.12+(driver?.58:.11)*seat,weight)
  const pitchBody=(-.067*seat+.56*duck+.19*reach+1.69*brace+.062*walk+lean)*weight-.13*pace*(1-weight)
  tilt.setFromAxisAngle(roll,bank).multiply(delta.setFromAxisAngle(right,pitchBody))
  apply(spine,tilt)
  angle(chest,up,(twist+.10*gait)*weight)
  tilt.setFromAxisAngle(up,look*weight).multiply(delta.setFromAxisAngle(right,.21*seat-.32*duck-.16*reach-.65*brace+nod))
  apply(neck,tilt)
  angle(hips,roll,rock)
  const pitch=seat*(driver?.04:0)
  for(const [i,{thigh,shin,foot,arm,elbow,hand}] of legs.entries()){
   const s=i?-1:1,lead=side===s?1:0,push=lead*step
   foot.getWorldQuaternion(ankle)
   const strideLift=walk*Math.max(0,Math.cos(phase)*s)
   const knee=.1+.8*duck+seat*1.17+push*.76+brace*(i?.19:1.06)+s*gait*.38+.2*strideLift
   const heel=.09+.78*duck+brace*(i?1.14:.12)+push*.48-s*gait*.38+.31*strideLift
   aim(thigh,shin,s*(.1+.17*brace+.19*push),-1+seat*1.32+duck*.38+brace*(i?.32:1.68)+push*.28,knee,weight)
   aim(shin,foot,s*.06,-1+brace*(i?1.25:0)+.13*seat,-heel+seat*1.16,weight)
   sole(foot,-.16*seat+.86*brace*i+.35*push+.3*strideLift,weight)
   const grip=driver?seat:0,lap=driver?0:seat
   const pull=reach*(lead?1:.56)
   const recover=brace*(i?.85:1)
   aim(arm,elbow,s*(.28+.10*brace-.1*seat+balance*.95),-1+.54*pull+.57*grip+.18*recover+balance*(.87+s*.24),
    .03+.9*pull+.99*grip+.3*lap+.04*recover-.41*s*gait-.32*balance*s,weight)
   aim(elbow,hand,-s*(.12+.23*pull+.35*lap+.23*grip),-1+.99*pull+(1.24+pitch+steer*s*.47)*grip+.78*lap-.04*recover+balance*(1.21-s*.41),
    .21+pull+.8*seat-.13*recover-.28*s*gait,weight)
  }
  // Solve in the actor's frame. Subtracting a world-space seat height
  // would bury the pelvis on a raised pavement or when banking.
  const height=hips.getWorldPosition(root).sub(body.position).applyQuaternion(inverse).y+.014
  const correction=pelvis===undefined?T.MathUtils.lerp(body.position.y-grounded(),.485-height,seat):pelvis-height
  lift(correction*weight)
 }
 // Local reactions layer over the mixer and leg plant. This runs only
 // for pedestrians, after the world has resolved their actual ground level.
 const contact=new V(),offset=new V(),stepPoint=new V()
 const support=[new V(),new V()]
 // Lock a point on the rotating lid, slat or handle at the start of a
 // push. The host's circles remain the authority for timing and clearance.
 const rim=new V()
 let rimTime
 function cargoGrip(o,tap){
  if(rimTime!==tap.t){
   rimTime=tap.t
   const cooler=o.kind==='cooler',a=(tap.a??Math.PI-body.rotation.y)-o.a
   const x=-Math.sin(a),z=Math.cos(a)
   // Half-extents from the moulded lid and upper slats. Allow for the
   // distance between the wrist solver's palm centre and curled fingers.
   const w=cooler?.2815:.3465,d=cooler?.3355:.491
   const side=Math.abs(x)*d>Math.abs(z)*w
   if(!cooler&&!side&&z>0)rim.set(T.MathUtils.clamp(x*.53/z,-.235,.235),1.124,.578)
   else{
    const scale=1/Math.max(Math.abs(x)/w,Math.abs(z)/d)
    rim.set(x*scale,(cooler?.634:.701),z*scale)
    if(side)rim.z=T.MathUtils.clamp(rim.z,-d+.056,d-.056)
    else rim.x=T.MathUtils.clamp(rim.x,-w+.054,w-.054)
    rim.x+=x*.026;rim.z+=z*.026
   }
  }
  offset.copy(rim).applyAxisAngle(up,-o.a)
  offset.x+=o.x;offset.z-=o.s;offset.y+=surfaceHeight(o.x,o.s)
 }
 let lastTouch,aimBlend=0,raiseBlend=0,eyesTurn=0,signal=0
 function additive(bone,axis,rad){
  if(Math.abs(rad)<.00001)return
  delta.setFromAxisAngle(axis,rad).premultiply(base).multiply(inverse)
  correct(bone,delta,1)
 }
 function palm(side,x,y,z,w,curl){
  if(w<=.001)return
  contact.set(x,y,z).applyQuaternion(base).add(body.position)
  update.grip(side,contact,w)
  const j=side>0?0:1
  gloves[j]=T.MathUtils.lerp(gloves[j],curl,w)
 }
 let seatedBlend=0,ack=0,lookUp=0,greet=0,watch=0
 update.seatedSignal=(dt,active)=>{
  seatedBlend=T.MathUtils.damp(seatedBlend,active?1:0,active?10:8,dt)
  if(seatedBlend<.001)return
  body.getWorldQuaternion(base);inverse.copy(base).invert()
  for(const s of [1,-1])palm(s,s*.178,1.035+s*.02,.285,seatedBlend,.018)
  additive(neck,up,.32*seatedBlend)
 }
 update.encounter=(p,dt,time,a)=>{
  seatedBlend=0
  const {fear,shock,relief,stagger,glance,detain,arrest,coach}=a
  const damp=T.MathUtils.damp
  const shot=p.shot>0?time-p.shot:10,orb=p.throwAt>0?time-p.throwAt:10
  const tap=p.touch,t=tap?time-tap.t:10
  const pulse=(t,i,j,k,l)=>smooth(t,i,j)*(1-smooth(t,k,l))
  const recoil=pulse(shot,0,.043,.053,.23)
  const toss=pulse(orb,0,.145,.345,.71)
  const draw=pulse(orb,0,.146,.17,.30)
  const release=pulse(orb,.164,.30,.35,.64)
  const throwSide=p.mode===2?1:0
  const touch=pulse(t,0,.147,.403,.72)
  const load=pulse(t,0,.104,.12,.25)
  const extend=pulse(t,.105,.27,.312,.574)
  const hand=tap?.side===-1?1:-1
  const miss=tap?.kind==='miss',reach=tap?.kind==='reach'
  const cargo=a.cargo
  if(cargo)cargoGrip(cargo,tap)
  else rimTime=undefined
  const push=cargo?pulse(t,.035,.248,.327,.663):0
  const low=cargo?push*smooth(body.position.y+1.06-offset.y,0,.32):0
  const drive=extend*(miss?.7:reach?.65:1)
  const ready=coach&&!detain?.63:0
  const guard=Math.max(shock,fear*.65,ready*(1-touch))
  const down=!!p.down
  if(down||p.jump||p.board||p.seat){
   aimBlend=raiseBlend=signal=eyesTurn=0;lastTouch=undefined
   return
  }
  body.getWorldQuaternion(base);inverse.copy(base).invert()
  eyesTurn=damp(eyesTurn,glance,11,dt)
  if(civilian){
   // A glance leads the shoulders. One small nod and a loose palm
   // acknowledge a passer-by without borrowing the detention pose.
   watch=damp(watch,a.watching||0,10,dt)
   lookUp=damp(lookUp,a.interest||0,13,dt)
   greet=damp(greet,a.greeting||0,14,dt)
   ack=damp(ack,a.acknowledgement||0,13,dt)
   additive(chest,up,.29*eyesTurn*watch)
   additive(spine,roll,.069*watch*eyesTurn)
   additive(neck,right,-.31*lookUp+.115*greet)
   if(p.onDuty){
    palm(1,.315,1.377+.108*greet,.256,greet,.045)
    palm(-1,-.118,1.415,.182,ack,.36)
   }else if(p.role==='walker'){
    const side=index?1:-1
    palm(side,.29*side,1.105+.14*greet,.28,.72*greet,.095)
   }
  }
  aimBlend=damp(aimBlend,p.aim||shot<.23?1:0,16,dt)
  raiseBlend=damp(raiseBlend,arrest?1:0,arrest?10:6,dt)
  signal=damp(signal,detain?1:0,8,dt)
  const aimed=aimBlend*(1-toss)*(1-touch)*(1-raiseBlend)*(1-shock)
  const sideMotion=Math.sin(time*4.7+index*2.1)
  const wind=.041*sideMotion
  const twist=.29*draw-.32*release-hand*(.29*drive-.19*load)+.16*aimed
  const bend=.26*shock+.17*fear+.09*relief+.19*stagger+.24*drive-.08*load+.51*low+.106*push
   +.18*release-.1*draw-.085*recoil+.04*aimed
  additive(spine,right,bend)
  additive(chest,up,twist)
  additive(spine,roll,.17*stagger+.048*sideMotion*fear+.057*draw)
  additive(neck,up,eyesTurn-.62*twist)
  additive(neck,right,.22*shock-.22*fear+.19*relief-.53*bend+.079*raiseBlend+.24*low)
  if(touch>.001||stagger>.01||shock>.01){
   const shift=pivots.get(hips).position
   shift.y-=100*(.084*load+.089*drive+.034*touch+.09*stagger+.043*shock+.143*low)
   shift.z+=100*(.132*drive-.034*load-.083*stagger+.162*low+.058*push)
   shift.x+=100*(.052*hand*drive+.054*stagger)
  }
  if(guard>.001){
   for(const s of [1,-1]){
    palm(s,s*(.205+.14*stagger),1.32+.126*shock+s*.049+.04*sideMotion,
     .34+.046*s+.04*stagger,guard,coach?.43:.08)
   }
  }
  if(aimed>.001){
   // Lead with the glowing wrist. The support hand stays under the forearm.
   const pitch=T.MathUtils.clamp(((p.aimY??(body.position.y+1.4))-body.position.y-1.39)*.14,-.26,.25)
   const h=1.40+pitch+.058*recoil-.012*throwSide
   palm(-1,-.098,h,.525-.074*recoil,aimed,.27)
   palm(1,-.042,h-.106,.351-.049*recoil,aimed,.38)
  }
  if(toss>.001){
   palm(1,.241,1.21+.169*draw,.37-.16*release,toss,.23)
   palm(-1,-.293-.117*draw+.21*release,1.39+.372*draw+.171*release,
    .215-.353*draw+.267*release,toss,(1-release)*.84)
  }
  if(touch>.001&&tap){
   if(lastTouch!==tap.t){
    lastTouch=tap.t
    for(const [j,s] of [1,-1].entries()){
     support[j].set(s*.163,.176,-.028).applyQuaternion(base).add(body.position)
    }
   }
   palm(-hand,-hand*.21,1.23+.14*load,.215+.10*load,touch,.22)
   const rest=contact.set(hand*.25,1.19+.176*load,.206+.056*load).applyQuaternion(base).add(body.position)
   if(!cargo)offset.set(tap.x,tap.y,-tap.s)
   if(Number.isFinite(offset.lengthSq()))rest.lerp(offset,extend)
   update.grip(hand,rest,touch,offset)
   // A few centimetres of weight at the toe bridge interpolation error.
   // Replant both legs against their stationary anchors below.
   if(!miss&&extend>0){
    offset.clampLength(0,cargo?.224:.087).applyQuaternion(inverse)
    pivots.get(hips).position.addScaledVector(offset,100*extend)
   }
   gloves[hand>0?0:1]=.035+.166*load+(cargo?.48*push:0)
  }
  if(signal>.001){
   palm(-1,-.218,1.47+wind,.456,signal,.026)
   palm(1,.056,1.237,.232,signal,.24)
  }
  if(raiseBlend>.001){
   for(const s of [1,-1])palm(s,s*.416,1.686+s*.024+wind*.32,.137,raiseBlend,.014)
  }
  if(touch>.001||stagger>.01||shock>.01){
   const weight=Math.max(touch,stagger,shock)
   for(const [j,s] of [1,-1].entries()){
    const front=hand===s
    const plant=pulse(t,.018,.181,.433,.712)
    const stride=front?(.226+(cargo?.185:0))*plant:0
    const arc=front?.076*4*plant*(1-plant):0
    stepPoint.set(s*.045*plant,arc,stride).applyQuaternion(base)
    if(touch>.001)stepPoint.add(support[j])
    else stepPoint.set(s*(.182+.043*stagger),.176,(j?-.21:.086)*stagger).applyQuaternion(base).add(body.position)
    if(civilian)stepPoint.y+=surfaceHeight(stepPoint.x,-stepPoint.z)-stepHeight(body.position.x,-body.position.z)
    update.plant(s,stepPoint,body.rotation.y,weight,front?.04*load:.13*drive)
   }
  }
  if(display&&recoil>0)display(0,p,time,recoil)
 }
 update.wrist=out=>wrist.getWorldPosition(out)
 return update
}
