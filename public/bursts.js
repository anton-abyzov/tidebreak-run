import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surfaceHeight} from './curbs.js'

const tau=Math.PI*2,clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep
const cyan=0x21e8ff,amber=0xffad28,orchid=0xbe51ff,coral=0xff3053,mint=0x64ffbc
const white=0xfffded,navy=0x0c2134
const palette={pulse:cyan,scatter:amber,launch:orchid,orb:orchid,return:coral,clear:mint}
const V=T.Vector3,Q=T.Quaternion,up=new V(0,1,0),axis=new V(0,0,1)
const horizontal=new Q().setFromAxisAngle(new V(1,0,0),-Math.PI/2)
const identity=new Q()

// Two ducted fans, a segmented ceramic shell and an inset optical eye.
// Baked vertex colours let the entire squad share just one chassis batch.
function droneParts(low){
 let parts=[]
 const n=low?12:20
 function add(g,c,x,y,z,rx=0,ry=0,rz=0){
  const geo=g.index?g.toNonIndexed():g
  geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z))
  const rgb=new T.Color(c),colors=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i)
  geo.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(geo)
 }
 function bake(){const mesh=mergeGeometries(parts);parts=[];return mesh}
 function oval(c,x,y,z,w,h,d){
  add(new T.SphereGeometry(1,n,n/2).scale(w,h,d),c,x,y,z)
 }
 const hoop=(c,x,y,z,r,t,a=0)=>add(new T.TorusGeometry(r,t,low?5:8,n),c,x,y,z,a)
 const bar=(c,x,y,z,w,h,d,ry=0)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,0,ry)
 const shell=0xf1e6ce,orange=0xee5c24,rim=0x3f5865
 oval(navy,0,0,0,.392,.28,.36)
 oval(orange,0,.092,-.009,.409,.221,.342)
 oval(shell,0,.169,-.024,.362,.166,.307)
 oval(navy,0,.018,.239,.343,.182,.149)
 hoop(rim,0,.021,.369,.116,.023)
 oval(0x082743,0,.021,.37,.106,.106,.052)
 for(const k of [-1,1]){
  bar(rim,k*.38,.006,-.054,.56,.104,.138)
  const x=k*.671
  hoop(navy,x,.05,0,.297,.052,tau/4)
  hoop(shell,x,.079,0,.296,.036,tau/4)
  hoop(orange,x,.016,0,.298,.026,tau/4)
  oval(rim,x,.046,0,.076,.074,.076)
  bar(rim,k*.188,-.252,-.014,.046,.128,.07)
  bar(navy,k*.188,-.322,0,.055,.049,.324)
  for(let j=0;j<4;j++)bar(navy,k*(.052+.045*j),.328-j*.004,-.054,.023,.016,.121)
 }
 const hull=bake()
 hoop(white,0,.021,.405,.093,.013)
 oval(white,0,.021,.422,.05,.05,.018)
 for(const k of [-1,1]){
  bar(white,.246*k,.037,.341,.102,.027,.022,k*.46)
  hoop(white,k*.671,.092,0,.26,.008,tau/4)
  bar(white,k*.321,.02,-.22,.082,.053,.12)
 }
 const optic=bake()
 for(let i=0;i<3;i++)bar(rim,0,0,0,.497,.016,.048,i*tau/6)
 oval(orange,0,.021,0,.058,.042,.058)
 return {hull,optic,fan:bake()}
}

const softDisc=`
 varying vec2 spot;
 varying vec3 tint;
 void main(){
  float r=dot(spot,spot);
  if(r>1.)discard;
  float f=(1.-r)*(1.-r);
  gl_FragColor=vec4(tint,(.24*f+.76*exp(-r*9.)));
  #include <colorspace_fragment>
 }
`
const labelVertex=`
 attribute vec4 status;
 varying vec4 state;
 varying vec2 spot;
 void main(){
  state=status;spot=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }
`
const labelFragment=`
 varying vec4 state;
 varying vec2 spot;
 void main(){
  vec2 p=spot;
  vec3 accent=mix(vec3(.08,.93,.83),vec3(1.,.65,.055),state.y);
  accent=mix(accent,vec3(1.,.055,.12),state.z);
  vec2 q=abs(p);
  // Reticle corners leave the propellers and eye visible while tracking.
  if(state.y>.1&&q.x<.86&&q.y<.443&&q.x>.702&&q.y>.29){
   if(q.x>.836||q.y>.417)gl_FragColor=vec4(accent,.97);
   else discard;
  }else if(abs(p.x)<.581&&abs(p.y-.624)<.075){
   float u=(p.x+.55)/1.1;
   vec3 color=vec3(.007,.021,.04);
   if(u>=0.&&u<=1.&&abs(p.y-.624)<.046&&fract(u*5.)>.04){
    color=u<=state.x?mix(accent,vec3(1.),state.w):vec3(.064,.093,.12);
   }
   if(state.z>.001&&abs(p.y-.624)>.05&&u<state.z)color=vec3(1.,.12,.06);
   gl_FragColor=vec4(color,.96);
  }else discard;
  #include <colorspace_fragment>
 }
`

// One allocation per batch. Rewriting the live prefix also handles late
// joins, replay and a room reset without per-event timers or scene nodes.
export function setupBursts({scene,low,cam,people}){
 const root=new T.Group();root.name='Ocean Drive • arcade practice';root.visible=false;scene.add(root)
 const batches=[],obj=new T.Object3D(),tint=new T.Color()
 function batch(name,g,m,capacity,order=0){
  const o=new T.InstancedMesh(g,m,capacity)
  o.name=name;o.count=0;o.frustumCulled=false;o.renderOrder=order
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(o);batches.push(o)
  return o
 }
 const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.36})
 const lit=new T.MeshBasicMaterial({toneMapped:false})
 const luminous=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const blend={transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}
 const neon=new T.MeshBasicMaterial(blend)
 const parts=droneParts(low)
 const hull=batch('Practice drones',parts.hull,metal,3)
 const fans=batch('Counter-rotating impellers',parts.fan,metal,6)
 const optic=batch('Charge indicators',parts.optic,luminous,3)
 hull.castShadow=!low;hull.receiveShadow=true
 const flash=batch('Energy cores',new T.IcosahedronGeometry(1,1),lit,64,3)
 const flecks=batch('Ceramic fragments',new T.OctahedronGeometry(),new T.MeshStandardMaterial({roughness:.49}),96)
 const rays=batch('Pulse filaments',new T.CylinderGeometry(.66,1,1,6,1,true),neon,low?260:560,7)
 const arcs=batch('Energy fronts',new T.TorusGeometry(1,.026,5,low?28:48),neon,96,8)
 const plane=new T.PlaneGeometry(1,1)
 const glow=batch('Local light scatter',plane,new T.ShaderMaterial({...blend,vertexShader:`
  varying vec2 spot;
  varying vec3 tint;
  void main(){
   spot=uv*2.-1.;tint=instanceColor;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`,fragmentShader:softDisc}),96,9)
 const shade=batch('Fan shadows',plane,new T.ShaderMaterial({transparent:true,depthWrite:false,
  vertexShader:glow.material.vertexShader,fragmentShader:softDisc.replace('(.24*f+.76*exp(-r*9.))','.61*f')}),3)
 const bars=plane.clone(),status=new T.InstancedBufferAttribute(new Float32Array(12),4)
 bars.setAttribute('status',status.setUsage(T.DynamicDrawUsage))
 const labels=batch('Shield telemetry',bars,new T.ShaderMaterial({vertexShader:labelVertex,fragmentShader:labelFragment,transparent:true,depthWrite:false}),3,12)
 const lamp=new T.PointLight(cyan,0,6.8,1.75)
 // Keep the light count stable across events, avoiding shader recompiles.
 lamp.name='Arcade • local flash';scene.add(lamp)
 const center=new V(),point=new V(),to=new V(),from=new V(),dir=new V(),side=new V(),rise=new V()
 const a=new V(),b=new V(),mid=new V(),delta=new V(),spin=new Q(),rot=new Q(),normal=new Q(),angles=new T.Euler()
 const hero=new V(),bright=new T.Color()
 let score=0,intensity=0
 function stamp(mesh,p,q,w,h,d,color,gain=1){
  if(mesh.count>=mesh.instanceMatrix.count||gain<=.001)return
  obj.position.copy(p);obj.quaternion.copy(q);obj.scale.set(w,h,d);obj.updateMatrix()
  mesh.setMatrixAt(mesh.count,obj.matrix)
  mesh.setColorAt(mesh.count,tint.set(color).multiplyScalar(gain));mesh.count++
 }
 function halo(p,size,color,gain,ground=false){
  stamp(glow,p,ground?horizontal:cam.quaternion,size,size,1,color,gain)
 }
 function ball(p,r,c){stamp(flash,p,identity,r,r,r,c)}
 function ring(p,q,size,c,gain){stamp(arcs,p,q,size,size,size,c,gain)}
 function ray(start,end,width,c,gain){
  delta.subVectors(end,start)
  const length=delta.length()
  if(length<.0001)return
  normal.setFromUnitVectors(up,delta.multiplyScalar(1/length))
  stamp(rays,mid.lerpVectors(start,end,.5),normal,width,length,width,c,gain)
 }
 function light(p,c,lumens){
  const weight=lumens/(1+.013*p.distanceToSquared(cam.position))
  if(weight<=score)return
  score=weight;hero.copy(p);bright.set(c);intensity=lumens
 }
 function drone(d,index,lock,t){
  const hit=d.hitAt==null||d.hitAt<0?0:1-smooth(t-d.hitAt,0,.32)
  const age=t-d.chargeAt
  const charge=d.chargeAt!=null&&age>=0&&age<2&&d.chargeAt>(d.fireAt??-1)?smooth(age,0,.69):0
  const reply=d.fireAt>0?1-smooth(t-d.fireAt,0,.21):0
  const facing=Math.PI-(d.a||0)
  center.set(d.x,d.y,-d.s)
  rot.setFromEuler(angles.set(-.056+.38*hit-.21*reply,facing,.082*Math.sin(t*2.7+index)+hit*.25,'YXZ'))
  stamp(hull,center,rot,1,1,1,white,1+hit*3)
  const color=hit>.59?white:charge>0||reply>.2?coral:lock?amber:cyan
  stamp(optic,center,rot,1,1,1,color,1.3+charge)
  for(const sign of [-1,1]){
   point.set(sign*.671,.068,0).applyQuaternion(rot).add(center)
   spin.setFromAxisAngle(up,t*sign*39).premultiply(rot)
   stamp(fans,point,spin,1,1,1,white)
  }
  point.set(0,.021,.445).applyQuaternion(rot).add(center)
  halo(point,.48+charge*.95,color,.5+charge)
  if(charge>.05){
   ring(point,rot,.14+.32*(1-charge),coral,.68)
   light(point,coral,charge*1.8)
  }
  point.set(d.x,surfaceHeight(d.x,d.s)+.018,-d.s)
  stamp(shade,point,horizontal,1.83,1.12,1,navy)
  const size=clamp(cam.position.distanceTo(center)*.111,2.64,6)
  status.setXYZW(labels.count,clamp(d.hp/100,0,1),lock?1:0,charge,hit)
  stamp(labels,center,cam.quaternion,size,size,1,white)
 }

 function impact(event,p,age){
  const big=event.kind==='orb',clear=event.kind==='clear',incoming=event.kind==='return'
  const color=palette[event.kind],power=big?1:clear?.78:incoming?.39:.32
  const fade=1-smooth(age,.015,big?.36:.19)
  const floor=surfaceHeight(p.x,-p.z)
  point.set(p.x,floor+.029,p.z)
  if(fade>0){
   light(p,color,fade*power*48)
   halo(p,1.1+power*4.1,color,1.38*fade)
   halo(point,1.3+power*5,color,fade*.65,true)
   ball(p,power*.41*fade,white)
  }
  if(big||clear){
   const f=clamp(age/.73,0,1),reach=(big?4.85:2.04)*(1-(1-f)**3)
   ring(point,horizontal,reach,color,(1-f)**2)
   ring(p,cam.quaternion,reach*.74,color,(1-f)**3)
   spin.setFromAxisAngle(axis,age*2).premultiply(cam.quaternion)
   for(let j=0;j<3;j++){
    rot.setFromAxisAngle(up,(j+1)*1.047+age*.61).premultiply(spin)
    ring(p,rot,reach*.55,color,(1-f)**2*.53)
   }
  }else ring(p,cam.quaternion,.11+age*2.61,color,fade)
  const count=(big||clear)?(low?28:58):(low?7:15)
  const seed=(Number(event.id)||event.t)*3.13
  for(let i=0;i<count;i++){
   const angle=i*2.399963+seed,f=(i+.5)/count
   const life=(.34+.7*f)*power
   if(age>=life)continue
   const speed=(2.7+6.8*(.5+.5*Math.sin(i*37.29+seed)))*(.52+power*.67)
   const dx=Math.cos(angle)*speed,ds=Math.sin(angle)*speed
   const dy=(2+6*f)*power
   const travel=(1-Math.exp(-2.6*age))/2.6
   const h=dy*age-4.905*age*age
   a.set(p.x+dx*travel,p.y+h,p.z+ds*travel)
   const ground=surfaceHeight(a.x,-a.z)+.026
   if(a.y<ground)a.y=ground+(ground-a.y)*.18
   const alpha=1-age/life
   if((clear||big)&&i%3===0){
    const rad=(clear?.112:.076)*alpha
    spin.setFromEuler(angles.set(angle+age*9,age*12,i+age*4))
    stamp(flecks,a,spin,rad,rad*.65,rad*1.57,clear?(i%2?0xf9aa46:0x447078):orchid)
   }
   b.set(dx,dy-9.81*age,ds).multiplyScalar(.044*alpha).add(a)
   ray(a,b,.008+.019*alpha,color,alpha*1.7)
  }
 }
 function arcPosition(out,u){
  out.lerpVectors(from,to,u)
  out.y+=12.4*u*(1-u)
  return out
 }
 function effect(e,age,wrists,r){
  const kind=e.kind,color=palette[kind]
  if(!color||age<0||age>1.24)return
  to.set(e.x,e.y,-e.s)
  if(kind==='orb'||kind==='clear'){impact(e,to,age);return}
  const lob=kind==='launch',inbound=kind==='return',fan=kind==='scatter'
  const flight=lob?.86:inbound?.42:fan?.144:.098
  if(age>=flight){
   if(!lob&&age<flight+.38)impact(e,to,age-flight)
   return
  }
  const u=age/flight,owner=e.owner
  from.set(e.fromX,e.fromY,-e.fromS)
  if(!inbound&&wrists?.[owner]?.isVector3){
   // Anchor the first flash to the rendered bracelet. The historical
   // launch point takes over as the hand comes down or the player turns.
   from.lerp(wrists[owner],1-smooth(age,.018,lob?.145:.104))
  }
  dir.subVectors(to,from).normalize()
  side.crossVectors(dir,up)
  if(side.lengthSq()<.0001)side.set(1,0,0)
  side.normalize();rise.crossVectors(side,dir).normalize()
  rot.setFromUnitVectors(axis,dir)
  if(!inbound&&age<.145){
   const recoil=1-age/.145
   light(from,color,5.6*recoil)
   halo(from,.46+.48*recoil,color,.96*recoil)
   point.copy(from).addScaledVector(dir,.042-.14*(1-recoil))
   ring(point,rot,.083+.15*(1-recoil),color,recoil)
   const body=people?.[owner]?.body
   if(body?.visible&&!r.players?.[owner]?.seat){
    point.copy(body.position).addScaledVector(side,.138).addScaledVector(dir,-.121)
    point.y=surfaceHeight(point.x,-point.z)+.021
    halo(point,.69,color,.44*recoil,true)
    ring(point,horizontal,.073+.24*(1-recoil),color,.63*recoil)
   }
  }
  if(lob){
   arcPosition(center,u)
   ball(center,.138,0xffdeff);halo(center,1.06,orchid,1.16);light(center,orchid,6.9)
   for(let i=0;i<3;i++){
    spin.setFromEuler(angles.set(3*u+i,6*u+i*2,.8*u))
    ring(center,spin,.201+i*.018,orchid,1.2)
   }
   a.copy(center)
   for(let j=1;j<=10;j++){
    arcPosition(b,Math.max(0,u-.016*j))
    ray(a,b,(11-j)*.006,orchid,(11-j)*.083);a.copy(b)
   }
   point.set(to.x,surfaceHeight(to.x,-to.z)+.026,to.z)
   ring(point,horizontal,.35+(1-u)*.78,orchid,.72)
   return
  }
  if(inbound){
   center.lerpVectors(from,to,u)
   center.y+=.36*Math.sin(u*Math.PI)
   a.lerpVectors(from,to,Math.max(0,u-.14))
   a.y+=.36*Math.sin(Math.max(0,u-.14)*Math.PI)
   ray(a,center,.045,coral,.94)
   ball(center,.104,0xffd3a2);halo(center,.93,coral,1.28)
   ring(center,rot,.165+.048*Math.cos(u*16),coral,1)
   light(center,coral,5.6)
   return
  }
  if(fan){
   // A rotating rosette opens from one wrist and contracts at the shield.
   for(let i=0;i<5;i++){
    const angle=i*tau/5+u*1.13
    const spread=.72*Math.sin(Math.PI*u)
    center.lerpVectors(from,to,u).addScaledVector(side,spread*Math.cos(angle)).addScaledVector(rise,spread*Math.sin(angle))
    a.lerpVectors(from,to,Math.max(0,u-.26)).addScaledVector(side,spread*.61*Math.cos(angle)).addScaledVector(rise,spread*.61*Math.sin(angle))
    ray(a,center,.037,amber,1.17)
    halo(center,.53,amber,.94);ball(center,.061,0xffebac)
   }
  }else{
   center.lerpVectors(from,to,u)
   a.lerpVectors(from,to,Math.max(0,u-.35))
   ray(a,center,.029,white,1.08);ray(a,center,.079,cyan,.43)
   halo(center,.693,cyan,.87);ring(center,rot,.128,cyan,.84)
  }
 }
 return (r,dt,me,wrists)=>{
  const drones=r?.challenge?.phase==='active'?r.challenge.drones:null
  const events=r?.bursts??[]
  lamp.intensity=0;score=0
  root.visible=!!(r?.roam&&(drones?.length||events.some(e=>r.t-e.t<1.24)))
  if(!root.visible)return
  for(const mesh of batches)mesh.count=0
  if(drones)for(const [i,d] of drones.entries()){
   if(d.hp>0)drone(d,i,r.players?.[me]?.lock===d.id,r.t)
  }
  for(let i=events.length-1;i>=0;i--)effect(events[i],r.t-events[i].t,wrists,r)
  for(const mesh of batches){
   mesh.visible=mesh.count>0
   if(!mesh.visible)continue
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true
  }
  if(labels.count)status.needsUpdate=true
  if(score>0){
   lamp.position.copy(hero);lamp.color.copy(bright);lamp.intensity=intensity
  }
 }
}

// Scheduled envelopes use the audio clock. Every source stops and releases
// its gain node, even if the room disappears halfway through a chord.
export function burstSound(ctx,master,event,volume=1){
 if(!ctx||!master||!event||volume<=0||ctx.state==='closed')return
 const now=ctx.currentTime,scale=clamp(volume,0,1)
 function note(start,end,time,level,delay=0,type='sine'){
  const source=ctx.createOscillator(),amp=ctx.createGain(),at=now+delay
  source.type=type
  source.frequency.setValueAtTime(start,at)
  source.frequency.exponentialRampToValueAtTime(end,at+time)
  amp.gain.setValueAtTime(0,at)
  amp.gain.linearRampToValueAtTime(level*scale,at+.008)
  amp.gain.exponentialRampToValueAtTime(.00001,at+time)
  source.connect(amp);amp.connect(master)
  source.onended=()=>{source.disconnect();amp.disconnect()}
  source.start(at);source.stop(at+time+.018)
 }
 switch(event.kind){
  case 'pulse':
   note(1410,354,.151,.071);note(560,166,.132,.036,.009,'triangle');note(1350,910,.11,.022,.099);break
  case 'scatter':
   for(let n=0;n<3;n++)note(815+n*124,174+n*42,.189,.048,n*.031,'triangle')
   note(1210,2160,.138,.032,.153);break
  case 'launch':
   note(240,1046,.49,.072);note(470,1230,.379,.032,.03,'triangle');note(1046,526,.338,.04,.492);break
  case 'orb':
   note(167,41,.687,.147,0,'triangle');note(422,87,.41,.069,.014)
   for(let i=0;i<5;i++)note(784*2**(i/5),396,.34,.023,i*.054);break
  case 'return':
   note(441,832,.32,.047,0,'triangle');note(932,213,.127,.049,.349);break
  case 'clear':
   for(const [i,hz] of [659,831,988,1319].entries())note(hz*.97,hz,.29,.046,i*.082);break
 }
}
