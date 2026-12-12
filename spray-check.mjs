import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const load=file=>import(pathToFileURL(process.cwd()+'/'+file).href)
const T=await load('node_modules/three/build/three.module.js')
const {rainMap,coatStreet,puddleGLSL}=await load('public/street.js')
const {setupSpray}=await load('public/spray.js')
const {puddleDepth,rainField}=await load('public/road-feel.js')
const {lane}=await load('public/course.js')
const tex=rainMap()
assert.equal(tex.image.data,rainField())
function sample(x,y){
 const n=tex.image.width
 const left=(x-Math.floor(x))*n-.5,bottom=(y-Math.floor(y))*n-.5
 let total=0
 for(let u=Math.floor(left);u<=Math.floor(left)+1;u++)
 for(let v=Math.floor(bottom);v<=Math.floor(bottom)+1;v++){
  total+=tex.image.data[((v+n)%n)*n+(u+n)%n]*(1-Math.abs(left-u))*(1-Math.abs(bottom-v))
 }
 return total/255
}
function depth(x,s){
 const u=x-12*Math.sin(Math.min(2*Math.PI,Math.max(0,(s-26)*Math.PI/100)))**3
 const ax=Math.abs(u),smooth=T.MathUtils.smoothstep
 const track=1-smooth(Math.abs(Math.abs(T.MathUtils.euclideanModulo(u+3,6)-3)-.79),.06,.47)
 const bowl=.19*(1-smooth(((u+.37)*.39)**2+((s-34+.66*u)*.25)**2,.12,1))
 const height=bowl+.76*sample(u*.063,s*.046)+.22*sample(u*.22,s*.34)+.085*smooth(ax,5.2,8.2)-.032*track
 return smooth(height,.499,.618)*(1-smooth(ax,8.02,8.25))
}
let worst=0,wet=0,dry=0
for(let i=0;i<40000;i++){
 const s=24+(i*.6973)%202,x=lane(s)+((i*.20931)%20-10)
 const v=puddleDepth(x,s)
 worst=Math.max(worst,Math.abs(v-depth(x,s)))
 if(v>0)wet++;else dry++
}
assert(worst<1e-9&&wet>1000&&dry>1000)
console.log('40000 road samples, independently evaluated bilinear depth vs CPU', {worst,wet,dry})
for(const low of [false,true]){
 const mat=new T.MeshStandardMaterial(),loader={load:()=>new T.Texture()}
 const street=coatStreet(mat,low,loader),src={...T.ShaderLib.standard,uniforms:{}}
 mat.onBeforeCompile(src)
 assert(src.fragmentShader.includes(puddleGLSL))
 assert.equal(src.uniforms.rain.value,tex)
 const scene=new T.Scene(),car=new T.Group()
 const tick=setupSpray(scene,low),r={run:1,stage:'drive',ride:{v:16}}
 const [rings,drops]=scene.children
 assert.equal(rings.material.uniforms.rain.value,tex)
 assert(rings.material.fragmentShader.includes(puddleGLSL))
 let births=0,wakes=0
 const move=(s,side=0,dt=1/60)=>{
  car.position.set(lane(s)+side,0,-s)
  car.rotation.y=Math.PI-Math.atan(lane(s+.5)-lane(s-.5))
  tick(r,dt,car)
  street.update(car,Math.PI-car.rotation.y,false)
  for(const mesh of [rings,drops]){
   const g=mesh.geometry,a=g.attributes.birth
   assert(g.instanceCount<=a.count)
   for(let i=0;i<g.instanceCount;i++){
    if(a.getW(i)<=car.userData.sprayTime-dt+1e-5)continue
    assert(puddleDepth(a.getX(i),-a.getZ(i))>.016)
    if(mesh===drops)births++;else wakes++
   }
  }
 }
 for(let i=0;i<13;i++)move(26+i*.125)
 assert(!rings.visible&&!drops.visible)
 for(let i=0;i<100;i++)move(28+i*.21)
 assert(births>4&&wakes>1)
 const forward=[births,wakes]
 r.ride.v=-13
 for(let i=0;i<100;i++)move(49-i*.21)
 assert(births>forward[0]&&wakes>forward[1])
 r.ride.v=0
 for(let i=0;i<75;i++)move(34)
 assert(!rings.visible&&!drops.visible)
 r.run=2;r.ride.v=23
 for(let i=0;i<450;i++)move(24+i*.4,10.5)
 assert(!rings.visible&&!drops.visible)
 for(let i=0;i<450;i++)move(24+i*.4,-3)
 assert(births>2*forward[0])
 r.stage='sail';move(35)
 assert(!rings.visible&&!drops.visible)
 console.log({low,births,wakes,forward},'dry start, reverse, rest, outside road, sail reset, identical shader field OK')
}
