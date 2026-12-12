import {addLanding} from './landing.js'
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
 for(const s of [24,226]){
  const dir=s===24?1:-1
  for(let i=-4;i<=4;i++){
   const x=i*2
   part(x,.075,s,.3,.15,.34,navy)
   part(x,.535,s,.14,1,.14,navy)
   part(x,1.043,s,.168,.061,.168,cap)
  }
  // Rubber dock fenders protect the posts at bumper height. Keep the
  // walking line at the gate clear between the short buffer blocks.
  for(let i=-5;i<=5;i++){
   const x=i*1.49
   part(x,.134,s+dir*.347,1.18,.263,.528,navy)
   part(x,.136,s+dir*.62,.66,.112,.022,0xffb92c)
  }
  part(0,.32,s,16.42,.115,.18,navy)
  part(0,.795,s,16.42,.333,.18,cap)
  for(let i=-17;i<=17;i++)part(i*.454,.795,s+dir*.096,.216,.274,.014,0xc53626,i<0?-.44:.44)
 }
 const gates=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.48}),items.length)
 gates.name='Port gates'
 items.forEach(([matrix,color],i)=>{gates.setMatrixAt(i,matrix);gates.setColorAt(i,color)})
 gates.castShadow=!low;gates.receiveShadow=true;scene.add(gates)
 return (visible,roam)=>{kerb.visible=landing.visible=visible;gates.visible=visible&&!!roam}
}
