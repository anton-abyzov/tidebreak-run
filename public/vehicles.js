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

// Each damaged shell keeps its own attributes. The fleet shares intact meshes
// until the first impact. Always deform from bind space, including after repair.
const corners=['fl','fr','rl','rr']
const limit=T.MathUtils.clamp
function scuffedPaint(source,cabin,glass=false){
 const material=source.clone()
 const glaze=source.onBeforeCompile.bind(source)
 const key=source.customProgramCacheKey()
 material.customProgramCacheKey=()=>key+(glass?'-glass-v7':cabin?'-door-v7':'-creased-v7')
 // Opaque paint and the door frame stay in the depth pass. Only the
 // isolated pane blends after the interior, without writing a depth wall.
 if(glass){
  material.transparent=true
  material.depthWrite=false
  material.side=T.FrontSide
 }
 material.onBeforeCompile=(shader,renderer)=>{
  glaze(shader,renderer)
  if(cabin)shader.uniforms.cabinLight=cabin
  // The lacquer pass already separates pigment, stripe and dark glass.
  // Uncoated meshes can still be used by the standalone vehicle viewer.
  const glassMask=shader.fragmentShader.includes('float glazing=')?
   'glazing*(1.-smoothstep(.01,.12,pigment))':
   '1.-smoothstep(.008,.075,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b))'
  shader.vertexShader='attribute vec3 wear; varying vec3 damageField; varying vec3 scarPoint;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\ndamageField=wear;scarPoint=position;')
  shader.fragmentShader=(cabin?'uniform float cabinLight;\n':'')+'varying vec3 damageField; varying vec3 scarPoint;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Fragment derivatives recover the actual creases in the bent sheet.
    float crush=damageField.x;
    vec3 facet=cross(dFdx(-vViewPosition),dFdy(-vViewPosition));
    float facetLength2=dot(facet,facet);
    if(facetLength2>1.e-18){
     vec3 dentNormal=facet*inversesqrt(facetLength2);
     if(dot(dentNormal,normal)<0.)dentNormal=-dentNormal;
     vec3 blended=mix(normal,dentNormal,smoothstep(.01,.42,crush)*.83);
     float blendedLength2=dot(blended,blended);
     if(blendedLength2>1.e-12)normal=blended*inversesqrt(blendedLength2);
    }
    roughnessFactor=mix(roughnessFactor,.83,smoothstep(.014,.52,crush));
   `)
   .replace('#include <opaque_fragment>',`
    float scuffWidth=fwidth(scarPoint.y*92.+(abs(scarPoint.x)-abs(scarPoint.z))*8.);
    float darkGlass=(${glassMask})*smoothstep(.876,.925,scarPoint.y)
     *(1.-smoothstep(1.155,1.212,scarPoint.y));
    darkGlass*=smoothstep(.55,.68,abs(scarPoint.x))*(1.-smoothstep(.45,.59,abs(scarPoint.z+.09)));
    ${cabin?glass?`
     if(darkGlass<=.005||cabinLight<=0.)discard;
     diffuseColor.a=1.-.72*darkGlass*cabinLight;
    `:`
     if(darkGlass>.005&&cabinLight>0.)discard;
    `:''}
    if(crush>.007){
     vec2 p=vec2(abs(scarPoint.x)-abs(scarPoint.z),scarPoint.y);
     // Primer at the folds, fine cuts along the panel. Fade narrower
     // grooves once they fall below a pixel rather than aliasing to a grid.
     float phase=p.y*92.+p.x*8.+1.8*sin(p.x*11.+p.y*4.);
     float aa=1.-smoothstep(1.,3.5,scuffWidth);
     float rake=sin(phase)*.43+sin(phase*.39+sin(p.x*26.))*.32;
     float chips=sin(17.*p.x+21.*p.y)+sin(34.*p.y-9.*p.x)*.6;
     float scrape=smoothstep(.36,.66,aa*rake+.21*chips+crush*.52);
     float gleam=smoothstep(.49,.72,rake)*aa*smoothstep(-.35,.7,chips);
     vec3 scar=mix(vec3(.033,.031,.034),vec3(.37,.355,.314),gleam);
     float pressure=smoothstep(.012,.36,crush);
     outgoingLight=mix(outgoingLight,scar,pressure*(.21+.68*scrape)*(1.-darkGlass));
     if(darkGlass>.005){
      // Branching radial stress lines on the struck side glass.
      vec2 q=damageField.yz;
      float a=(dot(q,q)>1.e-12?atan(q.y,q.x):0.)+.047*sin(74.*length(q));
      float split=abs(sin(a*6.+sin(3.*a)))*length(q);
      float crack=(1.-smoothstep(.002,.009,split))*smoothstep(.024,.24,crush);
      outgoingLight+=vec3(.54,.76,.91)*crack*darkGlass;
     }
    }
    #include <opaque_fragment>
   `)
 }
 return material
}
export function bodyDamage(body,car,doors=[]){
 const cabin={value:0}
 const panels=[],lights=[],zones=[]
 const point=new T.Vector3(),driver=doors.length>0
 function panel(part,paint,shared=false){
  if(shared)part.geometry=part.geometry.clone()
  const g=part.geometry,{position,response,color}=g.attributes
  let wear
  if(paint){
   wear=new T.BufferAttribute(new Float32Array(position.count*3),3)
   g.setAttribute('wear',wear)
   part.material=paint
  }
  panels.push({position,rest:position.array.slice(),wear,response,color,
   originalColor:color?.array.slice(),originalResponse:response?.array.slice()})
 }
 panel(body,scuffedPaint(body.material),!driver)
 if(driver){
  const source=doors[0].shell.material
  const frame=scuffedPaint(source,cabin),pane=scuffedPaint(source,cabin,true)
  for(const door of doors){
   const {shell}=door
   panel(shell,frame)
   // The same position and wear buffers follow the moving hinge and dents.
   const glass=door.glass=new T.Mesh(shell.geometry,pane)
   glass.name='Side glass';glass.visible=false;shell.add(glass)
  }
 }
 for(const part of car.children){
  if(part.userData.crumple&&part.isMesh)panel(part,null,true)
  if(part.userData.tailHalo||part.name==='Biscayne plate')lights.push({part,rest:part.position.clone()})
 }
 const last=new Float64Array(12)
 let along=0
 function deform(x,y,z){
  let best=0,dx=0,dy=0,dz=0
  along=0
  for(const hit of zones){
   const u=x-hit.x,v=z-hit.z
   const span=hit.end*u-(1-hit.end)*v
   const into=hit.end*v+(1-hit.end)*u
   const h=y-.56
   const rr=(span*span*hit.span+into*into*hit.depth)*hit.scale+h*h*1.76
   if(rr>=1)continue
   const core=(1-rr)*(1-rr)
   const pressure=hit.amount*core
   if(pressure<=best)continue
   best=pressure;along=span
   const crease=Math.sin(y*27+span*13)*.031+Math.cos(span*35+h*7)*.018
   const fold=1-smooth(y,.75,1.13)
   const latch=driver&&Math.abs(z+.52)<.35&&Math.abs(x)>.6?
    1-.88*(1-smooth(Math.abs(z+.52),.105,.35))*(1-smooth(Math.abs(y-.79),.032,.15)):1
   dx=-hit.side*(.158+crease)*(1-hit.end)*fold*latch
   dz=-hit.nose*(.376+crease)*hit.end*fold
   dy=(.061+crease*1.57)*fold*latch
  }
  point.set(x+best*dx,y+best*dy,z+best*dz)
  return best
 }
 return b=>{
  cabin.value=car.userData.cabinLight??0
  for(const door of doors)door.glass.visible=cabin.value>0
  let changed=false
  for(let i=0;i<4;i++){
   const key=corners[i],damage=limit(b?.damage?.[key]||0,0,1)
   const h=b?.dents?.[key]??(b?.hit&&((b.hit.front>=0?'f':'r')+(b.hit.right>=0?'r':'l')===key)?b.hit:null)
   const x=damage?limit(-(h?.right??(i%2?.68:-.68)),-.92,.92):0
   const z=damage?limit(h?.front??(i<2?2.17:-2.17),-2.25,2.25):0
   const j=i*3
   if(last[j]!==damage||last[j+1]!==x||last[j+2]!==z)changed=true
   last[j]=damage;last[j+1]=x;last[j+2]=z
  }
  if(!changed)return
  zones.length=0
  for(let j=0;j<12;j+=3){
   const value=last[j]
   if(!value)continue
   let x=last[j+1],z=last[j+2]
   const end=smooth(Math.abs(z)-Math.abs(x)*1.65,.11,.76)
   if(end>.6)z=Math.sign(z)*Math.max(2.07,Math.abs(z))
   else x=(Math.sign(x)||1)*Math.max(.86,Math.abs(x))
   // Two quadrants can describe one contact patch at the bumper centre.
   const same=zones.find(h=>Math.abs(h.x-x)+Math.abs(h.z-z)<.035)
   if(same){same.value+=value;continue}
   zones.push({x,z,end,value,side:Math.sign(x),nose:Math.sign(z)})
  }
  for(const h of zones){
   h.amount=Math.pow(Math.min(h.value,1),.64)
   h.scale=1/(h.end*h.end+(1-h.end)**2)
   h.span=1/(.71+.41*h.amount)**2
   h.depth=1/(.58+.49*h.amount)**2
  }
  for(const {part,rest} of lights){
   const d=deform(rest.x,rest.y,rest.z)
   part.position.copy(point)
   if(part.isSprite)part.visible=d<.32
   else part.rotation.z=d*.19
  }
  for(const {position,rest,wear,response,color,originalColor,originalResponse} of panels){
   for(let i=0,j=0;i<position.count;i++,j+=3){
    const d=deform(rest[j],rest[j+1],rest[j+2])
    position.setXYZ(i,point.x,point.y,point.z)
    if(wear)wear.setXYZ(i,d,along,rest[j+1]-.917)
    if(response){
     const lamp=originalResponse[j+2]
     const dead=lamp>0&&lamp<3&&d>.19
     const tint=dead?.055:1-.64*d
     response.setZ(i,dead?0:lamp)
     color.setXYZ(i,originalColor[j]*tint,originalColor[j+1]*tint,originalColor[j+2]*tint)
    }
   }
   position.needsUpdate=true
   if(wear)wear.needsUpdate=true
   if(response){response.needsUpdate=true;color.needsUpdate=true}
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
 return {pivot,panel,sign,shell}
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
  damage=bodyDamage(body,car,doors)
 }
 return function update(r,dt){
  const active=!!(r?.ride&&car.visible)&&!['vault','entry','sail','lobby'].includes(r.stage)
  updateObjects(r,active)
  let open=false
  for(const {pivot,sign,panel} of doors){
   const b=active&&r.players?.find(p=>p?.board?.side===-sign&&!p.board.wait)?.board
   pivot.rotation.y=b?doorAngle(b.kind,b.t,sign):0
   panel.visible=Math.abs(pivot.rotation.y)>.001
   open||=panel.visible
  }
  if(interior){
   interior.mesh.visible=open||!!car.userData.impactCabin
   interior.wheel.rotation.z=steeringAngle(r.ride?.steer||0)
  }
  damage?.(r?.ride)
 }
}
