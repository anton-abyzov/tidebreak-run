import * as T from 'three'
import {detailWheels,lacquer} from './street.js'
import {exteriorHandle,bodyDamage} from './vehicles.js'
import {surfaceHeight} from './curbs.js'

const pi=Math.PI,ink=0x10151d,rubber=0x222731,gunmetal=0x46505d,chrome=0xc4cdd1
const names=['FL','FR','RL','RR']
const wheels=root=>names.map(key=>root.getObjectByName('Wheel'+key))
const paints=[
 [0x0e4365,0x194762],[0xeecc83,0xffdf96],[0x42bda9,0x55cfb4],[0x374151,0x1c2631],
 [0xf6f0d9,0x142f3e],[0xa43c22,0xb9501f],[0x445369,0x95a4ac],[0x184f42,0x1a6251]
]
function graphic(width,height,draw){
 const c=document.createElement('canvas')
 c.width=width;c.height=height
 draw(c.getContext('2d'))
 const texture=new T.CanvasTexture(c)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 return texture
}
function patrolArt(){
 return graphic(2048,320,g=>{
  g.fillStyle='#0a263e';g.fillRect(0,0,2048,320)
  g.fillStyle='#faf6df';g.fillRect(715,0,612,311)
  for(const [y,h,color] of [[192,11,'#daa943'],[206,37,'#067383'],[245,6,'#e8bd63']]){
   g.fillStyle=color;g.fillRect(0,y,2048,h)
  }
  g.save();g.translate(817,116)
  for(const [r,col] of [[69,'#0c354c'],[62,'#ecb657'],[57,'#0c354c'],[46,'#118988']]){
   g.beginPath();g.arc(0,0,r,0,2*pi);g.fillStyle=col;g.fill()
  }
  g.fillStyle='#ffdf8f';g.beginPath()
  for(let i=0;i<16;i++){
   const a=i*pi/8,r=i%2?13:42
   g.lineTo(r*Math.cos(a),r*Math.sin(a))
  }
  g.closePath();g.fill();g.restore()
  g.fillStyle='#0b2c45';g.textAlign='center'
  g.font='italic 900 98px sans-serif';g.fillText('PATROL',1098,147,385)
  g.font='bold 32px sans-serif';g.fillText('B I S C A Y N E    B A Y',1098,67,342)
  g.fillStyle='#ffedc4';g.font='italic 900 63px sans-serif'
  g.fillText('07',1398,99);g.fillText('07',640,99)
 })
}
function plateArt(id){
 return graphic(384,168,g=>{
  g.fillStyle='#f3ecd5';g.fillRect(0,0,384,168)
  g.strokeStyle='#14354b';g.lineWidth=8;g.strokeRect(7,7,370,154)
  g.fillStyle='#cf5125';g.textAlign='center'
  g.font='bold 26px sans-serif';g.fillText('B I S C A Y N E',192,38)
  g.fillStyle='#153042';g.font='900 85px monospace';g.fillText(id,192,122,338)
  g.fillStyle='#16655d';g.font='bold 15px sans-serif';g.fillText('O C E A N    C O U R T',192,146)
  for(const x of [41,343]){g.beginPath();g.arc(x,29,5,0,pi*2);g.fill()}
 })
}

// Each car's fairings, glass lenses and grille are one mesh. Non-negative
// lamp codes allow one shared shader to vary brightness without adding lights.
function fixtures(){
 const pos=[],norm=[],colors=[],finish=[],index=[]
 function put(g,c,x,y,z,rx=0,ry=0,rz=0,light=0,metal=.58,rough=.29){
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  const off=pos.length/3,col=new T.Color(c),a=g.attributes
  pos.push(...a.position.array);norm.push(...a.normal.array)
  for(let i=0;i<a.position.count;i++){
   const tint=a.color
   if(tint)colors.push(tint.getX(i),tint.getY(i),tint.getZ(i))
   else colors.push(col.r,col.g,col.b)
   finish.push(metal,rough,light)
  }
  for(const i of g.index.array)index.push(off+i)
  g.dispose()
 }
 function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0,light=0){
  put(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz,light)
 }
 function cylinder(c,x,y,z,r,l,rx=0){
  put(new T.CylinderGeometry(r,r,l,14),c,x,y,z,rx)
 }
 function build(){
  const g=new T.BufferGeometry()
  for(const [key,data] of [['position',pos],['normal',norm],['color',colors],['response',finish]]){
   g.setAttribute(key,new T.Float32BufferAttribute(data,3))
  }
  g.setIndex(index);g.computeBoundingSphere()
  return g
 }
 return {put,box,cylinder,build}
}
function trimMaterial(lampState){
 const m=new T.MeshStandardMaterial({vertexColors:true,envMapIntensity:1.21})
 m.onBeforeCompile=shader=>{
  shader.uniforms.lampState={value:lampState}
  shader.vertexShader='attribute vec3 response; varying vec3 vFixture;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvFixture=response;')
  shader.fragmentShader='uniform vec4 lampState; varying vec3 vFixture;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFixture.y;')
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFixture.x;')
   .replace('#include <emissivemap_fragment>',`
    float code=vFixture.z;
    float lampPower=code<.5?0.:(code<1.5?lampState.x:code<2.5?lampState.y:code<3.5?lampState.z:lampState.w);
    totalEmissiveRadiance+=diffuseColor.rgb*lampPower;
   `)
 }
 return m
}
function bodyKit(style,interactive){
 const b=fixtures()
 const patrol=style===3
 // The diffuser and dual rolled exhausts sit below the original bumper.
 b.box(ink,0,.298,-2.009,1.45,.106,.287,.1)
 for(let i=-3;i<=3;i++)b.box(gunmetal,i*.114,.259,-2.031,.016,.121,.316,.19)
 b.box(rubber,0,.208,2.137,1.455,.043,.226)
 b.box(gunmetal,0,.192,2.18,1.452,.013,.163)
 b.box(ink,0,.346,2.145,1.252,.098,.066)
 for(let i=-13;i<=13;i++)b.box(gunmetal,i*.045,.348,2.18,.012,.087,.015)
 b.box(chrome,0,.548,2.305,.081,.02,.008,0,0,.22)
 b.box(chrome,0,.572,2.301,.068,.013,.007,0,0,.22)
 // Coupe rear inset and a proper plate recess between the two lamp clusters.
 b.box(ink,0,.758,-2.227,.347,.178,.058)
 b.box(chrome,0,.846,-2.256,.324,.009,.019)
 for(const side of [-1,1]){
  if(!interactive){
   const handle=exteriorHandle(side)
   b.put(handle.geometry.clone(),chrome,handle.position.x,handle.position.y,handle.position.z)
  }
  b.box(ink,side*.846,.203,-.045,.093,.065,1.636,0,-side*.013)
  b.box(style===1?chrome:gunmetal,side*.896,.19,-.038,.017,.018,1.641,0,-side*.013)
  // The skirt steps out into the aft arch, then turns up clear of the tyre.
  b.box(rubber,side*.905,.232,-.794,.053,.128,.171,.31)
  b.box(chrome,side*.904,.285,-.794,.041,.012,.162,.31)
  const exhaustX=side*.532
  for(const dx of [-.069,.069]){
   b.cylinder(gunmetal,exhaustX+dx,.304,-2.119,.062,.221,pi/2)
   b.cylinder(ink,exhaustX+dx,.304,-2.231,.053,.008,pi/2)
   b.put(new T.TorusGeometry(.057,.006,5,16),chrome,exhaustX+dx,.304,-2.231)
  }
  // Curved rows of individual rear lens cells follow the bumper profile.
  for(let i=0;i<9;i++){
   const x=.203+i*.066,z=-2.254+.168*x*x,a=side*(-.326*x)
   b.box(0x210e17,x*side,.76,z,.068,.15,.037,0,a)
   const amber=i>7
   for(const y of [.73,.787])b.box(amber?0xf38d1b:0xb70913,x*side,y,z-.022,.057,.038,.016,0,a,0,amber?0:1)
   b.box(0x8b9799,x*side,.837,z-.012,.068,.006,.012,0,a)
  }
  // Recessed headlamp projectors and a narrow pearl running-light blade.
  for(let i=0;i<6;i++){
   const x=.352+i*.065,z=2.31-.141*x*x,a=side*.265*x
   b.box(rubber,x*side,.509,z-.021,.069,.108,.073,0,a)
   b.box(0xe4f3ff,x*side,.543,z+.017,.064,.012,.008,0,a,0,2)
   if(i===1||i===4){
    b.cylinder(chrome,x*side,.492,z+.015,.035,.027,pi/2)
    b.put(new T.CircleGeometry(.027,14),0xbcd8ec,x*side,.492,z+.03,0,a,0,2)
   }
  }
  b.box(0xf59722,side*.763,.506,2.211,.035,.058,.052,0,side*.27)
  // Brake calipers stay fixed while the wheels spin around the axle.
  for(const rear of [false,true]){
   const z=rear?-1.321:1.217,y=rear?.402:.382
   b.box(style===1?0xc69346:0xc12f14,side*((rear?.8078:.747)+.14),y,z-.204,.006,.154,.056)
  }
 }
 // Low ducktail, raised touring wing, or unadorned deck.
 if(style!==1){
  const raised=style===2
  const y=raised?1.171:1.035
  for(const k of [-1,1])b.box(gunmetal,k*.483,(y+.952)/2,-2.071,.037,y-.952,.092,.13)
  b.box(rubber,0,y,-2.1,raised?1.668:1.528,.034,.172,-.1)
  b.box(0xce1b16,0,y-.007,-2.19,.485,.019,.013,0,0,0,1)
  for(const side of [-1,1])b.box(ink,side*(raised?.825:.759),y,-2.092,.022,raised?.09:.052,.181,-.09)
 }
 if(patrol){
  // Roof rail with paired strobes and a white central optic.
  for(const side of [-1,1]){
   b.box(ink,side*.424,1.318,-.322,.084,.092,.178)
   for(let j=0;j<5;j++){
    const x=side*(.142+j*.094)
    b.box(side===1?0xff1824:0x1777ff,x,1.405,-.328,.089,.078,.202,0,0,0,side===1?3:4)
    b.box(side===1?0xff7686:0xa9caff,x,1.407,-.328,.061,.023,.208,0,0,0,side===1?3:4)
   }
   b.box(ink,side*.391,.444,2.339,.038,.474,.094,-.09)
   b.box(ink,side*.391,.267,2.271,.042,.067,.179)
   b.box(ink,side*.391,.556,2.259,.042,.052,.192)
  }
  b.box(gunmetal,0,1.36,-.327,1.143,.034,.216)
  b.box(gunmetal,0,1.455,-.327,1.143,.024,.216)
  b.box(chrome,0,1.407,-.329,.191,.074,.201)
  for(const y of [.374,.579])b.box(ink,0,y,2.366,.796,.043,.049)
  b.cylinder(ink,-.325,1.358,-.899,.008,.308,-.37)
 }
 return b.build()
}

function patrolGlow(patrol){
 const feather=graphic(64,64,g=>{
  const field=g.createRadialGradient(32,32,0,32,32,32)
  field.addColorStop(0,'#fff');field.addColorStop(.17,'#ffffffb0');field.addColorStop(.53,'#ffffff28')
  field.addColorStop(1,'#ffffff00');g.fillStyle=field;g.fillRect(0,0,64,64)
 })
 return [1,-1].map(side=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:feather,color:side>0?0xff233c:0x2976ff,
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
  sprite.position.set(.33*side,1.421,-.327)
  sprite.scale.set(1.36,.66,1)
  patrol.add(sprite)
  return sprite
 })
}
function wheelShadows(){
 const map=graphic(256,512,g=>{
  for(const x of [34,222])for(const y of [132,391]){
   g.save();g.translate(x,y);g.scale(.81,1.3)
   const f=g.createRadialGradient(0,0,1,0,0,36)
   f.addColorStop(0,'#fff');f.addColorStop(.34,'#ffffffd6');f.addColorStop(1,'#fff0')
   g.fillStyle=f;g.fillRect(-36,-36,72,72);g.restore()
  }
 })
 const shade=new T.Mesh(new T.PlaneGeometry(2.25,5.02),new T.MeshBasicMaterial({map,color:0x100e18,
  transparent:true,depthWrite:false,opacity:.79}))
 shade.name='Tyre contact patches';shade.rotation.x=-pi/2;shade.position.y=.027
 return shade
}
function marineFinish(boat){
 if(!boat)return
 const metal=/(stainless|metallic|engine cover|visor)/i
 const bright=/(running light|phosphor|port red)/i
 boat.traverse(part=>{
  if(!part.isMesh)return
  const m=part.material
  if(metal.test(m.name)){
   m.envMapIntensity=1.46;m.roughness=Math.max(.127,m.roughness*.83)
  }else if(bright.test(m.name)){
   m.emissive.copy(m.color);m.emissiveIntensity=.66
  }else if(/vinyl|upholstery/i.test(m.name)){
   m.roughness=.62;m.metalness=.03
  }else if(/gelcoat|lagoon blue/i.test(m.name)){
   const finish=new T.MeshPhysicalMaterial()
   T.MeshStandardMaterial.prototype.copy.call(finish,m)
   finish.defines.PHYSICAL='';finish.clearcoat=.85;finish.clearcoatRoughness=.18
   part.material=finish
  }
 })
}

export function finishFleet({car,parked,boat,low,coast,loader,patrol}){
 const templates=new Map(),paintsByColor=new Map(),plates=new Map()
 const hero=new T.Vector4(.21,.83,0,0),unit=new T.Vector4(.4,1.12,0,0)
 const idleTrim=trimMaterial(new T.Vector4()),contact=wheelShadows()
 function outfit(root,style,id,interactive=false){
  if(!templates.has(style))templates.set(style,bodyKit(style,interactive))
  const material=interactive?trimMaterial(hero):style===3?trimMaterial(unit):idleTrim
  const trim=new T.Mesh(templates.get(style),material)
  trim.name='Valances, lamps and aero trim'
  trim.receiveShadow=true;trim.userData.crumple=true
  root.add(trim,contact.clone())
  if(!plates.has(id)){
   const tag=new T.Mesh(new T.PlaneGeometry(.302,.136),new T.MeshStandardMaterial({
    map:plateArt(id),roughness:.33,metalness:.125
   }))
   tag.rotation.y=pi;tag.position.set(0,.757,-2.258);tag.name='Biscayne plate'
   plates.set(id,tag)
  }
  root.add(plates.get(id).clone())
 }
 // Place the two existing world sprites just outside the new lens cells.
 // The deformation pass keeps each glow on its own bent panel.
 for(const o of car.children)if(o.isSprite&&o.position.z< -2){
  const sign=Math.sign(o.position.x)
  o.position.set(.434*sign,.758,-2.267)
  o.userData.tailHalo=true
 }
 outfit(car,0,'TB 409',true)
 for(const [i,group] of parked.entries()){
  const root=group.children[0],body=root.getObjectByName('Body')
  const color=i%paints.length,style=i%3===0?2:1
  if(!paintsByColor.has(color)){
   const [paint,accent]=paints[color]
   lacquer(body,coast,loader,{paint,accent})
   paintsByColor.set(color,body.material)
  }else body.material=paintsByColor.get(color)
  detailWheels(wheels(root),low,style)
  outfit(root,style,'TB '+(118+i*67))
  // Vary the wheelbase and stance across the touring and sport trims.
  root.scale.set(style===1?.965:1,style===1?1.055:1,style===1?1.037:.958)
 }
 let halos=[]
 if(patrol){
  // A clone also carries the player's brake sprites. The patrol uses its own
  // tail lenses, so it should never inherit braking from the player.
  for(const o of patrol.children.slice())if(o.isSprite&&o.position.z< -2)patrol.remove(o)
  lacquer(patrol.getObjectByName('Body'),coast,loader,{paint:0x092438,accent:0x0d516a,markings:patrolArt()})
  detailWheels(wheels(patrol),low,1)
  outfit(patrol,3,'BP 007')
  halos=patrolGlow(patrol)
 }
 marineFinish(boat)
 return (time,active)=>{
  hero.x=car.userData.braking?3.48:.21
  if(!patrol)return
  const wave=time%1.2
  // Opposing slow sweeps keep the lightbar legible from a distance.
  const pulse=active?Math.sin(wave*pi/.6):0
  const red=Math.max(0,pulse)**2,blue=Math.max(0,-pulse)**2
  coast.userData.signal?.set(patrol.position.x,-patrol.position.z,red,blue)
  unit.z=.22+red*5;unit.w=.22+blue*5
  halos[0].material.opacity=.67*red;halos[1].material.opacity=.67*blue
  halos[0].visible=red>.01;halos[1].visible=blue>.01
 }
}

// The room owns translations and yaw. A short, signed suspension response
// adds the initial dive into contact and the smaller rebound without changing
// the collision footprint. Use room time so replay and a late join agree.
function reaction(b,clock,out){
 const h=b?.hit,age=h?clock-h.time:Infinity
 const strength=age>=0&&age<1?Math.min(1,h.impulse/((b.mass||1510)*8)):0
 const kick=strength?strength*Math.exp(-5.75*age)*Math.sin(19.6*age+.32):0
 out.pitch=kick*.103*T.MathUtils.clamp(h?.dirF??(h?.front||0)/1.7,-1,1)
 out.roll=kick*.149*T.MathUtils.clamp(h?.dirR??(h?.right||0)/.84,-1,1)
 return out
}
function mount(root,group){
 const hubs=wheels(root).map(w=>({w,base:w.position.clone(),height:0,spin:w.rotation.x,turn:w.rotation.y}))
 return {root,group,hubs,origin:group.position.clone(),rotation:group.rotation.clone(),yaw:root===group?0:root.rotation.y,
  active:false,pitch:0,roll:0,damage:null}
}
function wear(record,b){
 if(!record.damage){
  const d=b?.damage
  if(!(d&&(d.fl||d.fr||d.rl||d.rr)))return
  record.damage=bodyDamage(record.root.getObjectByName('Body'),record.root)
 }
 record.damage(b)
}
function restore(record){
 if(!record.active)return
 const {group,origin,rotation,hubs}=record
 group.position.copy(origin);group.rotation.copy(rotation)
 for(const {w,base,spin,turn} of hubs){
  w.position.copy(base);w.rotation.set(spin,turn,0,'YXZ')
 }
 wear(record,null);record.active=false
}
// Compensate wheel travel after rotating a sprung body. Recompute from the
// original hubs so the resting heights cannot drift after repeated impacts.
function settle(record,b,clock,dt,travel,cruiser){
 const {root,group,hubs}=record
 reaction(b,clock,record)
 const angle=pi-group.rotation.y-record.yaw
 const sn=Math.sin(angle),cs=Math.cos(angle)
 const sx=root.scale.x,sz=root.scale.z,sy=root.scale.y
 for(const hub of hubs){
  const x=hub.base.x*sx,z=hub.base.z*sz
  hub.height=surfaceHeight(group.position.x-x*cs+z*sn,-group.position.z+x*sn+z*cs)
 }
 const fl=hubs[0].height,fr=hubs[1].height,rl=hubs[2].height,rr=hubs[3].height
 const ramp=(fl+fr-rl-rr)*.5/((hubs[0].base.z-hubs[2].base.z)*sz)
 const cross=((fl-fr)/hubs[0].base.x+(rl-rr)/hubs[2].base.x)*.25/sx
 const pavement=(fl+fr)*.5-hubs[0].base.z*sz*ramp
 const pitch=(b.pitch||0)+record.pitch-Math.atan(ramp)
 const roll=(b.roll||0)+record.roll+Math.atan(cross)
 group.rotation.set(pitch,group.rotation.y,roll,'YXZ')
 group.position.y=pavement+(b.heave||0)+.011
 const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll)
 const lateral=(b.vx||0)*cs-(b.vs||0)*sn
 const steer=T.MathUtils.clamp(-.15*(b.yaw||0)-.026*lateral,-.38,.38)
 for(const [i,{w,base,height}] of hubs.entries()){
  w.position.y=(base.y*sy+height+.011-group.position.y+base.z*sz*sp-base.x*sx*sr*cp)/(cp*cr*sy)
  if(!cruiser){
   w.rotation.order='YXZ'
   w.rotation.x+=travel/(base.y*sy)
   if(i<2)w.rotation.y=T.MathUtils.damp(w.rotation.y,steer,10,dt)
  }
 }
 wear(record,b)
}

export function setupFleetImpact({parked,patrol,car,low}){
 const stalls=parked.map(group=>mount(group.children[0],group))
 const unit=patrol?mount(patrol,patrol):null
 const hero=mount(car,car)
 let run
 return (r,dt)=>{
  const reset=run!==r.run
  run=r.run
  const clock=r.t||0,b=r.ride
  const age=b.hit?clock-b.hit.time:Infinity
  const occupied=car.visible&&r.players?.some(p=>p?.seat)&&!b.water
  const target=occupied?(['stop','arrest','release'].includes(r.response?.phase)||age>=0&&age<1.38?1:low?0:T.MathUtils.smoothstep(Math.abs(b.v||0),.26,1.6)):0
  const last=reset?0:car.userData.cabinLight||0
  const clarity=T.MathUtils.damp(last,target,target>last?21:8.5,dt)
  car.userData.cabinLight=clarity<.004?0:clarity
  // Keep the seats and actors until the pane has returned to fully opaque.
  car.userData.impactCabin=car.userData.cabinLight>0
  if(car.visible&&!b.water){
   reaction(b,clock,hero)
   if(hero.pitch||hero.roll){
    // The world suspension pass has already fitted all four hubs to the
    // street. Keep their vertical coordinates while rocking the shell.
    const x=car.rotation.x,z=car.rotation.z
    const oldX=Math.sin(x),oldZ=Math.sin(z)*Math.cos(x),oldY=Math.cos(z)*Math.cos(x)
    car.rotation.x+=hero.pitch;car.rotation.z+=hero.roll
    const newX=Math.sin(car.rotation.x),newZ=Math.sin(car.rotation.z)*Math.cos(car.rotation.x)
    const newY=Math.cos(car.rotation.z)*Math.cos(car.rotation.x)
    for(const {w} of hero.hubs){
     const p=w.position
     p.y=(p.y*oldY+p.z*(newX-oldX)+p.x*(oldZ-newZ))/newY
    }
   }
  }
  const u=r.patrol||r.job?.patrol
  if(unit&&u&&patrol.visible){
   unit.active=true
   settle(unit,u,clock,dt,0,true)
  }else if(unit)restore(unit)
  for(const [i,record] of stalls.entries()){
   const vehicle=r.parked?.[i]
   if(!vehicle){restore(record);continue}
   const {group,yaw}=record
   const dx=vehicle.x-group.position.x,dz=-vehicle.s-group.position.z
   const snap=reset||Math.abs(dx)+Math.abs(dz)>5
   const blend=snap?1:1-Math.exp(-dt*21)
   group.position.x+=dx*blend;group.position.z+=dz*blend
   const turn=pi-vehicle.a-yaw-group.rotation.y
   group.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*blend
   const travel=snap?0:(dx*Math.sin(vehicle.a)-dz*Math.cos(vehicle.a))*blend
   record.active=true
   settle(record,vehicle,clock,dt,travel,false)
  }
 }
}
