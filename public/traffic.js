import {lane} from './course.js'

// Shared road coordinates in metres. Positive s runs from the bank to the marina.
const tangent=s=>Math.atan(lane(s+.5)-lane(s-.5))
const start=tangent(52)
export const props=[
 {kind:'cone',x:lane(52)+10*Math.sin(start),s:52+10*Math.cos(start),a:start}
]
for(const [i,s] of [33,47,55,65,79,88,103,119,134,150,157,168,186,200,215].entries()){
 const side=i%2?1:-1
 props.push({kind:['cone','drum','sign'][i%3],s,x:lane(s)+side*6,a:tangent(s)})
}

// The film crew clears the driving line at staging. Keep the relocated cone
// there after cut so its rendered position and any impact remain continuous.
export const filmProps=[{...props[0],x:lane(props[0].s)+3.9},...props.slice(1)]

// Reserve space along each pavement before placing scenery. The transverse
// street signs and their mast arms need clear approaches on both sides.
export const parkingOffset=10.05
export const patrolBay={s:91.5,x:lane(91.5)+4.55,a:tangent(91.5)}
export const crossings=[55,126,195]
// At 8th Street the crosswalk is beyond the signal. Leave room in front
// of the marked film bay for the coupe to come to a full stop.
export const firstWalk=crossings[0]+3.5
export const driveways=[40,72,110,143,176,207]
// The Gallery entrance palm sits by the parapet. Keep the two paths
// between the gate and the street clear in both the scene and simulation.
export const palmOffset=(side,s)=>side<0&&s<30?12.02:10.3
export const pavements=[-1,1].map(side=>{
 const occupied=crossings.map(s=>({s,r:2.45,kind:'signal'}))
 for(const s of driveways)occupied.push({s,r:6.24,kind:'driveway'})
 function slots(kind,first,step,count,r){
  const result=[]
  for(let i=0;i<count;i++){
   const target=first+i*step
   for(let j=0;j<=108;j++){
    const s=target+(j%2?1:-1)*Math.ceil(j/2)*.25
    if(s-r<26.5||s+r>222||occupied.some(b=>{
     if(kind==='bench'&&!['driveway','signal','parking','bench'].includes(b.kind))return false
     const gap=b.kind==='palm'&&kind==='palm'?3.6:.25
     return Math.abs(b.s-s)<b.r+r+gap
    }))continue
    occupied.push({s,r,kind});result.push(s);break
   }
  }
  return result
 }
 const offset=side>0?3:0
 const parking=slots('parking',48+offset,33.9,6,2.85)
 const beds=side<0?slots('bed',32,34,6,2.08):[]
 const palms=slots('palm',29+offset,11.3,side<0?18:17,1.04)
 // A tall light also serves as the approach marker at each driveway.
 // Leave a full pool of light between supplementary curb lamps.
 const lamps=slots('lamp',34+offset,11.3,16,.93).filter((s,i,list)=>
  driveways.every(center=>Math.abs(s-(center-side*5.9))>8)&&
  list.slice(0,i).every(previous=>Math.abs(previous-s)>7))
 // Benches and bins use the outer strip, clear of parked bumpers.
 const benches=slots('bench',34+offset,33.9,6,1.9)
 return {side,parking,beds,palms,lamps,benches}
})

// A narrow sloping apron connects each inset parking slab to the footway.
// Both the contact surface and the modelled paving use the same profile.
export const bayWidth=1.19,bayLength=2.72,bayEdge=.17
export function parkingDrop(x,s){
 const dx=x-lane(s)
 const across=bayWidth+bayEdge-Math.abs(Math.abs(dx)-parkingOffset)
 if(across<=0)return 0
 for(const station of pavements[dx<0?0:1].parking){
  const along=bayLength+bayEdge-Math.abs(s-station)
  if(along>0)return .055*Math.min(1,across/bayEdge,along/bayEdge)
 }
 return 0
}
