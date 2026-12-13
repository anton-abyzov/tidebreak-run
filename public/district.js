import * as T from 'three'
import {shoreRows,shoreEdges,shoreLevels,lawn,path,dune,parkHeight,groves,pavilions,parasols} from './terrain.js'
import {palmOffset,pavements,crossings,parkingOffset,bayWidth,bayLength,bayEdge} from './traffic.js'
import {driveways,curbHeight,walkHeight,outerRail,surfaceHeight,fixtures} from './curbs.js'
import {createMasonry} from './masonry.js'

// Metres. s is distance along the route, world Z = -s.
// Group repeated details by material instead of issuing a draw per window.
export function addDistrict({scene,low,lane,loader=new T.TextureLoader()}){
 const district=new T.Group()
 district.name='Biscayne • hotels and waterfront'
 scene.add(district)
 const street=new T.Group(),bay=new T.Group()
 street.renderOrder=1;bay.renderOrder=2
 street.name='Ocean Drive • Lummus Park';bay.name='Harbour • piers and skyline'
 district.add(street,bay)
 let seed=18217
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function map(name,u=1,v=1,normal=false){
  const t=loader.load('/art/district/'+name+'.jpg')
  t.colorSpace=normal?T.NoColorSpace:T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=low?2:6
  return t
 }
 function finish(name,u,v,strength){
  return new T.MeshStandardMaterial({map:map(name+'-Diffuse',u,v),
   normalMap:map(name+'-nor_gl',u,v,true),normalScale:new T.Vector2(strength,strength),roughness:.82})
 }
 const plaster=finish('white_stucco_02',3,3,.62),pavers=finish('concrete_pavers_02',1,1,.78)
 // Keep photographed relief at a consistent scale on broad walls and
 // narrow plinths. Each box face uses its two in-plane instance dimensions.
 function scanned(name,metres,strength){
  const m=finish(name,1/metres,1/metres,strength)
  m.aoMap=m.roughnessMap=map(name+'-arm',1/metres,1/metres,true)
  m.aoMapIntensity=.68;m.roughness=1
  if(metres!==1)m.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    #ifdef USE_INSTANCING
     vec3 extent=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     vec2 span=abs(normal.x)>.5?extent.zy:(abs(normal.y)>.5?extent.xz:extent.xy);
     vMapUv*=span;
     vNormalMapUv*=span;
     vAoMapUv*=span;
     vRoughnessMapUv*=span;
    #endif
   `)
  }
  return m
 }
 const {brick,concrete,roundBrick}=createMasonry(loader,low)
 const rotunda=roundBrick()
 const arc=new T.CylinderGeometry(1,1,1,low?24:36,1,true).rotateY(-Math.PI*.75)
 const masonry=scanned('coral_stone_wall',2,.92)
 const lime=scanned('white_plaster_rough_01',1.55,.78)
 lime.color.setRGB(1.84,1.82,1.87)
 masonry.color.setRGB(1.25,1.19,1.14)
 const bark=finish('palm_tree_bark',1,5,1.03)
 // Root stain, growth scars and a waxy green crownshaft on the existing
 // bark scan. Filter the narrow ridges as they recede down the street.
 bark.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float bole=vMapUv.y*.2;
   float scar=bole*37.+.09*sin(12.566*vMapUv.x+bole*54.)+.15*diffuseColor.g;
   float detail=1.-smoothstep(.17,.64,fwidth(scar));
   float rim=smoothstep(.68,.89,fract(scar))-smoothstep(.89,1.,fract(scar));
   diffuseColor.rgb*=mix(vec3(.45,.34,.22),vec3(1.18,1.11,1.),smoothstep(.0,.125,bole));
   diffuseColor.rgb*=1.+detail*(.41*rim-.32*(1.-smoothstep(.01,.16,fract(scar))));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.29,.058)+diffuseColor.rgb*.43,smoothstep(.86,.98,bole));
  `)
 }
 const metal=new T.MeshStandardMaterial({roughness:.48,metalness:.25})
 const matte=new T.MeshStandardMaterial({roughness:.73}),lit=new T.MeshBasicMaterial()
 // Layered glass with reflected sunset, inset curtains, ceiling lights and blinds.
 function panes(night){
  const c=document.createElement('canvas');c.width=512;c.height=384
  const g=c.getContext('2d'),gradient=g.createLinearGradient(0,0,45,384)
  const tones=night?['#945845','#ffe5aa','#e7ae6f','#97594c']:['#253a59','#587698','#b7908e','#34465c']
  tones.forEach((v,i)=>gradient.addColorStop([0,.38,.74,1][i],v))
  g.fillStyle=gradient;g.fillRect(0,0,512,384)
  g.fillStyle='#10192e77';g.fillRect(0,0,512,32)
  for(let x=0;x<512;x+=11){
   if(x<90||x>422){
    g.fillStyle='rgba(35,25,42,'+(.15+.14*Math.sin(x))+')';g.fillRect(x,0,8,384)
   }
   g.fillStyle='#24202f1e';g.fillRect(0,x,512,2)
  }
  if(night){
   g.fillStyle='#502d30';g.fillRect(89,302,140,82);g.fillRect(299,315,196,75)
   g.fillStyle='#ffe8a9';g.fillRect(344,221,60,47);g.fillRect(362,80,57,8)
   g.fillStyle='#80513c';g.fillRect(371,268,6,47)
  }else{
   g.fillStyle='#19283980'
   for(let i=0;i<10;i++)g.fillRect(i*56,258+Math.sin(i*7)*38,55,190)
  }
  g.fillStyle='#ffffff24';g.beginPath();g.moveTo(140,0);g.lineTo(252,0);g.lineTo(64,384);g.lineTo(0,384);g.fill()
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return new T.MeshStandardMaterial({map,roughness:night?.31:.16,
   metalness:night?.21:.57,envMapIntensity:1.52,emissiveMap:map,
   emissive:night?0xffdba0:0x7893b6,emissiveIntensity:night?1.12:.38})
 }
 const glass=panes(false),interior=panes(true)
 const reflection=new T.MeshStandardMaterial({metalness:.43,roughness:.135,envMapIntensity:1.25,
  transparent:true,opacity:.39,depthWrite:false})
 // Reflected palms move across the glass as the player walks. Reuse the
 // street reflection atlas already resident for the coupe and wet pavement.
 const coast=loader.load('/art/finishes/coast.jpg')
 coast.colorSpace=T.SRGBColorSpace
 coast.anisotropy=low?2:4
 for(const m of [glass,interior,reflection]){
  m.customProgramCacheKey=()=>m===reflection?'arcade-shop':'arcade-upper'
  m.onBeforeCompile=shader=>{
   shader.uniforms.arcadeView={value:coast}
   // Shift the projected room behind the glass. The sash, outside
   // reflections and blind stay fixed to the physical window frame.
   if(m!==reflection){
    shader.vertexShader='varying vec3 roomRay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     roomRay=vec3(0.);
     #ifdef USE_INSTANCING
      vec3 incident=normalize((instanceMatrix*vec4(transformed,1.)).xyz-cameraPosition);
      vec2 roomSlope=vec2(dot(incident,normalize(instanceMatrix[0].xyz)),dot(incident,normalize(instanceMatrix[1].xyz)));
      roomRay.xy=roomSlope*vec2(.19,.23);
      roomRay.z=fract(dot(instanceMatrix[3].xyz,vec3(.39,.73,.57)));
     #endif
    `)
    shader.fragmentShader='varying vec3 roomRay;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     vec2 roomUV=clamp(vMapUv+roomRay.xy,.005,.995);
     vec3 roomColor=texture2D(map,roomUV).rgb;
     vec2 recess=min(vMapUv,1.-vMapUv);
     float reveal=smoothstep(.0,.093,min(recess.x,recess.y));
     float blind=smoothstep(.59+.4*roomRay.z,.602+.4*roomRay.z,vMapUv.y);
     float slats=cos(145.*vMapUv.y)*(1.-smoothstep(.008,.032,fwidth(vMapUv.y)));
     roomColor=mix(roomColor,vec3(.37,.31,.22)*(.8+.2*slats),blind*.72);
     roomColor*=.48+.52*reveal;
     diffuseColor.rgb*=roomColor;
    `).replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=roomColor;')
   }
   shader.fragmentShader='uniform sampler2D arcadeView;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 facade=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 mirrorRay=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float travel=26./max(.36,abs(mirrorRay.x));
    vec2 hit=vec2(-facade.z-mirrorRay.z*travel,facade.y+mirrorRay.y*travel);
    float fresnel=1.-abs(dot(normal,normalize(vViewPosition)));
    float mask=smoothstep(-.4,.5,hit.y)*(1.-smoothstep(12.,19.,hit.y));
    vec2 addr=vec2(clamp((hit.x-24.)/202.,0.,1.),clamp(hit.y/48.,.003,.496));
    vec3 trees=texture2D(arcadeView,addr).rgb;
    outgoingLight=mix(outgoingLight,trees,(.27+.42*fresnel*fresnel)*mask);
    #ifndef OPAQUE
     diffuseColor.a+=.37*fresnel*fresnel+.13*mask;
    #endif
    #include <opaque_fragment>
   `)
  }
 }
 // Keep the back wall a metre behind the glazing. The lamps, doors and
 // furniture move independently of the photograph as the camera passes.
 const shopMap=loader.load('/art/shop.webp')
 shopMap.colorSpace=T.SRGBColorSpace;shopMap.anisotropy=low?3:8
 const shop=new T.MeshBasicMaterial({map:shopMap})
 const smoked=new T.MeshStandardMaterial({metalness:.69,roughness:.17,envMapIntensity:1.85})
 const brassTrim=new T.MeshStandardMaterial({metalness:.66,roughness:.29})
 const face=Symbol("street-facing panel")
 const towers=['017','024A'].map((id,i)=>{
  const key='Facade'+id+'_1K-JPG_'
  const m=new T.MeshStandardMaterial({roughness:.34,metalness:.32,map:map(key+'Color'),
   emissiveMap:map(key+'Emission'),emissive:i?0xffe3bf:0xffdaae,emissiveIntensity:.48})
  // Both atlas scans have twelve floors. Never stretch a fixed number of
  // floors over a tower of arbitrary height. Align slab edges to the window
  // pitch and offset the sampled columns on each building.
  m.onBeforeCompile=shader=>{
   shader.uniforms.towerGrid={value:new T.Vector2(i?8:12,i?0:.25)}
   shader.vertexShader='uniform vec2 towerGrid;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    #ifdef USE_INSTANCING
     float decks=length(instanceMatrix[1].xyz)/3.2;
     float bays=floor(length(instanceMatrix[0].xyz)/2.+.5);
     float offset=floor(mod(abs(instanceMatrix[3].x),towerGrid.x));
     vMapUv=vec2((uv.x*bays+offset)/towerGrid.x,(uv.y*decks+towerGrid.y)/12.);
     vEmissiveMapUv=vMapUv;
    #endif
   `)
  }
  return m
 })
 const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,low?9:16),ball=new T.SphereGeometry(1,low?7:10,low?5:7)
 const sheet=new T.PlaneGeometry(),batch=new Map(),tmp=new T.Object3D()
 function instance(g,m,c,x,y,s,w,h,d,angle=0,rx=0,rz=0){
  const key=(s<226?'street:':'bay:')+g.id+':'+m.id
  if(!batch.has(key))batch.set(key,{g,m,items:[],owner:s<226?street:bay})
  tmp.position.set(x,y,-s);tmp.rotation.set(rx,-angle,rz,'YXZ');tmp.scale.set(w,h,d);tmp.updateMatrix()
  batch.get(key).items.push([tmp.matrix.clone(),new T.Color(c)])
 }
 const box=(x,y,s,w,h,d,c,m=matte,a=0)=>instance(cube,m,c,x,y,s,w,h,d,a)
 const column=(x,y,s,r,h,c,m=matte)=>instance(tube,m,c,x,y,s,r,h,r)
 const cream=0xfff1d8,ink=0x213142,brass=0xb57f46,warm=0xffdd94
 const styles=[
  ['CORAL',0xffcca9,0xa93d42,0xff9472],['AZUL',0xb5e6e3,0x1a4b66,0x6beadf],
  ['LIDO',0xffebbb,0x0f635e,0xffde86],['SOL',0xffcdbf,0x814059,0xff9daa],
  ['VISTA',0xdce9ee,0x283960,0x8ce6ff],['PALMA',0xfbe9d8,0x236853,0xa8fbbd]
 ]
 // A common station grid for the gutter, dropped crossings and recessed
 // parking pads keeps the chamfers watertight against the curved footway.
 const slab=createMasonry(loader,low).concrete
 slab.color.setScalar(1.19)
 const paving=new Map()
 function ribbon(k,lo,hi,stations,material,select){
  for(let n=1;n<stations.length;n++){
   const start=stations[n-1],end=stations[n]
   const m=select?select((start+end)*.5):material
   if(!paving.has(m))paving.set(m,{positions:[],uv:[],indices:[]})
   const {positions,uv,indices}=paving.get(m),i=positions.length/3
   for(const s of [start,end])for(const dist of [lo,hi]){
    const x=lane(s)+dist*k,h=surfaceHeight(x,s)
    const y=lo<8.5?.008:h+.01*Math.max(0,1-curbHeight(s)/walkHeight)*Math.max(0,(11.75-dist)/3.25)
    positions.push(x,y,-s);uv.push(dist/3,s/3)
   }
   indices.push(...(k===1?[i,i+1,i+2,i+2,i+1,i+3]:[i,i+2,i+1,i+3,i+1,i+2]))
  }
 }
 const samples=Array.from({length:405},(_,i)=>24+i*.5)
 pavers.color.set(0xfff2df)
 box(-14,-1.02,125,84,1.5,202,0x594d44)
 // Rear terrace under the inland skyline, including the deepest bend.
 box(-44.5,-.77,125,45,2.1,202,0xbfb7aa,concrete)
 const near=parkingOffset-bayWidth,far=parkingOffset+bayWidth
 for(const {side:k,parking} of pavements){
  const knots=new Set(samples)
  for(const at of parking)for(const sign of [-1,1]){
   knots.add(at+sign*bayLength);knots.add(at+sign*(bayLength+bayEdge))
  }
  const stations=[...knots].sort((a,b)=>a-b)
  const edges=[8.5,near-bayEdge,near,9.05,9.38,far,far+bayEdge,11.75,k===1?13.5:36]
  for(let i=1;i<edges.length;i++){
   const a=edges[i-1],b=edges[i]
   const normal=a===9.05?brick:pavers
   const inBay=a>=near-bayEdge&&b<=far+bayEdge
   ribbon(k,a,b,stations,normal,s=>inBay&&parking.some(at=>Math.abs(s-at)<bayLength+bayEdge)?slab:normal)
  }
  for(const s of parking){
   // Follow the paint around the bay, including the curved outer corners.
   const y=surfaceHeight(lane(s)+k*parkingOffset,s)+.006
   for(const sign of [-1,1]){
    const end=s+sign*(bayLength-.113)
    box(lane(end)+k*parkingOffset,y,end,2*bayWidth-.11,.01,.085,cream)
    const dist=parkingOffset+sign*(bayWidth-.091)
    for(let j=-3;j<3;j++){
     const z=s+j*.87,dx=lane(z+.87)-lane(z)
     box(lane(z)+k*dist+dx/2,y,z+.435,.075,.01,Math.hypot(dx,.87)+.004,cream,matte,Math.atan2(dx,.87))
    }
   }
   // Parking plate bolts to the outside rail, away from the footpath.
   const sx=lane(s)+k*(outerRail+.125)
   column(sx,1.602,s,.032,.49,0x779296,metal)
   box(sx,1.961,s,.48,.51,.065,0x16456d,metal)
   for(const [u,v,w,h] of [[-.085,0,.059,.341],[.015,.144,.173,.055],[.091,.07,.056,.166],[.015,0,.173,.055]])
    box(sx+u,1.961+v,s-.038,w,h,.013,cream)
  }
 }
 // Bank-side returns enclose the plaza on reverse views, with the centre
 // kept open through the portico. The upper storey bridges the atrium roof.
 box(-8,-.83,9,113,1.54,30,cream,concrete)
 for(const k of [-1,1]){
  for(let i=0;i<3;i++){
   const x=k*(14.75+i*11.5),h=[10.4,13.7,10.4][i],s=15.5-i*.98
   box(x,h/2,s-6,11.48,h,12,i===1?0xffe7d4:cream,i===1?brick:concrete)
   box(x,h,s,11.58,.29,1.1,cream,concrete)
   box(x,3.77,s,11.46,.29,1.78,ink,metal)
   box(x,3.95,s+.87,11.44,.12,.11,brass,metal)
   for(let j=0;j<Math.floor(h/3.25);j++){
    for(let a=-1;a<=1;a++){
     const y=1.93+j*3.28,u=x+a*3.53
     box(u,y,s+.06,3.08,2.22,.14,ink,metal)
     box(u,y,s+.148,2.92,2.06,.042,0xffffff,(j+i+a)%4?glass:interior)
     box(u,y,s+.18,.092,2.06,.09,ink,metal)
     box(u,y-1.14,s+.13,3.31,.12,.53,cream,concrete)
    }
   }
  }
 }
 box(0,10.93,8.9,18,3.06,13.15,cream,concrete)
 box(0,12.46,8.9,18.47,.29,13.69,cream,concrete)
 for(let i=-4;i<=4;i++)box(i*1.92,10.91,15.51,1.63,1.85,.12,0xffffff,glass)
 // Set the gutter just inside the curb. Its polished, uneven patches reflect
 // the sky independently of the dry carriageway around them.
 const runoff=new T.MeshStandardMaterial({map:map('concrete_pavers_02-Diffuse',2,.61),
  roughnessMap:map('white_stucco_02-Diffuse',2,.36,true),roughness:.48,metalness:.26})
 for(const k of [-1,1]){
  runoff.color.set(0x625958)
  ribbon(k,7.97,8.27,samples,runoff)
  for(let s=31;s<223;s+=14){
   const a=Math.atan(lane(s+.5)-lane(s-.5)),x=lane(s)+k*8.105
   box(x,.014,s,.205,.009,.78,0x1d2329,metal,a)
   for(let i=-4;i<=4;i++){
    box(x+i*.082*Math.sin(a),.021,s+i*.082*Math.cos(a),.196,.009,.034,0x77726c,metal,a)
   }
  }
 }
 for(const [m,{positions,uv,indices}] of paving){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const path=new T.Mesh(g,m);path.name='Promenade • '+(m===slab?'parking':'walk')
  path.receiveShadow=true;street.add(path)
 }
 function sprite(size,paint){
  const cvs=document.createElement('canvas');cvs.width=cvs.height=size
  paint(cvs.getContext('2d'),size)
  const tex=new T.CanvasTexture(cvs);tex.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide})
 }
 const gradient=(g,size)=>{
  const f=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2)
  f.addColorStop(0,'white');f.addColorStop(.31,'rgba(255,255,255,.41)');f.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=f;g.fillRect(0,0,size,size)
 }
 const shade=sprite(96,gradient),glow=sprite(96,gradient)
 shade.forceSinglePass=glow.forceSinglePass=true
 shade.opacity=.56;glow.opacity=.38;glow.blending=T.AdditiveBlending
 const ao=(x,s,w,d)=>instance(sheet,shade,0x150f14,x,.416,s,w,d,1,0,-Math.PI/2)
 // Bake wind-driven rain runs once. Broad salt deposits and narrow drips
 // fade below sills. The bottom of each column gets darker splash marks.
 const weather=sprite(512,(g,n)=>{
  g.fillStyle='white';g.fillRect(0,0,n,n)
  let u=571
  const rand=()=>((u=Math.imul(u,1664525)+1013904223>>>0)/4294967296)
  for(const y of [0,n]){
   const sign=y===0?1:-1
   const wash=g.createLinearGradient(0,y,0,y+sign*127)
   wash.addColorStop(0,'#4a392a99');wash.addColorStop(.25,'#61463330');wash.addColorStop(1,'#72553800')
   g.fillStyle=wash;g.fillRect(0,0,n,n)
   for(let i=0;i<310;i++){
    const x=rand()*n,w=rand()**4*12+.7,h=(.04+rand()**2*.61)*n
    const drip=g.createLinearGradient(x,y,x,y+sign*h)
    drip.addColorStop(0,'rgba(68,44,30,'+(.08+rand()*.22)+')')
    drip.addColorStop(1,'#68482100')
    g.fillStyle=drip;g.fillRect(x,y,w,sign*h)
   }
  }
 }).map
 weather.wrapS=T.RepeatWrapping
 for(const m of [lime,masonry,plaster]){
  const base=m.onBeforeCompile.bind(m)
  const key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-weather'
  m.onBeforeCompile=shader=>{
   base(shader)
   shader.uniforms.rainMap={value:weather}
   shader.vertexShader='varying vec2 vRain;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vRain=uv;
    #ifdef USE_INSTANCING
     vRain.x*=max(.5,length(instanceMatrix[abs(normal.x)>.5?2:0].xyz)*.38);
     vRain.x+=instanceMatrix[3].z*.17;
    #endif
   `)
   shader.fragmentShader='varying vec2 vRain; uniform sampler2D rainMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    diffuseColor.rgb *= mix(vec3(1.),texture2D(rainMap,vRain).rgb,.68);
   `)
  }
 }
 // One atlas and one draw for the projecting hotel signs. Each sign gets
 // a separate UV strip without duplicating a material or sampler.
 const signCanvas=document.createElement('canvas')
 signCanvas.width=1536;signCanvas.height=1024
 const lettering=signCanvas.getContext('2d')
 styles.forEach(([letters,,,color],style)=>{
  lettering.save()
  lettering.translate(style%3*512,Math.floor(style/3)*512)
  lettering.fillStyle='#'+color.toString(16).padStart(6,'0')
  lettering.textAlign='center';lettering.textBaseline='middle'
  lettering.shadowColor=lettering.fillStyle;lettering.shadowBlur=6
  lettering.font='bold 92px sans-serif'
  for(let i=0;i<letters.length;i++){
   lettering.save();lettering.translate(256,(i+.5)*512/letters.length);lettering.scale(4.3,1)
   lettering.fillText(letters[i],0,0);lettering.restore()
  }
  lettering.restore()
 })
 const signMap=new T.CanvasTexture(signCanvas)
 signMap.colorSpace=T.SRGBColorSpace;signMap.anisotropy=low?2:8
 const bladeSigns=new T.MeshBasicMaterial({map:signMap,side:T.DoubleSide,transparent:true,alphaTest:.04})
 bladeSigns.forceSinglePass=true
 const letterGeometry=new T.PlaneGeometry(),letterOffsets=[]
 bladeSigns.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec2 signCell;\n'+shader.vertexShader.replace('#include <uv_vertex>',
   '#include <uv_vertex>\n vMapUv=(vMapUv+signCell)/vec2(3.,2.);')
 }
 // Keep the street and front return perpendicular on curved blocks.
 function hotel(k,s,style,bays,floors,round){
  const [,paint,accent,neon]=styles[style],corner=k===-1&&s>60&&s<65
  const a=Math.atan((lane(s+9)-lane(s-9))/18),cos=Math.cos(a),sin=Math.sin(a)
  const width=bays*3.35,height=4.45+floors*3.1,depth=12
  const front=16.4+random()*1.45,center=lane(s)+k*front
  function local(dx,y,z,w,h,d,c,m=matte,g=cube,rx=0,rz=0){
   const x=center+k*dx*cos+sin*z,at=s+z*cos-k*dx*sin
   // Front and return glazing use one sheet batch per material. Only the
   // exterior face of a fixed pane can be seen against the backing wall.
   if(g===face)instance(sheet,m,c,x,y,at,d,h,1,a-Math.PI/2)
   else instance(g,m,c,x,y,at,w,h,d,a,rx,rz)
  }
  // The two warehouse conversions retain their load-bearing brick skin.
  // Deco hotels use brick for the arcade and cast returns around the bays.
  const warehouse=style===0||style===3
  const skin=warehouse?brick:style===4?concrete:style===1||corner?plaster:lime
  const shellTint=warehouse?(style===0?0xffeee2:0xd4a392):corner?0xfffaf1:paint
  const pierFinish=warehouse?concrete:brick
  const pierTint=warehouse?cream:style===1?0xdebea8:0xfff5ef
  const trim=warehouse||corner?concrete:lime
  const end=-width/2
  local(depth/2,(height+3.9)/2,0,depth,height-3.9,width,shellTint,skin)
  local(depth/2+.58,2.15,.55,depth-1.16,3.52,width-1.1,ink)
  local(depth/2,.45,0,depth,.13,width,cream,concrete)
  local(depth/2,3.85,0,depth,.15,width,ink)
  // Continuous piers sit proud of glazing, breaking up broad flat walls.
  // Keep every course aligned over the 3.35 m arcade module.
  for(let j=0;j<=bays;j++){
   const z=(j-bays/2)*3.35
   const edge=j===0||j===bays
   const faceMat=edge||style===4?pierFinish:warehouse||corner?brick:skin
   const tint=faceMat===brick?pierTint:edge?cream:shellTint
   local(-.16,(height+4.08)/2,z,.55,height-4.08,edge?.71:.58,tint,faceMat)
   local(-.18,height-.07,z,.7,.35,edge?.87:.76,cream,trim)
  }
  for(let j=0;j<4;j++){
   const x=1.975+j*3.15
   local(x,(height+4.08)/2,end-.17,.595,height-4.08,.55,pierTint,pierFinish)
  }
  local(6,4.36,end-.11,12,.47,.35,shellTint,skin)
  local(-.16,4.36,0,.4,.47,width,warehouse?shellTint:cream,warehouse?skin:brick)
  local(1,.419,0,11.5,width+2,1,0x36231b,shade,sheet,-Math.PI/2)
  local(depth/2,height+.11,0,depth+.58,.3,width+.77,cream,trim)
  local(-1.25,.421,0,6.9,width*1.35,1,0x19111c,shade,sheet,-Math.PI/2)
  local(5.8,.422,-width/2-.6,17,5,1,0x19111c,shade,sheet,-Math.PI/2)
  local(depth/2,height+.52,0,depth,.62,width,shellTint,skin)
  local(depth/2,height+.88,0,depth+.21,.14,width+.23,cream,concrete)
  local(7,height+1.36,1,5,1.85,width*.53,warehouse?cream:0xe4d4c7,warehouse?brick:concrete)
  local(7,height+2.34,1,5.25,.19,width*.55,cream,trim)
  if(warehouse){
   // Sawtooth parapet and tall chimney above a recessed roof plant room.
   local(9.95,height+2.3,end+2.1,1.04,4.25,1.04,0xc9987d,brick)
   for(const dy of [3.94,4.27])local(9.95,height+dy,end+2.1,1.28,.17,1.28,cream,concrete)
   for(let j=0;j<bays;j++){
    const z=(j+.5-bays/2)*3.35
    local(.3,height+.95,z,.65,.76,2.19,0xe1bda4,brick)
    local(.3,height+1.35,z,.84,.105,2.32,cream,concrete)
   }
  }else if(style===4||style===2){
   // A recessed, shaded glass lounge distinguishes the taller hotels.
   local(3.43,height+2.06,.6,2.84,2.47,width*.77,0x82afbc,glass)
   local(3.1,height+3.42,.6,4.32,.28,width*.82,cream,concrete)
   for(let j=-3;j<=3;j++)local(1.94,height+2.06,.6+j*width*.124,.22,2.5,.125,cream,trim)
  }
  // Ground floor arcade. Divide the plate glass into transom lights,
  // a brass-framed pair of entrance doors and deeper display bays.
  for(let j=0;j<=bays;j++){
   const z=(j-bays/2)*3.35
   const thick=j===0||j===bays||j%2===0
   local(-.12,2.24,z,.61,3.62,thick?.51:.34,pierTint,pierFinish)
   local(-.12,.78,z,.74,.72,thick?.65:.47,cream,concrete)
   local(-.12,1.17,z,.77,.072,thick?.69:.5,brass,brassTrim)
   local(-.12,3.53,z,.84,.25,.69,cream,trim)
   // Recessed brass-edged ceramic insets and a foot shadow at the arcade.
   local(-.435,2.26,z,.042,2.02,.208,brass,brassTrim)
   local(-.46,2.26,z,.026,1.91,.148,warehouse?ink:accent)
   local(-.13,.473,z,.81,.095,thick?.7:.54,0x493d33,concrete)
   if(thick){
    local(-.558,2.59,z,.21,.77,.218,ink,metal)
    local(-.597,2.59,z,.17,.571,.228,warm,lit)
   }
  }
  const lobby=Math.floor(bays/2)
  for(let j=0;j<bays;j++){
   const z=(j+.5-bays/2)*3.35,door=j===lobby
   const tint=[0xfff4dd,0xd2e6f2,0xfbd6b0,0xe2b398][(j+style)%4]
   if(j%2===0){
    const pair=j+1<bays
    local(1.13,2.12,z+(pair?1.675:0),1,3.25,pair?6.7:3.35,tint,shop,face)
   }
   local(-.11,2.07,z,1,3.1,3.14,door?0x7da6b2:0x88adbe,reflection,face)
   local(-.15,2.91,z,.11,.092,3.12,ink,metal)
   local(-.15,1.71,z,.11,2.37,.08,ink,metal)
   if(door)local(-.14,.62,z,.22,.17,3.12,accent)
   else{
    local(-.12,.815,z,.39,.79,3.12,style%2?0xf1cfbd:0xffffff,brick)
    local(-.16,1.23,z,.56,.112,3.12,cream,concrete)
   }
   local(.57,3.64,z,.053,.4,.053,brass,brassTrim)
   local(.57,3.38,z,.27,.24,.27,0xffdfa2,lit,ball)
   if(door){
    local(-.95,.427,z,1.76,.025,2.99,ink)
    for(const d of [-1,1]){
     local(-.17,1.73,z+d*1.1,.14,2.37,.092,brass,brassTrim)
     local(-.255,1.59,z+d*.147,.026,.72,.026,0xffcd8f,brassTrim,tube)
    }
   }else{
    // A staggered display against the photographic interior casts real
    // shadows behind the glazing instead of painting the sill onto it.
    for(let n=0;n<3;n++){
     const offset=z-.91+n*.4,h=.28+.105*((j+n+style)%4)
     local(.45,1.44+h*.5,offset,.285,h,.33,n===1?cream:accent)
     local(.447,1.44+h,offset,.319,.042,.358,brass,brassTrim)
    }
    local(.52,.93,z,.59,.87,2.58,0x633b2d)
    local(.52,1.4,z,.71,.08,2.7,0xffddb4)
    local(.56,1.57,z+.7,.18,.3,.18,accent,matte,tube)
    local(.56,1.73,z+.7,.18,.21,.18,0xcadc84,fronds,shrubs)
   }
  }
  for(let j=0;j<2;j++){
   local(j?9:3.565,2.13,end+1.07,j?6:4.87,3.26,1,j?0xffdebb:0xe1e4e9,shop,sheet)
   local(3+6*j,2.16,end,6,3.3,1,0x8cb1c4,reflection,sheet)
   local(3+6*j,3.01,end-.07,6,.08,.12,ink,metal)
   local(3+6*j,.815,end-.07,6,.79,.41,0xffefe1,brick)
   local(3+6*j,1.23,end-.1,6,.112,.54,cream,concrete)
  }
  for(let j=0;j<=8;j++){
   const pier=j%2===0
   local(1.5*j,2.18,end-.05,pier?.46:.075,3.5,pier?.71:.1,pier?pierTint:ink,pier?pierFinish:metal)
  }
  local(6,3.95,end-.76,12,.22,1.94,cream,trim)
  local(6,3.94,end-1.75,12,.063,.064,neon,lit)
  for(let j=0;j<8;j++)local(.75+j*1.5,3.825,end-1.1,.12,.04,.12,warm,lit,tube)
  // Striped canvas and deep cast brows above the pavement cafés.
  local(-1.17,4,0,2.5,.32,width+.28,cream,trim)
  local(-2.42,3.98,0,.07,.09,width+.29,neon,lit)
  for(let j=0;j<bays*4;j++){
   const shadeColor=corner?0x146652:j%2?accent:cream,z=-width/2+(j+.5)*.8375
   local(-1.24,3.54,z,2.4,.10,.838,shadeColor,matte,cube,0,k*.25)
   local(-2.4,3.14,z,.1,.27,.838,shadeColor)
  }
  if(corner||style===3){
   // A shaded terrace with café tables, umbrella ribs and two chairs per setting.
   for(let i=-1;i<=1;i++){
    const z=i*3.7
    local(-2.14,.424,z,2.9,4.2,1,0x201a1a,shade,sheet,-Math.PI/2)
    local(-2.14,.81,z,.084,.84,.084,ink,metal,tube)
    local(-2.14,1.2,z,.59,.079,.59,cream,matte,tube)
    local(-2.14,.46,z,.4,.08,.4,ink,metal,tube)
    for(const d of [-1,1]){
     local(-2.14,.88,z+d*.87,.5,.09,.47,0xb17c4c)
     local(-2.14,1.19,z+d*1.095,.52,.37,.07,0xb17c4c)
     for(const t of [-1,1])local(-2.14+t*.21,.66,z+d*.87,.044,.48,.35,ink,metal)
    }
    if(corner){
     local(-3.05,1.63,z,.042,2.5,.042,brass,metal,tube)
     local(-3.05,2.72,z,1.51,.45,1.51,0x266c5d,matte,umbrella)
     local(-3.05,2.49,z,1.49,.09,1.49,cream,matte,tube)
    }
   }
  }
  for(let f=0;f<floors;f++){
   const y=5.76+f*3.1
   const overhang=warehouse?.79:1.18
   local(-.45,y+1.08,0,overhang,.18,width+.82,cream,trim)
   local(-.04,y+.922,0,.18,.14,width,0x675f57,lime)
   local(6,y+.922,end-.06,12,.14,.18,0x675f57,lime)
   local(6,y+1.08,end-.34,12,.18,.88,cream,trim)
   local(-.16,y-1.06,0,.47,.14,width+.22,accent)
   if(f<floors-1){
    const infill=warehouse||corner||style===1?brick:concrete
    local(-.086,y+1.56,0,.27,.77,width-.04,0xecd8c8,infill)
    local(6,y+1.56,end-.09,11.98,.77,.28,0xf2e2d5,infill)
   }
   for(let j=0;j<bays;j++){
    const z=(j+.5-bays/2)*3.35
    const light=random()>.69
    local(-.095,y,z,.25,2.02,2.77,0x66594e,trim)
    local(-.31,y-.99,z,.68,.14,2.82,cream,concrete)
    local(-.14,y-1.17,z,.33,.18,2.71,0x716053,trim)
    const tint=[0xffffff,0xffecce,0xb5c9d3,0xe4ebf2][(j+f*3+style)%4]
    local(-.273,y,z,1,1.83,2.52,tint,light?interior:glass,face)
    local(-.3,y,z,.077,1.86,.068,ink,metal)
    local(-.31,y+.48,z,.08,.068,2.52,ink,metal)
    // Alternating cast fins and painted recessed panels below the sash.
    if((j+style)%2===0&&!corner){
     for(const side of [-1,1])local(-.443,y,z+side*1.292,.43,1.94,.123,cream,trim)
     if(f>0){
      local(-.26,y-1.42,z,.118,.422,2.49,warehouse?0x473933:accent)
      for(const offset of [-.11,.11])local(-.343,y-1.42+offset,z,.087,.067,2.35,warehouse?brass:cream,metal)
     }
    }
   }
   for(let j=0;j<3;j++){
    const x=3.55+j*3.15,z=-width/2
    const light=random()>.63
    local(x,y,z-.083,2.56,1.98,.23,0x64564b,trim)
    local(x,y-1,z-.31,2.68,.14,.67,cream,concrete)
    local(x,y-1.17,z-.14,2.51,.18,.33,0x716053,trim)
    local(x,y,z-.267,2.34,1.83,1,light?0xffecd2:0xd1e1eb,light?interior:glass,sheet)
    local(x,y,z-.29,.073,1.83,.08,ink,metal)
    local(x,y+.5,z-.3,2.34,.08,.075,ink,metal)
   }
   if(corner||style===1){
    // Wrap-around slab, white lattice balcony balusters and brass cap rail.
    local(-.81,y-1.22,0,1.86,.21,width+.5,cream,concrete)
    local(-1.72,y-.2,0,.11,.1,width+.55,cream)
    local(-1.72,y-1,0,.11,.1,width+.55,cream)
    for(let n=0;n<=bays*2;n++){
     const pos=n*1.675-width/2
     local(-1.72,y-.65,pos,.12,1.07,.12,cream)
     if(n<bays*2)for(const dir of [-1,1])local(-1.72,y-.62,pos+.8375,.082,.078,1.78,cream,matte,cube,.44*dir)
    }
    local(6,y-1.22,-width/2-.62,12.5,.21,1.69,cream,concrete)
    local(6,y-.2,-width/2-1.42,12.5,.11,.1,cream)
    for(let i=0;i<=14;i++)local(.14+i*.85,y-.7,-width/2-1.42,.11,1.06,.11,cream)
   }
   if(round||corner){
    local(.62,y,-width/2+.57,1.29,2.7,1.29,paint,plaster,tube)
    local(.62,y+1.08,-width/2+.57,1.86,.19,1.86,cream,matte,tube)
    local(.62,y+1.19,-width/2+.57,1.82,.061,1.82,neon,lit,tube)
   }
  }
  // Different silhouettes catch the sun on successive bends. Keep the
  // curved stacks free of the sign blades and the café seating below.
  if(style===0||style===4){
   const z=width/2-2
   local(-.24,height/2+2.75,z,1.54,height-2.56,3.8,cream,masonry)
   local(-1.07,height/2+2.82,z,.19,height-2.97,3.14,0x506474,smoked)
   for(let f=0;f<=floors;f++){
    local(-1.09,4.4+f*3.1,z,.46,.18,3.51,ink,metal)
    local(-1.34,4.38+f*3.1,z,.047,.04,3.38,warm,lit)
   }
   for(let n=-3;n<=3;n++){
    local(-1.22,height/2+2.76,z+n*.48,.34,height-2.24,.09,brass,brassTrim)
   }
   for(let i=0;i<3;i++)local(-.54,height+1.55+i*.39,z,1.8-i*.31,.44,4-i*.73,paint,plaster)
  }else if(style===2){
   for(let n=0;n<13;n++){
    local(1.07+n*.69,height/2+2.4,end-.91,.14,height-3.68,1.31,0xc2875d,matte,cube,0,0)
   }
  }
  if(round&&!corner){
   const edge=end+1
   local(.63,2.18,edge,1.75,3.43,1.75,0x35505b,smoked,tube)
   local(.63,.822,edge,1.79,.84,1.79,cream,rotunda,arc)
   local(.63,1.252,edge,1.856,.109,1.856,cream,matte,tube)
   for(let n=0;n<7;n++){
    const t=n*Math.PI/12
    local(.63-1.76*Math.cos(t),2.18,edge-1.76*Math.sin(t),.047,3.43,.047,brass,brassTrim,tube)
   }
   for(let i=0;i<3;i++){
    local(.63,3.74+i*.2,edge,2.77-i*.17,.16,2.77-i*.17,cream,matte,tube)
    local(.63,3.84+i*.2,edge,2.72-i*.17,.049,2.72-i*.17,neon,lit,tube)
   }
   local(.62,height+.38,edge,1.79,1.21,1.79,accent,matte,tube)
   for(let i=0;i<4;i++)local(.62,height+.19+i*.29,edge,1.88,.09,1.88,cream,matte,tube)
  }
  // Projecting theatre blade, crown fins and a luminous reveal.
  if(corner){
   const edge=-width/2+.96
   // The corner sits in the foreground of the cross-street view. Run the
   // brick courses around its radius below the stepped Deco crown.
   local(.76,height/2+.83,edge,2.01,height+1.65,2.01,0xfffcf4,plaster,tube)
   local(.76,2.431,edge,2.038,4.06,2.038,0xf9ede4,rotunda,arc)
   for(const [y,r,h,tint,finish] of [[.56,2.154,.31,cream,matte],[.767,2.141,.084,brass,brassTrim],
    [4.44,2.165,.173,cream,matte],[4.57,2.118,.066,brass,brassTrim],[4.67,2.061,.105,0x254547,matte]]){
    local(.76,y,edge,r,h,r,tint,finish,tube)
   }
   for(let j=0;j<4;j++){
    const angle=.15+j*.42,dx=.76-2.067*Math.sin(angle),z=edge-2.067*Math.cos(angle)
    local(dx,3.19,z,.079,.73,.079,brass,brassTrim,tube)
    local(dx,3.06,z,.096,.43,.096,warm,lit,tube)
   }
   for(const dy of [.15,.54,.93,1.32,1.71]){
    local(.76,height+dy,edge,2.24,.19,2.24,cream,matte,tube)
    local(.76,height+dy-.134,edge,2.12,.071,2.12,0x9ffff4,lit,tube)
   }
   local(.76,height+2.12,edge,1.33,.8,1.33,0x28675e,matte,tube)
   local(.76,height+2.72,edge,.87,.41,.87,cream,matte,tube)
   local(.76,height+4.62,edge,.06,3.7,.06,brass,metal,tube)
  }
  const z=-width/2+1.2
  local(-.6,height*.5+2.06,z,1.58,height-2.5,.96,cream,masonry)
  for(let i=-1;i<=1;i++){
   const h=height-(i===0?0:1.1)
   local(-.42,4.15+h*.5,z+i*.55,.7,h,.17,cream)
  }
  local(-2.18,8.26,z,1.85,7.52,.52,ink)
  local(-2.18,8.26,z-.28,1.67,7.4,.02,neon,lit)
  local(-2.18,8.26,z-.31,1.51,7.25,.03,ink)
  letterOffsets.push(style%3,1-Math.floor(style/3))
  local(-2.18,8.26,z-.34,1.57,6.86,1,0xffffff,bladeSigns,letterGeometry)
  for(const f of [0,.28,.56])local(6,height-.12-f,-width/2-.12,11,.065,.22,neon,lit)
  for(const d of [-1,1]){
   local(-1.5,.73,d*5.6,.43,.72,.43,0xc87959,plaster,tube)
   local(-1.5,1.13,d*5.6,.41,.51,.41,0xd9efa8,fronds,shrubs)
  }
 }
 // Fold each scanned blade about its central vein. A few indexed strips
 // carry the silhouettes of dozens of leaflets without one mesh per leaflet.
 function leafMaterial(name){
  const m=new T.MeshLambertMaterial({
   map:map(name+'-color'),alphaMap:map(name+'-mask',1,1,true),
   side:T.DoubleSide,alphaTest:.35,vertexColors:true
  })
  // A little transmitted skylight keeps the backs of sunlit leaves readable.
  m.color.setRGB(1.45,1.82,1.44)
  m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
    'totalEmissiveRadiance += diffuseColor.rgb * vec3(.32,.34,.21);')
  }
  return m
 }
 const fronds=leafMaterial('fern'),boughs=leafMaterial('jacaranda')
 function crown(tree=false){
  const vertices=[],colors=[],uv=[],idx=[]
  const count=tree?(low?26:38):(low?8:10)
  const steps=tree?3:(low?3:4)
  const hash=j=>Math.sin(j*151.76+4)*.5+.5
  for(let j=0;j<count;j++){
   const a=j*2.4+.28*hash(j),dx=Math.cos(a),dz=Math.sin(a)
   const tier=j/(count-1),r=hash(j+13)
   const reach=tree?1.45+r*1.28:1.45+r*1.17
   const rise=tree?2.6-tier*3.2:1.27-tier*.33
   const sag=tree?.65:.36+tier*1.15
   const width=tree?.91:.41
   const offset=tree?.31+r*.39:0
   const tone=1.01+.31*hash(j+29)
   for(let i=0;i<=steps;i++){
    const t=i/steps,span=reach*t+offset
    const y=rise*Math.sin(1.69*t)-sag*t*t
    const bend=.34*Math.sin(t*2.55+j)*t
    for(const side of [-1,0,1]){
     const lateral=side*width+bend
     vertices.push(dx*span-dz*lateral,y-Math.abs(side)*width*(.25+.21*r)+side*.19*t,dz*span+dx*lateral)
     // Texture coordinates measured in the source atlas from the top left.
     if(tree)uv.push((41+213*t)/256,1-(63+side*58)/256)
     else if(j%3===1)uv.push((199+side*18)/256,1-(229-203*t)/256)
     else uv.push((42+side*21)/256,1-(244-218*t)/256)
     const light=(.52+.66*t)*tone
     colors.push(light*(.85+.35*tier),light,light*(.76+.23*r))
     const v=vertices.length/3-1
     if(i&&side>-1)idx.push(v-4,v-1,v,v-4,v,v-3)
    }
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals();return g
 }
 // A palm grows from upright spears to arching fronds, then to a short
 // skirt of older leaves. Each strip folds and twists along its midrib.
 const coconut=loader.load('/art/district/coconut.png')
 coconut.colorSpace=T.SRGBColorSpace;coconut.anisotropy=low?2:4
 const bladesMaterial=new T.MeshLambertMaterial({map:coconut,alphaTest:.305,side:T.DoubleSide,vertexColors:true})
 const depthLeaves=new T.MeshDepthMaterial({map:coconut,alphaTest:.305,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
 const palmTime={value:0},harborTime={value:0}
 const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 district.userData.wind=t=>{
  const seconds=Number.isFinite(t)?t:0
  palmTime.value=still?0:seconds
  harborTime.value=seconds*(still?.25:1)
 }
 // Identical vertex displacement in the colour and directional shadow passes.
 // The first column of texels stays attached to the crown. Only the loose
 // ends respond fully to a gust, with small phase lags along the midrib.
 function bendFrond(shader){
  shader.uniforms.palmTime=palmTime
  shader.vertexShader='uniform float palmTime; attribute vec2 flex;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   #ifdef USE_INSTANCING
    vec2 anchor=instanceMatrix[3].xz;
    float offset=dot(anchor,vec2(.31,.19));
    float u=uv.x;
    float gust=sin(palmTime*1.53+offset-u*1.37);
    float edge=uv.y*2.-1.;
    float flutter=sin(palmTime*4.37+flex.x*2.5+offset-6.2*u+edge*.72);
    float ripple=sin(palmTime*2.37+offset+flex.x-u*1.86);
    float weight=u*(.33+.67*u)*flex.y;
    vec2 breeze=vec2(.87,-.46);
    vec2 localWind=vec2(dot(instanceMatrix[0].xz,breeze),dot(instanceMatrix[2].xz,breeze));
    transformed.xz+=weight*(.232*gust+.078*ripple)*localWind;
    transformed.xz+=vec2(-localWind.y,localWind.x)*edge*flutter*u*.052;
    transformed.y+=weight*(.103*ripple+.078*gust)+edge*u*(.098*flutter+.075*ripple);
   #endif
  `)
 }
 bladesMaterial.onBeforeCompile=shader=>{
  bendFrond(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
   `float sunward=gl_FrontFacing?.28:.49;
    totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.27,1.33,.71)*sunward;`)
 }
 depthLeaves.onBeforeCompile=bendFrond
 function palmCrown(far){
  const count=far?(low?9:11):(low?19:25)
  const xyz=[],uv=[],rgb=[],flex=[],idx=[]
  for(let j=0;j<count;j++){
   const tier=j/(count-1),angle=2.39996*j+.19*Math.sin(j*37)
   const dx=Math.cos(angle),dz=Math.sin(angle),r=.5+.5*Math.sin(j*71.63)
   // Spend longitudinal segments on broad, arching leaves. The upright
   // spear cluster and short, bronze skirt have less curvature.
   const spear=tier<.16,skirt=tier>.85
   const steps=far?(low?2:3):spear||skirt?(low?3:4):(low?4:6)
   const reach=(.83+2.84*Math.sin(.12+tier*2.63))*(.83+.32*r)
   const arch=2.59-1.48*tier+.39*r,fall=.21+3.34*tier*tier
   const width=(.42+.25*Math.sin(.1+Math.PI*tier)+.095*r)*(spear?.69:1)
   const twist=.39*Math.sin(j*23.12)
   for(let i=0;i<=steps;i++){
    const t=i/steps,bend=.49*t*t*Math.cos(7*j)
    const height=arch*Math.sin(t*1.9)-fall*t*t-.21*tier
    for(const k of [-1,0,1]){
     const side=k*width*(.22+.86*Math.sin(.04+2.71*t)),lateral=bend+side
     const fringe=Math.abs(side)*(.11*Math.sin(12*t+3*j+k)+.07*Math.cos(i*21+j))
     const sweep=reach*t+Math.abs(side)*.17*t
     const fold=Math.abs(side)*(.38+.43*t)+twist*side*t+fringe
     xyz.push(dx*sweep-dz*lateral,height-fold,dz*sweep+dx*lateral)
     uv.push(t,.5+k*.5)
     const sun=(.49+.85*Math.sqrt(t))*(1.22+.42*r)*(k===0?1.14:.95)
     rgb.push(sun*(.91+.63*tier*tier),sun*(1.29-.29*tier),sun*(1.07-.41*tier))
     flex.push(angle+j*.32,.73+.35*r+k*.09)
     const n=xyz.length/3-1
     if(i&&k>-1)idx.push(n-4,n-1,n,n-4,n,n-3)
    }
   }
  }
  const g=new T.BufferGeometry()
  for(const [key,data,n] of [['position',xyz,3],['uv',uv,2],['color',rgb,3],['flex',flex,2]]){
   g.setAttribute(key,new T.Float32BufferAttribute(data,n))
  }
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
  g.boundingSphere.radius+=.66
  return g
 }
 // A flared foot, bowed stem and swollen crownshaft. Offset the rings, not
 // the texture, so the silhouette changes even when viewed against the sky.
 function coconutTrunk(far){
  const rings=far?[[0,.29],[.09,.204],[.49,.171],[.91,.129],[1,.161]]:
   [[0,.311],[.036,.235],[.14,.196],[.39,.159],[.65,.146],[.9,.127],[.976,.173],[1,.138]]
  const sides=far?6:low?7:10
  const g=new T.CylinderGeometry(1,1,7,sides,rings.length-1,true)
  const {position,uv}=g.attributes
  for(let i=0;i<position.count;i++){
   const [t,r]=rings[rings.length-1-Math.floor(i/(sides+1))]
   const bow=Math.sin(Math.PI*t),az=uv.getX(i)*Math.PI*2
   const ridge=r*(1+(.028+.083*(1-t)**14)*Math.cos(4*az+9*t))
   position.setXYZ(i,position.getX(i)*ridge+.46*bow,7*(t-.5),position.getZ(i)*ridge+.16*bow*Math.sin(t*4.8))
   uv.setY(i,t)
  }
  g.computeVertexNormals()
  return g
 }
 const stem=coconutTrunk(false),pierStem=coconutTrunk(true),pierLeaves=palmCrown(true)
 // Preserve the existing seeded street layout when swapping crown geometry.
 for(let n=0;n<(low?14*21:17*33)+8*13;n++)random()
 const umbrella=new T.ConeGeometry(1,1,10),leaves=palmCrown(false),shrubs=crown(),canopy=crown(true)
 for(let i=0;i<8;i++)hotel(-1,40+i*22.8,i*5%6,5+(i%2),i===1?2:2+i%4,i%3!==1)
 letterGeometry.setAttribute('signCell',new T.InstancedBufferAttribute(new Float32Array(letterOffsets),2))
 const trunk=new T.CylinderGeometry(.136,.245,1,9)
 function palm(x,s,y,h,park=false){
  const angle=random()*6.28,bend=(random()-.5)*.19,scale=.86+random()*.36
  // Grow the two entrance palms toward the road, leaving the lettering
  // visible down each walk without shifting their planted footprints.
  const entrance=!park&&s<35
  const a=entrance?(x>0?Math.PI:-.32):angle,lean=entrance?(x>0?.019:.094):bend
  const broad=park&&Math.sin(s*1.3)>.16,far=s>=226
  let tipX=x+h*lean,tipY=y+h,tipS=s
  if(broad){
   instance(trunk,bark,0xdcc4ab,x+h*lean/2,y+h/2,s,1,h,1,0,0,-lean)
   const size=scale*1.32
   instance(canopy,boughs,0xffffff,tipX,tipY,tipS,size,size,size,a)
  }else{
   const tilt=park?lean*.45-.097:lean*1.51,reach=h*Math.sin(tilt),rise=h*Math.cos(tilt)
   tipX=x+Math.cos(a)*reach;tipY=y+rise;tipS=s-Math.sin(a)*reach
   const thickness=entrance?(low?.9:.85):.86+.24*scale+.09*Math.sin(s)
   instance(far?pierStem:stem,bark,0xe2c3a4,(x+tipX)/2,y+rise/2,(s+tipS)/2,thickness,h/7,thickness,a,0,-tilt)
   const spread=scale*(1+.12*Math.sin(12*a)),lift=scale*(.93+.21*Math.cos(s))
   instance(far?pierLeaves:leaves,bladesMaterial,Math.sin(a)>.4?0xffedc5:0xffffff,
    tipX,tipY,tipS,spread,lift,scale,a,.12*Math.sin(s),-.13*Math.cos(a))
  }
  if(broad){
   for(let n=0;n<3;n++){
    const angle=a+n*2.095
    instance(trunk,bark,0xaa9074,x+h*lean+.32*Math.cos(angle),y+h-.48,s-.32*Math.sin(angle),.48,1.52,.48,angle,0,-.48)
   }
  }
  if(!park&&s<226){
   for(let i=0;i<3;i++){
    instance(ball,matte,i?0x56442b:0x838745,tipX+.17*Math.cos(i*2),tipY-.19,tipS+.17*Math.sin(i*2),.14,.23,.14)
   }
  }
  if(park){
   instance(sheet,shade,0x112918,x,y+.012,s,6.2,6.2,1,0,-Math.PI/2)
  }else if(y>.4){
   ao(x,s,4.5,4.5);ao(x,s,2.8,2.8)
   column(x,y+.035,s,.76,.07,0x594237)
   instance(shrubs,fronds,0xdcdf9e,x,y+.19,s,.44,.48,.44,a+.8)
   instance(shrubs,fronds,0xf2efda,x,y+.2,s,.37,.28,.37,-a)
  }
 }
 function light(k,s,x=lane(s)+k*9.35){
  column(x,3.43,s,.073,6.1,ink,metal)
  column(x,.86,s,.16,.9,ink,metal)
  column(x,6.39,s,.15,.22,brass,metal)
  box(x-.71*k,6.26,s,1.56,.11,.13,ink,metal)
  box(x-k*1.49,6.2,s,.95,.2,.39,ink,metal)
  box(x-k*1.49,6.084,s,.81,.055,.35,0xffefc9,lit)
  instance(sheet,glow,warm,x-k*1.49,6.06,s,2.9,2.9,1)
  ao(x,s,1.9,1.9)
 }
 for(const {side:k,palms,lamps,benches} of pavements){
  for(const s of palms)palm(lane(s)+k*palmOffset(k,s),s,.41,5.8+random()*4.2)
  for(const s of lamps)light(k,s)
  for(const s of benches){
   const x=lane(s)+k*12.1,a=Math.atan(lane(s+.5)-lane(s-.5))
   ao(x,s,2.3,4.6)
   // Slatted benches and a steel bin.
   const sn=Math.sin(a),cs=Math.cos(a)
   for(const dir of [-1,1])box(x+dir*.82*sn,.65,s+dir*.82*cs,.62,.48,.08,ink,metal,a)
   for(let n=0;n<4;n++){
    const off=k*(n-1.5)*.16
    box(x+off*cs,.89,s-off*sn,.135,.06,2.2,0xaf6846,matte,a)
    box(x+k*.36*cs,1+n*.13,s-k*.36*sn,.07,.105,2.2,0xaf6846,matte,a)
   }
   column(x+1.78*sn,.91,s+1.78*cs,.3,1,ink,metal)
   column(x+1.78*sn,1.34,s+1.78*cs,.32,.06,brass,metal)
  }
 }
 // The seaward edge has a steel rail on cast shoes. Inland, short brick
 // parapets interrupt the same rail. Sweep each span along its true chord.
 for(const k of [-1,1]){
  const edge=s=>lane(s)+k*(outerRail+.125)
  for(let s=25;s<225;s+=2.5){
   const dx=edge(s+2.5)-edge(s),a=Math.atan2(dx,2.5)
   const d=Math.hypot(dx,2.5),x=edge(s)+dx/2
   const parapet=k<0&&Math.floor((s-25)/7.5)%3===1
   if(parapet){
    box(x,.773,s+1.25,.25,.75,d,cream,brick,a)
    box(x,1.165,s+1.25,.36,.085,d+.008,cream,concrete,a)
   }else{
    box(x,.48,s+1.25,.235,.16,d,cream,concrete,a)
    for(const y of [.82,1.06])box(x,y,s+1.25,.071,.06,d+.02,0x426172,metal,a)
   }
   box(x,1.365,s+1.25,.125,.087,d+.024,0x294555,metal,a)
   box(edge(s),.921,s,.14,.954,.14,ink,metal,a)
   box(edge(s),.487,s,.257,.175,.266,0x677075,metal,a)
   box(edge(s),1.293,s,.147,.074,.151,brass,metal,a)
  }
  // The bank end is closed. The marina end returns onto the two piers.
  for(const y of [.69,1,1.35])box(k*10.68,y,25,4.74,.087,.087,ink,metal)
  for(const distance of [8.31,9.49,10.67,11.85]){
   column(k*distance,.904,25,.069,1.02,ink,metal)
   column(k*distance,1.4,25,.084,.07,brass,metal)
  }
  // Coping joints, reflective edge studs and driveway threshold stones.
  for(let s=26;s<225;s+=2){
   if(curbHeight(s)<walkHeight)continue
   box(lane(s)+k*8.405,.402,s,.183,.008,.022,0x716860)
   if(s%8===2)box(lane(s)+k*8.248,.241,s,.018,.077,.27,0xf7b644)
  }
  for(const center of driveways)for(const sign of [-1,1]){
   const s=center+4*sign
   instance(cube,concrete,0xd8c5a8,lane(s)+k*10.127,.218,s,3.274,.03,.108,0,0,k*.12)
  }
 }
 for(const {x,s,kind} of fixtures){
  if(kind==='beacon'){
   light(Math.sign(x-lane(s)),s,x)
   for(const y of [.92,1.11])column(x,y,s,.164,.077,0xffd884,metal)
   continue
  }
  if(kind!=='bollard')continue
  column(x,.455,s,.196,.11,0x68686a,metal)
  column(x,.892,s,.122,.94,ink,metal)
  column(x,1.351,s,.127,.083,brass,metal)
  for(const y of [1.063,1.191])column(x,y,s,.125,.064,0xffdc8a,metal)
 }
 // Stone troughs with coping and a recessed soil bed at the curb.
 for(const s of pavements[0].beds){
  const x=lane(s)-10.22,a=Math.atan(lane(s+.5)-lane(s-.5))
  box(x,.82,s,1.03,.84,3.62,s<75?0xfff0e6:cream,s<75||s>150?brick:masonry,a)
  box(x,.477,s,1.12,.142,3.72,0xb4a999,concrete,a)
  box(x,1.24,s,1.16,.113,3.76,cream,concrete,a)
  box(x,1.30,s,.86,.03,3.44,0x483a2c,matte,a)
  for(let j=-2;j<=2;j++){
   const off=j*.64
   instance(shrubs,fronds,j%2?0xb6ba89:0xe1c99a,x+off*Math.sin(a),1.32,s+off*Math.cos(a),.27,.31+.07*Math.cos(s+j),.28,j+s)
  }
  ao(x,s,2.75,6)
 }
 // Northbound Ocean Drive. East of the sidewalk is Lummus Park, then the Atlantic.
 // Continuous bands share the exact edge samples, including the meandering walk.
 const meadow=scanned('grass_ground',1,.93)
 meadow.color.setRGB(.79,1.54,.71)
 const turf=finish('leafy_grass',1,1,.64),sand=finish('coast_sand_02',1,1,.45)
 turf.color.setRGB(.45,1.38,.39);sand.color.setRGB(2.35,2.21,2.13)
 function band(i,material,scale){
  const left=shoreEdges[i],right=shoreEdges[i+1],y1=shoreLevels[i],y2=shoreLevels[i+1]
  const v=[],uv=[],idx=[]
  for(const s of shoreRows){
   const l=left(s),r=right(s),j=v.length/3
   v.push(l,y1,-s,r,y2,-s);uv.push(l/scale,s/scale,r/scale,s/scale)
   if(j)idx.push(j-2,j-1,j,j,j-1,j+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
  const b=new T.Mesh(g,material);b.receiveShadow=true;street.add(b)
 }
 const walk=pavers.clone();walk.color.setRGB(1.86,1.62,1.37)
 band(0,meadow,2.51)
 // Bent ribbons have darker bases and translucent-looking sunlit tips.
 // Distribute them in irregular seams without changing the tree layout.
 const blades=[],tones=[],tufts=[]
 let grassSeed=2539
 const noise=()=>((grassSeed=Math.imul(grassSeed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<(low?990:2050);i++){
  const s=24+noise()*201,edge=i%4
  tufts.push({s,start:blades.length/3})
  const x=[lawn(s)+noise()**2*1.6,path(s)-noise()**2*.88,path(s)+2.65+noise()*.33,dune(s)-noise()*.71][edge]
  const y=parkHeight(x,s)-.015
  const scale=(.083+.115*noise())*(edge===3?1.8:1)
  const color=new T.Color([0x7f9a44,0xb5b967,0x739040,0x647734][i%4])
  for(let j=0;j<(low?6:10);j++){
   const a=noise()*6.28,h=scale*(.46+noise()*.78),w=.003+.005*noise()
   const u=x+(noise()-.5)*.34,v=-s+(noise()-.5)*.48
   const dx=Math.cos(a)*w,dz=Math.sin(a)*w
   const bx=u+Math.sin(a)*h*.16,bz=v-Math.cos(a)*h*.16
   blades.push(u-dx,y,v-dz,u+dx,y,v+dz,bx+dx*.55,y+h*.58,bz+dz*.55,
    u-dx,y,v-dz,bx+dx*.55,y+h*.58,bz+dz*.55,bx-dx*.55,y+h*.58,bz-dz*.55,
    bx-dx*.55,y+h*.58,bz-dz*.55,bx+dx*.55,y+h*.58,bz+dz*.55,u+Math.sin(a)*h*.64,y+h,v-Math.cos(a)*h*.64)
   for(const t of [.42,.42,.95,.42,.95,.95,.95,.95,1.66])tones.push(color.r*t,color.g*t,color.b*t)
  }
 }
 // Sparse tips in the lawn interrupt the seams along the path.
 const fringe=new T.BufferGeometry()
 fringe.setAttribute('position',new T.Float32BufferAttribute(blades,3))
 fringe.setAttribute('color',new T.Float32BufferAttribute(tones,3))
 fringe.computeVertexNormals()
 // One contiguous draw for nearby blades. Keep the scanned grass underneath
 // at all distances and cap the high-detail fringe to a 72 m stretch.
 const tuftSize=(low?6:10)*9
 tufts.sort((a,b)=>a.s-b.s)
 const indices=[]
 for(const {start} of tufts)for(let i=0;i<tuftSize;i++)indices.push(start+i)
 fringe.setIndex(indices)
 district.userData.setDistance=(s,lookingBack=false)=>{
  street.visible=s<265||lookingBack
  const lo=tufts.findIndex(t=>t.s>=s-36),hi=tufts.findIndex(t=>t.s>s+36)
  if(lo<0)fringe.setDrawRange(0,0)
  else fringe.setDrawRange(lo*tuftSize,((hi<0?tufts.length:hi)-lo)*tuftSize)
 }
 const grasses=new T.Mesh(fringe,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
 grasses.material.emissive.setRGB(.028,.033,.005);grasses.receiveShadow=true;street.add(grasses)
 band(1,walk,3)
 band(2,turf,4.7)
 // Dark, smoother sand holds a damp edge above the waterline.
 sand.onBeforeCompile=shader=>{
  shader.vertexShader='varying float beachY;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n beachY=position.y;')
  shader.fragmentShader='varying float beachY;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float soaked=1.-smoothstep(-.49,-.28,beachY+(diffuseColor.r-.5)*.085);
   diffuseColor.rgb*=1.-soaked*.53;
   roughnessFactor=mix(roughnessFactor,.22,soaked);
  `)
 }
 band(3,sand,7.4)
 // Wet sand extends below the animated run-up and is exposed at low tide.
 band(4,sand,7.4)
 const ocean=new T.MeshStandardMaterial({color:0x297d92,roughness:.29,metalness:.14})
 // The distant inlet and horizon share the same two advected normal
 // samples as the Atlantic. Keep the stock environment lighting and fog.
 const shore=scene.getObjectByName('Atlantic • shore break')
 const ripples=shore?.material?.uniforms?.ripples?.value??loader.load('/art/water-normal.jpg')
 ripples.wrapS=ripples.wrapT=T.RepeatWrapping
 ocean.customProgramCacheKey=()=>'district-harbor-swell'
 ocean.onBeforeCompile=shader=>{
  shader.uniforms.harborTime=harborTime
  shader.uniforms.harborRipples={value:ripples}
  shader.fragmentShader='uniform float harborTime; uniform sampler2D harborRipples;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    vec3 harborPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec2 harborUv=harborPoint.xz;
    vec2 lapping=texture2D(harborRipples,harborUv*vec2(.078,.137)+harborTime*vec2(.068,.014)).rg-.5;
    vec2 crossing=texture2D(harborRipples,harborUv.yx*vec2(.18,.23)+harborTime*vec2(-.043,.099)).rg-.5;
    vec2 chop=lapping+.73*crossing;
    float swell=sin(dot(harborUv,vec2(.36,.59))+harborTime*1.36+chop.x);
    float rangeFade=1.-smoothstep(65.,330.,length(vViewPosition));
    vec2 gradient=(chop*vec2(.53,.57)+swell*vec2(.037,.054))*rangeFade;
    normal=transformDirection(vec3(gradient.x,1.,gradient.y),viewMatrix);
    diffuseColor.rgb=mix(vec3(.006,.101,.193),vec3(.032,.37,.36),
     (.55+.15*swell+.36*chop.x)*rangeFade);
   `)
 }
 // At long range use a single opaque water plane under the slip instead
 // of rendering a second reflected scene from the far end of the street.
 const inlet=new T.Mesh(new T.PlaneGeometry(94,245),ocean)
 inlet.rotation.x=-Math.PI/2;inlet.position.set(0,-1.24,-348.5)
 bay.add(inlet)
 // Fill the distant horizon behind the marina without covering the playable water.
 const horizon=new T.Mesh(new T.PlaneGeometry(700,670),ocean)
 horizon.rotation.x=-Math.PI/2;horizon.position.set(424,-.98,-561)
 bay.add(horizon)
 // Close the sand cut facing the marina inlet. A stone coping leads
 // into the existing eastern pier without extending into the boat lane.
 box(28.75,-.52,226.16,30.5,2.12,.35,cream,masonry)
 box(28.75,.59,226.16,30.5,.135,.45,cream,concrete)
 box(13.42,-.15,5,.16,1.1,38,cream,concrete)
 // Roped dune closures sit beyond the playable station limits. Anchor
 // them to the existing rail end posts, outside the landing and dock mouth.
 for(const s of [25,225.25]){
  const railS=s===25?25:225,railX=lane(railS)+outerRail+.125
  const first=lawn(s)+.23,last=shoreEdges[4](s)-3.5
  const spans=Math.ceil((last-first)/2.53),step=(last-first)/spans
  const startHeight=parkHeight(first,s)+.81
  const tie=Math.hypot(first-railX,s-railS)
  box((railX+first)/2,startHeight,(s+railS)/2,tie,.046,.046,0xddba83,matte,Math.atan2(railS-s,first-railX))
  let prev=startHeight
  for(let i=0;i<=spans;i++){
   const x=first+i*step,y=parkHeight(x,s)
   const end=i===0||i===spans,r=end?.099:.077
   const timber=[0x826042,0x936d4a,0x796048][i%3]
   column(x,y+.43,s,r,1.08,timber)
   column(x,y+.96,s,r+.006,.07,ink)
   column(x,y+.899,s,r+.002,.048,i%3?cream:0xffad27)
   column(x,y+.81,s,r+.012,.064,0xcd9c63)
   if(i){
    const parts=low?4:7
    let from=prev
    for(let j=1;j<=parts;j++){
     const u=j/parts,dx=step/parts
     const to=prev+(y+.81-prev)*u-.55*u*(1-u)
     const rise=to-from
     instance(cube,matte,0xd6b180,x-step+(j-.5)*dx,(from+to)/2,s,
      Math.hypot(dx,rise)+.004,.045,.045,0,0,Math.atan2(rise,dx))
     from=to
    }
   }
   prev=y+.81
  }
 }
 for(const {s,trees} of groves){
  for(const t of trees)palm(t.x,t.s,parkHeight(t.x,t.s),t.tall?6+random()*5:4.8+random()*4.4,true)
  for(let j=0;j<3;j++){
   const z=s+j*1.68,scale=.45+random()*.49
   instance(shrubs,fronds,j%2?0xf2eab5:0xbada87,dune(z)-.5,.63,z,scale,.34,scale,random()*6)
  }
 }
 // Raised, multicolour rescue pavilions, each with a cantilevered roof and sun fins.
 function pavilion(s,frame,panel,trim){
  const x=dune(s)+3.2,foot=.31
  for(const dx of [-1.68,1.68])for(const dz of [-1.49,1.49]){
   column(x+dx,1.45,s+dz,.137,2.7,frame)
   instance(cube,matte,frame,x+dx,1.5,s,.13,.14,3.52,0,dx>0?.56:-.56)
  }
  box(x,2.76,s,5.46,.29,4.82,trim)
  box(x,2.55,s,5.15,.17,4.64,frame)
  box(x,3.63,s,3.87,1.51,3.54,panel)
  for(let j=0;j<3;j++)box(x,3.22+j*.29,s,3.95,.085,3.62,trim)
  box(x,4.88,s,3.89,1.02,3.61,0xc9e8eb,glass)
  for(const k of [-1,1]){
   for(const j of [-1,0,1])box(x+k*1.97,4.8,s+j*1.81,.12,1.44,.15,frame)
   box(x,4.8,s+k*1.83,.15,1.44,.12,frame)
   for(let i=-3;i<=3;i++)box(x+k*2.64,3.38,s+i*.77,.071,.9,.071,cream)
   box(x+k*2.64,3.84,s,.12,.12,4.76,cream)
   box(x,3.84,s+k*2.32,5.32,.12,.12,cream)
  }
  for(let i=0;i<3;i++)box(x,5.41+.22*i,s,5.02+.5*i,.2,4.54+.44*i,i===1?trim:frame)
  column(x,6.94,s,.046,2.4,cream)
  box(x+.53,7.75,s,1.04,.53,.052,0xff644d)
  for(let i=0;i<9;i++)box(x,foot+i*.3,s-5.71+i*.38,1.58,.12,.44,frame)
  for(const k of [-1,1])instance(cube,matte,trim,x+k*.77,1.56,s-4.12,.12,.18,4.56,0,.66)
  const badge=sprite(512,(ctx,n)=>{
   ctx.fillStyle='#143957';ctx.fillRect(0,0,n,n);ctx.fillStyle='#fff8de';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold 123px sans-serif';ctx.fillText('MIAMI BEACH',n/2,151,472)
   ctx.font='bold 202px sans-serif';ctx.fillText('RESCUE',n/2,349,473)
  })
  badge.transparent=false
  instance(sheet,badge,0xffffff,x,3.64,s-2.401,3.33,.98,1)
 }
 pavilion(pavilions[0],0x02b5bc,0xed426e,0xffcf45)
 pavilion(pavilions[1],0xf96650,0x15bfc4,0xffdd62)
 // Sewn alternating panels and scalloped valances share a single batch.
 // The shade rests above head height even on the uphill side of the sand.
 const canvas=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.88})
 const parasolCloth=new T.BufferGeometry(),panels=[],dyes=[]
 for(let i=0;i<12;i++){
  const panel=(u,r,y)=>{
   const a=(i+u)*Math.PI/6
   return [Math.cos(a)*r,y,Math.sin(a)*r]
  }
  for(let j=0;j<2;j++){
   const u=j/2,v=u+.5
   const p=panel(u,.82,-.17),q=panel(v,.82,-.17)
   const a=panel(u,1.53,-.49),b=panel(v,1.53,-.49)
   const c=panel(u,1.53,u?-.64:-.56),d=panel(v,1.53,v===1?-.56:-.64)
   panels.push(0,0,0,...q,...p,...p,...q,...a,...a,...q,...b,...a,...b,...c,...c,...b,...d)
   for(let n=0;n<15;n++)dyes.push(...(i%2?[1,.97,.83]:[.012,.35,.49]))
  }
 }
 parasolCloth.setAttribute('position',new T.Float32BufferAttribute(panels,3))
 parasolCloth.setAttribute('color',new T.Float32BufferAttribute(dyes,3))
 parasolCloth.computeVertexNormals()
 for(const [i,{x,s}] of parasols.entries()){
  const y=parkHeight(x,s),h=2.95+.09*Math.cos(s)
  column(x,y+h/2,s,.062,h+.09,0xd7ab77)
  instance(parasolCloth,canvas,i%2?0xfffbe5:0xc7ffff,x,y+h,s,1,1,1,s)
  instance(ball,matte,cream,x,y+h+.045,s,.1,.079,.1)
 }
 // Continue the grove around the bank corner beyond the walking area.
 const beforeGrove=seed
 for(let i=0;i<12;i++){
  const s=12-i*7.8
  palm(dune(s)-1.52,s,.511,5.8+1.87*Math.cos(i*1.4),true)
 }
 seed=beforeGrove
 // Green Florida street blades and mast-arm signal clusters.
 function blade(text,w,h,x,y,s,angle=0){
  const cvs=document.createElement('canvas');cvs.width=768;cvs.height=176
  const g=cvs.getContext('2d')
  g.fillStyle='#07654f';g.fillRect(0,0,768,176)
  g.strokeStyle='#e9f8e6';g.lineWidth=7;g.strokeRect(7,7,754,162)
  g.fillStyle='white';g.textBaseline='middle';g.textAlign='center'
  g.font='bold 129px sans-serif';g.fillText(text,384,94,694)
  const tex=new T.CanvasTexture(cvs);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  const material=new T.MeshBasicMaterial({map:tex})
  box(x,y,s,w+.07,h+.07,.094,0x48535a,metal,angle)
  instance(sheet,material,0xffffff,x-Math.sin(angle)*.063,y,s-Math.cos(angle)*.063,w,h,1,angle)
 }
 for(const [i,s] of crossings.entries()){
  const x=lane(s),k=i%2?1:-1
  column(x+9.46*k,3.93,s,.116,7.06,0x536166,metal)
  column(x+9.46*k,.92,s,.243,1.1,ink,metal)
  box(x+4.3*k,7.11,s,10.49,.18,.18,0x536166,metal)
  blade((8+i)+' St',3.18,.82,x+5.88*k,6.45,s-.12)
  blade('Ocean Dr',2.42,.55,x-k*9.42,3.89,s,.29*k)
  column(x-9.42*k,2.21,s+.14,.063,3.78,0x708078,metal)
  for(const n of [.22,3.22]){
   const sx=x+k*n
   box(sx,6.4,s,.49,1.47,.38,0x1f282b,metal)
   box(sx,6.4,s+.18,.58,1.59,.12,0xd49531)
   for(let j=0;j<3;j++){
    const y=6.88-j*.48
    instance(ball,j===2?lit:matte,[0x591d1b,0x6e4220,0x57ffbd][j],sx,y,s-.226,.164,.164,.06)
    box(sx,y+.179,s-.31,.41,.042,.26,ink,metal)
   }
   instance(sheet,glow,0x20ffb4,sx,5.91,s-.45,1.32,1.32,1)
  }
 }
 // Each tower is composed in metres from its own waterfront elevation.
 // Street-side buildings face east, marina buildings face the water and the
 // far peninsula faces the approaching launch. All share the same batches.
 function tower(x,s,w,h,i){
  const far=s>=470,marina=s>=226,orientation=far?0:x<0?-Math.PI/2:Math.PI/2
  const variant=(i+(x<0?1:0)+(marina?2:0))%5
  const floors=Math.max(5,Math.round(h/3.2)),height=floors*3.2
  const width=w*[1.04,.94,.85,1.09,.94][variant],depth=w*(variant===1?.81:.96)
  const core=towers[variant===0||variant===3?0:1]
  const tint=[0xffeddf,0xd9e7e8,0xb6d4ee,0xe3cbc0,0xf7f3f1][variant]
  const cladding=variant===0||variant===3?brick:concrete
  const faceTint=[0xf8d2aa,0xfff8f2,0xc6d6e6,0xdaafa0,0xf5e0d4][variant]
  const c=Math.cos(orientation),d=Math.sin(orientation)
  function build(u,y,v,wide,tall,deep,color,m=matte){
   box(x+u*c+v*d,y,s+v*c-u*d,wide,tall,deep,color,m,orientation)
  }
  const z=-depth*.5,side=width*.5,ground=marina?.21:.28
  // Use stepped volumes with integer floor counts. Roofline offsets keep
  // the silhouette readable even through the bay's atmospheric haze.
  const retreat=variant===1?3:variant===4?2:0
  const shoulder=height-retreat*3.2
  build(0,ground+shoulder*.5,0,width,shoulder,depth,tint,core)
  const ledge=ground+shoulder
  build(0,ledge,0,width+.79,.44,depth+.79,cream,concrete)
  if(retreat){
   build(width*.075,ledge+retreat*1.6,.68,width*.74,retreat*3.2,depth*.78,tint,core)
   build(width*.075,ground+height,.68,width*.8,.32,depth*.83,cream,concrete)
  }
  const roof=ground+height
  const cap=width*(variant===2?.34:.51)
  build(-width*.09,roof+1.27,.9,cap,2.54,depth*.54,faceTint,cladding)
  build(-width*.09,roof+2.59,.9,cap+.4,.19,depth*.57,variant%2?0xf6c588:0x94c1cc,lit)
  if(variant===2||variant===4){
   build(side-.91,roof*.5+1.3,0,2.28,roof+2.57,depth+.45,0xd8e4f1,concrete)
   build(side-1.3,roof*.5+1.48,z-.32,.19,roof+2.95,.245,0xa9e6fc,lit)
   build(-side+.33,ledge*.5,z-.21,.84,ledge,.56,0xd3e0e5,concrete)
  }else{
   for(const k of [-1,1])build(k*(side-.41),ledge*.5,0,1.02,ledge,depth+.41,faceTint,cladding)
  }
  if(variant===0||variant===3){
   for(const k of [-1,1])build(k*width*.215,ledge*.5,z-.23,.69,ledge,.69,faceTint,brick)
   for(let j=3;j<floors;j+=4)build(0,ground+j*3.2,0,width+.68,.31,depth+.68,cream,concrete)
  }else{
   // Projecting balconies cast a second, narrow shadow at each slab.
   const pitch=variant===2?2:1
   for(let j=pitch;j<floors-retreat;j+=pitch){
    build(0,ground+j*3.2,0,width+.97,.205,depth+1.51,variant===1?0xf6eee1:0xc8d4d5)
   }
  }
  if(variant===1||variant===3){
   const post=x-width*.09*c+.9*d,distance=s+.9*c+width*.09*d
   column(post,roof+5.05,distance,.085,5.3,0x58636b)
   instance(ball,lit,0xff6347,post,roof+7.73,distance,.165,.165,.165)
  }
  if(!marina||i%3!==1){
   // Recessed two-storey podium and service arcade bridge the gaps between
   // towers. The waterfront remains clear of the navigable channel.
   const hall=Math.min(far?19.75:20.4,width+3.15)
   build(0,ground+3.2,z-.9,hall,6.4,2.18,0xffebd4,towers[0])
   build(0,ground+.59,z-2.1,hall,1.2,.56,0xf3d5b5,brick)
   build(0,ground+6.4,z-1.26,hall+.35,.42,3.68,cream,concrete)
   build(0,ground+3.18,z-2.41,hall+.18,.24,1.34,variant%2?0xb07456:0x596767)
   for(const f of [-.477,0,.477])build(f*hall,ground+3.19,z-2.09,.714,6.37,.68,faceTint,cladding)
  }
 }
 for(const k of [-1,1]){
  if(k<0)for(let i=0;i<7;i++){
   const s=39+i*28
   tower(-Math.max(44,42-lane(s))-random()*3,s,15,20+random()*27,i)
  }
  for(let i=0;i<8;i++)tower(k*(61+random()*4),245+i*29,16,20+random()*46,i)
 }
 // Low seawall below the last row of windows prevents a waterline gap.
 box(0,-.72,483,328,1.88,39,0xb8ada3,concrete)
 box(0,.27,463.55,328,.18,.62,cream)
 for(let i=-6;i<=6;i++)tower(i*25,480+random()*11,16,23+random()*63,Math.abs(i))
 // Rounded chine and tapered bow for the marina fleet, facing out to sea.
 const hullGeometry=new T.BufferGeometry()
 const hullVerts=[],hullIndices=[]
 const sections=[[-5.4,.02,.25],[-4.6,.8,.16],[-3.1,1.37,.07],[-1.1,1.61,0],[2.3,1.58,0],[4.8,1.41,.06]]
 for(const [z,w,dy] of sections){
  const u=hullVerts.length/3
  hullVerts.push(-w,.26+dy,z,-w*.71,-1.21,z,w*.71,-1.21,z,w,.26+dy,z)
  if(u)for(let i=0;i<4;i++){
   const a=u+i,b=u+(i+1)%4
   hullIndices.push(a,b,b-4,a,b-4,a-4)
  }
 }
 hullIndices.push(20,21,22,20,22,23)
 hullGeometry.setAttribute('position',new T.Float32BufferAttribute(hullVerts,3))
 hullGeometry.setIndex(hullIndices);hullGeometry.computeVertexNormals()
 const hullMaterial=new T.MeshLambertMaterial({side:T.DoubleSide})
 // Marina docks and berths stay outside the shared collision envelope.
 for(const k of [-1,1]){
  box(59*k,-.8,349,30,2.16,246,0xd6c7b4,concrete)
  box(44*k,.31,349,.5,.18,246,cream)
  for(let i=0;i<15;i++){
   const s=235+i*16
   palm(k*(47+random()*3),s,.25,5+random()*4)
   box(k*39,-.01,s,10,.27,1.98,0xb59273)
   for(const x of [34.3,39,43.8]){
    column(k*x,-.45,s,.21,2.8,0x4e382f)
    column(k*x,1,s,.23,.21,cream)
   }
   if(i%4===2)continue
   const x=k*(38.3+random()*1.95)
   instance(hullGeometry,hullMaterial,i%3?cream:0x27526d,x,0,s+7,1,1,1)
   box(x,.37,s+7,1.36,.21,3.98,cream)
   box(x,.82,s+7.36,.9,.22,2.24,cream)
   box(x,.38,s+3.07,2.29,.32,.35,0x885b40)
   instance(ball,matte,0x183a52,x,.15,s+7,1.27,.55,2.95)
   box(x,.49,s+7,1.2,.25,2.9,cream)
   column(x,5.3,s+6,.063,10.2,0xc1bfb9,metal)
   for(const side of [-1,1])instance(cube,metal,0xb7c5ca,x+side*.69,5.36,s+6,.026,10.04,.026,0,0,side*.139)
   box(x,2.16,s+7.6,.085,.095,3.34,cream)
   instance(ball,lit,warm,x,10.48,s+6,.08,.08,.08)
  }
 }
 for(const {g,m,items,owner} of batch.values()){
  const inst=new T.InstancedMesh(g,m,items.length)
  if(m.alphaTest>0)inst.renderOrder=2
  if(m===bladesMaterial)inst.customDepthMaterial=depthLeaves
  items.forEach(([matrix,color],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,color)})
  inst.castShadow=!low&&owner===street&&!m.transparent&&!m.isMeshBasicMaterial&&!towers.includes(m)
  inst.receiveShadow=!m.isMeshBasicMaterial
  owner.add(inst)
 }
 return district
}
