import {createMasonry} from './masonry.js'
import {bankFloor,patina} from './art/bank/finishes.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Ocean-side arcade. All static geometry is collected by finish, so the
// pilasters, window rails and terrazzo inlays share submissions.
export function addApproach(scene,low,loader=new T.TextureLoader()){
 const {brick,concrete}=createMasonry(loader,low)
 const root=new T.Group(),pi=Math.PI
 root.name='Tide Bank • Ocean Court'
 root.visible=false;scene.add(root)
 const metal=(color,metalness=.12,roughness=.56)=>new T.MeshStandardMaterial({color,metalness,roughness})
 const glow=color=>new T.MeshBasicMaterial({color,toneMapped:false})
 const gold=metal(0xd7a357,.74,.26),navy=metal(0x102b36,.36,.29)
 const cream=metal(0xffebcd),mint=metal(0x76b8aa),clay=metal(0xd88671),warm=glow(0xffdf9a)
 const foliage=loader.load('/art/district/coconut.png')
 foliage.colorSpace=T.SRGBColorSpace;foliage.anisotropy=low?2:5
 const leaf=new T.MeshLambertMaterial({map:foliage,alphaTest:.35,side:T.DoubleSide,vertexColors:true})
 leaf.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
   'totalEmissiveRadiance += diffuseColor.rgb * vec3(.29,.32,.18);')
 }
 // The HDR environment supplies sky highlights. Project the local street
 // onto the reflected ray below the skyline without a second render pass.
 const coast=loader.load('/art/finishes/coast.jpg')
 coast.colorSpace=T.SRGBColorSpace;coast.anisotropy=low?2:4
 const plate=new T.MeshStandardMaterial({color:0x88a4ad,metalness:.69,roughness:.13,
  envMapIntensity:1.4,transparent:true,opacity:.39,depthWrite:false})
 function reflectCourt(m){
  m.onBeforeCompile=shader=>{
   shader.uniforms.courtView={value:coast}
   shader.fragmentShader='uniform sampler2D courtView;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eye=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
    vec3 point=cameraPosition-eye*length(vViewPosition);
    vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
    bool sideWall=abs(ray.x)>abs(ray.z);
    float dist=sideWall?(sign(ray.x)*9.5-point.x)/ray.x:((ray.z>0.?27.5:5.5)-point.z)/ray.z;
    vec3 hit=point+ray*max(.01,dist);
    float across=sideWall?hit.z-16.:hit.x;
    vec3 mirror=texture2D(courtView,vec2(clamp(.51+across*.008,.01,.99),.505+clamp(hit.y/50.,0.,.485))).rgb;
    float edge=1.-abs(dot(normal,normalize(vViewPosition)));
    float weight=(1.-smoothstep(12.,21.,hit.y))*smoothstep(-.45,.55,hit.y);
    outgoingLight=mix(outgoingLight,mirror*1.14,weight*(.26+.56*edge*edge));
    #include <opaque_fragment>
   `)
  }
 }
 reflectCourt(plate)
 const offices=loader.load('/art/district/Facade017_1K-JPG_Color.jpg')
 offices.colorSpace=T.SRGBColorSpace;offices.anisotropy=low?2:6
 const rooms=new T.MeshStandardMaterial({map:offices,color:0xcbd5d8,roughness:.47,
  emissiveMap:offices,emissive:0xffc796,emissiveIntensity:.59})

 function finish(name,x,y,district=false){
  const tex=kind=>{
   const t=loader.load('/art/'+(district?'district/':'finishes/')+name+'-'+kind+'.jpg')
   t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=low?2:8
   if(kind==='Diffuse')t.colorSpace=T.SRGBColorSpace
   return t
  }
  return new T.MeshStandardMaterial({map:tex('Diffuse'),normalMap:tex('nor_gl'),
   normalScale:new T.Vector2(.52,.52),roughness:district?.85:.43})
 }
 const marble=finish('marble_01',1,2)
 const plinth=finish('granite_tile',1,2)
 plinth.color.setHex(0x62716c)
 patina(gold,.13);patina(navy,.18)
 const bark=finish('palm_tree_bark',1,2,true)
 const vista=loader.load('/art/shop.webp',()=>panes.forEach(m=>m.map.needsUpdate=true))
 vista.colorSpace=T.SRGBColorSpace
 const glazing=new T.MeshStandardMaterial({map:vista,color:0x89aeb7,emissiveMap:vista,emissive:0x715433,
  roughness:.19,metalness:.28,envMapIntensity:.85})
 const panes=[-1,1].map(k=>{
  const m=glazing.clone(),t=vista.clone()
  t.repeat.set(.323,1);t.offset.set(.337+k*.1615,0)
  m.map=m.emissiveMap=t;reflectCourt(m);return m
 })
 reflectCourt(glazing)
 const wall=finish('white_stucco_02',3,3,true),pavers=finish('concrete_pavers_02',15,5,true)
 const batches=new Map()
 function place(g,m,x,y,z,rz=0,ry=0,rx=0){
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z)
  if(!batches.has(m))batches.set(m,[])
  batches.get(m).push(g)
 }
 const box=(x,y,z,w,h,d,m,rz=0)=>place(new T.BoxGeometry(w,h,d),m,x,y,z,rz)
 // Select a strip of lit rooms rather than stretching an entire office
 // building across an individual window.
 function windowView(x,y,z,w,h,row,column,ry=0){
  const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
  for(let j=0;j<uv.count;j++){
   uv.setXY(j,(column+uv.getX(j)*(w>5?6.6:.71))/12,(row+.15+.72*uv.getY(j))/12)
  }
  place(g,rooms,x,y,z,0,ry)
 }
 const torus=(x,y,z,r,t,m,flat=false,arc=pi*2)=>place(new T.TorusGeometry(r,t,6,low?40:72,arc),m,x,y,z,0,0,flat?pi/2:0)
 function item(parent,g,m,x,y,z){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o
 }
 function lettering(text,x,y,z,w,h,color,back=false){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160
  const ctx=canvas.getContext('2d');ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=6
  ctx.font='600 111px Georgia, serif';ctx.fillText(text,512,86,965)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
  item(root,new T.PlaneGeometry(w,h),m,x,y,z).rotation.y=back?pi:0
 }
 bankFloor(root,true,low)
 box(0,-.111,11.4,19,.22,12.4,plinth)
 box(0,-.18,23,92,.32,12,pavers)
 box(0,-.23,9,96,.38,20,pavers)
 box(0,6.2,5.385,19,12.4,.22,concrete)
 box(0,6.9,4.2,35,13.8,1.78,wall)
 box(0,5.81,6.8,19.5,.34,3.24,concrete)
 box(0,5.71,8.44,19.55,.13,.09,gold)
 box(0,5.61,8.39,19.5,.043,.044,warm)
 for(let j=0;j<10;j++)box(0,5.61,5.86+j*.244,18.8,.076,.052,navy)
 // The foundation and wings step back above the projecting cornice.
 for(let k=-8;k<=8;k++){
  const u=k*1.89
  box(u,9.21,5.52,1.66,5.82,.086,navy)
  windowView(u,7.73,5.576,1.55,2.77,Math.abs(k+3)%10,(k+12)%11)
  windowView(u,10.64,5.576,1.55,2.75,Math.abs(k+8)%10,(k+9)%11)
  place(new T.PlaneGeometry(1.61,5.82),plate,u,9.21,5.591)
  for(const sign of [-1,1])box(u+.826*sign,9.21,5.62,.058,5.83,.235,marble)
  box(k*1.89,9.21,5.62,.051,5.82,.07,gold)
  for(const y of [7.04,9.21,11.4])box(k*1.89,y,5.63,1.65,.079,.072,cream)
 }
 for(const y of [6.12,9.21,12.34])box(0,y,5.72,33,.19,.74,concrete)
 box(0,2.75,5.6,3.33,5.5,.21,navy)
 for(let i=-8;i<=8;i++)box(i*.175,3,5.72,.034,4.84,.052,gold)
 box(0,2.68,5.8,2.69,2.86,.12,navy)
 for(const r of [.84,.9])torus(0,3,5.9,r,.025,gold)
 for(let i=-4;i<=4;i++)box(0,3,5.94,.024,1.44,.034,gold,i*pi/10)
 box(0,2.65,5.98,1.48,.72,.06,navy)
 for(let i=0;i<3;i++)box(0,2.53+i*.14,6.03,1.17+i*.13,.045,.04,warm)
 lettering('T I D E   B A N K',0,1.76,5.88,2.48,.43,'#ffdf9e')
 for(const r of [1.25,1.39,1.86])torus(0,.005,12,r,.012,gold,true)
 for(let i=0;i<16;i++){
  const a=i*pi/8
  place(new T.BoxGeometry(.043,.006,i%2?.62:1.13),gold,Math.sin(a)*.62,.005,12+Math.cos(a)*.62,0,a)
 }
 function palm(x,z,h){
  const phase=x*.43+z*.77,lean=-Math.sign(x)*(.24+.13*Math.cos(phase))
  place(new T.CylinderGeometry(.75,.54,.89,24,1,true),marble,x,.445,z)
  place(new T.CylinderGeometry(.716,.716,.045,24),plinth,x,.833,z)
  torus(x,.88,z,.735,.045,gold,true)
  torus(x,.11,z,.569,.021,navy,true)
  const trunk=new T.CylinderGeometry(1,1,h,low?9:14,10,true)
  const pos=trunk.attributes.position
  for(let j=0;j<pos.count;j++){
   const t=trunk.attributes.uv.getY(j),bend=Math.sin(pi*t)
   const r=.109+.046*(1-t)+.068*Math.exp(-13*t)+.048*Math.pow(t,11)
   pos.setXYZ(j,pos.getX(j)*r+t*lean+.126*bend*Math.sin(phase),pos.getY(j),
    pos.getZ(j)*r+.17*bend*Math.cos(phase))
  }
  trunk.computeVertexNormals();place(trunk,bark,x,.81+h/2,z)
  const count=low?16:21
  for(let i=0;i<count;i++){
   const age=i/(count-1),a=i*2.39996+phase,r=.5+.5*Math.sin(i*13.1+x+z)
   const reach=(.77+1.19*Math.sin(age*2.7))*(.87+.28*r)
   const g=new T.PlaneGeometry(1,1,low?5:7,2),p=g.attributes.position
   const colors=[]
   for(let j=0;j<p.count;j++){
    const t=g.attributes.uv.getX(j),k=2*g.attributes.uv.getY(j)-1
    const side=k*(.29+.116*r)*(.57+.43*Math.sin(.18+t*2.72))
    const y=(1.42-.96*age)*Math.sin(1.97*t)-(.12+age*age*1.36)*t*t
    const sun=(.72+.56*t)*(1.1+.39*r)
    colors.push(sun*(.95+.38*age*age),sun*(1.19-.17*age),sun*(1.06-.43*age))
    p.setXYZ(j,side+.19*t*t*Math.cos(a),y-.11*age-Math.abs(side)*(.4+.37*t)+side*.37*Math.sin(a),reach*t)
   }
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   g.computeVertexNormals();place(g,leaf,x+lean,h+.81,z,0,a)
  }
 }
 const routes=[]
 for(const k of [-1,1]){
  const x=4*k,route=k<0?'gallery':'atrium',color=k<0?0xff8869:0x52fbe0
  const light=glow(color)
  // Recessed side bays, ashlar joints, stone skirting and frosted sconces.
  box(k*7.99,2.77,5.56,3.04,5.54,.12,brick)
  for(let j=0;j<7;j++){
   const y=.394+j*.79
   box(k*7.99,y,5.633,2.97,.777,.066,j?brick:plinth)
  }
  for(const y of [.17,.79,5.42])box(k*7.99,y,5.72,3.08,.056,.145,gold)
  box(k*7.72,2.92,5.74,.62,1.79,.154,navy)
  for(const y of [2.16,3.68])box(k*7.72,y,5.86,.58,.145,.32,gold)
  for(let i=-2;i<=2;i++)box(k*7.72+i*.1,2.92,5.924,.071,1.41,.116,warm)
  for(const y of [2.39,3.45])box(k*7.72,y,6.005,.57,.053,.073,gold)
  for(let i=0;i<12;i++){
   const col=i%4,row=Math.floor(i/4)
   box(k*(2.7+col*.85),5.587,6.16+row*.79,.32,.04,.13,warm)
  }
  for(const d of [1.56,1.65,6.56,6.65,7.85])box(k*d,.004,11.48,.033,.007,11.91,gold)
  for(const z of [8.6,9.01,14.98,15.16,16.66])box(x,.006,z,4.92,.007,.028,gold)
  // Deep-set dark reveal behind each pair of sliding glazed panels.
  box(x,2.62,5.59,4.46,5.22,.18,navy)
  box(x,1.67,5.707,3.52,3.35,.04,glazing)
  // Receding brass reveals and a lit threshold come into view as the
  // panels retract. The bank lobby itself starts after the transition.
  for(let i=0;i<3;i++){
   const w=3.38-i*.48,h=3.33-i*.32
   for(const side of [-1,1])box(x+side*w*.5,h*.5,5.74,.042,h,.016,i===1?warm:gold)
   box(x,h,5.74,w,.034,.016,i===1?warm:gold)
  }
  box(x,.026,5.96,3.45,.04,.42,gold)
  box(x,3.91,5.73,3.92,.74,.12,navy)
  lettering(k<0?'G A L L E R Y':'A T R I U M',x,3.92,5.83,3.26,.58,k<0?'#ffb69b':'#a2fff2')
  for(const y of [3.46,4.35,5.21])box(x,y,5.82,4.14,.05,.09,gold)
  for(let n=-7;n<=7;n++)box(x+n*.243,4.78,5.8,.032,.63,.045,gold,n*.105)
  const doors=[]
  for(const side of [-1,1]){
   const pillar=x+side*2.16
   box(pillar,2.79,5.83,.61,5.58,.62,marble)
   for(const y of [.23,5.33])box(pillar,y,5.85,.78,.44,.76,navy)
   for(const y of [.48,.58,5.04,5.14])box(pillar,y,5.85,.76,.044,.76,gold)
   for(const offset of [-.16,0,.16])box(pillar+offset,2.79,6.16,.036,4.39,.048,gold)
   box(x+side*1.79,1.7,5.99,.055,3.4,.066,light)
   const panel=new T.Group();root.add(panel);panel.position.set(x+side*.865,0,5.86)
   doors.push({panel,side})
   const part=(a,y,z,w,h,d,m)=>item(panel,new T.BoxGeometry(w,h,d),m,a,y,z)
   part(0,1.69,0,1.73,3.38,.1,panes[side===1?1:0])
   part(0,.211,.061,1.655,.27,.031,navy)
   for(const a of [-.816,.816])part(a,1.69,.078,.075,3.38,.09,gold)
   for(const y of [.12,.33,2.65,3.3])part(0,y,.078,1.72,.066,.085,gold)
   for(const a of [-.58,0,.58])part(a,2.98,.077,.029,.59,.063,gold)
   item(panel,new T.CylinderGeometry(.038,.038,.95,12),gold,-side*.59,1.36,.205)
   for(const y of [1.03,1.69])part(-side*.59,y,.205,.083,.03,.078,navy)
   // Consolidate the movable brasswork on each panel into one draw.

   for(const y of [.964,1.76])part(-side*.59,y,.129,.062,.066,.18,gold)
   for(const m of [gold,navy]){
    const parts=[]
    for(const o of panel.children.slice())if(o.material===m){
     o.updateMatrix();parts.push(o.geometry.applyMatrix4(o.matrix));o.removeFromParent()
    }
    const trim=item(panel,mergeGeometries(parts),m,0,0,0)
    trim.receiveShadow=true
    for(const g of parts)g.dispose()
   }
  }
  box(x,.55,7,.33,1.1,.31,navy)
  box(x,.045,7,.58,.09,.56,gold)
  box(x,1.23,7,.63,.52,.22,gold)
  box(x,1.23,7.12,.56,.46,.042,navy)
  torus(x,1.26,7.15,.117,.012,light)
  box(x,1.26,7.16,.085,.085,.014,light,pi/4)
  for(const r of [.81,.94])torus(x,.019,7.21,r,.016,r<.9?light:gold,true)
  const gauge=item(root,new T.RingGeometry(.84,.91,64),light,x,.021,7.21)
  gauge.rotation.x=-pi/2
  const wash=new T.PointLight(color,3,4,1.7);wash.position.set(x,1.14,7.53);root.add(wash)
  routes.push({route,doors,gauge,wash})
  for(const z of [7.4,14.8,21.3])palm(8.79*k,z,3.1+.68*Math.sin(z))
  // Keep the street-side glass at its original boundary. A continuous
  // interior, hanging shades and bronze rails sit behind it in separate planes.
  box(11.07*k,2.7,10.6,.22,5.4,11,wall)
  box(10.2*k,.22,10.6,1.57,.44,11,plinth)
  box(10.2*k,4.98,10.6,1.57,.78,11,concrete)
  for(const edge of [5.26,16.01])box(10.2*k,2.62,edge,1.57,5.24,.25,brick)
  place(new T.PlaneGeometry(10.5,4.16),glazing,10.92*k,2.51,10.59,0,-k*pi/2)
  place(new T.PlaneGeometry(10.5,4.16),plate,9.43*k,2.51,10.59,0,-k*pi/2)
  for(let i=0;i<=5;i++){
   const u=5.39+i*2.08
   box(9.44*k,2.5,u,.24,4.14,.122,navy)
   box(9.302*k,2.5,u,.052,4.14,.049,gold)
   if(i===5)continue
   box(9.38*k,3.81,u+1.04,.14,.072,2.04,gold)
   box(9.39*k,4.21,u+1.04,.108,.75,.052,gold)
   place(new T.CylinderGeometry(.025,.025,.79,6),gold,10.11*k,4.19,u+1.04)
   place(new T.CylinderGeometry(.139,.305,.226,12),navy,10.11*k,3.73,u+1.04)
   place(new T.CylinderGeometry(.264,.264,.042,12),warm,10.11*k,3.60,u+1.04)
   box(10.28*k,.93,u+1.04,.68,.97,1.89,navy)
   box(10.28*k,1.44,u+1.04,.75,.07,1.98,marble)
   box(9.923*k,1.31,u+1.04,.02,.03,1.87,warm)
  }
  for(const y of [.44,4.61,5.22])box(9.42*k,y,10.6,.36,.11,10.9,gold)
 }
 // A continuous promenade and recessed hotel windows hold up to reverse orbit.
 for(let i=-4;i<=4;i++){
  const x=i*10.2,h=10+Math.cos(i*3)*2
  box(x,h/2,31,10.18,h,7,i%2?brick:Math.abs(i)===2?wall:concrete)
  for(let j=0;j<3;j++){
   const y=1.95+j*2.68
   box(x,y,27.42,9.5,1.86,.19,navy)
   if(j===0)place(new T.PlaneGeometry(9.34,1.78),glazing,x,y,27.302,0,pi)
   else windowView(x,y,27.30,9.34,1.78,Math.abs(i*3+j)%11,Math.abs(i+j)%5,pi)
   place(new T.PlaneGeometry(9.34,1.78),plate,x,y,27.21,0,pi)
   box(x,y+.56,27.16,9.38,.06,.081,navy)
   box(x,y-.92,27.12,9.65,.095,.56,marble)
   for(const d of [-1,1])box(x+4.81*d,y,27.27,.29,2.67,.52,marble)
   for(let a=-3;a<=3;a++)box(x+a*1.3,1.95+j*2.68,27.20,.095,1.87,.15,cream)
   box(x,.93+j*2.68,27.03,10.2,.22,1.34,concrete)
  }
  box(x,h+.09,31,10.25,.24,7.48,concrete)
  for(const k of [-1,1]){
   box(x+4.92*k,h/2,27.16,.29,h,.57,brick)
   box(x+4.92*k,h+.19,27.16,.41,.09,.75,cream)
   box(x+4.92*k,h-.51,27.16,.35,.13,.66,gold)
  }
  if(i%2)for(let n=-3;n<=3;n++){
   box(x+n*1.29,h-.65,27.38,1.16,.58,.32,navy)
   for(let k=0;k<4;k++)box(x+n*1.29,h-.86+k*.126,27.17,1.16,.036,.19,concrete)
  }
  for(let j=-2;j<=2;j++)box(x+j*1.96,3.01,26.76,.22,.056,.53,warm)
  box(x,3.28,26.72,9.9,.47,1.69,i%2?clay:navy)
  box(x,3.531,26.72,9.92,.055,1.74,gold)
  if(Math.abs(i)<2)lettering(i===0?'M I R A M A R':i<0?'C A F É':'L I D O',x,3.26,25.85,2.66,.43,'#ffe7b2',true)
 }
 for(const [m,list] of batches){
  const batch=item(root,mergeGeometries(list),m,0,0,0)
  batch.receiveShadow=true;batch.castShadow=!low&&!m.isMeshBasicMaterial&&!m.transparent
  for(const g of list)g.dispose()
 }
 let time=0
 return (r,dt)=>{
  root.visible=r.stage==='entry'
  if(!root.visible)return
  time+=dt
  for(const {route,doors,gauge,wash} of routes){
   const selected=r.entry?.route===route
   const open=selected?r.entry.open||0:0
   for(const {panel,side} of doors){
    // Slide into the jamb. Compress the section inside the wall pocket
    // so the handle and frame never bleed through the adjacent relief.
    panel.scale.x=1-.98*open
    panel.position.x=side*(1.73-.865*panel.scale.x)+(route==='gallery'?-4:4)
   }
   gauge.geometry.setDrawRange(0,selected?Math.floor((r.entry.progress||0)*64)*6:0)
   wash.intensity=selected?6+open*4:2.8+.45*Math.sin(time*3)
  }
 }
}
