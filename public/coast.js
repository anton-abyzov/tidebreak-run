import * as T from 'three'
import {tide} from './terrain.js'

// The sky and reflected rays sample the same two moving cloud layers.
// A mirrored seam lies between the forward and ocean-facing sectors.
const atmosphere=`
 uniform sampler2D panorama;
 uniform float clock, warmth;
 vec3 tradeSky(vec3 dir){
  float heading=atan(dir.x,-dir.z)*.15915494;
  float elevation=asin(clamp(dir.y,-1.,1.))*.63661977;
  float u=heading*2.+.32+clock*.00078;
  float h=clamp(elevation*1.74+.052,.006,.992);
  vec3 base=texture2D(panorama,vec2(u,h)).rgb;
  vec3 cirrus=texture2D(panorama,vec2(u-clock*.00059+.34,.62+.36*h)).rgb;
  float veil=smoothstep(.12,.42,cirrus.g)*smoothstep(.12,.6,h);
  base=mix(base,cirrus,.23*veil);
  float zenith=smoothstep(.69,1.,h);
  base=mix(base,vec3(.042,.133,.32),zenith);
  vec3 air=mix(vec3(.65,.82,.93),vec3(1.,.64,.42),warmth);
  float haze=1.-smoothstep(-.025,.138,elevation);
  vec3 tint=mix(vec3(.94,1.03,1.08),vec3(1.19,.88,.71),warmth);
  return mix(base*tint,air,haze*.73);
 }
`
const output=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`
export function coastline(scene,loader,low){
 const sky=loader.load('/art/finishes/tradewind.jpg')
 sky.colorSpace=T.SRGBColorSpace
 sky.wrapS=T.MirroredRepeatWrapping
 sky.generateMipmaps=false;sky.minFilter=T.LinearFilter
 const waves=loader.load('/art/water-normal.jpg')
 waves.wrapS=waves.wrapT=T.RepeatWrapping
 const uniforms={panorama:{value:sky},clock:{value:0},warmth:{value:0},ripples:{value:waves}}
 const dome=new T.Mesh(new T.SphereGeometry(490,48,24),new T.ShaderMaterial({
  uniforms,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 direction;
   void main(){
    direction=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
   }`,
  fragmentShader:atmosphere+`varying vec3 direction;
   void main(){
    gl_FragColor=vec4(tradeSky(normalize(direction)),1.);
    ${output}
   }`
 }))
 dome.frustumCulled=false;dome.renderOrder=1000
 scene.background=null;scene.add(dome)

 // Fine grid at the waterline, increasingly long spans towards the horizon.
 // Vertex height, shading normal and wave crest all use the same phases.
 // The bank is visible from both sides. Carry the ocean beyond the
 // camera far plane in both directions, including behind the marina.
 const stations=[]
 for(let s=-660;s< -60;s+=15)stations.push(s)
 for(let s=-60;s<226;s+=low?2:1)stations.push(s)
 for(let s=226;s<300;s+=2)stations.push(s)
 for(let s=300;s<=900;s+=20)stations.push(s)
 const count=low?48:84,rows=stations.length-1
 const surface=new T.PlaneGeometry(1,1,count,rows)
 const pos=surface.attributes.position
 for(let i=0;i<pos.count;i++){
  const u=i%(count+1)/count, s=stations[Math.floor(i/(count+1))]
  const distance=-6+55*u+680*Math.pow(u,8)
  const edge=s>226?50:tide(s)
  pos.setXYZ(i,edge+distance,distance,-s)
 }
 surface.computeBoundingSphere()
 // Vertex displacement replaces the distance stored in position.y.
 const surf=new T.Mesh(surface,new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,
  vertexShader:`
   uniform float clock;
   varying vec3 oceanPoint;
   varying vec4 breakData;
   void main(){
    float d=position.y,s=-position.z;
    float a=d*.62+clock*1.68+.52*sin(s*.32)+.2*sin(s*.94);
    float b=d*.373+clock*1.24+s*.153;
    float c=d*1.33+clock*2.44+s*.44;
    float size=mix(.23,1.,smoothstep(-2.,4.,d))*(1.-smoothstep(47.,130.,d));
    float wave=.405*sin(a)+.198*sin(b)+.085*sin(c);
    float y=-.585+wave*size+.052*sin(s*.43+clock*1.9);
    float slope=(.251*cos(a)+.074*cos(b)+.113*cos(c))*size;
    float crossSlope=(.045*cos(a)*cos(s*.32)+.032*cos(b)+.036*cos(c))*size;
    breakData=vec4(d,slope,crossSlope,wave);
    oceanPoint=vec3(position.x,y,position.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(oceanPoint,1.);
   }`,
  fragmentShader:atmosphere+`
   uniform sampler2D ripples;
   varying vec3 oceanPoint;
   varying vec4 breakData;
   void main(){
    vec2 uv=oceanPoint.xz;
    vec2 n1=texture2D(ripples,uv*vec2(.078,.137)+clock*vec2(.038,.014)).rg-.5;
    vec2 n2=texture2D(ripples,uv.yx*vec2(.18,.23)-clock*vec2(.043,.021)).rg-.5;
    vec2 n=n1+n2*.73;
    float d=breakData.x+44.*smoothstep(226.,245.,-uv.y);
    float dist=length(cameraPosition-oceanPoint);
    vec3 normal=normalize(vec3(-breakData.y+.58*n.x,1.,breakData.z+.67*n.y));
    vec3 view=normalize(cameraPosition-oceanPoint);
    vec3 reflected=reflect(-view,normal);
    reflected.y=max(.035,abs(reflected.y));
    float fresnel=.085+.62*pow(1.-clamp(dot(normal,view),0.,1.),3.8);
    vec3 sea=mix(vec3(.043,.48,.42),vec3(.009,.125,.205),smoothstep(.1,19.,d));
    sea*=.87+.35*breakData.w+.35*normal.x;
    vec3 color=mix(sea,tradeSky(reflected),fresnel);
    float glare=max(0.,dot(reflected,normalize(vec3(.84,.46,-.38))));
    color+=vec3(1.,.81,.54)*(pow(glare,163.)*3.6+pow(glare,23.)*.14);
    vec2 fine=texture2D(ripples,uv*vec2(.48,.57)+n*.067+clock*vec2(.053,.011)).gr-.5;
    float grain=clamp(.46+2.7*n.x-2.7*n.y+2.6*fine.x,0.,1.);
    float edge=1.-smoothstep(-.12,1.5,d+grain*.91+.75*sin(uv.y*.38+clock*1.54));
    float roll=smoothstep(.35,.54,breakData.w+grain*.14)*(1.-smoothstep(9.,42.,d));
    float lace=smoothstep(.52,.84,grain+.22*sin(uv.x*3.1+clock*2.8+uv.y*.82));
    float foam=clamp(edge*(.31+.79*grain)+roll*(.25+.78*lace)+lace*.43*(1.-smoothstep(.8,5.,d)),0.,1.);
    color=mix(color,vec3(.87,1.,.96),foam);
    color=mix(color,vec3(.37,.65,.82),smoothstep(87.,340.,dist)*.88);
    gl_FragColor=vec4(color,1.);
    ${output}
   }`
 }))
 surf.frustumCulled=false;surf.name='Atlantic • shore break'
 scene.add(surf)
 return (time,phase,visible)=>{
  surf.visible=visible
  uniforms.clock.value=time
  uniforms.warmth.value=.17+.63*phase
 }
}
