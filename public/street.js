import * as T from 'three'
import {patrolBay,firstWalk} from './traffic.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

import {rainField,rainSize} from './road-feel.js'

let rainTexture
export function rainMap(){
 if(rainTexture)return rainTexture
 const t=new T.DataTexture(rainField(),rainSize,rainSize,T.RedFormat)
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
 t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
 rainTexture=t
 return t
}

// Both the pavement and the expanding wakes use this field. Keep thresholds
// and sample frequencies in lockstep with puddleDepth in road-feel.js.
export const puddleGLSL=`
 uniform sampler2D rain;
 float laneOffset(float worldX,float s){
  float bend=sin(clamp((s-26.)*.0314159265,0.,6.283185307));
  return worldX-12.*bend*bend*bend;
 }
 float roadTracks(float x){
  return 1.-smoothstep(.06,.47,abs(abs(mod(x+3.,6.)-3.)-.79));
 }
 float rainLevel(vec2 p){
  float basin=textureLod(rain,p*vec2(.063,.046),0.).r;
  float brokenEdge=textureLod(rain,p*vec2(.22,.34),0.).r;
  vec2 hollow=(p+vec2(.37,-34.+p.x*.66))*vec2(.39,.25);
  float hollowDepth=.19*(1.-smoothstep(.12,1.,dot(hollow,hollow)));
  return hollowDepth+.76*basin+.22*brokenEdge+.085*smoothstep(5.2,8.2,abs(p.x))-.032*roadTracks(p.x);
 }
 float poolDepth(float level,float ax){
  return smoothstep(.499,.618,level)*(1.-smoothstep(8.02,8.25,ax));
 }
`

// A pre-rendered west/east elevation pair keeps local reflections in the
// forward pass. The reflection ray follows the road tangent through bends.
export function coatStreet(material,low,loader){
 const coast=loader.load('/art/finishes/coast.jpg')
 coast.colorSpace=T.SRGBColorSpace
 const shade=low?loader.load('/art/finishes/shade.jpg'):null
 const signal=coast.userData.signal=new T.Vector4()
 const wind={value:0}
 const rain=rainMap(),coupe=new T.Vector4(),rear=new T.Vector3()
 material.color.set(0xbec8d3)
 material.roughness=1
 material.normalScale.set(.52,.52)
 material.customProgramCacheKey=()=>low?'street-baked':'street-dynamic'
 material.onBeforeCompile=shader=>{
  shader.uniforms.coast={value:coast}
  shader.uniforms.coupe={value:coupe};shader.uniforms.rear={value:rear}
  shader.uniforms.rain={value:rain};shader.uniforms.rainTime=wind
  shader.uniforms.patrolSignal={value:signal}
  if(low)shader.uniforms.sunMask={value:shade}
  shader.vertexShader='varying vec3 roadCoord;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>',`#include <begin_vertex>
   roadCoord=vec3((uv.x-.5)*17.,-position.z,position.x);`)
  shader.fragmentShader=`
   varying vec3 roadCoord;
   uniform sampler2D coast;
   uniform float rainTime;
   ${puddleGLSL}
   uniform vec4 coupe,patrolSignal;
   uniform vec3 rear;
   uniform sampler2D sunMask;
   float stripe(float d,float radius){
    float w=clamp(fwidth(d)*.55,.004,.55);
    return 1.-smoothstep(radius-w,radius+w,abs(d));
   }
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float s=roadCoord.y,x=laneOffset(roadCoord.z,s),ax=abs(x);
   vec2 roadUV=vec2(x,s);
   float grit=diffuseColor.r;
   float water=rainLevel(roadUV);
   float grain=texture2D(rain,roadUV*vec2(.22,.34)).r;

   float tracks=roadTracks(x);
   float crossing=s<90.?${firstWalk.toFixed(2)}:(s<160.?126.:195.);
   float bars=stripe(s-crossing,1.75)*stripe(fract(x+.5)-.5,.265)*stripe(x,7.49);
   float stop=stripe(s-crossing+3.,.108)*stripe(x,7.8);
   float lanes=stripe(ax-3.,.069)*stripe(mod(s+.5,6.)-1.5,1.5)*step(2.2,abs(s-crossing));
   float paint=max(max(stop,bars),max(lanes,stripe(ax-7.87,.062)));
   // Inset lines mark the patrol pocket. The film car uses four short
   // yellow wheel marks so the through lane and crossing stay readable.
   vec2 bay=mat2(cos(${patrolBay.a.toFixed(7)}),sin(${(-patrolBay.a).toFixed(7)}),
      sin(${patrolBay.a.toFixed(7)}),cos(${patrolBay.a.toFixed(7)}))*
      vec2(roadCoord.z-${patrolBay.x.toFixed(6)},s-${patrolBay.s.toFixed(2)});
   float pocket=max(stripe(abs(bay.x)-1.35,.056)*stripe(bay.y,3.08),
                    stripe(abs(bay.y)-3.,.065)*stripe(bay.x,1.4));
   paint=max(paint,pocket);
   float stageMark=max(stripe(ax-1.39,.067)*stripe(abs(s-52.)-2.1,.68),
                       stripe(abs(s-52.)-2.73,.065)*stripe(ax-1.06,.38));
   float chips=smoothstep(.17,.48,grit*2.8+grain*.48);
   float wear=clamp(.72+grain*.4-tracks*.29,.18,1.)*chips;
   float wet=smoothstep(.31,.55,water-grit*.23),pool=poolDepth(water,ax);
   // A dark saturated rim, tiny exposed stones and wind-striated highlights.
   float rim=4.*pool*(1.-pool);
   float closeWater=1.-smoothstep(8.,24.,distance(cameraPosition,vec3(roadCoord.z,0.,-s)));
   vec2 breeze=vec2(0.);
   if(closeWater*pool>.001){
    vec2 rippleUV=vec2(x+s*.22,s-x*.33);
    breeze=vec2(textureLod(rain,rippleUV*vec2(.31,.92)+vec2(.013,-.079)*rainTime,1.).r,
                textureLod(rain,rippleUV*vec2(.68,.26)+vec2(.039,.014)*rainTime,1.).r)-.5;
    breeze*=closeWater*pool;
   }
   diffuseColor.rgb*=1.-.15*rim;
   diffuseColor.rgb*=mix(1.08,.49,wet)*(1.-.26*tracks)*(.79+grain*.4);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.71,.62),paint*wear*.83);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.56,.085),stageMark*wear);
   diffuseColor.rgb*=1.-.68*smoothstep(7.69,8.29,ax);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(clamp(roughnessFactor+.12,.65,.98),.32,wet);
   roughnessFactor=mix(roughnessFactor,.068+.044*grain+.048*length(breeze),pool);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(mix(normal,nonPerturbedNormal,.89*pool+.07*wet)
     +mat3(viewMatrix)*vec3(breeze.x*.095,0.,breeze.y*.135));
  `).replace('#include <opaque_fragment>',`
   vec3 ray=normalize(vec3(roadCoord.z,0.,-s)-cameraPosition)*vec3(1.,-1.,1.);
   float angle=clamp((s-26.)*.03141593,0.,6.2831853);
   float slope=1.13097*sin(angle)*sin(angle)*cos(angle);
   float lateral=ray.x+ray.z*slope;
   float side=step(0.,lateral);
   float travel=abs(mix(-13.,11.,side)-x)/max(.06,abs(lateral));
   vec2 hit=vec2(s-ray.z*travel,travel*ray.y);
   hit+=vec2(grain-.5,grit-.1)*vec2(.47,2.35)*(1.22-.68*pool);
   hit+=breeze*vec2(.47,1.21)*min(2.,travel*.08);
   float mask=smoothstep(.08,.26,abs(lateral))*(1.-smoothstep(19.,23.8,hit.y));
   mask*=smoothstep(24.,29.,hit.x)*(1.-smoothstep(218.,226.,hit.x));
   vec2 address=vec2((hit.x-24.)/202.,.5-.5*side+clamp(hit.y/48.,.002,.498));
   vec3 localColor=texture2D(coast,address).rgb;
   float fresnel=.075+.74*pow(1.-clamp(ray.y,0.,1.),3.);
   float gloss=(.22*wet+.72*pool)*fresnel;
   outgoingLight=mix(outgoingLight,localColor*1.31,gloss*mask);
   ${low?'outgoingLight*=mix(vec3(.42,.51,.65),vec3(1.),texture2D(sunMask,vec2(roadCoord.z/42.+.5,(s-24.)/202.)).r);':''}
   // Two wet smears travel with the tail lamps, brightening on braking.
   vec2 delta=vec2(roadCoord.z,s)-coupe.xy;
   float across=abs(dot(delta,coupe.zw));
   float behind=dot(delta,rear.xy);
   vec2 streak=vec2((across-.434)*3.64,(behind-2.71)*1.33);
   outgoingLight+=vec3(1.,.044,.012)*rear.z*wet*(.23+grain)*exp(-dot(streak,streak));
   if(behind< -2. && behind> -7. && rear.z>0.){
    vec2 poolAtLamp=vec2((across-.58)*2.6,(behind+3.52)*.85);
    outgoingLight+=vec3(.094,.114,.138)*wet*(grain+.21)*exp(-dot(poolAtLamp,poolAtLamp));
   }
   // Project the two moving roof strobes onto the wet road from eye height.
   if(patrolSignal.z+patrolSignal.w>.001){
    vec2 roofDelta=vec2(roadCoord.z,s)-patrolSignal.xy;
    roofDelta+=vec2(ray.x,-ray.z)*min(12.,1.41/max(.1,ray.y));
    roofDelta.y*=.53;
    vec2 red=roofDelta+vec2(.44,0.),blue=roofDelta-vec2(.44,0.);
    vec3 glow=vec3(.97,.035,.013)*patrolSignal.z*exp(-dot(red,red))+
              vec3(.018,.126,1.)*patrolSignal.w*exp(-dot(blue,blue));
    outgoingLight+=glow*(.28*wet+.64*pool)*(.34+grain);
   }
   #include <opaque_fragment>
  `)
 }
 return {
  coast,
  update(car,angle,brake){
   wind.value=car.userData.sprayTime||0
   car.userData.braking=brake
   const c=Math.cos(angle),s=Math.sin(angle)
   coupe.set(car.position.x,-car.position.z,c,-s)
   rear.set(-s,-c,car.visible?(brake?.9:.27):0)
  }
 }
}

// Body and opening doors share the imported colour atlas. Keep its decals
// intact and use the original mesh coordinates so the flake pattern follows
// a panel when it opens. The damage pass adds its scratches after this coat.
const paintBases=new WeakMap(),skies=new WeakMap()
export function lacquer(body,coast,loader=new T.TextureLoader(),options={}){
 if(!skies.has(coast)){
  const clouds=loader.load('/art/finishes/tradewind.jpg')
  clouds.colorSpace=T.SRGBColorSpace
  clouds.wrapS=T.MirroredRepeatWrapping
  skies.set(coast,clouds)
 }
 const clouds=skies.get(coast)
 // Rebuild from the original atlas, including when a clone already has lacquer.
 const source=paintBases.get(body.material)??body.material,m=new T.MeshPhysicalMaterial()
 paintBases.set(m,source)
 const pigmentColor=new T.Color(options.paint??0xda1929)
 const accent=new T.Color(options.accent??0x79e4e3)
 T.MeshStandardMaterial.prototype.copy.call(m,source)
 m.defines.PHYSICAL=''
 m.clearcoat=.94
 m.clearcoatRoughness=.12
 m.ior=1.51
 m.normalScale.multiplyScalar(.43)
 m.envMapIntensity=1.14
 m.customProgramCacheKey=()=>options.markings?'bay-patrol-v1':'fleet-enamel-v4'
 m.onBeforeCompile=(shader,renderer)=>{
  shader.uniforms.autoBase={value:pigmentColor}
  shader.uniforms.autoAccent={value:accent}
  if(options.markings)shader.uniforms.insignia={value:options.markings}
  shader.uniforms.coast={value:coast}
  shader.uniforms.tradeClouds={value:clouds}
  shader.vertexShader='varying vec3 panelLocal;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n panelLocal=position;')
  shader.fragmentShader=`
   uniform sampler2D coast,tradeClouds;
   uniform vec3 autoBase,autoAccent;
   ${options.markings?'uniform sampler2D insignia;':''}
   varying vec3 panelLocal;
   float chipHash(vec3 cell){
    vec3 h=fract(cell*vec3(.1031,.11369,.13787));
    h+=dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
   }
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   // Separate the original scarlet enamel and turquoise vinyl, retaining
   // the weathering, lamps, vents and trim baked into the source atlas.
   vec3 atlasRGB=diffuseColor.rgb;
   float vinyl=smoothstep(.06,.36,min(atlasRGB.g,atlasRGB.b)-atlasRGB.r);
   float paintMask=smoothstep(.035,.27,atlasRGB.r-max(atlasRGB.g,atlasRGB.b));
   float tail=step(panelLocal.z,-2.11)*step(.657,panelLocal.y)*(1.-step(.865,panelLocal.y));
   float pigment=max(paintMask,vinyl)*(1.-tail);
   vec3 finishColor=mix(autoBase,autoAccent,vinyl);
   ${options.markings?`
    // The lettering and badge wrap both flanks and face the viewer on each side.
    float flank=smoothstep(.74,.81,abs(panelLocal.x))*(1.-smoothstep(.88,1.,panelLocal.y));
    vec2 decalUV=vec2(.5-sign(panelLocal.x)*panelLocal.z/4.62,(panelLocal.y-.18)/.74);
    vec3 panelTint=texture2D(insignia,clamp(decalUV,0.,1.)).rgb;
    finishColor=mix(finishColor,panelTint,flank);
   `:''}
   float windowBand=smoothstep(.854,.923,panelLocal.y)*(1.-smoothstep(1.225,1.28,panelLocal.y));
   float glazing=windowBand*(1.-smoothstep(.008,.075,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b)));
   float footprint=length(fwidth(panelLocal))*325.;
   float sparkle=(chipHash(floor(panelLocal*325.))-.5)*(1.-smoothstep(.5,2.25,footprint));
   float value=max(max(atlasRGB.r,atlasRGB.b),atlasRGB.g);
   float sill=(1.-smoothstep(.19,.54,panelLocal.y))*smoothstep(.62,.88,abs(panelLocal.x));
   float spray=sill*(.39+.61*chipHash(floor(panelLocal*vec3(130.,50.,125.))));
   vec3 enamel=finishColor*(.12+1.08*value)*(1.+sparkle*.26);
   enamel=mix(enamel,vec3(.125,.112,.102),spray*.28);
   diffuseColor.rgb=mix(diffuseColor.rgb,enamel,pigment);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.016,.029)+diffuseColor.rgb*.26,glazing);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,clamp(.164+.155*roughnessFactor+.09*sparkle+.17*spray,.149,.43),pigment);
   roughnessFactor=mix(roughnessFactor,.102,glazing);
  `).replace('#include <metalnessmap_fragment>',`
   #include <metalnessmap_fragment>
   metalnessFactor=mix(metalnessFactor,.375+sparkle*.126,pigment);
   metalnessFactor=mix(metalnessFactor,.06,glazing);
  `).replace('#include <lights_physical_fragment>',`
   #include <lights_physical_fragment>
   #ifdef USE_CLEARCOAT
    material.clearcoat*=.15+.85*max(pigment,glazing);
    material.clearcoatRoughness=mix(.13,.064,glazing);
   #endif
  `).replace('#include <opaque_fragment>',`
   vec3 eye=normalize(vViewPosition);
   vec3 point=cameraPosition-transformDirectionByInverseViewMatrix(eye,viewMatrix)*length(vViewPosition);
   vec3 coatN=normalize(mix(normal,nonPerturbedNormal,.62+.32*glazing));
   vec3 ray=transformDirectionByInverseViewMatrix(reflect(-eye,coatN),viewMatrix);
   float phase=clamp((-point.z-26.)*.03141593,0.,6.2831853);
   float x=point.x-12.*sin(phase)*sin(phase)*sin(phase);
   float lateral=ray.x+ray.z*1.13097*sin(phase)*sin(phase)*cos(phase);
   float side=step(0.,lateral);
   float t=abs(mix(-13.,11.,side)-x)/max(.08,abs(lateral));
   vec2 hit=vec2(-point.z-ray.z*t,point.y+ray.y*t);
   float mask=smoothstep(.12,.43,abs(lateral))*smoothstep(-.35,.47,hit.y)*(1.-smoothstep(17.,23.,hit.y));
   mask*=smoothstep(24.,31.,hit.x)*(1.-smoothstep(218.,226.,hit.x));
   vec2 addr=vec2((hit.x-24.)/202.,.5-.5*side+clamp(hit.y/48.,.002,.498));
   vec3 localReflection=texture2D(coast,addr).rgb*1.47;
   float height=asin(clamp(ray.y,-1.,1.))*.63661977;
   vec2 cloudUV=vec2(atan(ray.x,-ray.z)*.31830989+.32,clamp(height*1.74+.052,.006,.992));
   vec3 clouds=texture2D(tradeClouds,cloudUV).rgb;
   clouds=mix(clouds,vec3(.042,.133,.32),smoothstep(.69,1.,cloudUV.y));
   vec3 sky=mix(vec3(.055,.064,.072),clouds*1.22,smoothstep(-.07,.115,ray.y));
   vec3 sceneRay=mix(sky,localReflection,mask);
   float grazing=pow(1.-clamp(dot(eye,coatN),0.,1.),4.);
   float film=(.12+.53*grazing)*pigment*(1.-spray*.42);
   // Reflections roll from ground to sky at the beltline.
   float skyBand=smoothstep(-.06,.21,ray.y);
   sceneRay*=mix(vec3(.52,.56,.62),vec3(1.04,1.,.98),skyBand+.38*mask*(1.-skyBand));
   float windowReflect=(.38+.46*grazing)*glazing;
   vec3 glassTint=vec3(.58,.82,1.02);
   outgoingLight=mix(outgoingLight,sceneRay,film);
   outgoingLight=mix(outgoingLight,sceneRay*glassTint,windowReflect);
   outgoingLight*=mix(.42,1.,smoothstep(.12,.47,panelLocal.y));
   #include <opaque_fragment>
  `)
 }
 body.material=m
}

// The rubber, brake rotor, hub and five paired spokes share a draw. A small
// repeating section carries moulded sidewall lettering and chevron tread.
function tyreMap(){
 const c=document.createElement('canvas');c.width=1024;c.height=256
 const g=c.getContext('2d')
 g.fillStyle='#aaaeb0';g.fillRect(0,0,1024,256)
 for(let i=0;i<48;i++){
  const x=i*1024/48
  g.strokeStyle='#42464a';g.lineWidth=3.2
  for(const side of [-1,1]){
   g.beginPath();g.moveTo(x,126+side*47);g.lineTo(x+10,126+side*18)
   g.lineTo(x+11,126+side*7);g.stroke()
  }
  g.fillStyle='#7c8086'
  g.fillRect(x,58,2,20);g.fillRect(x,175,2,16)
 }
 g.fillStyle='#44484c'
 for(const y of [91,112,139,160])g.fillRect(0,y,1024,4)
 for(const y of [28,225]){
  g.font='bold 18px sans-serif';g.textBaseline='middle';g.textAlign='center'
  g.fillStyle='#dbdbd8';g.fillText('B I S C A Y N E',157,y)
  g.font='bold 14px sans-serif'
  g.fillText('SPORT    //    04',452,y);g.fillText('255 / 35   ZR  21',747,y)
  for(let i=0;i<4;i++)g.fillRect(906+i*8,y-6,5,12)
 }
 // Non-rubber fittings sample only this white patch.
 g.fillStyle='#fff';g.fillRect(0,0,15,15)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 t.wrapS=T.RepeatWrapping;t.anisotropy=4
 return t
}
const wheelSets=new Map()
function makeWheel(radius,side,low,variant){
 const seg=low?40:64,parts=[],pi=Math.PI
 const rim=variant===1?0x828d96:variant===2?0xe1b26e:0xd7e0e4
 const dark=0x242830,lip=0xb9c5cc
 function add(g,color,rough=.24,metal=.79,rubber=false){
  const c=new T.Color(color),n=g.attributes.position.count
  const colors=new T.BufferAttribute(new Float32Array(3*n),3)
  const finish=new T.BufferAttribute(new Float32Array(2*n),2)
  for(let i=0;i<n;i++){
   colors.setXYZ(i,c.r,c.g,c.b);finish.setXY(i,rough,metal)
   if(!rubber)g.attributes.uv.setXY(i,.006,.973)
  }
  g.setAttribute('color',colors);g.setAttribute('surfacePair',finish)
  parts.push(g)
 }
 function face(g,color,x,y=0,z=0,rough,metal){
  g.rotateY(side*pi/2);g.translate(side*x,y,z);add(g,color,rough,metal)
 }
 function ring(r,t,x,color){
  face(new T.RingGeometry(r-t,r+t,seg),color,x)
 }
 // Contoured sidewalls taper into two shoulders and five tread ribs.
 // The final parameter is each row's position on the unwrapped texture.
 const profile=[
  [-.044,.29,1],[-.044,radius-.024,.775],[-.038,radius-.009,.72],
  [-.021,radius,.695],[.093,radius,.32],[.116,radius-.004,.30],
  [.136,radius-.018,.26],[.142,radius-.04,.17],[.14,.311,.035],[.134,.297,0]
 ]
 const vertices=[],uv=[],idx=[]
 for(let j=0;j<profile.length;j++){
  const [x,r,v]=profile[j]
  for(let i=0;i<=seg;i++){
   const a=side*2*pi*i/seg
   vertices.push(x*side,r*Math.cos(a),r*Math.sin(a))
   uv.push(i/seg,v)
   if(i&&j){
    const b=j*(seg+1)+i,k=b-seg-1
    idx.push(k-1,k,b,b,b-1,k-1)
   }
  }
 }
 const tyre=new T.BufferGeometry()
 tyre.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 tyre.setAttribute('uv',new T.Float32BufferAttribute(uv,2));tyre.setIndex(idx);tyre.computeVertexNormals()
 add(tyre,0x515355,.76,.016,true)
 face(new T.CircleGeometry(.302,seg),0x111419,.1345,0,0,.59,.36)
 face(new T.RingGeometry(.058,.258,seg),0x6a7274,.1365,0,0,.36,.57)
 for(const r of [.126,.167,.203,.247])ring(r,.0008,.1373,0x959998)
 for(const r of [.316,radius-.016,radius-.044])ring(r,.0016,.143,0x26292b)
 ring(.301,.01,.144,lip);ring(.288,.005,.146,dark);ring(.281,.003,.144,rim)
 ring(.069,.018,.15,dark);ring(.073,.002,.154,lip)
 face(new T.CircleGeometry(.061,24),dark,.151)
 face(new T.CircleGeometry(.033,20),rim,.154)
 face(new T.CircleGeometry(.022,16),dark,.155)
 for(let i=0;i<(low?21:36);i++){
  for(const r of [.218,.239]){
   const a=i*2*pi/(low?21:36)+r*3.8
   face(new T.CircleGeometry(.005,5),0x171a1c,.138,r*Math.cos(a),r*Math.sin(a))
  }
 }
 for(let i=0;i<5;i++){
  const a=i*2*pi/5,y=.05*Math.cos(a),z=.05*Math.sin(a)
  face(new T.CylinderGeometry(.009,.01,.009,6).rotateX(pi/2),lip,.156,y,z)
  for(const k of [-1,1]){
   const cant=k*(variant===1?.27:.178)
   const blade=new T.BoxGeometry(.017,.231,variant===1?.021:.03)
   blade.rotateX(cant).translate(side*.147,.181,k*.027).rotateX(a)
   add(blade,rim)
   const bevel=new T.BoxGeometry(.008,.215,.005)
   bevel.rotateX(cant).translate(side*.157,.182,k*.034).rotateX(a)
   add(bevel,lip)
  }
 }
 const geometry=mergeGeometries(parts)
 for(const g of parts)g.dispose()
 return geometry
}
function wheelFinish(){
 const m=new T.MeshStandardMaterial({vertexColors:true,map:tyreMap(),envMapIntensity:1.27})
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec2 surfacePair; varying vec2 vRimPair;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvRimPair=surfacePair;')
  shader.fragmentShader='varying vec2 vRimPair;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=vRimPair.x;')
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=vRimPair.y;')
 }
 return m
}
let wheelMaterial
export function detailWheels(wheels,low,variant=0){
 wheelMaterial??=wheelFinish()
 for(const [i,wheel] of wheels.entries()){
  if(!wheel)continue
  // A patrol copy may already carry the player's trim, unlike a parked copy.
  for(const child of wheel.children.slice())if(child.isMesh)wheel.remove(child)
  const r=i<2?.382:.402,side=wheel.position.x>0?1:-1
  const key=[r,side,low,variant].join('/')
  if(!wheelSets.has(key))wheelSets.set(key,makeWheel(r,side,low,variant))
  const mesh=new T.Mesh(wheelSets.get(key),wheelMaterial)
  mesh.name='Machined rim';mesh.receiveShadow=true;wheel.add(mesh)
 }
}
