import {addLanding} from './landing.js'
import {wave} from './immersion.js'
import {displacement} from './plunge.js'
import * as T from 'three'
import {lane} from './course.js'
import {curbHeight,walkHeight,driveways} from './curbs.js'
import {crossings} from './traffic.js'

// The same weathering and wet asphalt apply to the approach bars and the
// lane paint. Leave a clear apron between each stop line and the gate.
export function terminatePaint(material){
 const coat=material.onBeforeCompile,key=material.customProgramCacheKey()
 const gap=driveways.map(s=>'abs(s-'+s.toFixed(1)+')').reduce((a,b)=>'min('+a+','+b+')')
 material.customProgramCacheKey=()=>key+'-aprons'
 material.onBeforeCompile=function(shader,renderer){
  coat.call(this,shader,renderer)
  shader.fragmentShader=shader.fragmentShader.replace('float chips=',`
   float apron=min(s-24.,226.-s);
   float mouth=${gap};
   if(ax>7.51)paint*=smoothstep(4.,4.16,mouth);
   float hold=stripe(apron-3.75,.155)*stripe(x,7.94);
   float hatch=stripe(apron-1.81,1.04)*stripe(ax-6.08,1.68)
              *stripe(mod(ax+apron,1.15)-.575,.142);
   paint=max(hold,max(hatch,paint*smoothstep(3.6,3.8,apron)));
   float chips=`)
 }
}

// Sweep a chamfered curb along the exact asphalt samples. Split vertices at
// profile corners for hard normals, keep the lengthwise normals continuous.
export function curbGeometry(){
 const p=[],uv=[],indices=[]
 const section=[[8.25,-.04],[8.25,.348],[8.306,.401],[8.5,.401]]
 for(const side of [-1,1])for(let n=1;n<section.length;n++){
  for(let j=0;j<=404;j++){
   const s=24+j*.5,i=p.length/3
   const h=curbHeight(s)
   for(const [x,y] of [section[n-1],section[n]]){
    // A 10 mm rolled lip clears the drain grate and the asphalt beneath.
    const yAtLip=h+.01*(1-h/walkHeight)
    p.push(lane(s)+side*x,y<0?y:y*yAtLip/walkHeight,-s)
    uv.push(s,x+y)
   }
   if(j)indices.push(...(side>0?[i-2,i-1,i,i,i-1,i+1]:[i-2,i,i-1,i+1,i-1,i]))
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices);g.computeVertexNormals()
 return g
}

export function addQuay({scene,box,curb,low}){
 const landing=addLanding({scene,box,curb,low})
 const kerb=new T.Mesh(curbGeometry(),curb)
 kerb.name='Boulevard • rolled curb';kerb.receiveShadow=true;scene.add(kerb)
 const navy=0x203246,cap=0xeadfc7
 // Return the raised walks into the forecourt and seal the cut edges at
 // the harbour. The middle is a level loading ramp in the getaway mission.
 for(const s of [24,226]){
  const dir=s===24?1:-1
  box(0,-.69,s+dir*.23,16.5,1.37,.46,curb)
  for(const k of [-1,1]){
   const edge=k<0?36:13.5
   box(k*(edge+8.25)/2,-.5,s+dir*.23,edge-8.25,1.795,.46,curb)
   if(k>0)continue
   const from=13.12,to=34
   const mid=k*(from+to)/2,span=to-from
   box(mid,.52,s+dir*.25,span,.24,.44,curb)
   box(mid,.662,s+dir*.25,span+.06,.06,.49,cap)
   const posts=Math.ceil(span/2.4)
   for(let i=0;i<=posts;i++){
    const x=k*(from+i*span/posts)
    box(x,1.015,s+dir*.25,.085,.75,.085,navy)
   }
   for(const y of [.92,1.38])box(mid,y,s+dir*.25,span+.09,.075,.085,navy)
  }
 }
 for(let s=33;s<=219;s+=6)if(crossings.every(n=>Math.abs(n-s)>3.5)){
  const a=Math.atan(lane(s+.5)-lane(s-.5))
  for(const k of [-1,1])box(lane(s)+k*3,.013,s,.14,.024,.13,0xffca5b,a)
 }
 // Retractable port gates are down only in free driving. Both gates share
 // one draw call, including their reflective diagonal bands and foot plates.
 const items=[]
 function part(x,y,s,w,h,d,color,tilt=0){
  const transform=new T.Matrix4().makeRotationZ(tilt).scale(new T.Vector3(w,h,d))
  items.push([transform.setPosition(x,y,-s),new T.Color(color)])
 }
 function solid(left,right,s,dir,posts,buffers){
  const width=right-left,mid=(left+right)/2
  for(let i=0;i<posts;i++){
   const x=left+.151+(width-.302)*i/(posts-1)
   part(x,.075,s,.3,.15,.34,navy)
   part(x,.535,s,.14,1,.14,navy)
   part(x,1.043,s,.168,.061,.168,cap)
  }
  const pitch=width/buffers
  for(let i=0;i<buffers;i++){
   const x=left+pitch*(i+.5)
   part(x,.134,s+dir*.347,pitch*.79,.263,.528,navy)
   part(x,.136,s+dir*.62,pitch*.44,.112,.022,0xffb92c)
  }
  part(mid,.32,s,width,.115,.18,navy)
  part(mid,.795,s,width,.333,.18,cap)
  const stripes=Math.floor(width/.45)
  for(let i=0;i<stripes;i++){
   const x=left+width*(i+.5)/stripes
   part(x,.795,s+dir*.096,.216,.274,.014,0xc53626,x<0?-.44:.44)
  }
 }
 solid(-8.21,8.21,24,1,9,11)
 solid(-8.21,-4.5,226,-1,3,3)
 solid(4.5,8.21,226,-1,3,3)
 // Socket plates tie the solid wings to the forward breakaway crossbar.
 for(const side of [-1,1]){
  part(side*4.617,.53,225.76,.227,1.06,.62,navy)
  for(const y of [.36,.81,1.046])part(side*4.617,y,225.76,.231,.075,.629,cap)
 }
 const gates=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.48}),items.length)
 gates.name='Port gates'
 items.forEach(([matrix,color],i)=>{gates.setMatrixAt(i,matrix);gates.setColorAt(i,color)})
 gates.castShadow=!low;gates.receiveShadow=true;scene.add(gates)
 const changeGate=breakaway(scene,low)
 return (visible,roam,r)=>{
  kerb.visible=landing.visible=visible
  gates.visible=visible&&!!roam
  changeGate(gates.visible,r)
 }
}

// One atlas for the warning board, slashed rails and exposed timber. Each
// piece samples its section of the intact sign even after it breaks away.
function gatePaint(random){
 const c=document.createElement('canvas');c.width=1536;c.height=512
 const g=c.getContext('2d')
 g.fillStyle='#ffc32b';g.fillRect(0,0,1536,512)
 g.fillStyle='#18212a'
 for(let i=-1;i<=13;i++){
  const x=i*126
  g.beginPath();g.moveTo(x,264);g.lineTo(x+57,264)
  g.lineTo(x+155,437);g.lineTo(x+98,437);g.fill()
 }
 g.fillRect(0,4,1536,246);g.fillStyle='#ffc233';g.fillRect(12,16,1512,222)
 g.fillStyle='#191e23';g.textAlign='center'
 g.font='900 131px sans-serif';g.fillText('BREAKAWAY',491,175,910)
 g.fillRect(973,28,534,198);g.fillStyle='#ffcf4a'
 g.font='bold 164px sans-serif';g.fillText('45',1106,186,226)
 g.font='bold 95px sans-serif';g.fillText('km/h',1351,163,251)
 g.fillStyle='#bf8842';g.fillRect(0,458,1536,54)
 for(let i=0;i<5600;i++){
  g.fillStyle=i%3?'rgba(57,35,23,.16)':'rgba(255,231,178,.3)'
  g.fillRect(random()*1536,random()*512,1+random()*16,.65+random()*2.4)
 }
 for(const y of [25,226,275,430])for(const x of [25,1511]){
  g.fillStyle='#473723';g.fillRect(x-7,y-7,14,14)
  g.fillStyle='#cbc7ae';g.fillRect(x-5,y-6,10,9)
 }
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
 return t
}

function breakaway(scene,low){
 let seed=1861
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const parts=[],rects=[]
 function piece(x,y,s,w,h,d,rect,chip=false){
  parts.push({x,y,s,w,h,d,chip,u:random(),v:random(),spin:random()*2-1})
  rects.push(...rect)
 }
 function slats(edges,y,z,h,top,bottom){
  const width=edges.at(-1)-edges[0]
  for(let i=1;i<edges.length;i++){
   const l=edges[i-1],r=edges[i]
   piece((l+r)/2,y,z,r-l-.009,h,.095,[(l-edges[0])/width,1-bottom/512,(r-l)/width,(bottom-top)/512])
  }
 }
 slats([-4.5,-3.4,-2.04,-.95,.38,1.28,2.7,3.63,4.5],.79,225.55,.348,257,450)
 slats([-4.5,-3.26,-2.43,-1.2,-.4,.74,2.15,3.27,4.5],.341,225.55,.191,259,451)
 slats([-2.56,-1.01,.666,2.56],1.349,225.47,.82,0,253)
 for(const x of [-3.39,-1.83,1.83,3.39])piece(x,.53,225.662,.118,1.06,.146,[.04,.103,.014,.39])
 const full=parts.length
 for(let i=0;i<(low?18:40);i++)piece(0,.61,225.55,.075+random()*.27,.019+random()*.039,.03,[random()*.85,.016,.11,.073],true)
 const g=new T.BoxGeometry()
 g.setAttribute('gateRect',new T.InstancedBufferAttribute(new Float32Array(rects),4))
 const map=gatePaint(random)
 const m=new T.MeshStandardMaterial({map,roughness:.74})
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 gateRect;\n'+shader.vertexShader.replace('#include <uv_vertex>',
   '#include <uv_vertex>\n vMapUv=gateRect.xy+gateRect.zw*uv;')
 }
 m.customProgramCacheKey=()=> 'quay-split-rail'
 const rail=new T.InstancedMesh(g,m,parts.length)
 rail.name='Marina • 45 km/h breakaway';rail.castShadow=!low;rail.receiveShadow=true
 rail.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const obj=new T.Object3D()
 function set(i,p,x,y,s,rx=0,ry=0,rz=0){
  obj.position.set(x,y,-s);obj.scale.set(p.w,p.h,p.d)
  obj.rotation.set(rx,ry,rz);obj.updateMatrix()
  rail.setMatrixAt(i,obj.matrix)
 }
 function restore(){
  rail.count=full
  for(let i=0;i<full;i++){const p=parts[i];set(i,p,p.x,p.y,p.s)}
  rail.instanceMatrix.needsUpdate=true
 }
 restore()
 // Bound the fragment flight without recomputing the sphere every frame.
 rail.boundingSphere=new T.Sphere(new T.Vector3(0,0,-233),18)
 scene.add(rail)
 let broken=false
 return (show,r)=>{
  const hit=r?.breach
  rail.visible=show
  if(!show)return
  if(!hit){if(broken)restore();broken=false;return}
  broken=true
  const age=Math.max(0,r.t-hit.t)
  if(age>8){rail.visible=false;return}
  rail.count=age<1.8?parts.length:full
  const speed=Math.min(26,Math.max(1,hit.vs))
  for(let i=0;i<rail.count;i++){
   const p=parts[i],x0=p.chip?hit.x+(p.u-.5)*1.12:p.x
   const dx=x0-hit.x,t=Math.max(0,age-Math.abs(dx)*.013)
   const impulse=1/(1+.19*Math.abs(dx))
   // The light slat immediately ahead of the bonnet outruns it. Loads
   // transfer further out along the rail with less velocity and more yaw.
   const push=speed*(.28+.87*impulse+.12*p.v)
   const out=hit.vx*.55+Math.tanh(dx*2)*(.6+speed*.29)*impulse+p.spin*.77
   const up=(p.chip?2.64:1.32)+speed*(.091+.18*p.u)*impulse
   const damp=(1-Math.exp(-t*.72))/.72
   const x=T.MathUtils.clamp(x0+out*damp,-7.83,7.83),s=p.s+push*damp
   const swim=Math.min(1,Math.max(0,(t-1.45)*.64))
   const px=x+swim*Math.sin(.6*t+i)*.29,ps=s+swim*.42
   const level=wave(px,ps,r.t)-.72+displacement(px,ps,r)
   const falling=p.y+up*t-4.905*t*t
   const wet=T.MathUtils.smoothstep(level-falling,-.03,.47)
   const sink=p.chip?Math.max(0,t-1.25)*2:Math.max(0,t-4.6)*.84
   const waterY=level+.042+.036*Math.sin(5*t+i)-sink
   const spin=(p.spin<0?-1:1)*(2.15+Math.abs(p.spin)*5.6)
   const touch=(up+Math.sqrt(up*up+19.62*(p.y+.72)))/9.81
   const rotationTime=Math.min(t,touch)
   const pitch=spin*rotationTime,roll=(p.v-.5)*8*rotationTime
   // A plate lands on its broad face, rocks once, then rides the wave.
   const flat=Math.round((spin*touch-Math.PI/2)/Math.PI)*Math.PI+Math.PI/2
   const align=wet*T.MathUtils.smoothstep(t,.6,1.6)
   set(i,p,px,Math.max(falling,waterY),ps,
    pitch+(flat-pitch)*align+.065*wet*Math.sin(3*t+i),p.spin*damp*3,roll*(1-align))
  }
  rail.instanceMatrix.needsUpdate=true
 }
}
