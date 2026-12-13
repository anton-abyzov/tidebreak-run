import * as T from 'three'

// Scans, dimensions, artist credits and checksum records: /art/masonry/credits.txt.
// This is for stationary architectural surfaces. Project after Three applies
// instance transforms so one brick course continues over adjacent wall sections,
// whether the boxes were merged before upload or instanced by the district.
const project=`
 #include <project_vertex>
 vec3 facadeN=normalize(transformedNormal*mat3(viewMatrix));
 vec3 facadeU=abs(facadeN.y)>.999 ? vec3(1.,0.,0.) : normalize(cross(vec3(0.,1.,0.),facadeN));
 vec3 facadeV=cross(facadeN,facadeU);
 vec4 facadeWorld=vec4(transformed,1.);
 #ifdef USE_INSTANCING
  facadeWorld=instanceMatrix*facadeWorld;
 #endif
 vec3 facadeP=(modelMatrix*facadeWorld).xyz;
 #ifdef ROUND_MASONRY
  // Unit-radius, vertical cylinders. Measuring distance along the arc keeps
  // the running bond continuous across each facet of the curved parapet.
  vec2 facadeMeters=vec2(uv.x*6.283185307*length(instanceMatrix[0].xyz),facadeP.y);
 #else
  vec2 facadeMeters=vec2(dot(facadeP,facadeU),dot(facadeP,facadeV));
 #endif
 vMapUv=facadeMeters*.5;
 vNormalMapUv=vMapUv;
 vRoughnessMapUv=vMapUv;
 vAoMapUv=vMapUv;
 // Wet plinths and mineral streaks use physical metres, not a fraction of
 // the building height. Suppress weathering on floors and undersides.
 vMineral=vec3(facadeMeters.x,facadeP.y,1.-abs(facadeN.y));
 vec3 toEye=cameraPosition-facadeP;
 vMasonryEye=vec3(dot(toEye,facadeU),dot(toEye,facadeV),dot(toEye,facadeN));
`

// Keep parallax gentle at glancing angles, and fade it before it can alias at
// driving distance. The low tier uses the same height data for recess shading
// with no offset lookup. The packed relief read also supplies roughness and AO.
const surface=`
 vec2 masonryUV=vMapUv;
 vec3 masonrySample=texture2D(roughnessMap,masonryUV).rgb;
 #ifdef MASONRY_PARALLAX
  float eyeRange=max(.001,length(vMasonryEye));
  vec2 slope=vMasonryEye.xy/max(abs(vMasonryEye.z),eyeRange*.35);
  masonryUV+=slope*(masonrySample.b-reliefProfile.y)*reliefProfile.x*(1.-smoothstep(4.,16.,eyeRange));
  masonrySample=texture2D(roughnessMap,masonryUV).rgb;
 #endif
 vec3 masonryAlbedo=texture2D(map,masonryUV).rgb;
 float joint=smoothstep(reliefProfile.y-.32,reliefProfile.y+.13,masonrySample.b);
 float dust=masonrySample.r*.53+masonrySample.b*.47;
 float stain=1.-smoothstep(.43,1.35,vMineral.y+.43*(dust-.61));
 float wash=sin(vMineral.x*4.2+dust*.54)*.5+.5;
 float wetBase=stain*vMineral.z*(.72+.28*wash);
 vec3 salt=mix(vec3(1.),vec3(.61,.54,.46),wetBase);
 diffuseColor.rgb*=masonryAlbedo*mix(.56,1.075,joint)*salt;
 masonrySample.g*=1.-.26*wetBase;
`

function relief(m,low,profile,round){
 m.customProgramCacheKey=()=>(low?'masonry-normal':'masonry-parallax')+(round?'-arc':'')
 m.onBeforeCompile=shader=>{
  shader.uniforms.reliefProfile={value:profile}
  const varying='varying vec3 vMasonryEye, vMineral;\n'
  shader.vertexShader=(round?'#define ROUND_MASONRY\n':'')+varying+shader.vertexShader.replace('#include <project_vertex>',project)
  shader.fragmentShader=(low?'':'#define MASONRY_PARALLAX\n')+varying+'uniform vec2 reliefProfile;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',surface)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*masonrySample.g;')
   .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','masonryUV'))
   .replace('#include <aomap_fragment>',T.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r','masonrySample.r'))
 }
}

const libraries=new WeakMap()
const fallback=new T.TextureLoader()
export function createMasonry(loader=fallback,low=false){
 let library=libraries.get(loader)
 if(!library){library=new Map();libraries.set(loader,library)}
 function image(name,kind){
  const url='/art/masonry/'+name+'-'+kind+'.jpg'
  if(!library.has(url)){
   const t=loader.load(url)
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=low?2:6
   t.colorSpace=kind==='color'?T.SRGBColorSpace:T.NoColorSpace
   library.set(url,t)
  }
  return library.get(url)
 }
 function material(name,brightness,strength,depth,neutral,round=false){
  const packed=image(name,'relief')
  const m=new T.MeshStandardMaterial({
   map:image(name,'color'),normalMap:image(name,'normal'),normalScale:new T.Vector2(strength,strength),
   roughnessMap:packed,aoMap:packed,aoMapIntensity:.79,roughness:.95
  })
  m.name='Masonry • '+name
  m.color.setScalar(brightness)
  relief(m,low,new T.Vector2(depth,neutral),round)
  return m
 }
 const brick=material('brick',1.17,1.18,.012,.64)
 const concrete=material('concrete',2.12,1.33,.006,.78)
 return {brick,concrete,roundBrick:()=>material('brick',1.17,1.18,.012,.64,true)}
}
