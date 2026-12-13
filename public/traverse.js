// World-space footprints for Free Roam. s is forward, x is right, in metres.
// The player is a disc. Door leaves, furniture, fence chords and car bodies
// use the exact local axes of their meshes. Keep the sampling grid immutable.
import {courtPoint} from './bank-link.js'
import {lane} from './course.js'
import {outerRail,fixtures,dockWalk,dockMouth,dockEnd} from './curbs.js'
import {pavements,props,filmProps} from './traffic.js'
import {kioskPosts,doorSegment} from './fixture-layout.js'
import {parkLimit,parkSolids} from './terrain.js'

const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s)
const radius=.39,rail=outerRail+.125
const boxes=Array.from({length:237},()=>[]),empty=[]
function add(o,extent=o.radius){
 for(let n=Math.max(0,Math.floor(o.s-extent-4));n<=Math.min(boxes.length-1,o.s+extent+4);n++)boxes[n].push(o)
}
function box(kind,x,s,a,width,length,top){
 const o={x,s,kind,cs:Math.cos(a),sn:Math.sin(a),w:width/2,l:length/2,top}
 add(o,Math.hypot(o.w,o.l))
}
for(const f of [...fixtures,...kioskPosts,...parkSolids]){
 if(!['car','bench','bed'].includes(f.kind))add(f)
}
for(const {side,parking,beds,benches} of pavements){
 const edge=s=>lane(s)+side*rail
 const angle=s=>Math.atan(lane(s+.5)-lane(s-.5))
 for(let s=25;s<225;s+=2.5){
  const dx=edge(s+2.5)-edge(s)
  const wall=side<0&&Math.floor((s-25)/7.5)%3===1
  box(side>0?'rail':'parapet',edge(s)+dx/2,s+1.25,Math.atan2(dx,2.5),wall?.36:.26,Math.hypot(dx,2.5)+.024,1.4085)
 }
 for(const s of parking)box('plate',edge(s),s,0,.48,.065,2.216)
 for(const s of beds)box('bed',lane(s)+side*10.22,s,angle(s),1.16,3.76,1.30)
 for(const s of benches)box('bench',lane(s)+side*12.14,s,angle(s),.75,2.2,1.443)
 // The short local axis points through the low bank fence.
 box('bank',side*10.68,25,Math.PI/2,.18,4.84,1.435)
 box('return',side*8.545,225,0,.60,.17)
 box('return',side*12.625,225,0,.99,.17)
 box('wing',side*6.35,225.74,0,3.79,.75)
}
const objects=list=>list.map((o,index)=>({...o,index,radius:o.kind==='drum'?.385:o.kind==='cone'?.32:.44,
 top:o.kind==='drum'?1.044:o.kind==='cone'?.747:1.74}))
const normalProps=objects(props),stagedProps=objects(filmProps)
const street=r=>r?.job?stagedProps:normalProps
const visible=(r,f)=>!r?.ride?.broken?.[f.index]
function rect(q,o,cs=o.cs,sn=o.sn,w=o.w,l=o.l){
 const dx=q.x-o.x,ds=q.s-o.s
 const x=dx*cs-ds*sn,s=dx*sn+ds*cs
 return Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(s)-l))
}
export function carGap(q,c){return rect(q,c,Math.cos(c.a),Math.sin(c.a),.99,2.39)}
function gap(q,f){return f.w?rect(q,f):distance(q,f)-f.radius}
const nearby=q=>boxes[Math.floor(q.s)]||empty
export function hardClear(r,q,skip=null,margin=radius){
 const {x,s}=q
 if(s<25.59&&(!courtPoint(x,s)||s>24.41&&skip?.kind!=='bank')||s>dockEnd||x<lane(s)-rail||x>parkLimit(s))return false
 if(s>=dockMouth&&!dockWalk(x,s)&&!(s<=225&&Math.abs(x)<=7.87))return false
 for(const o of nearby(q)){
  if(Math.abs(o.x-x)>3.6||Math.abs(o.s-s)>3.6)continue
  if(skip&&(o===skip||skip.kind==='rail'&&o.kind==='rail'))continue
  const buffer=o.kind==='rail'||o.kind==='return'||o.kind==='parapet'?.475:margin
  if(gap(q,o)<buffer-1e-7)return false
 }
 for(const f of street(r))if(f!==skip&&Math.abs(f.s-s)<1.2&&visible(r,f)&&gap(q,f)<margin)return false
 return true
}
export function propGap(q,o){
 if(o.kind!=='door')return distance(q,o)-o.radius
 const d=doorSegment(o),dx=d.endX-o.x,ds=d.endS-o.s
 const t=clamp(((q.x-o.x)*dx+(q.s-o.s)*ds)/(dx*dx+ds*ds),0,1)
 return Math.hypot(q.x-o.x-dx*t,q.s-o.s-ds*t)-d.radius
}
// Keep other walkers away from the swept path until both feet have landed.
export function reserved(v,q,clearance=.89){
 const dx=v.ex-v.x,ds=v.es-v.s
 const t=clamp(((q.x-v.x)*dx+(q.s-v.s)*ds)/(dx*dx+ds*ds),0,1)
 return Math.hypot(q.x-v.x-t*dx,q.s-v.s-t*ds)<clearance
}
function humanClear(r,q,p,landing){
 for(const h of [r.players[0],r.players[1],...r.citizens]){
  if(!h||h===p||h.ai||h.seat||h.hidden)continue
  const d=distance(q,h)
  if(d<(landing?.83:.66)&&(landing||d<distance(p,h)-1e-7))return false
  if(h.vault&&reserved(h.vault,q))return false
 }
 return true
}
export function clearPoint(r,q,p,traffic,skip=null,landing=false){
 if(!hardClear(r,q,skip))return false
 for(const c of traffic)if(c&&!c.water&&Math.abs(c.s-q.s)<3.1&&carGap(q,c)<radius)return false
 for(const o of r.objects)if(propGap(q,o)<.34)return false
 return humanClear(r,q,p,landing)
}
// Find the closest unobstructed position on the same side. Also repairs
// saves that predate the collider or a vehicle which rolled over a player.
export function separate(r,p,traffic,exit=false){
 if(clearPoint(r,p,p,traffic))return true
 const bank=p.x>lane(p.s)+rail,court=courtPoint(p.x,p.s)
 // Move out of the path of a rolling bumper, rather than nudging a
 // stranded walker ahead every tick and blocking the cruiser's return.
 for(const c of traffic){
  if(!c||c.water||carGap(p,c)>=radius||Math.hypot(c.vx,c.vs)<.35)continue
  const sn=Math.sin(c.a),cs=Math.cos(c.a)
  const shift=(p.x-c.x)*cs-(p.s-c.s)*sn
  const dir=shift<0?-1:1
  for(const offset of [dir*1.53,-dir*1.53]){
   const q={x:p.x+(offset-shift)*cs,s:p.s-(offset-shift)*sn}
   if((q.x>lane(q.s)+rail)!==bank||courtPoint(q.x,q.s)!==court||!clearPoint(r,q,p,traffic,null,true))continue
   p.reaction={kind:'stagger',t:r.t,x:c.x,s:c.s,strength:.86}
   Object.assign(p,q,{moving:false})
   return true
  }
 }
 let best=Infinity,target
 for(let reach=.064;reach<7;reach+=.12){
  for(let n=0;n<32;n++){
   const a=n*Math.PI/16,q={x:p.x+reach*Math.sin(a),s:p.s+reach*Math.cos(a)}
   if((q.x>lane(q.s)+rail)!==bank||courtPoint(q.x,q.s)!==court||!clearPoint(r,q,p,traffic,null,true))continue
   const cost=distance(q,p)+Math.abs(q.s-p.s)*.01
   if(cost<best){target=q;best=cost}
  }
  if(target)break
 }
 if(!target)return false
 if(!exit&&(best>.5||traffic.some(c=>c&&!c.water&&carGap(p,c)<radius)))p.reaction={kind:'stagger',t:r.t,x:p.x,s:p.s,strength:.86}
 Object.assign(p,target,{moving:false});return true
}

// Bounded substeps keep the sample interval below one fifth of a radius.
// Find first contact, then remove the blocked part of the attempted motion.
export function sweep(r,p,dx,ds,traffic){
 const x=p.x,s=p.s,len=Math.hypot(dx,ds)
 if(len<1e-7){p.moving=false;return}
 const n=Math.ceil(len/.071)
 dx/=n;ds/=n
 const q={x,s}
 function tryMove(mx,ms){
  q.x=p.x+mx;q.s=clamp(p.s+ms,p.s<25?16.89:25.59,Math.abs(q.x)<=7.87?225:dockEnd)
  if(!clearPoint(r,q,p,traffic))return false
  p.x=q.x;p.s=q.s;return true
 }
 for(let i=0;i<n;i++){
  if(tryMove(dx,ds))continue
  let lo=0,hi=1
  for(let j=0;j<10;j++){
   const m=(lo+hi)*.5
   q.x=p.x+dx*m;q.s=p.s+ds*m
   if(clearPoint(r,q,p,traffic))lo=m
   else hi=m
  }
  p.x+=dx*lo;p.s+=ds*lo
  // Slide along shallow oblique contacts, but don't drift along the rail
  // when the player is holding directly into it. Never add lateral speed.
  let slid=false
  // Inside 26 degrees of square contact, stop rather than skating sideways.
  for(const angle of [.14,.29,.47,.68,.90,1.12]){
   const c=Math.cos(angle),k=c*(1-lo),u=Math.sin(angle)
   if(tryMove((dx*c-ds*u)*k,(ds*c+dx*u)*k)||tryMove((dx*c+ds*u)*k,(ds*c-dx*u)*k)){slid=true;break}
  }
  if(!slid)break
 }
 p.moving=Math.hypot(p.x-x,p.s-s)>.0004
 if(p.moving)p.a=Math.atan2(p.x-x,p.s-s)
}

function proposal(r,p,f,dx,ds,traffic){
 const prop=f.index!=null
 let nx=prop?f.x-p.x:f.cs,ns=prop?f.s-p.s:-f.sn
 // Square the last few centimetres to the end return so an angled
 // chord never steers an otherwise valid crossing past the park edge.
 if(f.kind==='rail'&&(p.s<26||p.s>224))ns=0
 const len=Math.hypot(nx,ns)
 if(!len)return
 nx/=len;ns/=len
 let d=(f.x-p.x)*nx+(f.s-p.s)*ns
 if(!prop&&d<0){d=-d;nx=-nx;ns=-ns}
 if(d>1.31||d<.48||nx*dx+ns*ds<.52)return
 const cx=p.x+nx*d,cs=p.s+ns*d
 if(!prop&&Math.abs((cx-f.x)*f.sn+(cs-f.s)*f.cs)>f.l+.001)return
 const jump=f.kind==='rail'||f.kind==='bank'?'rail':prop?'prop':f.kind
 const travel=jump==='bed'?1.27:1.10
 const end={x:cx+nx*travel,s:cs+ns*travel}
 // Reject the entire move, not just the end, if the landing is occupied.
 // Reserve padding on the far side for the recovering foot.
 for(let i=0,n=Math.ceil((d+travel+.17)/.09);i<=n;i++){
  const u=i/n*(d+travel+.17)
  const q={x:p.x+nx*u,s:p.s+ns*u}
  if(!clearPoint(r,q,p,traffic,f,true))return
 }
 if(!clearPoint(r,end,p,traffic,null,true))return
 const hand=f.kind==='bank'?1:cs<25.91?-1*Math.sign(nx):cs>223.9?Math.sign(nx):1
 return {x:p.x,s:p.s,ex:end.x,es:end.s,a:Math.atan2(nx,ns),kind:jump,hand,
  hx:cx+.28*ns*hand,hs:cs-.28*nx*hand,top:f.top,t:r.t,duration:1}
}
export function vaultPlan(r,p,dx,ds,traffic){
 const n=Math.hypot(dx,ds)
 if(n<.12||p.down||p.seat||p.board||p.touch||p.slide)return
 dx/=n;ds/=n
 for(const f of nearby(p)){
  if(!['rail','bank','bed','bench'].includes(f.kind)||Math.abs(f.s-p.s)>3.4||Math.abs(f.x-p.x)>3.2)continue
  const v=proposal(r,p,f,dx,ds,traffic)
  if(v&&f.kind==='bank')v.court=true
  if(v)return v
 }
 for(const f of street(r))if(f.kind!=='sign'&&visible(r,f)&&distance(p,f)<=1.31){
  const v=proposal(r,p,f,dx,ds,traffic)
  if(v)return v
 }
}
export function advanceVault(r,p,traffic,dt){
 const v=p.vault
 const u=Math.min(1,(r.t-v.t+dt)/v.duration)
 const w=u<.48?.5*smooth((u-.14)/.34):.5+.5*smooth((u-.48)/.34)
 const far=Math.hypot(v.ex-v.x,v.es-v.s)-(v.kind==='bed'?1.27:1.10)
 const d=w<.5?far*2*w:far+(2*w-1)*(v.kind==='bed'?1.27:1.10)
 const q={x:v.x+d*Math.sin(v.a),s:v.s+d*Math.cos(v.a)}
 // The coach or a rolling vehicle may have entered the reserved lane
 // since launch. Abort to the near side before reaching the landing.
 if(!clearPoint(r,{x:v.ex,s:v.es},p,traffic,null,true)||
    traffic.some(c=>c&&!c.water&&carGap(q,c)<radius)){
  Object.assign(p,{x:v.x,s:v.s,jump:0,vault:null,moving:false})
  separate(r,p,traffic);return
 }
 Object.assign(p,q,{a:v.a,moving:false,jump:u})
 if(u>=1-1e-6)Object.assign(p,{x:v.ex,s:v.es,jump:0,vault:null})
}
