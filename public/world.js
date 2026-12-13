import {addCourt} from './court.js'
import {courtX,readerS} from './bank-link.js'
import {setupCast} from './cast.js'
import {setupFixtures} from './fixtures.js'
import {setupBursts} from './bursts.js'
import {stageRoute} from './set-pieces.js'
import {setupPlunge,displacement} from './plunge.js'
import {finishFleet,setupFleetImpact} from './fleet.js'
import {createMasonry} from './masonry.js'
import {coastline} from './coast.js'
import {setupVehicles} from './vehicles.js'
import {setupBoarding} from './boarding.js'
import {props,pavements,parkingOffset} from './traffic.js'
import {addQuay,terminatePaint} from './quay.js'
import {clearPoint} from './traverse.js'
import {parkedBodies} from './impact.js'
import {surfaceHeight,innerCurb} from './curbs.js'
import {setupSpray} from './spray.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {coatStreet,lacquer,detailWheels} from './street.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {addApproach} from './approach.js'
import {createRunner} from './runner.js'
import {setupPose} from './pose.js'
import {orbitControls,safeBoom} from './orbit.js'
import {Water} from 'three/addons/objects/Water.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {addDistrict} from './district.js'
import {addInterior} from './interior.js'
import {lane,wave,gates} from './course.js'
const colors=[0xff503c,0x32ffdd],white=0xfff6ce,gold=0xffdd55,navy=0x132432
export async function init(read,me,{capture=false,quality='auto'}={}){
 const probe=document.createElement('canvas').getContext('webgl2')
 if(!probe)throw new Error('WebGL 2 is unavailable')
 const ext=probe.getExtension('WEBGL_debug_renderer_info')
 const software=ext&&/swiftshader|llvmpipe|software/i.test(probe.getParameter(ext.UNMASKED_RENDERER_WEBGL))
 const low=quality==='low'||!capture&&(software||(navigator.deviceMemory||8)<=4||matchMedia('(pointer:coarse)').matches)
 probe.getExtension('WEBGL_lose_context')?.loseContext()
 const renderer=new T.WebGLRenderer({antialias:!low,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=!low;renderer.shadowMap.type=low?T.BasicShadowMap:T.PCFShadowMap
 renderer.domElement.style.visibility='hidden';document.body.prepend(renderer.domElement)
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.08,650)
 function resize(){renderer.setPixelRatio(capture?1:low?(software?.71:1):Math.min(1.5,devicePixelRatio,Math.sqrt(2400000/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 resize();window.addEventListener('resize',resize)
 const sun=new T.DirectionalLight(0xffcc98,2.7),ambient=new T.HemisphereLight(0xffdede,0x7892b7,1.55)
 sun.castShadow=true;sun.shadow.mapSize.set(capture?3072:1536,capture?3072:1536);sun.shadow.normalBias=.018;sun.shadow.bias=-.00008;sun.shadow.radius=1.7
 Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:100})
 scene.add(ambient,sun,sun.target)
 // TextureLoader clones share the source image but retain independent UVs.
 const textureLoader=new T.TextureLoader(),sources=new Map()
 const load=textureLoader.load.bind(textureLoader)
 textureLoader.load=(path,...args)=>{
  const source=sources.get(path)
  if(source&&!args.length)return source.clone()
  const t=load(path,...args)
  if(!args.length)sources.set(path,t)
  return t
 }
 // Keep the HDR sky for reflections. The sun disc is represented by the
 // shadow-casting key, so cap its radiance before PMREM to avoid double light.
 const hdr=renderer.extensions.has('EXT_color_buffer_float')&&renderer.extensions.has('OES_texture_float_linear')
 const sky=hdr?await new HDRLoader().loadAsync('/art/finishes/kloofendal.hdr').catch(()=>null):null
 if(sky){
  const data=sky.image.data,ceiling=T.DataUtils.toHalfFloat(9)
  for(let i=0;i<data.length;i++)if(data[i]>ceiling)data[i]=ceiling
 }
 const env=sky||await textureLoader.loadAsync('/art/finishes/qwantani_sunset_puresky-tonemapped.jpg')
 if(!sky)env.colorSpace=T.SRGBColorSpace
 env.mapping=T.EquirectangularReflectionMapping
 scene.environment=env;scene.background=env
 scene.backgroundRotation.y=scene.environmentRotation.y=sky?.06:-2.4
 scene.fog=new T.FogExp2(0xe5cbbc,.0036)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1
 const sunset=new T.Color(0xffab73),haze=new T.Color(0xf1c6ae)
 const lightDirection=new T.Vector3(21,24,13),right=new T.Vector3(13,0,-21).normalize()
 const up=new T.Vector3().crossVectors(lightDirection,right).normalize()
 const texel=44/sun.shadow.mapSize.x
 function positionSun(center){
  const pos=sun.target.position.copy(center)
  for(const axis of [right,up]){
   const d=pos.dot(axis)
   pos.addScaledVector(axis,Math.round(d/texel)*texel-d)
  }
  sun.position.copy(pos).add(lightDirection)
 }
 const v3=new T.Vector3()
 const smooth=T.MathUtils.damp,limit=T.MathUtils.clamp
 const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
 let view=0
 const orbit=orbitControls(renderer.domElement,read,()=>me)
 const cycle=()=>{if(orbit.active){orbit.reset();view=0;return}const r=read();view=(view+1)%(r?.roam&&!r.players[me]?.seat?4:3)}
 window.addEventListener('cycleview',cycle)
 window.addEventListener('keydown',e=>{if(e.code==='KeyC'&&!e.repeat&&read()&&read().stage!=='lobby'&&!document.querySelector('dialog[open]')&&e.target.tagName!=='INPUT')cycle()})
 const cube=new T.BoxGeometry(),mats=new Map(),groups=new Map(),tmp=new T.Object3D()
 function mat(c,lit=true){
  if(c.isMaterial)return c
  const id=c+'_'+lit
  if(!mats.has(id))mats.set(id,lit?new T.MeshStandardMaterial({color:c}):new T.MeshBasicMaterial({color:c}))
  return mats.get(id)
 }
 function mesh(parent,g,m,x=0,y=0,z=0){
  const a=new T.Mesh(g,m);a.position.set(x,y,z);parent.add(a);a.castShadow=a.receiveShadow=true;return a
 }
 function box(x,y,s,w,h,d,c,ang=0,lit=true){
  const m=mat(c,lit)
  if(!groups.has(m))groups.set(m,[])
  tmp.position.set(x,y,-s);tmp.scale.set(w,h,d);tmp.rotation.set(0,-ang,0);tmp.updateMatrix();groups.get(m).push(tmp.matrix.clone())
 }
 function part(parent,x,y,z,w,h,d,c,lit=true){const a=mesh(parent,cube,mat(c,lit),x,y,z);a.scale.set(w,h,d);return a}
 function texture(name,u,v,normal=false){
  const t=textureLoader.load('/art/'+name+(normal?'-normal':'')+'.jpg')
  if(!normal)t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=4;return t
 }
 const cache=new Map()
 function surface(name,u,v){
  const id=[name,u,v].join('/')
  if(cache.has(id))return cache.get(id)
  const tex=kind=>{
   const t=textureLoader.load('/art/finishes/'+name+'-'+kind+'.jpg')
   t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=low?2:8
   if(kind==='Diffuse')t.colorSpace=T.SRGBColorSpace
   return t
  }
  const road=name==='asphalt_02'
  const m=new T.MeshStandardMaterial({map:tex('Diffuse'),normalMap:tex('nor_gl'),
   normalScale:new T.Vector2(.62,.62),roughnessMap:tex('arm'),roughness:road?.78:.5})
  m.aoMap=m.roughnessMap;m.aoMapIntensity=.7
  cache.set(id,m);return m
 }
 const water=new T.MeshStandardMaterial({map:texture('water',28,42),color:0x46a4af,normalMap:texture('water',24,36,true),normalScale:new T.Vector2(.67,.7),roughness:.28,metalness:.13,envMapIntensity:.55})
 const sheet=new T.PlaneGeometry(240,246,low?52:160,low?74:220)
 // Concentrate the existing mesh at the launch ramp. The same height
 // function drives the hull and the water here, even on integrated graphics.
 const grid=sheet.attributes.position
 for(let i=0;i<grid.count;i++){
  const x=grid.getX(i)/120,v=(grid.getY(i)+123)/246
  grid.setXY(i,120*x*(.33+.67*x*x),246*v*(.38+.62*v)-123)
 }
 const mirror=!low&&renderer.extensions.has('EXT_color_buffer_float')
 const sea=mirror?new Water(sheet,{textureWidth:capture?1024:512,textureHeight:capture?1024:512,
  waterNormals:water.normalMap,distortionScale:3.8,waterColor:0x00869e,sunColor:0xffdeb1,
  sunDirection:lightDirection.clone().normalize(),fog:true}):new T.Mesh(sheet,water)
 if(mirror)sea.material.uniforms.size.value=6.2
 sea.position.set(0,-.72,-347);scene.add(sea)
 sea.rotation.x=-Math.PI/2;sea.castShadow=false
 box(0,-.31,5.5,17,.62,17,surface('terrazzo_tiles',5,5))
 box(0,-.32,19,48,.638,10,surface('marble_01',13,3))
 // Continuous UVs on the S bend avoid restarting the asphalt at every metre.
 const street=new T.PlaneGeometry(17,202,4,404)
 street.rotateX(-Math.PI/2);street.translate(0,0,-125)
 const pos=street.attributes.position
 for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)+lane(-pos.getZ(i)))
 street.computeVertexNormals()
 const road=mesh(scene,street,surface('asphalt_02',3,34));road.castShadow=false
 const streetLight=coatStreet(road.material,low,textureLoader)
 const padLights=[-1,1].map(side=>{
  const glow=new T.PointLight(side<0?colors[0]:colors[1],3,5,1.5)
  glow.position.set(2*side,.68,-12);scene.add(glow);return glow
 })
 const {concrete:curb}=createMasonry(textureLoader,low)
 terminatePaint(road.material)
 const showQuay=addQuay({scene,box,curb,low})
 function sign(label,x,y,s,w,h,color='#fff4c5'){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192
  const g=canvas.getContext('2d');g.textAlign='center';g.fillStyle=color;g.shadowColor=color;g.shadowBlur=15;g.font='bold 136px sans-serif';g.fillText(label,512,146,976)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  mesh(scene,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true}),x,y,-s).castShadow=false
 }
 const court=addCourt(scene,low)
 const {doors,update:bankUpdate,group:lobby}=addInterior({scene,low,box,mesh,mat,sign,surface,loader:textureLoader})
 const forecourt=addApproach(scene,low,textureLoader)
 const atmosphere=coastline(scene,textureLoader,low)
 const district=addDistrict({scene,low,loader:textureLoader,box,mesh,mat,sign,lane})
 for(const [m,items] of groups){
  const inst=new T.InstancedMesh(cube,m,items.length)
  items.forEach((a,i)=>inst.setMatrixAt(i,a));inst.castShadow=!low&&!m.isMeshBasicMaterial;inst.receiveShadow=!m.isMeshBasicMaterial;scene.add(inst)
 }
 const loader=new GLTFLoader()
 const models=await Promise.all(['runner','runner-teal','coupe','launch'].map(name=>loader.loadAsync('/art/'+name+'.glb')))
 for(const m of models){
  m.scene.traverse(n=>{if(n.isMesh)n.castShadow=n.receiveShadow=true})
  m.scene.renderOrder=-1
  scene.add(m.scene)
 }
 const car=models[2].scene,wheels=['FL','FR','RL','RR'].map(s=>car.getObjectByName('Wheel'+s))
 const npcModel={scene:clone(models[1].scene),animations:models[1].animations}
 const people=models.slice(0,2).map((model,i)=>{
  const runner=createRunner(model,i)
  runner.ground=new T.Vector3();runner.facing=0
  runner.pose=setupPose(runner.body,i)
  runner.head=runner.body.getObjectByName('Head');runner.neckTurn=0
  return runner
 })
 const keyLight=new T.DirectionalLight(0xffe2c7,1.5)
 scene.add(keyLight,keyLight.target)
 function ring(x,s,r,color){
  const a=mesh(scene,new T.TorusGeometry(r,.075,8,64),mat(color,false),x,.11,-s)
  a.rotation.x=Math.PI/2;return a
 }
 const pads=colors.map((c,i)=>ring(i?2:-2,12,1.8,c)),exit=ring(0,26,3.4,gold)
 const drones=colors.map((c,i)=>{
  const g=new T.Group();scene.add(g)
  const outer=new T.MeshStandardMaterial({color:0x253241,metalness:.68,roughness:.26})
  const enamel=new T.MeshStandardMaterial({color:0xeddab6,metalness:.28,roughness:.4})
  const led=mat(0xff3450,false)
  const body=mesh(g,new T.SphereGeometry(1,24,14),outer)
  body.scale.set(.47,.31,.38)
  const hood=mesh(g,new T.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2),enamel,0,.05,0)
  hood.scale.set(.48,.28,.39)
  mesh(g,new T.CylinderGeometry(.19,.15,.16,24),outer,0,-.035,.37).rotation.x=Math.PI/2
  mesh(g,new T.TorusGeometry(.138,.024,6,24),led,0,-.035,.455)
  mesh(g,new T.SphereGeometry(.085,12,8),mat(0xff9481,false),0,-.035,.454)
  const fans=[]
  for(const k of [-1,1]){
   part(g,0,.045,k*.2,1.24,.078,.115,outer)
   const rotor=mesh(g,new T.TorusGeometry(.33,.036,6,24),outer,k*.75,.04,0)
   rotor.rotation.x=Math.PI/2
   mesh(g,new T.TorusGeometry(.333,.013,6,24),led,k*.75,.064,0).rotation.x=Math.PI/2
   mesh(g,new T.CylinderGeometry(.072,.065,.17,12),enamel,k*.75,.05,0)
   fans.push(part(g,k*.75,.13,0,.58,.022,.054,outer))
  }
  g.userData.fans=fans
  return g
 })
 const beams=colors.map(c=>mesh(scene,new T.CylinderGeometry(.045,.045,1,8),mat(c,false)))
 const boat=models[3].scene
 const foam=new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({color:0xf0ffff,transparent:true,opacity:.58,depthWrite:false,side:T.DoubleSide}),180)
 foam.frustumCulled=false;scene.add(foam)
 const track=[]
 const spriteCanvas=document.createElement('canvas');spriteCanvas.width=spriteCanvas.height=128
 const bg=spriteCanvas.getContext('2d'),fade=bg.createRadialGradient(64,64,0,64,64,64)
 fade.addColorStop(0,'white');fade.addColorStop(.38,'#ffffffb0');fade.addColorStop(1,'#ffffff00')
 bg.fillStyle=fade;bg.fillRect(0,0,128,128)
 const feather=new T.CanvasTexture(spriteCanvas)
 foam.material.map=feather
 function shade(w,d){
  const o=mesh(scene,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:feather,color:0x100e16,transparent:true,opacity:.85,depthWrite:false}))
  o.rotation.x=-Math.PI/2;o.castShadow=o.receiveShadow=false;return o
 }
 // Retain only nearby parked vehicles in the draw list. Share meshes and textures.
 const parked=[],bays=parkedBodies({})
 for(const {side:k,parking} of pavements)for(const s of parking){
  const a=Math.atan(lane(s+.5)-lane(s-.5))
  const group=new T.Group(),copy=car.clone()
  copy.traverse(m=>{if(m.isMesh)m.castShadow=false})
  copy.renderOrder=0;group.add(copy);group.rotation.y=-a+(k===1?Math.PI:0)
  group.position.set(lane(s)+k*parkingOffset,surfaceHeight(lane(s)+k*parkingOffset,s)+.011,-s)
  const sh=shade(3.8,7);sh.position.y=.016;group.add(sh)
  scene.add(group);parked.push(group)
 }
 const normalAxis=new T.Vector3(0,0,1),slopeNormal=new T.Vector3()
 const foot=people.map(()=>shade(1.6,1.3)),under=shade(4.6,7.5)
 const spray=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:feather,transparent:true,opacity:.55,depthWrite:false,color:0xf7dbac}),32)
 spray.frustumCulled=false;scene.add(spray)
 const lamps=[-1,1].map(side=>{
  const glow=new T.Sprite(new T.SpriteMaterial({map:feather,color:0xff381b,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
  glow.position.set(.71*side,.63,-2.32);car.add(glow);return glow
 })
 const patrol=car.clone()
 patrol.name='Biscayne • picture car';patrol.visible=false;scene.add(patrol)
 const cueRoute=stageRoute(scene,patrol,shade)
 const blockers=[...parked,patrol],walkBlockers=[...blockers,car]
 const boomFocus=new T.Vector3()
 lacquer(car.getObjectByName("Body"),streetLight.coast,textureLoader)
 detailWheels(wheels,low)
 const fleet=finishFleet({car,parked,boat,low,coast:streetLight.coast,loader:textureLoader,patrol})
 // Anticipate a step up before the supporting foot reaches a square curb.
 // On a dropped crossing, follow the physical ramp instead.
 function stepHeight(x,s){
  const dx=x-lane(s),edge=Math.abs(dx)-innerCurb
  if(edge>=0||edge<-.38)return surfaceHeight(x,s)
  return surfaceHeight(lane(s)+Math.sign(dx)*(innerCurb+.01),s)*T.MathUtils.smoothstep(edge,-.38,0)
 }
 const updateSpray=setupSpray(scene,low)
 const vehicles=setupVehicles({scene,car,low,props})
 const fleetImpact=setupFleetImpact({parked,patrol,car,low})
 const plunge=setupPlunge(scene,low)
 // Sample the actual model pivots. Fit a plane to the four contact points,
 // then take up the remaining travel independently at each wheel.
 const hubs=wheels.map(w=>w.position.clone()),heights=new Float32Array(4)
 const wheelbase=hubs[0].z-hubs[2].z
 const frontTrack=hubs[0].x-hubs[1].x,rearTrack=hubs[2].x-hubs[3].x
 function suspension(angle){
  const sn=Math.sin(angle),cs=Math.cos(angle)
  for(let i=0;i<4;i++){
   const {x,z}=hubs[i]
   heights[i]=surfaceHeight(car.position.x-x*cs+z*sn,-car.position.z+x*sn+z*cs)
  }
  const [fl,fr,rl,rr]=heights
  const slope=(fl+fr-rl-rr)*.5/wheelbase
  const bank=((fl-fr)/frontTrack+(rl-rr)/rearTrack)*.5
  const base=(fl+fr)*.5-hubs[0].z*slope
  car.position.y+=base
  car.rotation.x-=Math.atan(slope)
  car.rotation.z+=Math.atan(bank)
  const cp=Math.cos(car.rotation.x),sp=Math.sin(car.rotation.x)
  const cr=Math.cos(car.rotation.z),sr=Math.sin(car.rotation.z)
  for(let i=0;i<4;i++){
   const {x,y,z}=hubs[i]
   wheels[i].position.y=(y+heights[i]-car.position.y+z*sp-x*sr*cp)/(cp*cr)
  }
  return base
 }
 let bodyPitch=0,bodyRoll=0,previousFloor=0
 const boarding=setupBoarding({scene,people,car,low,models,npcModel})
 const cast=setupCast({scene,models,people,low,shade})
 const objects=setupFixtures({scene,low})
 const bursts=setupBursts({scene,low,cam,people})
 const wrists=people.map(()=>new T.Vector3())
 const focusPoint=new T.Vector3(),lookPoint=new T.Vector3(),doorPoint=new T.Vector3()
 let boardingLast=false,seatBlend=0
 const hoops=gates.map(([s,x])=>{
  const a=mesh(scene,new T.TorusGeometry(8,.075,8,72),mat(gold,false),x,-.7,-s)
  for(const k of [-1,1]){
   mesh(a,new T.CylinderGeometry(.48,.66,2.8,12),mat(colors[0]),k*8,0,0)
   part(a,k*8,1.4,0,.55,.6,.55,white,false)
  }
  return a
 })
 const markers=document.getElementById('markers')
 const labels=Array.from({length:10},()=>markers.appendChild(document.createElement('span')))
 function label(i,point,text,color){
  const el=labels[i],v=point.clone().project(cam)
  el.hidden=v.z>1||v.z< -1
  el.style.left=(v.x*.5+.5)*100+'%';el.style.top=(.5-v.y*.5)*100+'%';el.textContent=text;el.style.color=color
 }
 let bankPan=0,waterClock=0
 let lastRun,last=performance.now(),stage='',elapsed=0,angle=0
 function frame(now){
  if(!capture)requestAnimationFrame(frame)
  const r=read()
  if(!capture&&software&&now-last<85&&stage===r?.stage)return
  if(!r||r.stage==='lobby'||r.paused||r.stage==='won'||r.stage==='lost'){last=now;return}
  const dt=Math.min(.1,(now-last)/1000);last=now
  if(stage==='sail'&&r.stage!=='sail'){
   const attr=sea.geometry.attributes.position
   for(let i=0;i<attr.count;i++)attr.setZ(i,0)
   attr.needsUpdate=true
   if(mirror)sea.material.uniforms.time.value=0
   else{sea.geometry.computeVertexNormals();water.normalMap.offset.set(0,0)}
  }
  const launching=stage==='drive'&&r.stage==='sail'&&lastRun===r.run
  const changed=stage!==r.stage||lastRun!==r.run;stage=r.stage
  if(lastRun!==r.run||changed&&stage==='vault'){orbit.reset();lastRun=r.run}
  const self=r.players[me],transition=self.board
  const viewerS=view===3?80:r.roam&&!self.seat?self.s:r.ride.s
  const justSeated=boardingLast&&!transition&&self.seat
  if(justSeated)seatBlend=1
  else seatBlend=Math.max(0,seatBlend-dt*2.5)
  if(transition&&!boardingLast)orbit.reset()
  if(view===3&&(!r.roam||self.seat||transition||self.moving||self.jump||orbit.active))view=0
  boardingLast=!!transition
  const mix=changed?1:1-Math.exp(-dt*16),sail=stage==='sail',drive=stage==='drive',ride=(r.roam?self.seat:sail||drive)&&!transition,c=r.ride
  elapsed+=(r.t-elapsed)*mix
  sea.visible=sail||viewerS>160
  const phase=sail?.58+.42*(c.s-230)/175:drive?.2+.38*(c.s-26)/200:Math.min(.2,elapsed*.01)
  const skyPhase=r.roam?.5-.5*Math.cos(elapsed*.026):phase
  const daylight=.78+.22*Math.abs(skyPhase*2-1)
  // Continue natural motion between snapshots, retaining a calmer sea for
  // reduced motion and the shared physical wave time while afloat.
  const rate=reduceMotion?.26:1
  waterClock=changed?elapsed*rate:waterClock+dt*rate
  waterClock+=limit(elapsed*rate-waterClock,-dt*.4,dt*.4)
  atmosphere(waterClock,skyPhase,stage!=='vault'&&stage!=='entry'&&viewerS<246)
  district.userData.wind?.(elapsed)
  scene.environmentIntensity=(sky?.71:.98)*daylight
  const outside=r.roam||ride||stage==='exit'
  // Lower the key towards evening. Keep the shadow grid and specular
  // highlight aligned with the same direction as the reflected sky.
  const altitude=outside?29-15*skyPhase:24
  lightDirection.y=altitude
  up.crossVectors(lightDirection,right).normalize()
  if(mirror)sea.material.uniforms.sunDirection.value.copy(lightDirection).normalize()
  sun.intensity=(outside?3.72-.64*skyPhase:3.3)*daylight
  ambient.intensity=(outside?.33:.38)*daylight
  sun.color.set(0xffefd9).lerp(sunset,skyPhase);ambient.color.set(0xdbeaff)
  scene.fog.color.set(0xcde1ec).lerp(haze,skyPhase)
  scene.fog.density=.0031+.0008*skyPhase
  bankUpdate?.(r,elapsed,dt);forecourt(r,dt)
  court(r,elapsed,viewerS)
  if(r.roam)lobby.visible=false
  padLights.forEach((light,i)=>{light.intensity=stage==='vault'?(r.players[i].pad?7:3):0})
  district.visible=stage!=='vault'&&stage!=='entry'
  // Keep the whole waterfront together during the handoff to the launch.
  const lookingBack=(sail||!!c.water)&&cam.getWorldDirection(v3).z>-.3
  road.visible=district.visible&&(viewerS<265||lookingBack)
  showQuay(road.visible,r.roam,r)
  district.userData.setDistance?.(viewerS,lookingBack)
  for(const [i,g] of doors.entries())g.position.x+=((i?1:-1)*(stage==='vault'?2.6:7.9)-g.position.x)*(changed&&stage==='vault'?1:Math.min(1,dt*4))
  car.visible=!sail&&stage!=='vault'&&stage!=='entry';boat.visible=sail;exit.visible=stage==='exit'
  for(const [i,b] of r.bots.entries()){
   const d=drones[i];d.visible=stage==='vault'&&b.hp>0;d.position.set(b.x,2.4+Math.sin(elapsed*3+i)*.32,-b.s);d.rotation.z=.13*Math.sin(elapsed*4);d.rotation.x=.24
   d.userData.fans.forEach((fan,j)=>fan.rotation.y=elapsed*(j?45:-45))
  }
  const traffic=r.roam?[r.ride,r.patrol,...bays.map((b,i)=>r.parked?.[i]??b)]:null
  for(const [i,p] of r.players.entries()){
   const {body,mixer}=people[i]
   body.visible=!(r.roam&&p.ai)&&(!p.seat||sail||!!p.board)
   const actor=people[i]
   const v=p.vault
   actor.ground.lerp(v3.set(p.x,.014,-p.s),changed||v||actor.vaulting?1:!p.moving?mix:1-Math.exp(-dt*12))
   actor.vaulting=!!v
   if(r.roam&&!v&&!p.ingress&&!p.board&&!p.seat&&!clearPoint(r,{x:actor.ground.x,s:-actor.ground.z},p,traffic))actor.ground.copy(v3)
   const ground=v?T.MathUtils.lerp(stepHeight(v.x,v.s),stepHeight(v.ex,v.es),T.MathUtils.smoothstep(p.jump,.14,.82)):stepHeight(actor.ground.x,-actor.ground.z)
   actor.ground.y=.014+(r.roam?ground:0)
   body.position.copy(actor.ground)
   // Animation and foot planting work in a local, level ground frame.
   body.position.y=.014
   const facing=Math.PI-(v?.a??p.a)
   actor.facing+=Math.atan2(Math.sin(facing-actor.facing),Math.cos(facing-actor.facing))*(changed||v?1:1-Math.exp(-dt*14))
   body.rotation.set(0,actor.facing,0)
   if(people[i].neckTurn)people[i].head.rotateY(-people[i].neckTurn)
   mixer.update(dt)
   people[i].update(dt,p,elapsed)
   const wrist=people[i].pose(dt,p,elapsed,stage)
   people[i].neckTurn=i===me?orbit.head:0
   if(people[i].neckTurn)people[i].head.rotateY(orbit.head)
   pads[i].visible=stage==='vault';pads[i].material=mat(p.pad?white:colors[i],false)
   wrists[i].copy(wrist);wrists[i].y+=actor.ground.y-.014
   const beam=beams[i];beam.visible=!r.roam&&!!p.fire&&r.t-p.fire<.14
   if(beam.visible){
    const from=wrist.clone(),to=drones[p.target].position
    beam.position.copy(from).lerp(to,.5);beam.scale.y=from.distanceTo(to);beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize())
   }
  }

  const vehicle=sail?boat:car
  for(const o of parked){
   const distance=Math.abs(viewerS+o.position.z)
   o.visible=car.visible&&distance<(low?24:42)
   if(o.visible)o.children[0].getObjectByName("Body").castShadow=distance<16
  }
  const floating=!!c.water
  const jump=changed||Math.abs(vehicle.position.z+c.s)>9
  const blend=jump?1:mix
  const speed=limit(Math.abs(c.v)/36,0,1),impact=c.impact||0
  // Height is absolute, not an increment to the last suspension sample.
  if(!sail)car.position.y-=previousFloor
  vehicle.position.lerp(v3.set(c.x,sail?wave(c.x,c.s,elapsed)-.72:floating?c.y:drive?(c.heave||0):0,-c.s),blend)
  under.visible=car.visible&&!floating
  for(const lamp of lamps){lamp.scale.set((c.accel||0)<-4?1.12:.52,.36,1);lamp.material.opacity=(c.accel||0)<-4?.95:.45}
  angle=jump?c.a:angle+Math.atan2(Math.sin(c.a-angle),Math.cos(c.a-angle))*blend
  streetLight.update(car,angle,(c.accel||0)<-4)
  vehicle.rotation.order='YXZ';vehicle.rotation.y=(sail?0:Math.PI)-angle
  bodyRoll=smooth(bodyRoll,limit(sail?(c.yaw||0)*speed*-.29:c.roll||0,-.24,.24),8,dt)
  bodyPitch=smooth(bodyPitch,(drive||floating)?(c.pitch||0):0,10,dt)
  vehicle.rotation.z=bodyRoll
  car.rotation.x=bodyPitch
  const floorY=!floating&&(r.roam||drive)?suspension(angle):0
  if(!sail)previousFloor=floorY
  if(floating||!r.roam&&!drive)for(let i=0;i<4;i++)wheels[i].position.y=hubs[i].y
  under.position.set(car.position.x,.03+floorY,car.position.z)
  under.quaternion.copy(car.quaternion);under.rotateX(-Math.PI/2)
  if(drive){
   wheels.forEach((w,i)=>{if(w){w.rotation.order='YXZ';w.rotation.x+=c.v*dt/(i<2?.382:.402);if(i<2)w.rotation.y=-(c.steer||0)*.4}})
  }
  updateSpray(r,dt,car)
  plunge(r,dt,car)
  foam.visible=sail; spray.visible=ride&&!floating&&impact>.02&&c.contact!=='barrier'&&c.contact!=='curb'
  spray.material.color.set(sail?0xc6f7ff:0xf7dbac)
  if(spray.visible){
   for(let i=0;i<32;i++){
    const age=(elapsed*2+i*.618)%1
    const hit=!sail&&c.hit&&r.t-c.hit.time<.48?c.hit:null
    const x=hit?hit.x:vehicle.position.x+(c.hitSide||1)*(sail?1.45:.94)
    tmp.position.set(x+Math.sin(i*12)*age*.82,(sail?-.54:floorY+.12)+age*(.5+i%5*.21),(hit?-hit.s:vehicle.position.z)+age*(hit?Math.cos(i*13):2+speed*6))
    tmp.quaternion.copy(cam.quaternion);tmp.scale.setScalar((.35+age)*Math.sqrt(impact));tmp.updateMatrix();spray.setMatrixAt(i,tmp.matrix)
   }
   spray.instanceMatrix.needsUpdate=true
  }
  hoops.forEach((a,i)=>{a.visible=sail&&i>=r.gate;a.material=mat(i===r.gate?gold:colors[1],false)})
  if(sail||sea.visible&&r.roam){
   const attr=sea.geometry.attributes.position
   // Only the near rows can be seen from the street. Avoid updating the
   // whole 246 metre channel or disturbing the boat simulation.
   const limitS=sail?Infinity:Math.max(268,c.s+22)
   for(let i=attr.count-1;i>=0;i--){
    const s=347+attr.getY(i),x=attr.getX(i)
    if(s>limitS)break
    attr.setZ(i,wave(x,s,elapsed)+(floating?displacement(x,s,r):0))
   }
   attr.needsUpdate=true;if(!mirror)sea.geometry.computeVertexNormals()
   if(mirror)sea.material.uniforms.time.value=elapsed*.45
   else water.normalMap.offset.set(elapsed*.027,elapsed*.066)
  }
  if(sail){
   boat.rotation.x=(wave(c.x,c.s+2,elapsed)-wave(c.x,c.s-2,elapsed))/4+speed*.06
   boat.updateMatrixWorld()
   if(jump)track.length=0
   const stern=v3.set(0,0,3.45).applyMatrix4(boat.matrixWorld)
   if(!track.length)track.unshift(stern.clone())
   else{
    const previous=track[0],dist=stern.distanceTo(previous)
    const count=Math.min(40,Math.floor(dist/.34))
    for(let j=1;j<=count;j++)track.unshift(previous.clone().lerp(stern,j/count))
   }
   if(track.length>90)track.length=90
   foam.count=track.length*2
   track.forEach((point,i)=>{
    const f=i/90
    for(let side=0;side<2;side++){
     const x=point.x+(side?1:-1)*(.58+f*6+.27*Math.sin(i*7+elapsed*6))
     tmp.position.set(x,wave(x,-point.z,elapsed)-.66+.08*Math.sin(i+elapsed*15),point.z)
     tmp.rotation.set(-Math.PI/2+.08*Math.sin(i),angle*.4,i*.63);tmp.scale.set(.74+f*1.8,1.32+f*.7,1).multiplyScalar((1-f)*Math.min(1,speed*4))
     tmp.updateMatrix();foam.setMatrixAt(2*i+side,tmp.matrix)
    }
   })
   foam.instanceMatrix.needsUpdate=true
   people.forEach(({body},i)=>{
    body.position.set(i===r.driver?.55:-.55,.18,.06).applyMatrix4(boat.matrixWorld)
    body.quaternion.copy(boat.quaternion);body.rotateY(Math.PI)
   })
  }
  const pursuit=cueRoute(r,dt)
  fleet(elapsed,pursuit&&!reduceMotion)
  fleetImpact(r,dt)
  vehicles(r,dt)
  boarding(r,dt)
  if(r.roam)for(const [i,p] of r.players.entries()){
   if(p.board?.t>0||p.seat)continue
   const b=people[i].body
   b.position.y+=p.vault?people[i].ground.y-.014:stepHeight(b.position.x,-b.position.z)
  }
  // The tinted shell is opaque when both doors close. Preserve active
  // seating poses but skip the two fully occluded skinned meshes.
  if(!sail&&!car.userData.impactCabin&&!r.players.some(p=>p.board?.t>0))people.forEach(({body},i)=>{
   if(r.players[i].seat)body.visible=false
  })
  cast(r,dt,me)
  if(r.bursts?.length)people.forEach((actor,i)=>actor.pose.wrist(wrists[i]))
  objects(r,dt,me)
  foot.forEach((o,i)=>{
   const p=r.players[i],b=people[i].body
   o.visible=b.visible&&!p.seat&&!sail
   o.position.set(b.position.x,.025+(r.roam?surfaceHeight(b.position.x,-b.position.z):0),b.position.z)
   // Let the soft shadow meet the sand on both sides of the slope.
   const x=b.position.x,s=-b.position.z
   if(r.roam&&x>lane(s)+13.5){
    const dx=surfaceHeight(x-.25,s)-surfaceHeight(x+.25,s)
    const dz=surfaceHeight(x,s+.25)-surfaceHeight(x,s-.25)
    o.quaternion.setFromUnitVectors(normalAxis,slopeNormal.set(dx,.5,dz).normalize())
   }else o.rotation.set(-Math.PI/2,0,0)
   const lift=p.jump?people[i].pose.air||0:0
   o.scale.set(1.04+lift*.17,.89+lift*.22,1)
   o.material.opacity=(low?.79:.68)*(1-lift*.74)
  })
  const center=focusPoint.copy(ride?vehicle.position:people[me].ground)
  if(self.jump&&!reduceMotion)center.y+=(self.vault?.16:.11)*(people[me].pose.air||0)
  // Keep the nearby coupe in view without changing the walking axes.
  if(!ride&&r.roam&&!transition&&!orbit.active){
   const near=1-T.MathUtils.smoothstep(center.distanceTo(car.position),3.7,7.5)
   center.lerp(car.position,.38*near)
  }
  if(floating&&ride)center.y=Math.max(-.52,center.y)
  const narrow=limit(1/cam.aspect-1,0,1.45)
  const kick=reduceMotion||!ride?0:impact
  const lookAhead=ride&&!sail&&!reduceMotion?limit((c.yaw||0)*speed*.15,-.105,.105):0
  // A southbound runner otherwise backs the lens into the closed doors.
  // Ease the unattended camera around the shoulder, leaving free orbit alone.
  const courtApproach=r.roam&&!ride&&!orbit.active&&Math.abs(self.x)>7.8&&Math.abs(self.x)<13.1
  const targetPan=courtApproach?(self.x<0?-1:1)*Math.PI*(1-T.MathUtils.smoothstep(self.s,25.65,28.6)):0
  bankPan=changed||reduceMotion?targetPan:smooth(bankPan,targetPan,6,dt)
  orbit.setRestHeading(bankPan)
  const aim=ride?angle*(r.roam?1:.62)+lookAhead:bankPan
  const boom=ride?(sail?9.45:7.05)+narrow*2.75+(view===1?3.7:view===2?-1.1:0):4.6+narrow*3.75+(view===1?1.45:view===2?-1.15:0)
  const rise=ride?(sail?3.65:2.64)+(view===1?2.35:view===2?-.65:0):view===1?4:2.34
  const shoulder=view===2?(ride?2.32:.83):0
  const companion=people[1-me].body.position
  const portraitBias=ride||r.roam?0:limit(narrow*.42,0,.48)*limit(1-Math.abs(companion.z-center.z)/9,0,1)
  const framingX=center.x+limit(companion.x-center.x,-5,5)*portraitBias
  // The Gallery has a palm just behind the fence. Ease the default
  // shoulder past the trunk before the supporting hand reaches the rail.
  const reveal=courtApproach&&self.x<0?T.MathUtils.smoothstep(Math.abs(bankPan),2.42,3.13)*T.MathUtils.smoothstep(self.s,21,24):0
  const dolly=self.x< -10.25?-12.63:-8.62
  const targetX=T.MathUtils.lerp(framingX-Math.sin(aim)*boom+Math.cos(aim)*shoulder,dolly,reveal)
  const targetZ=center.z+Math.cos(aim)*boom+Math.sin(aim)*shoulder
  const damping=(jump&&!justSeated&&!boardingLast&&!launching)||orbit.active?1:1-Math.exp(-dt*(seatBlend>0?7:ride?12:19))
  cam.position.lerp(v3.set(targetX,center.y+rise+kick*Math.sin(elapsed*51)*.095,targetZ),damping)
  // Keep the lens out of the vault jamb while the runner passes through.
  if(!ride&&!r.roam){
   if(center.z<-18&&cam.position.z>-20.5)cam.position.z=Math.min(cam.position.z,-13.9)
   cam.position.x=limit(cam.position.x,-7.92,7.92)
   if(cam.position.z<-12&&cam.position.z>-20.5)cam.position.x=limit(cam.position.x,-4.45,4.45)
  }
  // The lens starts above the quay and follows the hull as it clears the slip.
  if(sail&&c.s<244)cam.position.y=Math.max(cam.position.y,3.2-(c.s-230)*.07)
  const focus=ride&&floating?1.6:ride?7-6*T.MathUtils.smoothstep(seatBlend,0,1):3.6
  lookPoint.set(framingX+Math.sin(aim)*focus,center.y+(ride?(sail?.97:.76):1.2),center.z-Math.cos(aim)*focus)
  if(transition&&!orbit.active&&!reduceMotion){
   const {side,t,kind}=transition
   const taking=kind==='take',ease=T.MathUtils.smoothstep
   // Follow the hand out to the door edge, widen for the departing
   // motorist, then ease back behind the chassis for the seated shot.
   const alpha=ease(t,0,taking?.15:.21)*(1-ease(t,taking?.79:.74,1))
   const catchStep=taking?ease(t,.23,.475)*(1-ease(t,.52,.83)):0
   const target=taking?1.18+.46*catchStep:.93
   const radius=(taking?5.15+1.04*catchStep:5.36)+narrow*2.64
   const yaw=angle-side*(1.02+.27*ease(t,0,.72))
   doorPoint.set(car.position.x-Math.sin(yaw)*radius,1.91+floorY+narrow+.47*catchStep,car.position.z+Math.cos(yaw)*radius)
   cam.position.lerp(doorPoint,alpha)
   lookPoint.lerp(doorPoint.set(car.position.x+side*target*Math.cos(angle)-.28*Math.sin(angle),.99+floorY-.15*catchStep,car.position.z+side*target*Math.sin(angle)+.28*Math.cos(angle)),alpha)
  }
  cam.lookAt(lookPoint)
  cam.rotateZ(reduceMotion||!ride?0:limit(-(c.yaw||0)*.026*speed,-.032,.032)+kick*.018*Math.sin(elapsed*42))
  const fov=ride?55+(reduceMotion?0:speed*6+(c.boost?3:0)):62
  cam.fov=smooth(cam.fov,fov,6,dt);const close=orbit.apply(cam,center,r,dt,ride,lookPoint)
  if(floating&&ride){
   cam.position.y=Math.max(cam.position.y,1.45)
   cam.lookAt(lookPoint)
  }else if((r.roam||drive)&&view!==3){
   boomFocus.copy(center);boomFocus.y+=ride?1.02:1.28
   if(transition)boomFocus.set(car.position.x+transition.side*Math.cos(angle),1.05+floorY,car.position.z+transition.side*Math.sin(angle))
   else if(!ride)boomFocus.copy(people[me].ground).y+=1.28
   if(close)boomFocus.copy(lookPoint)
   safeBoom(cam,boomFocus,ride||transition?blockers:walkBlockers,lane,lookPoint,!!r.breach)
  }
  if(view===3){
   cam.position.set(42,1.75,-80)
   cam.lookAt(59,.3,-102)
   cam.fov=60
   center.set(42,0,-80)
  }
  keyLight.intensity=ride?0:close?1.62:transition?1.46:.78
  keyLight.position.copy(center).add(v3.set(3,4,-4))
  keyLight.target.position.copy(center)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  bursts(r,dt,me,wrists)
  positionSun(center)
  labels.forEach(l=>l.hidden=true)
  if(!ride&&!close&&!transition&&view!==3){
   people.forEach(({body},i)=>{if(body.visible&&!r.players[i].seat&&!r.players[i].board)label(i,body.position.clone().add(new T.Vector3(0,2.18,0)),r.players[i].name+(i===me?' • YOU':''),i?'#68ffeb':'#ff937c')})
   drones.forEach((d,i)=>{if(d.visible)label(i+2,d.position.clone().add(new T.Vector3(0,1,0)),r.bots[i].hp+'%','#ff8894')})
   if(stage==='entry'&&!r.entry?.open)for(const [i,x] of [-4,4].entries()){
    const dist=Math.hypot(x-r.players[me].x,-7-r.players[me].s)
    label(2+i,new T.Vector3(x,1.65,7),dist<=2?(r.entry.release?'RELEASE ':'HOLD ')+(document.body.classList.contains('controller')?'△':matchMedia('(pointer:coarse)').matches?'UNLOCK':'E'):(i?'ATRIUM':'GALLERY')+' · '+Math.ceil(dist)+' m',i?'#68ffeb':'#ff937c')
   }
   if(r.roam&&r.challenge?.phase!=='active'){
    if(self.s<59&&!r.entry?.open)for(const [i,x] of [-courtX,courtX].entries()){
     const distance=Math.hypot(x-self.x,readerS-self.s)
     if(self.s>=25||Math.sign(self.x)===Math.sign(x))
      label(2+i,new T.Vector3(x,self.s>25?3.68:2.29,-readerS),(i?'ATRIUM':'GALLERY')+' · '+Math.ceil(distance)+' m',i?'#68ffeb':'#ff937c')
    }
    const coach=r.citizens?.find(p=>p.role==='coach')
    const f=[...(r.objects||[]),coach]
    for(const [n,o] of f.entries())if(o&&Math.hypot(o.x-self.x,o.s-self.s)<11){
     const name=({cart:'CART',cooler:'COOLER',door:'KIOSK',coach:'SPARRING'})[o.kind||o.role]
     const here=self.near===(o.kind||o.role)
     label(5+n,new T.Vector3(o.x,surfaceHeight(o.x,o.s)+(n>=2?2.18:1.35),-o.s),name+(here?(document.body.classList.contains('controller')?'  ○':'  X'):''),here?'#ffe176':'#b8f6ee')
    }
    const prompt=document.body.classList.contains('controller')?'△':matchMedia('(pointer:coarse)').matches?'TAP':'E'
    const action=r.occupant?.state==='seated'?'TAKE WHEEL':r.driver!=null?'RIDE ALONG':'ENTER'
    label(4,car.position.clone().add(new T.Vector3(0,2,0)),self.canEnter?action+'  ·  '+prompt:'COUPE','#ffdd55')
   }
   if(exit.visible)label(4,new T.Vector3(0,2,-26),'BOARD  ·  '+r.players.filter(p=>p.seat).length+'/2','#ffdd55')
  }else if(sail&&!document.getElementById("flash").textContent){
   const [s,x]=gates[r.gate];label(4,new T.Vector3(x,4,-s),Math.max(0,Math.ceil(s-c.s))+' m','#ffeb72')
  }
  const passage=r.roam&&r.entry?.open?T.MathUtils.smoothstep(r.entry.open,.61,.95):
   r.fromStreet&&stage==='vault'?1-T.MathUtils.smoothstep(r.t,0,.46):0
  renderer.domElement.style.opacity=passage>0?String(1-passage):''
  renderer.render(scene,cam)
  renderer.domElement.style.visibility='visible'
 }
 if(!capture)requestAnimationFrame(frame)
 return {frame,renderer,scene,cam,cycle,get heading(){return orbit.active?orbit.heading:this.courtFacing?Math.PI:0},
  get courtFacing(){const r=read();return !!(r?.roam&&!orbit.active&&!r.players[me]?.seat&&r.players[me]?.s<25.59)},setSeat:i=>{me=i}}
}
