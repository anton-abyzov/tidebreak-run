import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'

// Preserve the two neutral skeletons before pose pivots and equipment are
// attached. The crowd shares immutable skin and facial morph buffers.
const templates=new WeakMap()
export function castRunner(model,index,variation){
 const source=templates.get(model)
 const scene=clone(source||model.scene)
 scene.traverse(m=>{
  if(!m.isMesh)return
  m.material=m.material.clone()
  // The iris is animated through UVs, which cannot be shared by two faces.
  if(m.material.name==='Cornea'||!source)m.geometry=m.geometry.clone()
 })
 return createRunner({scene,animations:model.animations},index,{shared:!!source,variation})
}

// Three independent relative shapes in the same bind pose as the face.
// The brow mesh follows the forehead, lashes follow the lid margins and
// the mouth compresses with effort without pulling the lip seam apart.
function expressions(mesh,index){
 const g=mesh.geometry, pos=g.attributes.position
 const [blink,effort,alert]=Array.from({length:3},()=>new T.BufferAttribute(new Float32Array(pos.count*3),3))
 const brow=mesh.material.name==='Brows',lash=mesh.material.name==='Lashes'
 const smooth=T.MathUtils.smoothstep
 for(let i=0;i<pos.count;i++){
  const px=pos.getX(i),py=pos.getY(i),pz=pos.getZ(i),ax=Math.abs(px)
  if(pz<.064)continue
  const x=ax/(index?.105:.103),y=(py-1.539)/.105+5.98,z=(pz-.019)/.105+.6
  if(!brow&&x>=.16&&x<=.48&&z>=1.31){
   const reach=1-smooth(Math.abs(x-.315),.105,.159)
   const w=reach*(1-smooth(Math.abs(y-7.283),.052,.139))
   blink.setXYZ(i,0,(7.263-y)*.105*w,.001*w)
  }
  if(lash)continue
  const front=smooth(pz,.067,.092)
  const upper=brow?1:front*smooth(py,1.679,1.688)*(1-smooth(py,1.694,1.72))
  const inner=1-smooth(ax,.018,.053)
  const cheek=front*(1-smooth(Math.abs(py-1.648),.003,.021))*smooth(ax,.017,.033)
  const lip=front*(1-smooth(Math.abs(py-1.603),.004,.018))*(1-smooth(ax,.018,.033))
  const corner=smooth(ax,.009,.024)*lip
  const browLift=(px>0?1:.76)*upper
  effort.setXYZ(i,-px*.041*upper,
   -.0031*inner*upper+.0018*cheek+.0013*corner-.18*(py-1.603)*lip,
   .0011*cheek+.0006*upper-.0012*lip)
  alert.setXYZ(i,0,.0042*browLift-.0014*corner,.0008*browLift+.0006*lip)
 }
 g.morphAttributes.position=[blink,effort,alert]
 g.morphTargetsRelative=true
 mesh.updateMorphTargets()
 return mesh.morphTargetInfluences
}

// The iris sits beneath an alpha-cut opening in the exported eye. Derive
// a convex optical normal from the eye centre so reflections move across
// the iris continuously when the head rotates.
function eyes(mesh,index){
 const g=mesh.geometry,mat=mesh.material
 const {position,normal}=g.attributes
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
  if(z<.092)continue
  const dx=x-Math.sign(x)*(index?.0323:.0317),dy=y-1.67595,dz=z-.089
  const r=Math.hypot(dx,dy,dz)
  normal.setXYZ(i,dx/r,dy/r,dz/r)
 }
 normal.needsUpdate=true
 mat.roughness=.158
 mat.envMapIntensity=1.29
 mat.customProgramCacheKey=()=>'tide-cornea-v2'
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying float irisHeight;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n irisHeight=position.y-1.67595;')
  shader.fragmentShader='varying float irisHeight;\n'+shader.fragmentShader.replace(
   '#include <map_fragment>',`#include <map_fragment>
    // Upper lid shadow and a warm wet line at the lower margin.
    diffuseColor.rgb*=1.-.51*smoothstep(-.0007,.0053,irisHeight);
    diffuseColor.rgb*=mix(vec3(1.,.78,.73),vec3(1.),smoothstep(-.0056,-.0028,irisHeight));`)
 }
 mesh.castShadow=false
}

// One small periodic height field for the whole cast. R/G hold tangent
// slopes, B holds roughness variation and A holds pore cavity coverage.
let poreTile
function skinTexture(){
 if(poreTile)return poreTile
 const n=256,field=new Float32Array(n*n),rgba=new Uint8Array(n*n*4)
 let seed=92841
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const at=(x,y)=>(y&255)*n+(x&255)
 for(let i=0;i<field.length;i++)field[i]=(random()-.5)*.09
 for(let i=0;i<2350;i++){
  const x=random()*n,y=random()*n,r=.48+random()*.95
  const amplitude=.38+random()*.62,stretch=.63+random()*.62
  for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
   const u=Math.floor(x)+j,v=Math.floor(y)+k
   const d=((u-x)**2+stretch*(v-y)**2)/(r*r)
   field[at(u,v)]+=amplitude*(.19*Math.exp(-d*.4)-Math.exp(-d*1.36))
  }
 }
 const byte=x=>T.MathUtils.clamp(Math.round(x*255),0,255)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y),cavity=Math.max(0,-field[i])
  rgba[i*4]=byte(.5+.52*(field[at(x-1,y)]-field[at(x+1,y)]))
  rgba[i*4+1]=byte(.5+.52*(field[at(x,y-1)]-field[at(x,y+1)]))
  rgba[i*4+2]=byte(.42+cavity*.79+(random()-.5)*.29)
  rgba[i*4+3]=byte(cavity*1.42)
 }
 poreTile=new T.DataTexture(rgba,n,n)
 poreTile.wrapS=poreTile.wrapT=T.RepeatWrapping
 poreTile.magFilter=T.LinearFilter;poreTile.minFilter=T.LinearMipmapLinearFilter
 poreTile.generateMipmaps=true;poreTile.needsUpdate=true
 return poreTile
}
function complexion(mat){
 const detail=skinTexture()
 mat.roughness=.555
 mat.normalMap.anisotropy=4
 mat.emissiveMap=mat.map
 mat.emissive.setRGB(.034,.014,.009)
 mat.customProgramCacheKey=()=>'tide-complexion-v2'
 mat.onBeforeCompile=shader=>{
  shader.uniforms.tidePores={value:detail}
  // Bind-space masks do not slide across the face as the neck turns.
  shader.vertexShader='varying vec3 skinZone;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>',`#include <begin_vertex>
    vec3 facePoint=vec3(abs(position.x),position.y,position.z);
    float frontMask=smoothstep(.062,.107,facePoint.z);
    float centerLine=1.-smoothstep(.009,.035,facePoint.x);
    float nose=centerLine*(1.-smoothstep(.011,.034,abs(facePoint.y-1.647)));
    float brow=smoothstep(1.688,1.714,facePoint.y);
    float mouth=(1.-smoothstep(.006,.013,abs(facePoint.y-1.605)))*(1.-smoothstep(.021,.034,facePoint.x));
    float ear=smoothstep(.069,.086,facePoint.x);
    skinZone=vec3(frontMask*max(nose,.68*brow),frontMask*mouth,ear);`)
  shader.fragmentShader='uniform sampler2D tidePores; varying vec3 skinZone;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    // 256 x 16 = 4096 samples per UV unit, with finer cross-grain.
    vec4 grain=texture2D(tidePores,vNormalMapUv*16.);
    vec4 fineGrain=texture2D(tidePores,vec2(-vNormalMapUv.y,vNormalMapUv.x)*43.7+.31);
    float nearSkin=(1.-smoothstep(.62,2.15,length(vViewPosition)))*(1.-skinZone.y*.86);
    float cavity=grain.a*.75+fineGrain.a*.25;
    roughnessFactor=clamp(roughnessFactor-.115*skinZone.x-.086*skinZone.y+
      nearSkin*(grain.b+fineGrain.b-.96)*.15,.32,.78);
    diffuseColor.rgb*=1.-nearSkin*cavity*.21;
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.865,.89),skinZone.y);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.12,.96,.94),skinZone.z);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    #ifdef USE_NORMALMAP_TANGENTSPACE
     vec2 slopes=(grain.rg-.5)*.39+vec2(fineGrain.g-.5,.5-fineGrain.r)*.17;
     normal=normalize(normal+nearSkin*tbn*vec3(slopes,0.));
    #endif`)
   .replace('#include <opaque_fragment>',`
    float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    outgoingLight+=diffuseColor.rgb*vec3(.16,.048,.027)*rim*(.52+skinZone.z);
    #include <opaque_fragment>`)
 }
}

// The glove mesh has fingers but no phalanx bones. Bend the fingertips
// around a circle in hand bind space. The palm stays on the IK target,
// and the separate thumb lobe folds less than the four long fingers.
function gloveShapes(mesh){
 const {geometry:g,skeleton}=mesh
 const {position,skinIndex,skinWeight}=g.attributes
 const phalanges=[],point=new T.Vector3(),curled=new T.Vector3(),bind=new T.Matrix4()
 for(const side of [1,-1]){
  const bone=skeleton.bones.findIndex(b=>b.name===(side>0?'LeftHand':'RightHand'))
  const inv=skeleton.boneInverses[bone]
  bind.copy(inv).invert()
  const delta=new T.BufferAttribute(new Float32Array(position.count*3),3)
  for(let i=0;i<position.count;i++){
   let weight=0
   for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===bone)weight+=skinWeight.getComponent(i,j)
   if(!weight)continue
   point.fromBufferAttribute(position,i).applyMatrix4(inv)
   if(point.y<=10.25)continue
   const inward=point.x*side
   const thumb=T.MathUtils.smoothstep(inward,3.2,6.5)
   const arc=(point.y-10.25)/4.9
   const radius=4.9-Math.min(inward,3.2)
   curled.set(side*(4.9-radius*Math.cos(arc)),10.25+radius*Math.sin(arc),point.z)
   curled.lerp(point,thumb*.82).applyMatrix4(bind)
   point.fromBufferAttribute(position,i)
   curled.sub(point).multiplyScalar(weight)
   delta.setXYZ(i,curled.x,curled.y,curled.z)
  }
  phalanges.push(delta)
 }
 g.morphAttributes.position=phalanges
 g.morphTargetsRelative=true
 mesh.updateMorphTargets()
}

export function createRunner(model,index,crowd){
 const body=model.scene,mixer=new T.AnimationMixer(body)
 const [idle,run]=['Idle','Run'].map(n=>mixer.clipAction(T.AnimationClip.findByName(model.animations,n)).play())
 run.weight=0
 const face=[]
 let gaze
 body.traverse(m=>{
  if(!m.isMesh)return
  const mat=m.material
  if(mat.map)mat.map.anisotropy=4
  if(['Complexion','Lashes','Brows'].includes(mat.name))face.push(crowd?.shared?m.morphTargetInfluences:expressions(m,index))
  if(mat.name==='Cornea'){
   // The brown iris islands share UV orientation. Shift them together
   // during a saccade, keeping the transparent cornea patch fixed.
   const uv=m.geometry.attributes.uv, base=uv.array.slice(), moving=[]
   for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    const d=Math.min(Math.hypot(u-.286,v-.714),Math.hypot(u-.714,v-.286))
    if(d<.225)moving.push([i,1-T.MathUtils.smoothstep(d,.144,.225)])
   }
   gaze=(dx,dy)=>{
    for(const [i,w] of moving)uv.setXY(i,base[2*i]-dx*w,base[2*i+1]+dy*w)
    uv.needsUpdate=true
   }
   eyes(m,index)
  }
  if(mat.name==='Complexion')complexion(mat)
  if(mat.name==='Material_0'){
   if(!crowd?.shared)gloveShapes(m)
   mat.roughness=1
   mat.metalness=0
   mat.envMapIntensity=.66
  }
  if(mat.name==='Fibers')m.castShadow=false
  if(mat.name==='Hair'||mat.name==='Brows'||mat.name==='Lashes'){
   mat.alphaToCoverage=true
   if(mat.name!=='Hair')m.castShadow=false
  }
 })
 if(!crowd&&!templates.has(model))templates.set(model,clone(body))
 const seed=crowd?.variation||0
 idle.time=(seed*.637)%idle.getClip().duration
 run.time=(seed*.079)%run.getClip().duration
 let next=2.1+index*1.65,cycle=0,elapsed=(seed*.47)%2
 let expression=.15,tension=0,attention=0,shift=.6+index*.31,focus=0,dx=0,dy=0,x=0,y=0
 const gait=body.userData.gait={speed:0,phase:0,weight:0,stride:0}
 let lastX,lastZ
 function update(dt,p){
  elapsed+=dt
  // Sample the interpolated root rather than the network's binary moving flag.
  // A slow stick, a stop against a wall and a sprint now have distinct strides.
  if(Number.isFinite(p?.x)){
   const {x,z}=body.position
   const mx=x-(lastX??x),mz=z-(lastZ??z)
   const travel=Math.hypot(mx,mz)
   if((p.aim||crowd)&&travel>.0001){
    const cs=Math.cos(body.rotation.y),sn=Math.sin(body.rotation.y)
    gait.side=T.MathUtils.damp(gait.side||0,(mx*cs-mz*sn)/travel,19,dt)
    gait.forward=T.MathUtils.damp(gait.forward??1,(mx*sn+mz*cs)/travel,19,dt)
   }else{gait.side=0;gait.forward=1}
   lastX=x;lastZ=z
   const foot=!p.seat&&!p.down&&!(p.board?.t>0)
   const speed=foot&&travel<1.6&&dt>0?Math.min(7,travel/dt):0
   gait.speed=T.MathUtils.damp(gait.speed,speed,speed>gait.speed?18:13,dt)
   if(!foot||travel>1.6)gait.speed=0
   // For pedestrians use a measured walking cadence. A sidestep has a
   // shorter reach, so transfer weight to the opposite leg a little sooner.
   const rate=crowd?run.getClip().duration*(.71+Math.min(1.12,gait.speed*.19)+.14*Math.abs(gait.side))
    :.52+.58*Math.min(1,gait.speed/6)
   run.timeScale=rate
   gait.phase=run.time/run.getClip().duration
   gait.stride=Math.min(2.84,gait.speed*run.getClip().duration/rate)
   gait.weight=T.MathUtils.smoothstep(gait.speed,.04,1.1)
   if(foot){
    const weight=gait.weight*(.22+.78*T.MathUtils.smoothstep(gait.speed,.75,5.6))
    if(Math.abs(weight-run.weight)>.0001){
     run.weight=weight;idle.weight=1-weight
     mixer.update(0)
    }
   }
  }
  // During the approach the host still advances the runner. Once the
  // latch motion begins, fade out its stride before solving contact so
  // the residual run clip cannot pull a shoulder away from the door.
  if(p?.board?.t>0&&run.weight>0){
   const end=p.board.kind==='take'?.122:.049
   run.weight*=1-T.MathUtils.smoothstep(p.board.t,0,end)
   idle.weight=1-run.weight
   mixer.update(0)
  }
  if(elapsed>next+.21)next=elapsed+2.65+1.2*Math.sin(++cycle*3.86+index)
  const t=elapsed-next
  const blink=t<0?0:t<.073?T.MathUtils.smoothstep(t,0,.073):1-T.MathUtils.smoothstep(t,.085,.21)
  if(elapsed>=shift){
   focus++
   shift=elapsed+.96+.61*Math.cos(focus*2.31+index)
   x=.028*Math.sin(focus*2.27+index)
   y=.009*Math.cos(focus*3.32+index)
  }
  const transfer=p?.board
  const effort=p?.jump?Math.sin(Math.PI*p.jump):0
  const look=transfer?Math.sin(Math.PI*transfer.t):0
  const targetX=transfer?-.027*transfer.side*look:p?.moving?x*.38:x
  const targetY=transfer?-.022*look:p?.moving?-.009:y
  if(Math.abs(targetX-dx)+Math.abs(targetY-dy)>.00012){
   dx=T.MathUtils.damp(dx,targetX,29,dt)
   dy=T.MathUtils.damp(dy,targetY,27,dt)
   gaze?.(dx,dy)
  }
  const squint=p?.moving?.246:.15+.033*Math.sin(elapsed*1.7+index)
  expression=T.MathUtils.damp(expression,p?.down?.94:squint,p?.down?13:7,dt)
  const exertion=p?.down?.83:Math.max(p?.moving?.49:.07,effort*.84,p?.charge?.72:0)
  const interest=Math.max(look*.76,p?.surprised||0,.13+.12*Math.sin(elapsed*1.31+index))
  tension=T.MathUtils.damp(tension,exertion,7,dt)
  attention=T.MathUtils.damp(attention,interest,9,dt)
  for(const influence of face){
   influence[0]=expression+(1-expression)*blink
   influence[1]=tension
   influence[2]=attention
  }
 }
 // Facial layers are applied after the underlying blink and breath cycle.
 // Leave those baseline values intact so a discarded network event cannot
 // freeze a squint or a surprised expression on a shared actor.
 let eyesX=0,eyesY=0,alarm=0,strain=0,flinch=0
 function emote(dt,look,nod,alert,stress,blink){
  const damp=T.MathUtils.damp
  alarm=damp(alarm,alert,alert>alarm?19:5,dt)
  strain=damp(strain,stress,stress>strain?17:6,dt)
  flinch=damp(flinch,blink,blink>flinch?32:12,dt)
  const u=damp(eyesX,.031*look,20,dt),v=damp(eyesY,-.017*nod,18,dt)
  if(Math.abs(u)+Math.abs(v)+Math.abs(eyesX)+Math.abs(eyesY)>.0001)
   gaze?.(T.MathUtils.clamp(dx+u,-.041,.041),T.MathUtils.clamp(dy+v,-.023,.023))
  eyesX=u;eyesY=v
  for(const w of face){
   w[0]=Math.max(flinch,w[0]*(1-.51*alarm))
   w[1]=Math.max(w[1],strain)
   w[2]=Math.max(w[2],alarm)
  }
 }
 return {body,mixer,run,idle,update,emote}
}
