import * as T from 'three'
import {puddleDepth,wheelOffsets} from './road-feel.js'
import {rainMap,puddleGLSL} from './street.js'

// Two bounded instance buffers. Only births change GPU data. Flight, camera
// alignment, the expanding capillary rings and their decay run in the shaders.
const dropsVertex=`
 attribute vec4 birth,throwSpeed,style;
 uniform float now;
 varying vec2 disc;
 varying vec3 mist;
 void main(){
  float age=now-birth.w;
  float t=age/max(.001,throwSpeed.w);
  if(t>=1.||t<0.||throwSpeed.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 speed=throwSpeed.xyz;
  float drag=style.z>.5?3.8:1.5;
  float travel=(1.-exp(-drag*age))/drag;
  vec3 p=birth.xyz+speed*vec3(travel,age,travel);
  p.y-=4.905*age*age;
  vec4 center=viewMatrix*vec4(p,1.);
  vec3 v=mat3(viewMatrix)*vec3(speed.x*exp(-drag*age),speed.y-9.81*age,speed.z*exp(-drag*age));
  vec2 along=normalize(v.xy+vec2(.0001));
  vec2 across=vec2(along.y,-along.x);
  disc=position.xy*2.;
  float width=style.x*(1.+style.z*t*4.);
  float lengthwise=width+(1.-style.z)*min(.048,.0028*length(v.xy));
  center.xy+=disc.x*width*across+disc.y*lengthwise*along;
  gl_Position=projectionMatrix*center;
  mist=vec3(style.z,style.y*(1.-smoothstep(.18,1.,t))*smoothstep(0.,.04,p.y),style.w);
 }
`
const dropsFragment=`
 varying vec2 disc;
 varying vec3 mist;
 void main(){
  float d=dot(disc,disc);
  if(d>=1.)discard;
  float edge=1.-d;
  float a=mix(smoothstep(0.,.54,edge),edge*edge*edge,mist.x);
  vec3 tint=mix(vec3(.32,.51,.64),vec3(.94,1.06,1.13),mist.z);
  vec2 glint=disc-vec2(-.21,.29);
  tint+=vec3(1.6,1.35,.98)*(1.-mist.x)*exp(-dot(glint,glint)*9.);
  gl_FragColor=vec4(tint,mist.y*a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`
const ringsVertex=`
 attribute vec4 birth,style;
 uniform float now;
 varying vec2 ground,delta;
 varying vec3 wake;
 void main(){
  float t=(now-birth.w)/max(.001,style.y);
  if(t>=1.||t<0.||style.y<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float radius=.045+style.x*t*(1.36-.36*t);
  delta=position.xy*2.*(radius+.07);
  ground=birth.xz+delta;
  wake=vec3(radius,style.z*(1.-t*t),style.w);
  gl_Position=projectionMatrix*viewMatrix*vec4(ground.x,.012,ground.y,1.);
 }
`
const ringsFragment=`
 varying vec2 ground,delta;
 varying vec3 wake;
 ${puddleGLSL}
 void main(){
  // Crossing wavelets break up the specular arc along the tire trail.
  float chop=sin(dot(ground,vec2(32.,19.))+.6*sin(ground.x*17.))
            *sin(dot(ground,vec2(9.,-28.))+wake.x*6.);
  float d=length(delta)-wake.x+.014*chop;
  float w=clamp(fwidth(d)*.69,.009,.04);
  float crest=1.-smoothstep(.003,.007+w,abs(d));
  float trough=1.-smoothstep(.004,.009+w,abs(d+.022));
  float echo=1.-smoothstep(.002,.005+w,abs(d+.089));
  float s=-ground.y;
  if(s<24.||s>226.||crest+trough+echo<.001)discard;
  vec2 p=vec2(laneOffset(ground.x,s),s);
  float pool=poolDepth(rainLevel(p),abs(p.x));
  float shine=crest+.44*echo*smoothstep(.14,.24,wake.x);
  float light=.66+.34*dot(normalize(delta+vec2(.0001)),vec2(.6,-.8));
  vec3 tint=mix(vec3(.006,.024,.047),vec3(.78,.95,1.07)*light,clamp(shine,0.,1.));
  gl_FragColor=vec4(tint,clamp(shine+.51*trough,0.,1.)*wake.y*pool*wake.z*smoothstep(-.75,.58,chop+.29));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`
function instances(scene,n,now,rings){
 const g=new T.InstancedBufferGeometry()
 const plane=new T.PlaneGeometry(1,1)
 g.setIndex(plane.index);g.setAttribute('position',plane.attributes.position)
 const attr=name=>{
  const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4)
  g.setAttribute(name,a.setUsage(T.DynamicDrawUsage));return a
 }
 const birth=attr('birth'),style=attr('style'),speed=rings?null:attr('throwSpeed')
 const mat=new T.ShaderMaterial({
  vertexShader:rings?ringsVertex:dropsVertex,fragmentShader:rings?ringsFragment:dropsFragment,
  transparent:true,depthWrite:false,side:rings?T.DoubleSide:T.FrontSide,
  uniforms:{now,rain:{value:rainMap()}}
 })
 mat.forceSinglePass=true
 const mesh=new T.Mesh(g,mat)
 mesh.name=rings?'Puddle wakes':'Tyre spray'
 mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=rings?2:3
 scene.add(mesh)
 let index=0,until=0,dirty=false
 g.instanceCount=0
 return {
  emit(x,y,z,time,life,width,opacity,fog,light,vx,vy,vz){
   birth.setXYZW(index,x,y,z,time)
   if(speed)speed.setXYZW(index,vx,vy,vz,life)
   style.setXYZW(index,width,rings?life:opacity,rings?opacity:fog,light)
   until=Math.max(until,time+life);dirty=true
   g.instanceCount=Math.min(n,g.instanceCount+1)
   index=(index+1)%n
  },
  reset(){index=0;g.instanceCount=0;until=0;mesh.visible=false},
  flush(){
   if(dirty){
    birth.needsUpdate=style.needsUpdate=true
    if(speed)speed.needsUpdate=true
    dirty=false
   }
   mesh.visible=now.value<until
  }
 }
}

export function setupSpray(scene,low){
 const now={value:0},rings=instances(scene,low?36:96,now,true),drops=instances(scene,low?240:760,now,false)
 const tracks=wheelOffsets.map(([x,z])=>({x,z,prev:new T.Vector3(),debt:0,ripple:0,nextDrop:0}))
 const hub=new T.Vector3(),right=new T.Vector3(),ahead=new T.Vector3()
 let previous=false,run
 function impact(x,z,side,depth,v,time,ring){
  const force=Math.min(1,v/22),power=Math.sqrt(depth)
  if(ring)rings.emit(x,0,z,time,.39+.23*power+.21*Math.random(),.28+.28*power,.38,0,.83+.17*Math.random())
  const count=1+Math.ceil((low?3:7)*power*force)
  for(let j=0;j<count;j++){
   const fog=j===0?1:0
   const lateral=side*(.48+Math.random()*3.2)*(.22+.93*force)*(.4+.6*power)
   const flow=(.03+Math.random()*.28)*v
   const up=(.62+Math.random()*3.05)*(.29+.84*force)*(.48+.52*power)
   const width=fog?.095+.125*force:.009+.016*Math.random()
   const opacity=(fog?.34:.88)*power*(.26+.74*force)
   drops.emit(x,.037,z,time,
    (up+Math.sqrt(up*up+.726))/9.81,width,opacity,fog,Math.random(),
    right.x*lateral+ahead.x*flow,up,right.z*lateral+ahead.z*flow)
  }
 }
 return function updateSpray(r,dt,car){
  now.value+=Math.max(0,dt);car.userData.sprayTime=now.value
  if(!car.visible||r.stage==='sail'||r.run!==run||dt>.24){
   drops.reset();rings.reset();previous=false;run=r.run
   if(!car.visible||r.stage==='sail')return
  }
  const v=Math.abs(r.ride.v)
  right.set(1,0,0).applyQuaternion(car.quaternion)
  ahead.set(0,0,Math.sign(r.ride.v)||1).applyQuaternion(car.quaternion)
  for(const track of tracks){
   hub.set(track.x,0,track.z).applyQuaternion(car.quaternion).add(car.position)
   const from=track.prev,dx=hub.x-from.x,dz=hub.z-from.z,travel=Math.hypot(dx,dz)
   if(previous&&dt>0&&travel>.0001&&travel<Math.max(1,dt*65)&&v>.7){
    // Sample the swept tyre, including narrow puddles between rendered frames.
    const stride=low?.23:.134
    for(let d=stride-track.debt;d<=travel;d+=stride){
     const t=d/travel,x=from.x+dx*t,z=from.z+dz*t
     const depth=puddleDepth(x,-z)
     if(depth<=.018)continue
     const time=now.value-dt*(1-t)
     // Keep enough slots for a full arc even at maximum speed. Test
     // every substep for water before throttling a continuous spray.
     if(time<track.nextDrop)continue
     track.nextDrop=time+(low?.041:.025)
     const ring=time>=track.ripple
     if(ring)track.ripple=time+(low?.105:.06)+.035*Math.random()
     impact(x,z,Math.sign(track.x),depth,v,time,ring)
    }
    track.debt=(track.debt+travel)%stride
   }else track.debt=0
   from.copy(hub)
  }
  previous=true;drops.flush();rings.flush()
 }
}
