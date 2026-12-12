import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surfaceHeight} from './curbs.js'
import {fixtureLayout,doorWidth} from './fixture-layout.js'

const pi=Math.PI,ink=0x142a38,steel=0x98abad,ivory=0xffefd3,red=0xe44931
const blue=0x126270,aqua=0x39bba8,pine=0xc08250,gold=0xf5ab32

// Bake each articulated component into one mesh. Express depth in metres
// along the promenade, as in the shared hinge and collision layout.
function kit(low,material){
 const parts=[]
 function put(g,color,x,y,s,rx=0,ry=0,rz=0){
  g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,-s))
  const c=new T.Color(color),n=g.attributes.position.count,tint=new Float32Array(n*3)
  for(let i=0;i<n;i++)c.toArray(tint,i*3)
  g.setAttribute('color',new T.BufferAttribute(tint,3))
  parts.push(g.index?g.toNonIndexed():g)
 }
 function box(c,x,y,s,w,h,d,r=0){
  const n=r?3:1,g=new T.BoxGeometry(w,h,d,n,n,n)
  if(r){
   // Round the moulded corners while keeping broad faces planar.
   const p=g.attributes.position,v=new T.Vector3(),q=new T.Vector3()
   r=Math.min(r,w*.32,h*.32,d*.32)
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    q.set(Math.sign(v.x)*Math.min(Math.abs(v.x),w/2-r),
     Math.sign(v.y)*Math.min(Math.abs(v.y),h/2-r),Math.sign(v.z)*Math.min(Math.abs(v.z),d/2-r))
    v.sub(q).normalize().multiplyScalar(r).add(q)
    p.setXYZ(i,v.x,v.y,v.z)
   }
   g.computeVertexNormals()
  }
  put(g,c,x,y,s)
 }
 const tube=(c,x,y,s,r,h,angle=0)=>put(new T.CylinderGeometry(r,r,h,low?10:16),c,x,y,s,0,0,angle)
 const finish=name=>{
  const mesh=new T.Mesh(mergeGeometries(parts),material)
  mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=!low
  return mesh
 }
 return {box,tube,put,finish}
}

function cargo(low,mat,cooler){
 const {box,tube,put,finish}=kit(low,mat)
 const width=cooler?.54:.684,axle=cooler?.213:.332,r=cooler?.086:.112
 for(const sign of [-1,1])for(const k of [-1,1]){
  const x=sign*(width/2-.031),s=k*axle
  tube(ink,x,r,s,r,.094,pi/2)
  tube(steel,x+sign*.048,r,s,r*.65,.019,pi/2)
  tube(ink,x+sign*.061,r,s,r*.25,.018,pi/2)
  box(steel,x-sign*.045,r+.026,s,.028,.133,.08)
 }
 if(cooler){
  box(0x05869b,0,.325,0,.534,.411,.642,.044)
  box(blue,0,.182,0,.542,.076,.65,.018)
  box(ivory,0,.55,0,.563,.095,.671,.028)
  box(aqua,0,.594,0,.47,.025,.574,.008)
  for(const k of [-1,1]){
   box(steel,.157*k,.706,.289,.021,.42,.024)
   box(ink,k*.275,.434,0,.047,.052,.232,.012)
   box(ink,.141*k,.516,-.329,.071,.132,.025)
   box(steel,.141*k,.55,-.346,.053,.044,.019)
   tube(blue,.149*k,.61,-.158,.059,.009)
  }
  box(ink,0,.918,.289,.355,.054,.059,.016)
  box(ivory,0,.347,-.326,.175,.087,.009)
  box(red,0,.35,-.333,.119,.028,.007)
 }else{
  box(ink,0,.239,0,.694,.097,.987,.023)
  for(const sign of [-1,1]){
   for(const k of [-1,1])box(blue,sign*.323,.48,k*.455,.044,.56,.045)
   for(let i=0;i<3;i++){
    box(i===2?ivory:pine,sign*.329,.338+i*.136,0,.035,.102,.887)
    box(pine,0,.338+i*.136,sign*.473,.69,.102,.036)
   }
   for(const k of [-1,1])for(let i=0;i<3;i++)tube(steel,sign*.35,.34+i*.136,.418*k,.012,.012,pi/2)
   box(blue,sign*.279,.689,-.495,.034,.791,.035)
   for(let i=0;i<3;i++)box(steel,sign*.33,.685+i*.043,-.448,.048,.016,.048)
  }
  box(ink,0,1.093,-.495,.612,.059,.072,.018)
  // Rolled towels and a striped float in the open slatted cart.
  for(const k of [-1,1]){
   tube(k===1?red:aqua,k*.146,.653,-.266,.117,.486)
   for(const y of [.781,.824])tube(ivory,k*.146,y,-.266,.119,.022)
   tube(ink,k*.146,.899,-.266,.033,.008)
  }
  for(const y of [.583,.747])put(new T.TorusGeometry(.213,.077,8,24),y>.6?gold:red,0,y,.187,pi/2)
 }
 const actor=finish(cooler?'Seaglass • roller cooler':'Ocean Drive • towel cart')
 const spoke=[]
 for(let j=0;j<3;j++)spoke.push(new T.BoxGeometry(.008,r*1.16,.013).rotateX(pi*j/3))
 const hubs=new T.InstancedMesh(mergeGeometries(spoke),new T.MeshStandardMaterial({color:cooler?blue:ink,roughness:.5}),4)
 hubs.name='Three-spoke hubs';hubs.instanceMatrix.setUsage(T.DynamicDrawUsage);actor.add(hubs)
 const m=new T.Matrix4()
 let run,prevX,prevS,prevA,roll=0
 actor.userData.turnWheels=(o,session)=>{
  const forward=(o.x-prevX)*Math.sin(o.a)+(o.s-prevS)*Math.cos(o.a)
  const turn=o.a-prevA
  const reset=session!==run||prevX===undefined||Math.abs(forward)>1.5
  if(!reset&&forward===0&&turn===0)return
  roll=reset?0:(roll-forward/r)%(pi*2)
  run=session;prevX=o.x;prevS=o.s;prevA=o.a
  let i=0
  for(const side of [-1,1])for(const end of [-1,1]){
   const offset=side*(width/2+.03)
   m.makeRotationX(roll+offset*o.a/r).setPosition(offset,r,end*axle)
   hubs.setMatrixAt(i++,m)
  }
  hubs.instanceMatrix.needsUpdate=true
 }
 return actor
}

function kiosk(low,mat){
 const wall=kit(low,mat),leaf=kit(low,mat)
 for(const u of [0,1.59])for(const d of [-.34,2.14]){
  wall.box(blue,u,1.267,d,.128,2.534,.128)
  for(const y of [.134,2.264])wall.box(ivory,u,y,d,.162,.213,.162)
  wall.box(gold,u,2.357,d,.18,.067,.18)
 }
 // Raised canopy with striped scallops, an open rear and a service hatch.
 wall.box(ivory,.795,2.531,.90,2.07,.21,3.01,.054)
 wall.box(blue,.795,2.649,.90,2.11,.068,3.05,.018)
 wall.box(aqua,.795,2.722,.90,1.94,.104,2.87,.039)
 for(let j=0;j<15;j++)wall.box(j%2?ivory:red,-.294,2.365,-.49+j*.199,.111,.216,.198,.032)
 for(const z of [0,1.18])wall.box(ink,.005,1.098,z,.092,2.196,.085)
 wall.box(blue,0,2.241,.6,.12,.179,1.21)
 for(let i=0;i<7;i++)wall.box(i%2?aqua:blue,0,.508,1.248+i*.131,.113,1,.125)
 wall.box(pine,.057,1.048,1.658,.496,.091,1.012,.016)
 for(let j=0;j<3;j++)wall.tube([red,ivory,gold][j],.062,1.225,1.475+j*.179,.059,.266)
 wall.box(blue,0,1.076,-.171,.109,2.15,.283)
 const mid=doorWidth/2
 leaf.box(aqua,0,.523,mid,.071,.934,1.057,.017)
 for(let i=0;i<5;i++)leaf.box(ivory,-.038,.415,.21+i*.173,.011,.527,.015)
 for(const z of [.067,doorWidth-.066])leaf.box(blue,0,1.113,z,.087,2.104,.094)
 for(const y of [.095,.946,2.135])leaf.box(blue,0,y,mid,.091,.084,1.07)
 leaf.box(blue,0,1.54,mid,.06,.039,.97)
 leaf.box(blue,0,1.54,mid,.06,1.11,.037)
 for(const y of [.27,1.09,1.978])leaf.tube(gold,0,y,0,.051,.172)
 for(const k of [-1,1]){
  for(const y of [1.023,1.257])leaf.tube(gold,.077*k,y,.981,.027,.078,pi/2)
  leaf.tube(gold,.115*k,1.14,.981,.024,.267)
 }
 const fixed=wall.finish('Ocean Drive • rental kiosk'),door=leaf.finish('Hinged screen door')
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144
 const g=canvas.getContext('2d')
 g.fillStyle='#103c46';g.fillRect(0,0,768,144)
 g.strokeStyle='#ffc964';g.lineWidth=6;g.strokeRect(10,10,748,124)
 g.textAlign='center';g.font='bold 78px sans-serif';g.fillStyle='#fff2d5'
 g.fillText('TIDE RENTALS',384,99,685)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const plaque=new T.Mesh(new T.PlaneGeometry(2.02,.379),new T.MeshStandardMaterial({map,roughness:.47,emissiveMap:map,emissive:0x515151}))
 plaque.rotation.y=-pi/2;plaque.position.set(-.354,2.561,-.9);fixed.add(plaque)
 return {fixed,door}
}

export function setupFixtures({scene,low}){
 const root=new T.Group();root.name='Street interactions';root.visible=false;scene.add(root)
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.09})
 const {fixed,door}=kiosk(low,mat)
 const actors={cart:cargo(low,mat,false),cooler:cargo(low,mat,true),door}
 root.add(fixed,...Object.values(actors))
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256
 const g=canvas.getContext('2d'),wash=g.createRadialGradient(128,128,0,128,128,128)
 wash.addColorStop(0,'#fff');wash.addColorStop(.47,'#fffb');wash.addColorStop(1,'#fff0')
 g.fillStyle=wash;g.fillRect(0,0,256,256)
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),color:0x141120,transparent:true,opacity:.71,depthWrite:false})
 for(const name of ['cart','cooler','fixed']){
  const base=name==='fixed'?fixed:actors[name],w=name==='fixed'?3.35:name==='cart'?1.37:1.06
  const shade=new T.Mesh(new T.PlaneGeometry(w,w*1.37),shadow)
  shade.rotation.x=-pi/2
  shade.position.set(name==='fixed'?.78:0,.015,name==='fixed'?-.9:0)
  base.add(shade)
 }
 const ring=new T.Mesh(new T.RingGeometry(1.335,1.405,72),new T.MeshBasicMaterial({color:0x54ffe8,transparent:true,opacity:.84,toneMapped:false,depthWrite:false}))
 ring.rotation.x=-pi/2;ring.name='Coach • training circle';root.add(ring)
 const ticks=[]
 for(let j=0;j<12;j++)ticks.push(new T.RingGeometry(1.435,1.544,7,1,j*pi/6,.336))
 ring.add(new T.Mesh(mergeGeometries(ticks),new T.MeshBasicMaterial({color:0xffdc69,toneMapped:false})))
 return (r,dt,me)=>{
  root.visible=!!r?.roam
  if(!root.visible)return
  for(const initial of fixtureLayout){
   const o=r.objects?.find(v=>v.kind===initial.kind)??initial
   const actor=actors[o.kind]
   actor.position.set(o.x,surfaceHeight(o.x,o.s),-o.s)
   actor.rotation.y=-o.a
   actor.userData.turnWheels?.(o,r.run)
   if(o.kind==='door'){
    fixed.position.copy(actor.position);fixed.rotation.y=-o.a
    actor.rotation.y+=(o.open||0)*pi/2
   }
  }
  const coach=r.citizens?.find(p=>p.id===9)
  ring.visible=!!coach&&r.challenge?.phase!=='active'
  if(ring.visible){
   ring.position.set(coach.x,surfaceHeight(coach.x,coach.s)+.021,-coach.s)
   ring.material.opacity=.66+.23*Math.sin(r.t*3)
   ring.rotation.z=r.t*.16
  }
 }
}
