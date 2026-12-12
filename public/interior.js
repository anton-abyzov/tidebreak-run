import {createMasonry} from './masonry.js'
import {bankFloor,patina} from './art/bank/finishes.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Lobby coordinates follow the route (+s points down the street, -Z in the scene).
// The lobby has its own batches so it can leave the draw list at the ramp. Only the
// paired door faces, dial, display lights and short credit sequence move.
export function addInterior({scene,low,mesh,mat,sign,surface,loader}){
 const {brick,concrete}=createMasonry(loader,low)
 const lobby=new T.Group(),first=scene.children.length
 lobby.name='Tide Bank • marble atrium'
 const stone=surface('marble_01',2,3),dark=surface('granite_tile',2,3)
 const terrazzo=surface('terrazzo_tiles',2,1)
 const metal=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness})
 const brass=metal(0xe5ac51,.74,.26),bronze=metal(0x975323,.57,.38),steel=metal(0x84a9ac,.57,.31)
 const enamel=metal(0x0c3840,.27,.23),ink=metal(0x071525,.29,.34),jade=metal(0x216459,.35,.29)
 const strip=mat(0xffdd96,false),white=mat(0xfff1d4,false)
 const coral=mat(0xff6551,false),aqua=mat(0x37ffe0,false),blue=mat(0x5f97b7,false)
 const pi=Math.PI
 const ring=(parent,x,y,z,r,w,m,start=0,arc=2*pi)=>{
  const a=mesh(parent,new T.TorusGeometry(r,w,low?5:8,arc>pi?80:42,arc),m,x,y,z)
  a.rotation.z=start;a.castShadow=false
  return a
 }
 const cube=new T.BoxGeometry()
 // Hero relief on the sliding double doors. A shared instance set per metal
 // makes every flute and segment follow its leaf without separate submissions.
 const polished=metal(0xffffff,.63,.32),painted=metal(0xffffff,.29,.29),unlit=mat(0xffffff,false)
 patina(polished,.18);patina(painted,.22)
 bankFloor(lobby,false,low)
 const shared=m=>m.map?m:m.isMeshBasicMaterial?unlit:m.metalness>.5?polished:painted
 function relief(parent,staticHall=false){
  const groups=new Map(),tmp=new T.Object3D()
  function cut(x,y,z,w,h,d,m,angle=0){
   const batch=shared(m)
   if(!groups.has(batch))groups.set(batch,[])
   tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,staticHall?-angle:0,staticHall?0:angle);tmp.updateMatrix()
   groups.get(batch).push({matrix:tmp.matrix.clone(),tint:m.map?null:m.color})
  }
  function finish(){
   for(const [m,transforms] of groups){
    const inst=new T.InstancedMesh(cube,m,transforms.length)
    transforms.forEach(({matrix,tint},i)=>{
     inst.setMatrixAt(i,matrix)
     if(tint)inst.setColorAt(i,tint)
    })
    inst.castShadow=staticHall&&!low&&!m.isMeshBasicMaterial
    inst.receiveShadow=true;parent.add(inst)
   }
  }
  return {cut,finish}
 }
 const shell=relief(lobby,true)
 function box(x,y,s,w,h,d,m,a=0){shell.cut(x,y,-s,w,h,d,m,a)}
 // Join each stationary metal and enamel arc by finish, retaining its original tint.
 function fuseArcs(parent){
  const batches=new Map()
  for(const o of parent.children.slice()){
   if(!o.isMesh||o.isInstancedMesh||seals.includes(o)||o.material.map)continue
   const base=shared(o.material)
   if(!batches.has(base))batches.set(base,[])
   o.updateMatrix()
   const g=o.geometry.applyMatrix4(o.matrix),p=g.attributes.position
   const colors=new T.BufferAttribute(new Float32Array(p.count*3),3)
   for(let i=0;i<p.count;i++)colors.setXYZ(i,o.material.color.r,o.material.color.g,o.material.color.b)
   g.setAttribute('color',colors);batches.get(base).push(g);o.removeFromParent()
  }
  for(const [base,parts] of batches){
   const m=base.clone();m.vertexColors=true
   const merged=mesh(parent,mergeGeometries(parts),m);merged.castShadow=false
   for(const g of parts)g.dispose()
  }
 }
 // A shallow marble apron and brass inlays frame the open walking area.
 for(const k of [-1,1]){
  for(const x of [4.96,5.12,7.6])box(k*x,.008,4.65,.035,.012,18.25,brass)
  for(let j=0;j<9;j++){
   const s=j*2-2
   box(k*6.4,.012,s,2.52,.012,.024,bronze)
   box(k*6.4,.014,s,.25,.016,.25,brass,pi/4)
   box(k*6.4,.024,s,.164,.009,.164,enamel,pi/4)
  }
  box(k*8.78,4.65,4.46,.66,9.3,18.9,concrete)
  box(k*8.42,.43,4.46,.11,.84,18.9,dark)
  box(k*8.342,.868,4.46,.09,.052,18.9,brass)
  // Double-height alcoves, dark glazed fanlights and pilasters.
  for(let i=0;i<5;i++){
   const s=i*4.55-4.65
   box(k*8.395,4.22,s,.22,8.44,.84,stone)
   for(let t=-2;t<=2;t++)box(k*8.26,4.09,s+t*.147,.076,6.73,.046,brass)
   for(const [y,w] of [[.18,1.14],[.45,1.04],[7.39,1.01],[7.54,1.18],[7.74,1.36]]){
    box(k*8.35,y,s,.49,.16,w,dark)
    box(k*8.35,y+.08,s,.50,.034,w+.026,brass)
   }
   if(i===4)continue
   const c=s+2.275
   box(k*8.396,4.12,c,.106,6.25,3.43,i%2?brick:enamel)
   for(const j of [-1,1]){
    box(k*8.32,4.1,c+j*1.61,.11,6.16,.05,brass)
    box(k*8.275,3.83,c+j*1.22,.16,2.19,.17,bronze)
    box(k*8.18,3.97,c+j*1.22,.067,1.71,.119,white)
    for(const y of [3.1,4.84])box(k*8.17,y,c+j*1.22,.124,.095,.17,brass)
   }
   for(let j=-4;j<=4;j++){
    const height=1.55-.22*Math.abs(j)
    box(k*8.31,6.96-height*.5,c+j*.308,.086,height,.08,brass)
    box(k*8.33,1.31+height*.25,c+j*.308,.057,height*.5,.123,steel)
   }
   // Flush arcade terminals with stepped display bars.
   box(k*8.299,2.9,c,.19,1.52,1.4,brass)
   box(k*8.187,2.9,c,.065,1.407,1.292,ink)
   for(let j=0;j<10;j++){
    const h=.12+.45*(.5+.5*Math.sin(j*1.6+i))
    box(k*8.141,2.52+h/2,c+(j-4.5)*.097,.018,h,.055,j===6?strip:blue)
   }
   box(k*8.14,3.326,c,.02,.055,.944,aqua)
   box(k*8.14,2.418,c,.021,.027,.944,steel)
  }
  // Ceiling coves run clear of all camera positions.
  box(k*6.68,8.24,4.51,4.7,.58,19.2,stone)
  for(const [x,y,w] of [[4.36,7.95,.21],[4.68,7.84,.37],[7.54,7.84,1.23]]){
   box(k*x,y,4.51,w,.15,19.2,enamel)
   box(k*x,y-.084,4.51,w*.87,.026,19.2,strip)
  }
  // Lobby wings, with ribbed jambs and backlit stepped capitals.
  box(k*7.08,4.51,16.7,4.36,9.02,5.8,stone)
  box(k*6.73,3.73,13.725,3.43,7.46,.15,dark)
  box(k*6.73,3.73,13.595,2.744,6.58,.138,enamel)
  for(const x of [5.08,5.25,8.12,8.29]){
   box(k*x,3.73,13.46,.107,7.45,.32,brass)
   box(k*x,3.73,13.284,.026,6.87,.037,strip)
  }
  for(let i=-5;i<=5;i++){
   const h=5.92-Math.abs(i)*.39
   box(k*(6.695+i*.214),3.795,13.472,.092,h,.14,brass)
  }
  box(k*6.694,3.61,13.333,1.65,2.11,.196,ink)
  for(const j of [-1,1])box(k*6.694,3.61+j*.931,13.203,1.55,.04,.079,brass)
  // Each arcade display maps to its runner's colour. The dial fills on sync.
  ring(scene,k*6.694,3.61,-13.161,.504,.038,brass)
  ring(scene,k*6.694,3.61,-13.15,.415,.02,k<0?coral:aqua)
  // Rectangular display segments stay sharp even when the camera passes close.
  for(let j=0;j<(k<0?1:2);j++)box(k*6.694+(k<0?0:j*.165-.0825),3.61,13.107,.087,.381,.036,k<0?coral:aqua,.0)
  for(let i=0;i<7;i++){
   const y=1.2+i*.86
   box(k*6.71,y,13.373,2.96,.027,.048,bronze)
  }
  box(k*6.73,.43,13.61,3.63,.84,.36,terrazzo)
  box(k*6.73,.87,13.578,3.64,.061,.43,brass)
  box(k*4.97,3.21,16.7,.114,6.42,5.78,enamel)
  for(let i=0;i<10;i++){
   box(k*4.897,2.997,14+i*.574,.06,5.986,.057,brass)
   box(k*4.856,2.997,14+i*.574,.025,5.031,.034,strip)
  }
  // Offset columns on street side; visible in the exterior views.
  box(k*6.9,4.25,19.57,4.01,8.5,.1,dark)
  for(let j=0;j<11;j++)box(k*(5.055+j*.354),4.2,19.68,.074,7.99,.147,brass)
 }
 for(let j=0;j<9;j++){
  const s=-4.9+j*2.323
  box(0,8.51,s,8.85,.267,.163,bronze)
  box(0,8.353,s,8.69,.04,.063,white)
 }
 for(let j=-3;j<=3;j++)box(j*1.14,8.609,4.4,.096,.102,19,steel)
 box(0,7.764,16.72,10.2,3.328,5.79,concrete)
 box(0,7.49,13.65,10.51,2.72,.343,enamel)
 for(let j=0;j<3;j++){
  box(0,6.09+j*.132,13.423,10.27+j*.42,.069,.203,j===1?strip:brass)
  box(0,8.61+j*.132,13.416,10.27+j*.42,.067,.211,brass)
 }
 sign('T I D E   B A N K',0,7.58,13.32,7.42,1.264,'#ffe6a5')
 sign('B I S C A Y N E     •     1 9 3 6',0,6.773,13.32,4.16,.415,'#97ebe1')
 box(0,6.15,16.72,9.83,.145,5.65,ink)
 for(let i=0;i<5;i++)box(0,6.058,14.2+i*1.23,9.79,.074,.099,white)
 const seals=[]
 const doors=[-1,1].map(k=>{
  const leaf=new T.Group();scene.add(leaf);leaf.position.set(2.6*k,0,-16)
  const {cut,finish}=relief(leaf),cx=-k*2.6
  cut(0,3,.04,5.2,6,.71,ink)
  cut(0,3,.407,5.14,5.92,.087,steel)
  cut(0,3,.467,5.011,5.79,.047,enamel)
  for(let i=0;i<30;i++){
   const x=(i-14.5)*.165
   cut(x,3,.498,.048,5.748,.042,jade)
  }
  for(const j of [-1,1]){
   cut(0,3+j*2.819,.545,4.891,.063,.093,brass)
   cut(j*2.459,3,.545,.059,5.726,.093,brass)
  }
  for(let j=0;j<9;j++){
   cut((.241+j*.201)*k,3,.566,.087,4.743-.312*j,.084,j<3?brass:bronze)
  }
  // Alternating hinge collars and inset rails follow each sliding leaf.
  for(const y of [1.09,3,4.91]){
   cut(k*2.01,y,.623,.85,.48,.112,ink)
   cut(k*2.01,y,.691,.79,.39,.106,bronze)
   cut(k*2.12,y,.776,.38,.27,.119,steel)
   for(const d of [-1,1]){
    cut(k*2.12+d*.152,y,.855,.051,.33,.045,brass)
    cut(k*1.77,y+d*.104,.757,.055,.055,.064,ink,pi*.25)
   }
  }
  const start=k<0?pi/2:-pi/2
  const dial=mesh(leaf,new T.CircleGeometry(2.576,64,start,pi),ink,cx,3,.659)
  dial.castShadow=false
  for(const [radius,tube,m] of [[2.66,.064,bronze],[2.556,.038,strip],[2.405,.099,brass],[2.143,.031,steel],[1.833,.095,brass],[1.269,.038,bronze],[.828,.044,brass],[.687,.024,white]]){
   ring(leaf,cx,3,.726,radius,tube,m,start,pi)
  }
  for(let i=0;i<48;i++){
   const a=start+(i+.5)*pi/48
   cut(cx+2.257*Math.cos(a),3+2.257*Math.sin(a),.74,.04,i%4?.078:.202,.064,i%4?steel:brass,a-pi/2)
   const len=i%2?.416:.806,rr=1.735-len*.5
   cut(cx+rr*Math.cos(a),3+rr*Math.sin(a),.739,.041,len,.058,i%2?bronze:brass,a-pi/2)
  }
  // Radial fasteners and shadowed seats break up the large flat dial.
  for(let j=0;j<16;j++){
   const a=start+(j+.5)*pi/16
   const x=cx+1.534*Math.cos(a),y=3+1.534*Math.sin(a)
   cut(x,y,.791,.151,.151,.05,ink,a)
   cut(x,y,.823,.116,.116,.04,steel,a+pi*.25)
   cut(x,y,.85,.073,.022,.019,bronze,a)
  }
  const emissive=mat(k<0?0xfa674c:0x5dffdc,false).clone()
  const seal=ring(leaf,cx,3,.771,2.011,.047,emissive,start,pi)
  seals.push(seal)
  for(let j=0;j<3;j++)cut(cx+k*(.105+j*.155),3,.841,.076,.745-j*.182,.064,brass,-k*.22)
  finish();fuseArcs(leaf)
  return leaf
 })
 // A stepped floor medallion aligns the central aisle with the door relief.
 for(const [radius,w,material] of [[1.88,.018,brass],[1.79,.014,bronze],[1.63,.018,brass],[.58,.019,bronze]]){
  const medallion=ring(scene,0,.011,-5.6,radius,w,material)
  medallion.rotation.x=-pi/2
 }
 for(let j=0;j<36;j++){
  const a=pi*j/18,dist=j%3===0?1.08:1.29
  box(Math.sin(a)*dist,.011,5.6+Math.cos(a)*dist,.04,.014,j%3===0?.89:.545,brass,a)
 }
 for(let j=-1;j<=1;j++)box(.208*j,.011,5.6,.105,.014,.627,bronze,.32)
 // Rear wall and vestibule continue the hall through a full camera orbit.
 box(0,-.18,-4,17,.36,2.1,terrazzo)
 box(0,4.4,-5.1,17.6,8.8,.32,brick)
 for(let i=-2;i<=2;i++){
  const x=i*3.31
  box(x,3.82,-4.86,2.96,7.56,.12,dark)
  box(x,3.75,-4.74,2.64,6.91,.13,enamel)
  for(const side of [-1,1]){
   box(x+side*1.37,3.75,-4.65,.06,7.04,.065,brass)
   box(x+side*1.55,2.64,-4.61,.068,3.67,.095,strip)
  }
  for(let j=-4;j<=4;j++){
   const h=1.62-.24*Math.abs(j)
   box(x+j*.25,5.44+h*.5,-4.6,.072,h,.09,brass)
  }
  for(const y of [.31,1.05,5.29,7.23])box(x,y,-4.62,2.76,.062,.08,brass)
  box(x,2.84,-4.63,.053,4.74,.08,bronze)
 }
 shell.finish()
 // All additions here are synchronous, including the canvas sign meshes.
 for(const o of scene.children.slice(first))lobby.add(o)
 fuseArcs(lobby);scene.add(lobby)
 // Credits fly from the opening to each runner. Server state alone grants value.
 const count=low?24:58
 const chips=new T.InstancedMesh(new T.CylinderGeometry(.092,.092,.032,10),brass,count)
 chips.frustumCulled=false;chips.visible=false;lobby.add(chips)
 const temp=new T.Object3D(),spent=[new T.Color(0x5e2928),new T.Color(0x1c5657)]
 const live=[new T.Color(0xff7565),new T.Color(0x67ffe2)]
 let previous='',opened=-10
 function update(state,elapsed,dt){
  lobby.visible=state.stage!=='entry'&&state.stage!=='sail'&&(state.stage!=='drive'||state.roam||state.ride?.s<36)
  if(state.stage==='exit'&&previous==='vault')opened=elapsed
  if(state.stage==='vault'){
   opened=-10
   for(let i=0;i<2;i++){
    const on=state.players[i]?.pad
    seals[i].material.color.copy(spent[i]).lerp(live[i],on?1:.38+.16*Math.cos(elapsed*3.2))
    seals[i].scale.setScalar(1+.032*(state.sync||0))
   }
  }
  previous=state.stage
  const age=elapsed-opened
  chips.visible=state.stage==='exit'&&age>=0&&age<1.42
  if(!chips.visible)return
  for(let i=0;i<count;i++){
   const person=state.players[i%2]
   const a=i*2.399963,phase=Math.min(1,Math.max(0,(age-(i/count)*.46)/.93)),f=phase*phase
   const amp=Math.sin(phase*pi)
   temp.position.set(person.x*f+Math.cos(a)*(1-f)*1.54,2.99*(1-f)+f+Math.sin(a)*(1-f)+amp*1.035,-15.1+(15.1-person.s)*f+amp*.816)
   temp.scale.setScalar(amp*1.196)
   temp.rotation.set(a+age*7,age*4,age*11+a);temp.updateMatrix()
   chips.setMatrixAt(i,temp.matrix)
  }
  chips.instanceMatrix.needsUpdate=true
 }
 return {doors,update,group:lobby}
}
