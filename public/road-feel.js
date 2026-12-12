import {firstWalk} from './traffic.js'
import {lane} from './course.js'

// Wet road edges lose more grip than the wheel tracks. Paint and bridge
// joints are located at the same station numbers as the street shader.
function coverage(distance){
 const t=Math.max(0,Math.min(1,.5-distance/.2))
 return t*t*(3-2*t)
}
export function tyreGrip(x,s){
 const across=Math.abs(x-lane(s))
 const edge=Math.min(1,Math.max(0,(across-4.9)/2.6))
 // Average coverage across a tyre contact patch instead of switching
 // the grip of the entire car the instant it touches a paint edge.
 const crossing=s<90?firstWalk:s<160?126:195
 const bars=coverage(Math.abs(s-crossing)-1.75)*coverage(Math.abs(across-Math.round(across))-.265)
 const hold=coverage(Math.abs(Math.min(s-24,226-s)-3.75)-.155)
 return 1-.21*edge-.14*Math.max(bars,hold)-.055*(1+Math.sin(s*.42+x*.81))
}
export function chassis(c,dt){
 const moving=Math.min(1,Math.abs(c.v)/6)
 const station=c.s<90?firstWalk:c.s<160?126:195
 const seam=Math.max(0,1-Math.abs(Math.abs(c.s-station)-2.05)/.42)
 const rough=(Math.sin(c.s*2.37)*.003+Math.sin(c.s*.91+c.x)*.004+seam*.017)*moving
 // A damped sprung mass absorbs road ripple, weight transfer and impact.
 const target=rough+.036*c.impact
 c.springV=(c.springV||0)+dt*(260*(target-(c.heave||0))-19*(c.springV||0))
 c.heave=((c.heave||0)+c.springV*dt)
 c.roll=(c.roll||0)+dt*7*(Math.max(-.135,Math.min(.135,c.yaw*c.v*.004+c.impact*c.hitSide*.076))-(c.roll||0))
 c.pitch=(c.pitch||0)+dt*6*(-c.accel*.0019-(c.pitch||0))
}

// The film course provides a centreline cue when the driver releases steering.
// Direct pad and keyboard steering always take precedence. Reverse stays manual.
export function guideTurn(c){
 if(c.v<.1)return 0
 const d=Math.min(12,5.5+c.v*.28)
 const target=Math.atan2(lane(c.s+d)-c.x,d)
 const error=target-c.a
 return Math.max(-.88,Math.min(.88,2.55*Math.atan2(Math.sin(error),Math.cos(error))-.13*c.yaw))
}

// Hub coordinates from the coupe GLB. Positive Z is forward in its own frame.
export const wheelOffsets=[[.747,1.217],[-.747,1.217],[.8078,-1.321],[-.8078,-1.321]]
export const rainSize=256
// Tileable height field. All octaves wrap at their own lattice size.
let field
export function rainField(){
 if(field)return field
 const n=rainSize,data=new Uint8Array(n*n)
 let seed=3128
 const sample=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
 const curve=x=>x*x*(3-2*x)
 const sum=new Float32Array(n*n)
 for(let w=4;w<=128;w*=2){
  const grid=Float32Array.from({length:w*w},sample)
  const scale=w/n,weight=150*Math.pow(4/w,.55)
  for(let y=0;y<n;y++){
   const j=Math.floor(y*scale),b=curve(y*scale-j),r=j*w,s=((j+1)%w)*w
   for(let x=0;x<n;x++){
    const i=Math.floor(x*scale),a=curve(x*scale-i),next=(i+1)%w
    const u=grid[r+i]*(1-a)+grid[r+next]*a
    const v=grid[s+i]*(1-a)+grid[s+next]*a
    sum[y*n+x]+=weight*(u*(1-b)+v*b)
   }
  }
 }
 for(let i=0;i<data.length;i++)data[i]=Math.min(255,Math.max(0,128+sum[i]+sample()*10))
 field=data
 return data
}

// Match the repeating RedFormat texture's linear filter at mip zero, down
// to the half-texel shift. This module is also used by the authoritative host.
function rainAt(x,y){
 const d=rainField(),n=rainSize,mask=n-1
 const u=x*n-.5,v=y*n-.5,i=Math.floor(u),j=Math.floor(v)
 const a=u-i,b=v-j,x0=i&mask,x1=(i+1)&mask,y0=(j&mask)*n,y1=((j+1)&mask)*n
 return ((d[y0+x0]*(1-a)+d[y0+x1]*a)*(1-b)+(d[y1+x0]*(1-a)+d[y1+x1]*a)*b)/255
}
function smooth(a,b,x){
 const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return u*u*(3-2*u)
}
export function puddleDepth(x,s){
 const offset=x-lane(s),ax=Math.abs(offset)
 if(s<24||s>226||ax>=8.25)return 0
 const tracks=1-smooth(.06,.47,Math.abs(Math.abs(offset-6*Math.round(offset/6))-.79))
 // A shallow diagonal depression just beyond the starting stop line.
 const u=(offset+.37)*.39,v=(s-34+offset*.66)*.25
 const basin=.19*(1-smooth(.12,1,u*u+v*v))
 const water=basin+.76*rainAt(offset*.063,s*.046)+.22*rainAt(offset*.22,s*.34)
  +.085*smooth(5.2,8.2,ax)-.032*tracks
 return smooth(.499,.618,water)*(1-smooth(8.02,8.25,ax))
}
