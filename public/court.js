import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {patina} from './art/bank/finishes.js'

// Static stone, bronze and enamel are merged by finish across both courts.
// All dimensions below are metres. Positive station s is negative world Z.
export function addCourt(scene,low,loader=new T.TextureLoader()){
 const root=new T.Group(),batches=new Map(),routes=[]
 root.name='Tide Bank • street entrances'
 root.visible=false
 scene.add(root)
 // Match the district's sampler state so cloned textures can share a GPU
 // upload as well as the source image. Tiling stays in the mesh UVs.
 function tile(path,color=true){
  const t=loader.load(path)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=low?2:6
  t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace
  return t
 }
 const granite=channel=>tile('/art/bank/granite_tile_03-'+channel+'.jpg',channel==='Diffuse')
 const stone=new T.MeshStandardMaterial({vertexColors:true,map:granite('Diffuse'),normalMap:granite('nor_gl'),
  normalScale:new T.Vector2(.46,.46),roughnessMap:granite('arm'),roughness:.77})
 const metal=patina(new T.MeshStandardMaterial({vertexColors:true,metalness:.61,roughness:.24}),.105)
 const glazing=new T.MeshStandardMaterial({vertexColors:true,metalness:.64,roughness:.145,envMapIntensity:1.52})
 const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const navy=0x123244,gold=0xe0b36c,ivory=0xffecd0,warm=0xffdfa0
 function box(m,color,x,y,s,w,h,d,angle=0,parts=null){
  const g=new T.BoxGeometry(w,h,d)
  const {position,normal,uv}=g.attributes
  const c=new T.Color(color),colors=[]
  for(let i=0;i<position.count;i++){
   const X=x+position.getX(i),Y=y+position.getY(i),S=s-position.getZ(i)
   const floor=Math.abs(normal.getY(i))>.5
   const axis=Math.abs(normal.getX(i))>.5?S:X
   uv.setXY(i,axis/2.75,(floor?S:Y)/2.75)
   // Bake the shaded threshold and wall contact into the granite.
   const fade=m===stone&&floor?.68+.32*T.MathUtils.smoothstep(S,16,18.5):1
   colors.push(c.r*fade,c.g*fade,c.b*fade)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.rotateY(angle);g.translate(x,y,-s)
  if(parts)parts.push(g)
  else{
   if(!batches.has(m))batches.set(m,[])
   batches.get(m).push(g)
  }
 }
 function join(parts,m,name,parent=root){
  const mesh=new T.Mesh(mergeGeometries(parts),m)
  mesh.name=name;mesh.receiveShadow=mesh.castShadow=!m.isMeshBasicMaterial&&!low
  parent.add(mesh)
  for(const g of parts)g.dispose()
  return mesh
 }
 // One enamel sign atlas. Its front normals face the street, toward -Z.
 const atlas=document.createElement('canvas')
 atlas.width=low?768:1280;atlas.height=atlas.width/2
 const g=atlas.getContext('2d'),signs=[]
 g.scale(atlas.width/1024,atlas.height/512)
 const enamel=new T.CanvasTexture(atlas)
 enamel.colorSpace=T.SRGBColorSpace;enamel.anisotropy=low?2:6
 const signFinish=new T.MeshBasicMaterial({map:enamel,toneMapped:false})
 const sign=(cx,index,label,tint)=>{
  g.save();g.translate(0,index*256)
  g.fillStyle='#0a2130';g.fillRect(0,0,1024,256)
  g.lineWidth=3;g.strokeStyle='#d2af71';g.strokeRect(10,10,1004,236)
  g.textBaseline='middle';g.textAlign='center'
  g.fillStyle='#ffe3ab';g.font='bold 68px sans-serif'
  g.fillText('T I D E   B A N K',512,66,668)
  g.fillStyle=tint;g.shadowColor=tint;g.shadowBlur=9
  g.font='bold 127px sans-serif';g.fillText(label,512,169,760)
  g.strokeStyle=tint;g.lineWidth=10
  for(const x of [97,927]){
   g.beginPath();g.moveTo(x-39,154);g.lineTo(x,190);g.lineTo(x+39,154);g.stroke()
   for(let j=0;j<3;j++)g.fillRect(x-40+j*8,58+15*j,80-16*j,5)
  }
  g.restore()
  const panel=new T.PlaneGeometry(4.22,1.055)
  const uv=panel.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,(1-index+uv.getY(i))*.5)
  panel.rotateY(Math.PI);panel.translate(cx,4.52,-17.39);signs.push(panel)
 }
 for(const side of [-1,1]){
  const x=side*10.65,west=side<0,route=west?'gallery':'atrium'
  const tint=west?0xff956e:0x65ffea
  const lamp=new T.MeshBasicMaterial({color:tint,toneMapped:false})
  sign(x,west?0:1,route.toUpperCase(),west?'#ffa582':'#79fff0')
  // A flush sill meets the half-metre sidewalk grid at s=24. The
  // existing cross rail remains the only rail across the walking route.
  box(stone,0xfff8ec,side*10.625,.161,19.865,4.75,.48,8.29)
  for(const offset of [8.38,12.95]){
   const u=side*offset
   box(stone,0x405665,u,.44,20.5,.16,.083,9)
   for(const h of [.73,1.036,1.39])box(metal,h>1.3?gold:navy,u,h,20.5,.068,.061,9)
   for(let j=0;j<6;j++){
    const s=16.27+j*1.71
    box(metal,navy,u,.924,s,.092,1.028,.092)
    box(metal,navy,u,.547,s,.156,.146,.156)
    box(metal,gold,u,1.286,s,.104,.066,.104)
    box(light,warm,u,1.435,s,.085,.026,.085)
   }
   for(const d of [.17,.211])box(metal,gold,u+(offset<10?1:-1)*side*d,.405,20.07,.022,.006,7.77)
  }
  // The existing bank windows end at s=15.945. A shallow shadow box
  // backs the moving glass. The canopy wraps the old projecting cornice.
  box(metal,0x081a23,x,1.982,15.978,3.08,3.15,.054)
  for(let i=0;i<3;i++){
   const w=2.37-.38*i,h=2.77-.21*i
   for(const k of [-1,1])box(light,i===0?tint:warm,x+k*w/2,.4+h/2,16.013,.026,h,.011)
   box(light,warm,x,.4+h,16.013,w,.023,.011)
  }
  for(const k of [-1,1]){
   const pier=x+k*1.85
   box(stone,ivory,pier,2.02,15.966,.846,3.3,.485)
   box(metal,navy,pier,1.997,16.223,.602,3.118,.048)
   for(let j=-2;j<=2;j++)box(metal,gold,pier+j*.104,1.998,16.263,.031,2.944,.05)
   box(metal,navy,pier,2.11,16.293,.236,1.29,.074)
   box(light,warm,pier,2.11,16.34,.169,1.15,.026)
   box(light,tint,x+k*1.412,1.98,16.217,.024,3.136,.028)
   box(stone,0x69717a,pier,.566,16.045,.854,.33,.521)
  }
  box(metal,navy,x,3.736,16.51,4.67,.416,1.58)
  box(stone,ivory,x,3.963,16.524,4.68,.128,1.623)
  box(metal,gold,x,3.759,17.307,4.65,.078,.056)
  box(light,tint,x,3.659,17.308,4.65,.036,.05)
  for(let i=-3;i<=3;i++)box(light,warm,x+.57*i,3.521,16.78,.19,.027,.37)
  box(metal,navy,x,4.52,16.627,4.42,1.16,1.48)
  for(let i=0;i<3;i++)box(metal,i===1?navy:gold,x,5.12+i*.079,16.635,4.55-i*.17,.083,1.48-i*.11)
  // The two leaves slide into the jambs. Compress only the hidden section
  // so bronze hardware cannot emerge through the sides of the portico.
  const leaves=[]
  for(const k of [-1,1]){
   const parts=[]
   function part(u,y,z,w,h,d,c){box(glazing,c,u,y,z,w,h,d,0,parts)}
   part(0,1.968,0,1.4,3.12,.058,0x35616d)
   for(const u of [-.668,.668])part(u,1.968,.053,.055,3.12,.067,gold)
   for(const h of [.58,2.83,3.49])part(0,h,.056,1.38,h<1?.308:.064,.056,h<1?navy:gold)
   for(let j=-3;j<=3;j++)part(j*.159,3.161,.061,.024,.59,.035,gold)
   part(-k*.488,1.605,.125,.043,.841,.048,0xffcf80)
   for(const y of [1.214,1.997])part(-k*.488,y,.078,.049,.047,.104,gold)
   leaves.push({k,mesh:join(parts,glazing,route+' • sliding glass')})
  }
  const inlays=[]
  for(const [inner,outer] of [[1.444,1.5],[1.318,1.331],[.336,.392]]){
   const hoop=new T.RingGeometry(inner,outer,low?48:80)
   hoop.rotateX(-Math.PI/2);hoop.translate(x,.414,-17.88);inlays.push(hoop)
  }
  // Paired chevrons point back toward the access reader from the fence.
  for(const s of [20.42,21.55,22.68]){
   for(const k of [-1,1]){
    const slash=new T.PlaneGeometry(.61,.097)
    slash.rotateX(-Math.PI/2);slash.rotateY(k*.53)
    slash.translate(x+k*.248,.414,-s);inlays.push(slash)
   }
  }
  const pad=join(inlays,lamp,route+' • access pad')
  const gauge=new T.Mesh(new T.RingGeometry(1.357,1.424,80),new T.MeshBasicMaterial({color:warm,toneMapped:false}))
  gauge.position.set(x,.416,-17.88);gauge.rotation.x=-Math.PI/2;gauge.visible=false;root.add(gauge)
  routes.push({x,route,leaves,pad,gauge,color:lamp.color.clone()})
 }
 // Close the space normally filled by the separate playable lobby.
 // This frontage, including its steps, stays inside the closed centre lane.
 const jade=0x205057,bronze=0x805232
 box(stone,ivory,0,4.62,8.65,17.99,9.58,14.14)
 box(stone,ivory,0,5.18,15.82,16.43,10.49,.32)
 box(stone,0xf2d4b1,0,10.34,15.97,16.46,.26,.52)
 box(metal,navy,0,5.1,16.018,16.37,8.96,.116)
 box(stone,0xf5ddbc,0,.217,20,16.49,.48,8)
 for(let j=0;j<4;j++){
  const s=18.7-j*.52
  box(stone,j%2?ivory:0xe9d3bb,0,.535+j*.154,s,15.93,.155,4.91-j*1.04)
  box(metal,bronze,0,.607+j*.154,s+2.435-j*.52,15.94,.028,.08)
 }
 for(let j=-3;j<=3;j++){
  const x=j*2.26
  box(glazing,0x40707d,x,4.968,16.126,2.046,7.89,.09)
  for(const h of [1.48,3.27,6.41,8.08])box(metal,gold,x,h,16.203,2.135,.06,.084)
  for(let n=-1;n<=1;n++)box(metal,bronze,x+n*.528,4.925,16.211,.047,7.85,.079)
  for(const h of [1.28,9.11])box(stone,ivory,x,h,16.249,2.17,.38,.51)
 }
 for(let j=0;j<=7;j++){
  const x=(j-3.5)*2.26
  box(stone,ivory,x,5.26,16.271,.43,8.62,.623)
  box(metal,navy,x,5.297,16.586,.246,7.99,.042)
  for(const k of [-1,1])box(metal,gold,x+k*.074,5.3,16.625,.032,7.86,.052)
  box(stone,0x9b8064,x,1.407,16.372,.61,.81,.697)
  box(metal,gold,x,1.85,16.418,.62,.109,.65)
  box(light,warm,x,3.017,16.681,.118,1.86,.086)
 }
 for(const [y,w,h,d,color,m] of [[4.89,16.26,.21,1.35,ivory,stone],[5.086,16.27,.19,1.41,gold,metal],
  [5.63,15.99,.93,1.29,navy,metal],[6.16,16.21,.131,1.43,gold,metal],[6.32,16.27,.181,1.51,ivory,stone],
  [9.54,16.36,.28,.88,ivory,stone],[9.75,16.39,.108,.92,gold,metal]]){
  box(m,color,0,y,16.68,w,h,d)
 }
 // Crop the upper line from the same enamel sign atlas for the main bank.
 const nameplate=new T.PlaneGeometry(8.34,.9)
 const nameUV=nameplate.attributes.uv
 for(let i=0;i<nameUV.count;i++)nameUV.setXY(i,.112+.776*nameUV.getX(i),.784+.17*nameUV.getY(i))
 nameplate.rotateY(Math.PI);nameplate.translate(0,5.627,-17.341);signs.push(nameplate)
 for(const k of [-1,1])for(let j=0;j<3;j++)box(light,warm,k*(5.97+j*.219),5.62+j*.175-.175,17.351,2.85-j*.46,.037,.061)
 // The west arcade turns the corner behind the last rail shoe. The
 // hotel screen below has its own deep piers and slab fronts.
 const facade=tile('/art/district/Facade024A_1K-JPG_Color.jpg')
 const hotel=new T.MeshStandardMaterial({map:facade,metalness:.19,roughness:.47})
 const skin=[]
 function elevation(x,y,s,width,height,ry){
  const wall=new T.PlaneGeometry(width,height)
  const uv=wall.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/16,uv.getY(i)*height/38.4)
  wall.rotateY(ry);wall.translate(x,y,-s);skin.push(wall)
 }
 box(stone,ivory,-42,11.04,24.3,12.24,22.62,23.8)
 elevation(-35.849,11.6,24.3,23.72,19.2,Math.PI/2)
 for(let i=0;i<=6;i++)box(stone,ivory,-35.51,2+i*3.2,24.3,.9,.24,24)
 for(let i=0;i<=6;i++)box(stone,ivory,-35.55,11.3,12.53+i*3.93,.79,22.14,.334)
 box(metal,jade,-35.38,2.23,24.3,1.49,.64,23.97)
 box(stone,0xffe4c2,-32.44,4.4,16.25,6.88,8.96,3.84)
 elevation(-32.44,4.09,18.193,6.82,6.4,Math.PI)
 box(stone,ivory,-32.44,8.24,18.21,7.09,.51,1.28)
 box(metal,gold,-32.44,7.874,18.74,7.07,.16,.19)
 join(skin,hotel,'Courtyard • west hotel')
 box(stone,0xe4d1ac,13.25,.151,19.857,.5,.5,8.286)
 box(stone,0xead3b6,-24.41,.12,19.73,22.81,.584,8.53)
 box(stone,0xffe3b6,-24.76,.138,27.17,22.22,.558,5.33)
 // Inlaid avenues, low raised beds and folded fan leaves fill the
 // foreground outside the vault lanes. Both sides share one foliage draw.
 const foliage=new T.MeshLambertMaterial({map:tile('/art/district/fern-color.jpg'),
  alphaMap:tile('/art/district/fern-mask.jpg',false),alphaTest:.35,side:T.DoubleSide,vertexColors:true})
 foliage.emissive.setRGB(.019,.036,.008)
 const xyz=[],rgb=[],uvs=[],indices=[]
 function fan(x,y,s,size,phase){
  const count=low?7:10
  for(let i=0;i<count;i++){
   const a=phase+i*2.39996,dx=Math.cos(a),dz=Math.sin(a),t=i/count
   const length=size*(.41+t*.69),rise=size*(1.32-t*.6)
   const tone=1.2+.45*Math.cos(i*7.37+phase)
   for(let n=0;n<4;n++){
    const u=n/3,r=length*u,h=rise*Math.sin(u*1.77)-size*t*.59*u*u
    for(const edge of [-1,1]){
     const w=edge*size*.163
     xyz.push(x+dx*r-dz*w,y+h,-s+dz*r+dx*w)
     uvs.push((42+edge*21)/256,1-(244-218*u)/256)
     const v=(.39+u)*tone
     rgb.push(v*1.16,v*1.55,v*.82)
     const j=xyz.length/3-1
     if(n&&edge===1)indices.push(j-3,j-2,j,j-3,j,j-1)
    }
   }
  }
 }
 function bed(x,s,w,d,base){
  box(stone,0x635648,x,base+.223,s,w,.465,d)
  box(stone,ivory,x,base+.5,s,w+.079,.13,d+.079)
  box(metal,0x392d21,x,base+.571,s,w-.18,.033,d-.18)
  const count=Math.ceil(Math.max(w,d)/.93)
  for(let i=0;i<count;i++){
   const u=(i+.5)/count-.5
   fan(x+(w>d?u*w:0),base+.568,s+(w>d?0:u*d),.658+.219*Math.sin(i*7+x),i+x)
  }
 }
 for(const k of [-1,1]){
  bed(6.137*k,22.529,3.69,1.282,.457)
  bed(14.42*k,20.53,1.74,6.32,k<0?.412:.429)
  bed(20.76*k,17.62,8.78,1.417,k<0?.412:.46)
  for(let n=0;n<3;n++)box(metal,n===1?jade:gold,k*(3.16+n*.121),.466,22.58,.062,.016,2.78)
 }
 bed(-23.67,23.017,15.92,1.408,.412)
 bed(-24.54,25.67,16.84,1.386,.417)
 for(let n=0;n<5;n++){
  const x=-16.35-n*3.78
  box(metal,gold,x,.423,20.18,.043,.014,3.62)
  box(stone,ivory,x,.946,23.55,.42,1.17,.42)
  box(metal,navy,x,1.68,23.55,.239,.346,.239)
  box(light,warm,x,1.705,23.55,.25,.207,.25)
  box(metal,gold,x,1.91,23.55,.356,.089,.356)
 }
 const leaves=new T.BufferGeometry()
 for(const [key,data,n] of [['position',xyz,3],['uv',uvs,2],['color',rgb,3]])leaves.setAttribute(key,new T.Float32BufferAttribute(data,n))
 leaves.setIndex(indices);leaves.computeVertexNormals()
 join([leaves],foliage,'Courtyard • garden beds')
 for(const [m,parts] of batches)join(parts,m,m===stone?'Court • granite':m===metal?'Court • bronze':'Court • lamps')
 join(signs,signFinish,'Tide Bank • wayfinding')
 return function update(r,elapsed=0,viewerS){
  const near=viewerS??Math.min(...(r.players||[]).map(p=>p?.seat?r.ride?.s??Infinity:p?.s??Infinity))
  root.visible=!!r.roam&&near<115
  if(!root.visible)return
  for(const {x,route,leaves,pad,gauge,color} of routes){
   const active=r.entry?.route===route
   const open=active?T.MathUtils.clamp(r.entry.open||0,0,1):0
   for(const {k,mesh} of leaves){
    mesh.visible=open<1
    mesh.scale.x=1-open
    mesh.position.set(x+k*.7*(1+open),0,-16.12)
   }
   pad.material.color.copy(color).multiplyScalar(active?1.46:.84+.16*Math.sin(elapsed*2.71))
   gauge.visible=active&&r.entry.progress>0
   if(gauge.visible)gauge.geometry.setDrawRange(0,6*Math.floor(80*Math.min(1,r.entry.progress)))
  }
 }
}
