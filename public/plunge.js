import * as T from 'three'
import {wave} from './immersion.js'
import {rainMap} from './street.js'

// All positions use the host's (x, station) coordinates. Splash time is
// distinct from crossing the apron edge: the tyres drop before water contact.
const hitX=w=>w.splashX??w.x+w.vx*(w.splash-w.t)
const hitS=w=>w.splashS??w.s+w.vs*(w.splash-w.t)
const clamp=T.MathUtils.clamp
const energy=w=>clamp(w.speed/21,.15,1.28)
const gaussian=x=>Math.exp(-x*x)

export function displacement(x,s,r){
 const c=r?.ride,w=c?.water
 if(!w||w.splash==null||s<226||Math.abs(x-c.x)>25||s>c.s+18||s<c.s-32)return 0
 const t=r.t-w.splash
 if(t<0)return 0
 let dy=0
 if(t<4.4){
  const dx=x-hitX(w),ds=s-hitS(w)
  const wavefront=Math.sqrt(dx*dx+ds*ds)-1.04-4.65*t
  const crest=gaussian(wavefront*.94)-.59*gaussian((wavefront+1.41)*.84)
  dy=crest*.39*energy(w)*Math.min(1,10*t)*Math.exp(-t*.97)
 }
 const dx=x-c.x,ds=s-c.s
 if(Math.abs(dx)<5&&Math.abs(ds)<5){
  const speed=Math.hypot(c.vx,c.vs)
  const advance=(dx*c.vx+ds*c.vs)/Math.max(.01,speed)
  const across=(dx*c.vs-ds*c.vx)/Math.max(.01,speed)
  dy+=.17*clamp(w.depth*2.6,0,1)*Math.min(1,speed/10)*
    gaussian((advance-2.05)*1.15)*gaussian(across*.62)
 }
 return dy
}

const common=`
 uniform vec2 strike,heading,velocity,centre,drift;
 uniform float age,power,draft,clockTime,seaY,motion;
`
const colorOutput=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`

// One reusable quad per drop. The seed buffer never changes. Impact droplets
// reconstruct their ballistic path from the shared timestamp. The two wheel
// fans continually renew while the vehicle is pushing water aside.
const sprayVertex=common+`
 attribute vec4 seed;
 varying vec2 local;
 varying vec3 appearance;
 void main(){
  bool splash=seed.w<.71;
  bool fog=fract(seed.y*17.03)>.76;
  float side=seed.z<.5?-1.:1.;
  float life=splash?1.78:.68;
  float t=splash?age-.28*seed.x*seed.z:mod(age+seed.z*life,life);
  float flow=splash?power:motion;
  if(t<=0.||t>=life||(!splash&&(age<t||flow<.026))){
   gl_Position=vec4(2.,2.,2.,1.);return;
  }
  vec2 ahead=splash?heading:normalize(drift+vec2(.00001,.00002));
  vec2 right=vec2(ahead.y,-ahead.x);
  float turn=seed.x*6.283185;
  float across=splash?sin(turn):side;
  float front=splash?cos(turn):mix(-1.23,1.7,seed.y);
  vec2 origin=splash?strike+.136*velocity*seed.x+right*across*.82+ahead*front*1.24:
             centre-drift*t+right*across*.94+ahead*front;
  float spread=(splash?2.26:1.15)+flow*(1.27+3.95*seed.y);
  vec2 launch=(splash?velocity*.41:drift*.33)+
              right*across*spread+ahead*(splash?front*spread*.74:-.65);
  float lift=splash?1.52+flow*(2.69+5.02*seed.z)+seed.y:1.02+flow*2.74*seed.x;
  float drag=fog?3.24:1.06;
  float span=(1.-exp(-drag*t))/drag;
  vec2 p=origin+launch*span;
  float h=lift*t-4.905*t*t;
  if(h<-.1||p.y<225.88){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 eye=viewMatrix*vec4(p.x,seaY+h,-p.y,1.);
  vec3 v=mat3(viewMatrix)*vec3(launch.x*exp(-drag*t),lift-9.81*t,-launch.y*exp(-drag*t));
  vec2 axis=v.xy/max(length(v.xy),.0001);
  vec2 crossAxis=vec2(axis.y,-axis.x);
  local=position.xy*2.;
  // Decouple droplet size from throw speed. Most of the spray is fine
  // aerosol, with just a few larger beads catching the sun.
  float bead=fract(seed.x*37.73+seed.w*23.11);
  float size=fog?(.041+.172*t)*(.64+.52*bead):.0038+.014*bead*bead;
  float stretch=fog?size:size+min(.054,.0045*length(v))*(.34+.66*bead);
  eye.xy+=crossAxis*local.x*size+axis*local.y*stretch;
  float fade=smoothstep(-.1,.12,h)*(1.-smoothstep(.55,1.,t/life));
  appearance=vec3(fog?1.:0.,fade*(splash?.84:min(1.,motion*draft)),bead);
  gl_Position=projectionMatrix*eye;
 }
`
const sprayFragment=`
 varying vec2 local;
 varying vec3 appearance;
 void main(){
  float r=dot(local,local);
  if(r>=1.)discard;
  float mist=appearance.x;
  float alpha=mix((1.-smoothstep(.03,1.,r))*(.36+.55*appearance.z),.16*(1.-r)*(1.-r),mist)*appearance.y;
  vec3 color=mix(vec3(.31,.58,.74),vec3(1.10,1.37,1.55),appearance.z);
  vec2 d=local-vec2(.21,.31);
  color+=vec3(1.4)*exp(-22.*dot(d,d))*(1.-mist);
  gl_FragColor=vec4(color,alpha);
  ${colorOutput}
 }
`

// A stretching crown bridges the large water sheets and individual spray.
// The rim travels up and out under gravity, tearing first at its thinnest tips.
const crownVertex=common+`
 varying vec3 crest;
 void main(){
  float a=uv.x*6.283185,k=uv.y;
  vec2 right=vec2(heading.y,-heading.x);
  vec2 radial=vec2(sin(a),cos(a));
  float lip=.55+.24*sin(9.*a+1.)+.13*sin(18.*a)+.08*cos(29.*a);
  float across=abs(radial.x);
  float impulse=(1.85+power*(2.5+2.74*lip))*(.61+.52*across);
  float height=max(0.,impulse*age-4.905*age*age);
  float spread=(.91+2.88*power)*age*(.44+.64*k);
  vec2 p=strike+velocity*.46*age+right*radial.x*(.9+spread)+
         heading*radial.y*(1.43+spread*.65);
  crest=vec3(a,k,min(1.,height*2.)*smoothstep(225.9,226.2,p.y));
  gl_Position=projectionMatrix*viewMatrix*vec4(p.x,seaY-.16+height*k,-p.y,1.);
 }
`
const crownFragment=common+`
 uniform sampler2D grain;
 varying vec3 crest;
 void main(){
  vec2 point=vec2(crest.x,crest.y);
  float n=texture2D(grain,point*vec2(.64,1.1)+vec2(0.,age*.91)).r;
  float rip=smoothstep(.18,.54,n-.29*crest.y*crest.y);
  float rim=smoothstep(.55,1.,crest.y);
  float opacity=(.18+.42*rim+.16*n)*rip*crest.z;
  if(opacity<.012)discard;
  gl_FragColor=vec4(mix(vec3(.041,.33,.43),vec3(1.4,1.72,1.86),rim+.31*n),opacity);
  ${colorOutput}
 }
`

const surfaceVertex=`
 varying vec2 waterPoint;
 varying vec2 bounds;
 void main(){
  bounds=uv;waterPoint=vec2(position.x,-position.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
 }
`
const surfaceFragment=common+`
 uniform sampler2D grain;
 uniform vec2 bow;
 varying vec2 waterPoint;
 varying vec2 bounds;
 void main(){
  vec2 p=waterPoint;
  if(p.y<226.01||(p.y<235.66&&abs(p.x)>8.61&&abs(p.x)<12.37))discard;
  vec2 wind=vec2(.14,.075)*age;
  vec2 dist=p-strike-wind;
  vec2 shift=p-centre;
  vec2 along=centre-strike;
  float length2=dot(along,along);
  float f=clamp(dot(dist,along)/max(length2,.01),0.,1.);
  float behind=(1.-f)*sqrt(length2);
  float edge=max(abs(bounds.x-.5),abs(bounds.y-.5));
  float coarse=texture2D(grain,(p-wind)*.25+vec2(.006,-.015)*clockTime).r;
  float fine=texture2D(grain,(p-wind)*1.41+.22*coarse).r;
  // Advect a torn outer lip and fine bubbles at different rates. Keep
  // patches of reflective water between the impact, wake and bow layers.
  float swirl=texture2D(grain,(p-wind)*.57+vec2(.31*coarse,.15*fine)).r;
  float lace=coarse+.61*fine+.66*swirl-1.135;
  float radius=length(dist)+.86*lace;
  float front=radius-1.04-4.65*age;
  float echo=front+1.28;
  float ring=exp(-front*front*3.1)+.37*exp(-echo*echo*6.);
  float surge=exp(-abs(front)*1.08);
  float trace=length(dist-f*along)+.52*lace;
  float width=1.+.24*behind+.54*age*(1.-f);
  float fork=abs(trace-width);
  float wake=(exp(-fork*fork*3.)+.23*exp(-trace*trace*.48))*
             smoothstep(.1,1.6,length2)*exp(-.23*age-.074*behind);
  vec2 local=vec2(dot(shift,vec2(bow.y,-bow.x)),dot(shift,bow));
  float hull=length(vec2(local.x,max(abs(local.y)-1.16,0.)))-.96+.32*lace;
  float bowFoam=exp(-abs(hull)*3.5)*draft*(.35+motion*.76);
  float wash=exp(-radius*radius/(3.+age*6.))*exp(-age*1.29)*power;
  float arc=smoothstep(.27,.74,.54*coarse+.46*swirl);
  float breaker=(.67*ring+.23*surge)*exp(-age*.86)*power*(.13+.87*arc);
  float churn=max(.71*wake*power,.35*wash);
  float froth=max(breaker,churn)+.69*bowFoam;
  float bubbles=smoothstep(-.17,.32,lace+.36*(fine-.5));
  float whitecap=smoothstep(.12,.72,.5*froth+.63*bubbles);
  float alpha=min(.80,froth*(.14+1.03*bubbles))*(1.-smoothstep(.4,.5,edge));
  alpha*=smoothstep(.0,.09,age)*smoothstep(226.01,226.15,p.y);
  if(alpha<.014)discard;
  vec3 tint=mix(vec3(.042,.24,.29),vec3(.87,1.17,1.26),whitecap);
  gl_FragColor=vec4(tint*(.69+.58*fine),alpha);
  ${colorOutput}
 }
`

function seeds(count){
 const g=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry(1,1)
 g.setAttribute('position',plane.attributes.position);g.setIndex(plane.index)
 let state=2196
 const data=Float32Array.from({length:count*4},()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296))
 g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
 g.instanceCount=count
 return g
}

export function setupPlunge(scene,low){
 const uniforms={grain:{value:rainMap()}}
 for(const key of ['strike','heading','velocity','centre','drift','bow'])uniforms[key]={value:new T.Vector2()}
 for(const key of ['age','power','draft','clockTime','seaY','motion'])uniforms[key]={value:0}
 const group=new T.Group();group.name='Marina • water entry';group.visible=false;scene.add(group)
 function layer(name,g,vertexShader,fragmentShader,order,side=T.FrontSide){
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,side})
  mat.forceSinglePass=true
  const o=new T.Mesh(g,mat)
  o.name=name;o.renderOrder=order;o.frustumCulled=false;group.add(o)
  return o
 }
 const foam=layer('Displaced wake',new T.PlaneGeometry(1,1,low?26:48,low?32:58),surfaceVertex,surfaceFragment,3)
 const crown=layer('Entry sheet',new T.PlaneGeometry(1,1,low?48:96,6),crownVertex,crownFragment,4,T.DoubleSide)
 const spray=layer('Wheel jets and mist',seeds(low?730:1980),sprayVertex,sprayFragment,5)
 const {position,uv}=foam.geometry.attributes
 position.setUsage(T.DynamicDrawUsage)
 return (r,dt,car)=>{
  const c=r?.ride,w=c?.water
  group.visible=!!(r?.roam&&w&&w.splash!=null&&r.t>=w.splash&&car.visible)
  if(!group.visible)return
  const t=r.t-w.splash,x=car.position.x,s=-car.position.z
  const speed=Math.hypot(c.vx,c.vs)
  const draft=clamp(w.depth/.49,0,1.4)
  uniforms.strike.value.set(hitX(w),hitS(w))
  uniforms.centre.value.set(x,s)
  uniforms.velocity.value.set(w.vx,w.vs)
  uniforms.drift.value.set(c.vx,c.vs)
  uniforms.heading.value.set(w.vx,w.vs).normalize()
  uniforms.bow.value.set(Math.sin(c.a),Math.cos(c.a))
  uniforms.age.value=t;uniforms.power.value=energy(w)
  uniforms.draft.value=draft;uniforms.clockTime.value=r.t
  uniforms.motion.value=clamp(speed/10,0,1.45)*Math.min(1,draft*1.65)
  const surface=wave(x,s,r.t)-.72
  uniforms.seaY.value=surface+clamp((c.y??surface)+w.depth-surface,-.12,.12)
  crown.visible=t<1.84
  spray.visible=t<2.08||uniforms.motion.value>.026
  // One local surface patch for the collision wave, the two spreading
  // wake arms and the capillary foam at the hull. No trail history to sync.
  const startS=Math.max(226,hitS(w)-12),endS=Math.max(s+10,hitS(w)+13)
  const halfWidth=12+Math.abs(x-hitX(w))*.5,mid=(x+hitX(w))*.5
  for(let i=0;i<position.count;i++){
   const px=mid+(uv.getX(i)*2-1)*halfWidth,ps=startS+uv.getY(i)*(endS-startS)
   const y=wave(px,ps,r.t)-.72+displacement(px,ps,r)
   position.setXYZ(i,px,y+(low?.069:.033),-ps)
  }
  position.needsUpdate=true
 }
}
