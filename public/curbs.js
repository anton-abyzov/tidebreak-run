import {parkHeight} from './terrain.js'
import {lane} from './course.js'
import {palmOffset,pavements,driveways,crossings,parkingOffset,parkingDrop} from './traffic.js'

// All offsets are horizontal distances from lane(s), including on bends.
// The server and the scene use the same six pairs of dropped crossings.
export {driveways}
export const innerCurb=8.25,outerRail=12.9,walkHeight=.401
// Footprint of the two timber piers. Post clearance includes the runner's
// radius. The short return rails at station 225 narrow the entrance early.
export const dockMouth=224.64,dockEnd=234.92
export const dockWalk=(x,s)=>s>=dockMouth&&s<=dockEnd&&Math.abs(Math.abs(x)-10.5)<=1.25
const distance=s=>{
 let d=Infinity
 for(const at of driveways)d=Math.min(d,Math.abs(s-at))
 return d
}
export const drivewayOpen=s=>distance(s)<=4
export const curbHeight=s=>walkHeight*Math.min(1,Math.max(0,(distance(s)-4)/1.5))
export function surfaceHeight(x,s){
 if(s>=15.72&&s<24&&Math.abs(Math.abs(x)-10.65)<=2.41)return walkHeight
 if(x>lane(s)+13.5)return parkHeight(x,Math.min(226,Math.max(24,s)))
 if(s>=226&&s<=235.5&&Math.abs(Math.abs(x)-10.5)<=1.800001)return walkHeight
 const d=Math.abs(x-lane(s))
 if(s<24||s>226||d<=innerCurb)return 0
 if(d>=11.75)return walkHeight
 const lip=curbHeight(s)
 return lip+(walkHeight-lip)*Math.max(0,(d-8.5)/3.25)-parkingDrop(x,s)
}

// Clearance circles for hard furniture, sampled at several points for long
// objects. Radius is the physical object only, before adding player bounds.
export const fixtures=[]
for(const {side,parking,palms,lamps,beds,benches} of pavements){
 const add=(s,d,radius,kind,along=0)=>{
  const a=Math.atan(lane(s+.5)-lane(s-.5))
  fixtures.push({x:lane(s)+side*d+along*Math.sin(a),s:s+along*Math.cos(a),radius,kind})
 }
 for(const s of parking)for(const u of [-1.43,-.71,0,.71,1.43])add(s,parkingOffset,1,'car',u)
 for(const s of palms)add(s,palmOffset(side,s),.76,'palm')
 for(const s of lamps)add(s,9.35,.17,'lamp')
 for(const [i,s] of crossings.entries()){
  if(side===(i%2?1:-1))add(s,9.46,.244,'signal')
  else fixtures.push({x:lane(s)+side*9.42,s:s+.14,radius:.069,kind:'signal'})
 }
 for(const s of beds)for(const u of [-1.31,-.65,0,.65,1.31])add(s,10.22,.62,'bed',u)
 for(const s of benches){
  for(const u of [-.73,0,.73])add(s,12.1,.47,'bench',u)
  add(s,12.1,.33,'bin',1.78)
 }
 for(const s of driveways)for(const end of [-1,1])add(s+end*5.9,8.66,.16,end===side?'bollard':'beacon')
}
