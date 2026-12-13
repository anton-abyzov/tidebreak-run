import * as T from 'three'
import {tide,dune} from './terrain.js'

// The sky and reflected rays sample the same two moving cloud layers.
// A mirrored seam lies between the forward and ocean-facing sectors.
const atmosphere=`
 uniform sampler2D panorama;
 uniform float clock, warmth;
 vec3 tradeSky(vec3 dir){
  float heading=atan(dir.x,-dir.z)*.15915494;
  float elevation=asin(clamp(dir.y,-1.,1.))*.63661977;
  float u=heading*2.+.32+clock*.00127;
  float h=clamp(elevation*1.74+.052,.006,.992);
  vec3 base=texture2D(panorama,vec2(u,h)).rgb;
  vec3 cirrus=texture2D(panorama,vec2(u-clock*.00094+.34,.62+.36*h)).rgb;
  float veil=smoothstep(.12,.42,cirrus.g)*smoothstep(.12,.6,h);
  // The slow upper deck scatters light over the faster lower clouds.
  float lining=smoothstep(.35,.87,base.g)*(1.-smoothstep(.42,.85,cirrus.g));
  base=mix(base,cirrus,.29*veil)+vec3(1.,.86,.66)*lining*.12;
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
 const count=low?52:86,rows=stations.length-1
 const surface=new T.PlaneGeometry(1,1,count,rows)
 const pos=surface.attributes.position,profile=surface.attributes.uv
 for(let i=0;i<pos.count;i++){
  const u=i%(count+1)/count, s=stations[Math.floor(i/(count+1))]
  const distance=-7+38*u+70*u**4+620*u**15
  const edge=tide(s)
  // Slope of the actual sand band and heading of the breaking front.
  profile.setXY(i,1.19/(edge-dune(s)),tide(s+.5)-tide(s-.5))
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
   varying vec4 crest;
   void main(){
    float d=position.y,s=-position.z;
    float harbor=smoothstep(221.,243.,s)*(1.-smoothstep(102.,140.,position.x));
    // Positive time carries the crests towards decreasing x. Refract onto
    // the local beach near shore and straighten the lines in deep water.
    float deep=smoothstep(17.,85.,d);
    float band=mix(d,position.x-48.,deep);
    float phase=band*.385+clock*1.65+.092*s+.57*sin(.193*s)+.19*sin(.39*s+.43*clock);
    float crossSea=band*.277+clock*1.31-.144*s;
    float chop=band*.812+clock*2.51+.354*s;
    float ca=cos(phase),sa=sin(phase),cb=cos(crossSea),sb=sin(crossSea);
    float group=.76+.24*sin(.132*s+.45*clock+.11*band);
    float shoal=smoothstep(.65,6.,d)*(1.-smoothstep(16.,39.,d));
    float lift=smoothstep(.05,5.7,d)*(1.-smoothstep(46.,120.,d))*(1.-harbor);
    // A steep leading face rolls over a slower shoulder. Compress the
    // horizontal spacing under the lip, without reversing the grid.
    float roll=ca+.24*(ca*ca-sa*sa)-.24*ca*sa+.12*sa;
    float steep=-sa-.96*ca*sa-.24*(ca*ca-sa*sa)+.12*ca;
    float size=group*(.78+.39*shoal);
    float wave=size*roll+.275*cb+.106*sin(chop);
    // Shoals flatten the trough before it can expose the sea floor.
    // The derivative of h/(1-kh) is the square of its scale factor.
    float compression=1./(1.+max(0.,-wave)*1.48*(1.-smoothstep(7.,18.,d)));
    float curl=lift*group*(.56+.48*shoal);
    float travel=-curl*(sa+.44*ca);
    float slope=lift*(size*steep*.385-.076*sb+.086*cos(chop))
                /max(.5,1.-curl*.385*(ca-.44*sa));
    float across=lift*(size*steep*(.092+.11*cos(.193*s))+.04*sb+.038*cos(chop))
                 -slope*uv.y*(1.-deep);
    slope*=compression*compression;
    across*=compression*compression;
    // Intersect the moving sheet with the sloping sand, rather than
    // painting the shoreline at a fixed UV. Foam follows the wash back.
    float wash=-1.88-1.38*cos(phase-.385*d+.74)-.48*sin(.235*s+clock*1.11);
    float skin=-.64-d*uv.x+(d-wash)*.046;
    float y=mix(skin,-.585+lift*wave*compression,smoothstep(-.35,1.1,d));
    y=mix(y,-.74,harbor);
    crest=vec4(ca,sa,group,shoal);
    breakData=vec4(d+travel,slope,across,d-wash);
    oceanPoint=vec3(position.x+travel,y,position.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(oceanPoint,1.);
   }`,
  fragmentShader:atmosphere+`
   uniform sampler2D ripples;
   varying vec3 oceanPoint;
   varying vec4 breakData;
   varying vec4 crest;
   void main(){
    vec2 uv=oceanPoint.xz;
    float d=breakData.x;
    float dist=length(cameraPosition-oceanPoint);
    float harbor=smoothstep(221.,243.,-uv.y)*(1.-smoothstep(102.,140.,uv.x));
    // Follow the rising face of each roller. The stronger green channel
    // carries the cross-wind slope. Skew the second train across the first.
    vec2 faceUV=vec2(uv.y,uv.x+.71*oceanPoint.y);
    vec2 n1=texture2D(ripples,faceUV*vec2(.039,.053)+clock*vec2(.006,.044),-.42).gr-.497;
    vec2 shortUV=faceUV+vec2(.31,-.31)*faceUV.yx;
    vec2 n2=texture2D(ripples,shortUV*vec2(.098,.142)+clock*vec2(-.027,.102),-.38).gr-.497;
    vec2 n=n1+vec2(n2.x-.31*n2.y,n2.y+.31*n2.x)*.84;
    vec2 fine=texture2D(ripples,faceUV*vec2(.31,.42)+n*.067+clock*vec2(.027,.24),-.21).gr-.497;
    vec2 wrinkles=(n+.61*fine)*mix(3.32,1.24,smoothstep(25.,114.,dist));
    vec3 normal=normalize(vec3(-breakData.y+wrinkles.x,1.,breakData.z+wrinkles.y));
    vec3 view=normalize(cameraPosition-oceanPoint);
    vec3 reflected=reflect(-view,normal);
    reflected.y=max(.035,abs(reflected.y));
    float fresnel=.065+.63*pow(1.-clamp(dot(normal,view),0.,1.),4.);
    vec3 sea=mix(vec3(.034,.366,.385),vec3(.012,.115,.236),smoothstep(.5,28.,d));
    float light=dot(normal,normalize(vec3(.65,.73,.39)));
    sea*=.51+.68*max(light,0.)+.135*oceanPoint.y;
    vec3 color=mix(sea,tradeSky(reflected),fresnel);
    // Backlit water transmits green through the thin face below the lip.
    float lip=smoothstep(-.53,.58,oceanPoint.y+.94*wrinkles.x)*max(0.,-normal.x);
    color+=vec3(.048,.43,.33)*lip*(1.+wrinkles.y);
    color+=vec3(.014,.074,.115)*smoothstep(.14,.7,-normal.x)*(1.-lip);
    float glare=max(0.,dot(reflected,normalize(vec3(.84,.46,.34))));
    color+=vec3(1.,.81,.54)*(pow(glare,163.)*3.6+pow(glare,23.)*.14);
    // White water builds on the steep face, then stretches and fragments
    // in the backwash. Both foam scales advect independently of the crest.
    float grain=clamp(.48+3.4*n.x-3.1*n.y+3.2*fine.x,0.,1.);
    float lace=smoothstep(.32,.79,grain+fine.y*2.5);
    float breaker=crest.x+.09*crest.y+.39*(grain-.5);
    float spilling=smoothstep(.53,1.04,crest.z+.14*crest.w+2.1*n1.x);
    float whitecap=smoothstep(.70,1.02,breaker)*(.27+.73*spilling);
    // A broken veil on the forward face, then detached suds in its wake.
    float froth=smoothstep(.16,.87,breaker)*lace*(.66+.24*crest.y);
    float roll=(whitecap+froth)*smoothstep(.25,4.,d)*(1.-smoothstep(17.,52.,d));
    float runup=max(0.,breakData.w+.74*(grain-.5)+.16*lace);
    float fringe=1.-smoothstep(.08,.67,runup);
    float wash=fringe*(.72+.36*lace)+lace*(1.-smoothstep(.12,3.8,runup))*.69;
    float foam=clamp(wash+roll+lace*.33*(1.-smoothstep(1.,6.,d)),0.,1.)*(1.-harbor);
    color=mix(color,vec3(.94,1.03,.99)*(.79+.31*lace+.16*light),foam);
    vec3 mist=mix(vec3(.49,.72,.86),vec3(.87,.61,.43),warmth);
    color=mix(color,mist,smoothstep(79.,355.,dist)*.87);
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
