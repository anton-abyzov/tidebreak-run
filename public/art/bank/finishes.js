import * as T from 'three'

const maps=new Map()
function load(name){
 if(!maps.has(name)){
  const t=new T.TextureLoader().load('/art/bank/'+name+'.jpg')
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=4
  if(name.endsWith('Diffuse'))t.colorSpace=T.SRGBColorSpace
  maps.set(name,t)
 }
 return maps.get(name)
}
export function patina(material,scale=.15){
 material.normalMap=load('metal_plate_02-nor_gl')
 material.normalScale.set(scale,scale)
 material.roughnessMap=load('metal_plate_02-arm')
 material.roughness=Math.min(.92,material.roughness*1.75)
 return material
}
// One floor draw. UV0 follows the granite slabs, UV1 covers the complete
// room for the unique, non-repeating shadow and reflected light field.
export function bankFloor(parent,court,low){
 const w=court?19:17,d=court?12.4:18.95,z=court?11.4:-4.525
 const geo=new T.PlaneGeometry(w,d)
 geo.rotateX(-Math.PI/2)
 const uv=geo.attributes.uv
 geo.setAttribute('uv1',uv.clone())
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/3.6,uv.getY(i)*d/3.6)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=low?512:1024
 const c=canvas.getContext('2d')
 c.scale(canvas.width/w,canvas.height/d)
 c.translate(w/2,d/2-z)
 c.fillStyle='#dddddd';c.fillRect(-w/2,z-d/2,w,d)
 function pool(x,y,rx,ry,color,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(rx,ry)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color);g.addColorStop(.35,color+'88');g.addColorStop(1,color+'00')
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const k of [-1,1]){
  for(const r of [.42,2.7])pool(k*w/2,z,r,d,'#1d252b')
  if(court){
   for(const x of [1.84,6.16])pool(k*x,6,.94,.72,'#191917')
   for(const y of [7.4,14.8]){
    pool(k*8.79,y,1.44,1.26,'#151c20')
    pool(k*8.79,y,.78,.74,'#0a1016')
   }
   pool(k*4,7,.67,.54,'#0c1118')
   pool(k*4+.2,7.14,.71,.16,'#3f3a37',-.47)
   for(const x of [2.22,5.78])pool(k*x,6.7,.21,2.5,k<0?'#ff8d72':'#56eed7')
  }else{
   for(let i=0;i<5;i++)pool(k*8.26,4.65-i*4.55,1.5,.92,'#0c161b')
   for(const x of [5.2,8.14])pool(k*x,-13.5,1.38,.87,'#13171b')
   pool(k*2,-12,.64,2.7,k<0?'#ff9476':'#65eed9')
  }
 }
 const edge=court?5.8:-13.85
 for(const r of [.64,3.5])pool(0,edge,w,r,'#1a202a')
 const grain=new T.CanvasTexture(canvas)
 grain.channel=1
 const floor=new T.MeshStandardMaterial({
  color:court?0xf3e8d9:0xa8b8c6,map:load('granite_tile_03-Diffuse'),
  normalMap:load('granite_tile_03-nor_gl'),normalScale:new T.Vector2(.39,.39),
  roughnessMap:load('granite_tile_03-arm'),roughness:court?.52:.38,metalness:.11,
  aoMap:grain,aoMapIntensity:1,polygonOffset:true,polygonOffsetFactor:-.2,polygonOffsetUnits:-1
 })
 // Darken direct light at wall junctions too, including on devices without shadow maps.
 floor.onBeforeCompile=shader=>{
  // Approximate the glossy reflection of the fixed light strips without
  // rerendering the lobby. Intersect the reflected eye ray with the wall.
  shader.uniforms.bankRoom={value:new T.Vector4(w,d,z,court?5.99:-13.28)}
  shader.fragmentShader='uniform vec4 bankRoom;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 field=texture2D(aoMap,vAoMapUv).rgb;
   outgoingLight*=field*1.1;
   vec3 slab=vec3((vAoMapUv.x-.5)*bankRoom.x,0.,bankRoom.z+(.5-vAoMapUv.y)*bankRoom.y);
   vec3 ray=normalize(slab-cameraPosition)*vec3(1.,-1.,1.);
   if(ray.z<-.08 && slab.z>bankRoom.w){
    vec2 hit=slab.xy+ray.xy*((bankRoom.w-slab.z)/ray.z);
    float u=abs(hit.x)+(field.g-.85)*.15;
    float blur=.14+.055*hit.y;
    float strip=abs(u-(bankRoom.w>0.?4.:6.69))-(bankRoom.w>0.?1.79:1.48);
    float gloss=1.-smoothstep(.0,blur,abs(strip));
    float rim=1.-smoothstep(.0,blur*1.8,abs(u-(bankRoom.w>0.?7.72:8.12)));
    vec3 tint=hit.x<0.?vec3(1.,.34,.18):vec3(.13,.82,.76);
    float fade=(1.-smoothstep(2.5,5.5,hit.y))*(1.-ray.y)*field.g;
    outgoingLight+=fade*(gloss*tint*.23+rim*vec3(.25,.16,.07));
   }
   #include <opaque_fragment>
  `)
 }
 const plane=new T.Mesh(geo,floor)
 plane.position.set(0,.001,z);plane.receiveShadow=true;parent.add(plane)
}
