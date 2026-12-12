import * as T from 'three'
import {filmProps} from './traffic.js'
import {doorAngle,steeringAngle} from './transfer.js'

const smooth=T.MathUtils.smoothstep
const hinge=.878,front=.68,rear=-.73
// Clip convex door apertures in bind space. A single intersection vertex
// carries all of the original UV, normal and tangent channels. Never alter the
// source buffers: parked copies of this coupe still use the original geometry.
function splitBody(source){
 const data=Object.entries(source.attributes).map(([name,a])=>({name,n:a.itemSize,v:Array.from(a.array)}))
 const points=data.find(a=>a.name==='position').v
 const ids=source.index?.array??Array.from({length:points.length/3},(_,i)=>i)
 const parts=[[],[],[]]
 const planes=[
  (x,y,z)=>x-.535,(x,y,z)=>y-.25,(x,y,z)=>z-rear,
  (x,y,z)=>front-z,(x,y,z)=>1.209-y,
  (x,y,z)=>front-z-1.32*(y-.914),
  (x,y,z)=>z-rear-.47*(y-.89)
 ]
 function emit(bin,polygon){
  for(let i=2;i<polygon.length;i++)bin.push(polygon[0],polygon[i-1],polygon[i])
 }
 function cut(a,b,t){
  const id=points.length/3
  for(const {n,v} of data)for(let i=0;i<n;i++)v.push(v[a*n+i]*(1-t)+v[b*n+i]*t)
  return id
 }
 for(let i=0;i<ids.length;i+=3){
  let poly=[ids[i],ids[i+1],ids[i+2]]
  const side=points[poly[0]*3]<0?-1:1
  // Long triangles can cross the whole opening. Only skip one-sided groups.
  if(poly.every(j=>points[3*j+2]<rear)||poly.every(j=>points[3*j+2]>front)){
   emit(parts[0],poly);continue
  }
  for(const plane of planes){
   const distance=j=>plane(points[3*j]*side,points[3*j+1],points[3*j+2])
   let a=poly[poly.length-1],da=distance(a)
   const inside=[],outside=[]
   for(const b of poly){
    const db=distance(b)
    if((da<0)!==(db<0)){
     const v=cut(a,b,da/(da-db));inside.push(v);outside.push(v)
    }
    ;(db<0?outside:inside).push(b)
    a=b;da=db
   }
   emit(parts[0],outside)
   poly=inside
   if(!poly.length)break
  }
  emit(parts[side===1?1:2],poly)
 }
 return parts.map(indices=>{
  const g=new T.BufferGeometry(),lookup=new Map()
  const index=indices.map(i=>{if(!lookup.has(i))lookup.set(i,lookup.size);return lookup.get(i)})
  for(const {name,n,v} of data){
   const attr=new Float32Array(lookup.size*n)
   for(const [j,k] of lookup)for(let c=0;c<n;c++)attr[k*n+c]=v[j*n+c]
   g.setAttribute(name,new T.BufferAttribute(attr,n))
  }
  g.setIndex(index)
  return g
 })
}

// Deformation is absolute, so rejoining at the same damage level produces
// the same panel shape and a new round restores the precise base vertices.
function bodyDamage(body,car){
 const g=body.geometry,position=g.attributes.position,rest=position.array.slice()
 const wear=new T.BufferAttribute(new Float32Array(position.count),1)
 const panels=[{position,rest,wear}]
 const lights=car.children.filter(o=>o.userData.tailHalo).map(o=>({o,rest:o.position.clone()}))
 // The trim shares templates with parked cars. Copy only the hero's deforming
 // parts, so a hit also bends the lip and lights without damaging the fleet.
 car.traverse(part=>{
  if(!part.userData.crumple||!part.isMesh)return
  part.geometry=part.geometry.clone()
  const position=part.geometry.attributes.position
  panels.push({position,rest:position.array.slice()})
 })
 g.setAttribute('wear',wear)
 const material=body.material.clone()
 const glaze=body.material.onBeforeCompile.bind(body.material)
 material.customProgramCacheKey=()=>'tide-coupe-scuff-v2'
 material.onBeforeCompile=(shader,renderer)=>{
  glaze(shader,renderer)
  shader.vertexShader='attribute float wear; varying vec4 vPanel;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvPanel=vec4(position,wear);')
  shader.fragmentShader='varying vec4 vPanel;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Blend towards the actual bent facets around the impact ridge.
    vec3 dentNormal=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
    normal=normalize(mix(normal,dentNormal,smoothstep(.016,.52,vPanel.w)*.76));
    roughnessFactor=mix(roughnessFactor,.86,smoothstep(.012,.62,vPanel.w));
   `)
   .replace('#include <opaque_fragment>',`
    if(vPanel.w>.012){
     vec2 p=vec2(abs(vPanel.x)-abs(vPanel.z),vPanel.y);
     float streak=sin(p.y*318.+p.x*17.+sin(p.x*19.)*.66);
     float chips=fract(sin(dot(floor(p*vec2(44.,137.)),vec2(27.7,97.1)))*43758.54);
     float scrape=smoothstep(.29,.81,.57*streak+chips*.56+vPanel.w*.53);
     float groove=smoothstep(.56,.95,.63*streak+.42*chips);
     vec3 scar=mix(vec3(.034,.029,.026),vec3(.47,.44,.41),groove);
     float pressure=smoothstep(.012,.41,vPanel.w);
     outgoingLight=mix(outgoingLight,scar,pressure*(.25+.68*scrape));
    }
    #include <opaque_fragment>
   `)
 }
 body.material=material
 const last=[0,0,0,0],point=new T.Vector3()
 function deform(x,y,z){
  const ax=Math.abs(x),az=Math.abs(z)
  const corner=last[(z<0?2:0)+(x<0?1:0)]
  const d=corner*smooth(az,1.06,2.18)*smooth(ax,.05,.68)*(1-smooth(y,.79,1.14))
  const fold=Math.sin(26*y+4*ax+az)*.037+Math.cos(30*ax+6*az)*.017
  point.set(x-Math.sign(x)*d*(.134+fold),y+d*(.05+fold),z-Math.sign(z)*d*(.303+fold))
  return d
 }
 return damage=>{
  const values=['fl','fr','rl','rr'].map(k=>T.MathUtils.clamp(damage?.[k]||0,0,1))
  if(values.every((v,i)=>v===last[i]))return
  values.forEach((v,i)=>last[i]=v)
  for(const {o,rest} of lights){
   deform(rest.x,rest.y,rest.z)
   o.position.copy(point)
  }
  for(const {position,rest,wear} of panels){
   for(let i=0;i<position.count;i++){
    const d=deform(rest[i*3],rest[i*3+1],rest[i*3+2])
    position.setXYZ(i,point.x,point.y,point.z)
    if(wear)wear.setX(i,d)
   }
   position.needsUpdate=true
   if(wear)wear.needsUpdate=true
  }
 }
}

// Batch fixed cabin fittings, door linings and prop details by assembly.
// Only the hinged parts and the street objects need independent transforms.
function assembly(){
 const pos=[],normals=[],colors=[],uv=[],indices=[]
 function put(g,color,x,y,z,rx=0,ry=0,rz=0){
  g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz))).translate(x,y,z)
  const off=pos.length/3,c=new T.Color(color),a=g.attributes
  pos.push(...a.position.array);normals.push(...a.normal.array);uv.push(...a.uv.array)
  for(let i=0;i<a.position.count;i++)colors.push(c.r,c.g,c.b)
  for(const i of g.index.array)indices.push(off+i)
 }
 const box=(color,x,y,z,w,h,d,...angles)=>put(new T.BoxGeometry(w,h,d),color,x,y,z,...angles)
 const ring=(color,x,y,z,r,t,rx=0)=>put(new T.TorusGeometry(r,t,6,24),color,x,y,z,rx)
 const tube=(color,x,y,z,a,b,h)=>put(new T.CylinderGeometry(a,b,h,16),color,x,y,z)
 function build(){
  const g=new T.BufferGeometry()
  for(const [key,array,n] of [['position',pos,3],['normal',normals,3],['color',colors,3],['uv',uv,2]]){
   g.setAttribute(key,new T.Float32BufferAttribute(array,n))
  }
  g.setIndex(indices);return g
 }
 return {box,tube,ring,build,put}
}
const graphite=0x24252b,seat=0x4a3632,copper=0xae6746,alloy=0xbac1c4
function cabin(car,material){
 const b=assembly()
 b.box(graphite,0,.22,0,1.66,.085,1.58)
 b.box(graphite,0,.59,-.704,1.56,.68,.045)
 b.box(graphite,0,.69,.596,1.52,.29,.29)
 b.box(0x48352e,0,.76,.414,1.45,.088,.12)
 b.box(alloy,0,.714,.35,1.38,.009,.011)
 b.box(graphite,0,.43,-.03,.205,.34,.98)
 b.box(0x0d1215,0,.77,.338,.22,.116,.014)
 b.box(0x71cfc2,0,.78,.328,.176,.015,.009)
 const rim=assembly()
 rim.ring(0x191718,0,0,0,.156,.019,0)
 rim.box(graphite,0,0,0,.29,.042,.031)
 rim.box(alloy,0,-.003,-.017,.056,.036,.015)
 rim.box(graphite,0,-.076,0,.03,.139,.022)
 rim.box(copper,0,.156,0,.012,.039,.04)
 for(const sign of [-1,1]){
  const x=.399*sign
  b.box(seat,x,.35,-.193,.503,.124,.53,.05)
  b.box(seat,x,.652,-.477,.498,.538,.12,-.21)
  b.box(graphite,x,.989,-.54,.29,.176,.113,-.18)
  for(const k of [-1,1]){
   b.box(copper,x+k*.207,.657,-.419,.061,.5,.081,-.21)
   b.box(graphite,x+k*.237,.414,-.18,.074,.09,.49,.08)
  }
  for(let i=0;i<5;i++)b.box(0x342524,x,.511+i*.068,-.374-i*.014,.32,.01,.015,-.21)
  b.box(alloy,.793*sign,.25,-.025,.087,.036,1.42)
  b.box(graphite,.772*sign,.558,-.73,.127,.63,.052)
  b.box(graphite,.774*sign,.558,.677,.112,.63,.053)
 }
 const mesh=new T.Mesh(b.build(),material)
 mesh.name='Coupe cabin';car.add(mesh)
 const wheel=new T.Mesh(rim.build(),material)
 wheel.name='Steering wheel';wheel.position.set(.4,.79,.23)
 wheel.rotation.x=.33;mesh.add(wheel)
 return {mesh,wheel}
}
// The origin is also the rig's grip target. All dimensions below are relative
// to the centre of the handle, not the door or the rotating hinge.
const pulls=new Map()
const handleFinish=new T.MeshStandardMaterial({vertexColors:true,metalness:.74,roughness:.19,envMapIntensity:1.36})
export function exteriorHandle(sign){
 if(!pulls.has(sign)){
  const trim=assembly()
  const bevel=(color,x,y,z,w,h,d)=>{
   const g=new T.SphereGeometry(1,14,8).scale(w,h,d)
   trim.put(g,color,x*sign,y,z)
  }
  bevel(0x11181e,-.054,0,0,.018,.049,.149)
  bevel(0x333d43,-.043,-.002,0,.014,.041,.121)
  for(const end of [-1,1]){
   bevel(0x566472,-.023,0,.101*end,.046,.023,.026)
   bevel(0xdae4ec,-.01,.008,.101*end,.029,.014,.023)
  }
  trim.put(new T.CylinderGeometry(.014,.014,.204,12),0xd1d8db,0,0,0,Math.PI/2)
  trim.box(0x333e45,sign*.011,-.004,0,.005,.008,.163)
  pulls.set(sign,trim.build())
 }
 const mesh=new T.Mesh(pulls.get(sign),handleFinish)
 mesh.name=sign>0?'Driver handle':'Passenger handle'
 mesh.position.set(sign*.935,.79,-.52)
 mesh.receiveShadow=true
 return mesh
}
function door(car,skin,sign,material){
 const pivot=new T.Group()
 pivot.name=sign===1?'Driver door':'Passenger door'
 pivot.position.set(sign*hinge,0,front);car.add(pivot)
 const shell=new T.Mesh(skin,car.getObjectByName('Body').material)
 shell.position.copy(pivot.position).negate()
 shell.castShadow=shell.receiveShadow=true;pivot.add(shell)
 const b=assembly()
 b.box(graphite,sign*.805,.556,-.025,.071,.601,1.393)
 b.box(seat,sign*.767,.553,-.042,.018,.39,1.27)
 b.box(copper,sign*.75,.655,-.065,.022,.021,1.17)
 b.box(graphite,sign*.728,.511,-.13,.093,.064,.568)
 b.box(alloy,sign*.74,.678,.205,.032,.041,.18)
 b.box(0xe54c34,sign*.775,.359,-.705,.023,.048,.026)
 // The back edge becomes visible as the hinge opens.
 b.box(0x192127,sign*.817,.56,-.713,.119,.584,.021)
 b.box(alloy,sign*.819,.664,-.728,.067,.089,.014)
 b.box(0x131820,sign*.821,.667,-.737,.04,.046,.01)
 b.box(copper,sign*.759,.817,-.023,.024,.026,1.31)
 for(let j=0;j<7;j++)b.box(0x33211c,sign*.756,.439+j*.021,-.125,.009,.004,.71)
 const handle=exteriorHandle(sign)
 handle.position.sub(pivot.position);pivot.add(handle)
 const panel=new T.Mesh(b.build(),material)
 panel.position.copy(shell.position);pivot.add(panel)
 return {pivot,panel,sign}
}

// Original fine stipple and abrasion map, shared by the rubber and painted
// parts. Per-vertex colours keep reflective stripes in the same draw call.
function grain(){
 const size=128,pixels=new Uint8Array(size*size*4)
 let seed=307
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let y=0;y<size;y++){
  const line=next()>.92
  for(let x=0;x<size;x++){
   const v=255-19*next()-(line&&x<67?24*next():0)-(next()<.04?95*next():0)
   pixels.set([v,v,v,255],(y*size+x)*4)
  }
 }
 const t=new T.DataTexture(pixels,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace
 t.generateMipmaps=true;t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}
function marker(kind){
 const b=assembly(),orange=0xff5c12,white=0xfff3d9,black=0x23262e
 if(kind==='cone'){
  b.box(black,0,.038,0,.49,.076,.49)
  b.tube(orange,0,.406,0,.052,.191,.66)
  for(const y of [.38,.58]){
   const rad=.202-(y-.076)*.21
   b.tube(white,0,y,0,rad-.009,rad+.009,.09)
  }
  b.tube(black,0,.741,0,.038,.038,.011)
 }else if(kind==='drum'){
  b.tube(black,0,.048,0,.379,.385,.096)
  b.tube(orange,0,.509,0,.307,.353,.852)
  for(const y of [.27,.53,.78]){
   const rad=.372-y*.054
   b.tube(white,0,y,0,rad-.004,rad+.004,.132)
   b.ring(orange,0,y+.087,0,rad-.012,.017,Math.PI/2)
  }
  b.box(black,0,.966,0,.235,.078,.07)
  b.box(orange,0,1.018,0,.256,.051,.085)
 }else{
  b.box(black,0,.043,0,.52,.086,.45)
  b.box(alloy,0,.76,0,.061,1.45,.061)
  b.box(black,0,1.30,0,.628,.628,.064,0,0,Math.PI/4)
  for(const k of [-1,1]){
   b.box(0xffb808,0,1.30,k*.036,.562,.562,.012,0,0,Math.PI/4)
   for(const j of [-1,1])b.box(black,0,1.30+j*.089,k*.048,.285,.078,.018,0,0,-j*.73*k)
  }
 }
 return b.build()
}
function roadObjects(scene,props,material,low){
 const batches=new Map(),stamp=new T.Object3D()
 stamp.rotation.order='YXZ'
 for(const kind of ['drum','sign','cone']){
  const count=props.filter(p=>p.kind===kind).length
  if(!count)continue
  const group=new T.InstancedMesh(marker(kind),material,count)
  group.name='Road '+kind;group.castShadow=!low;group.receiveShadow=true
  group.frustumCulled=false;scene.add(group);batches.set(kind,group)
 }
 return (r,active)=>{
  for(const batch of batches.values()){batch.count=0;batch.visible=active}
  if(!active)return
  const c=r.ride
  for(const [i,p] of (r.job?filmProps:props).entries()){
   const batch=batches.get(p.kind)
   if(!batch)continue
   // Keep objects around the coupe and either pedestrian. A remote driver
   // may be many blocks away from the first player in a shared roam.
   const range=low?74:115
   if(Math.abs(p.s-c.s)>range&&!(r.roam&&r.players?.some(player=>player&&Math.abs(p.s-player.s)<=range)))continue
   const hit=c.broken?.[i]
   stamp.position.set(p.x,.022,-p.s);stamp.rotation.set(0,-(p.a||0),0,'YXZ')
   if(hit){
    const t=Math.max(0,r.t-hit.time),speed=Math.hypot(hit.x,hit.s)||1
    const dir=Math.atan2(hit.x,-hit.s)
    const scale=p.kind==='cone'?1:p.kind==='drum'?.53:.73
    const v=Math.min(11,speed*.48)*scale
    const travel=v*(1-Math.exp(-t*2.5))*.4
    const lift=Math.min(4,v*.49),bounce=Math.max(0,t-2*lift/9.81)
    const height=Math.max(0,lift*t-4.905*t*t,lift*.35*bounce-4.905*bounce*bounce)
    const turn=smooth(t,0,.46-.018*v)
    // Tapered bodies settle past horizontal, supported by the outer foot
    // and the narrow end. Without this extra roll, cone tips hang in midair.
    const drum=p.kind==='drum',cone=p.kind==='cone'
    const radius=drum?.385:cone?.245:.225
    const tilt=turn*(Math.PI/2+(drum?.082:cone?.278:.114))
    stamp.position.x+=Math.sin(dir)*travel
    stamp.position.z+=Math.cos(dir)*travel
    stamp.position.y+=height+Math.sin(tilt)*radius
    stamp.rotation.set(tilt,-(p.a||0)+(dir+(p.a||0))*turn,0,'YXZ')
   }
   stamp.updateMatrix()
   batch.setMatrixAt(batch.count++,stamp.matrix)
  }
  for(const batch of batches.values())batch.instanceMatrix.needsUpdate=true
 }
}

export function setupVehicles({scene,car,low=false,props=[]}){
 const material=new T.MeshStandardMaterial({vertexColors:true,map:grain(),roughness:.64,metalness:.12})
 const updateObjects=roadObjects(scene,props,material,low)
 const body=car.getObjectByName('Body')
 const doors=[]
 let interior,damage
 if(body?.geometry){
  const [shell,left,right]=splitBody(body.geometry)
  body.geometry=shell
  doors.push(door(car,left,1,material),door(car,right,-1,material))
  interior=cabin(car,material)
  damage=bodyDamage(body,car)
 }
 return function update(r,dt){
  const active=!!(r?.ride&&car.visible)&&!['vault','entry','sail','lobby'].includes(r.stage)
  updateObjects(r,active)
  let open=false
  for(const {pivot,sign,panel} of doors){
   const b=active&&r.players?.find(p=>p?.board?.side===-sign)?.board
   pivot.rotation.y=b?doorAngle(b.kind,b.t,sign):0
   panel.visible=Math.abs(pivot.rotation.y)>.001
   open||=panel.visible
  }
  if(interior){
   interior.mesh.visible=open
   interior.wheel.rotation.z=steeringAngle(r.ride?.steer||0)
  }
  damage?.(r?.ride?.damage)
 }
}
