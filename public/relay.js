import {receipt,totalDamage} from './garage.js'
import {lane} from './course.js'

// The marker, map and room use the same distances, in metres from the bank.
export const marks=[88,147,209]
export const names=['Ocean Court','Coral Arcade','Pier Cinema']
export const zone=12,limitSeconds=45
export const point=s=>({s,x:lane(s),a:Math.atan(lane(s+.5)-lane(s-.5))})
export function ready(r){
 return !r.ride.water&&r.driver!=null&&Math.hypot(r.ride.vx,r.ride.vs)<.6&&
  r.players.every(p=>p&&(p.ai||p.seat&&!p.board))
}
export function newTake(r){
 for(const p of r.players)if(p)p.result=null
 r.job={status:'rolling',index:0,left:limitSeconds,prize:1200,paid:0,
  take:(r.job?.take||0)+1,patrol:null,started:r.t,notice:r.t}
}
export function advanceTake(r,dt){
 const j=r.job
 if(j?.status!=='rolling')return false
 const c=r.ride
 j.left=Math.max(0,j.left-dt)
 const damage=totalDamage(c)
 j.prize=1200-Math.min(800,Math.round(damage*50)*10)
 const abandoned=r.players.some(p=>!p.ai&&(!p.seat||p.board))
 if(!j.left||abandoned||c.water){
  j.status=c.water?'submerged':abandoned?'stopped':'late';j.patrol=null;j.notice=r.t
  for(const p of r.players)if(!p.ai)p.result=receipt('F',[{label:c.water?'Water entry':abandoned?'Left the car':'Time expired',amount:0}])
  return true
 }
 if(j.index<2&&c.s>=marks[j.index]){
  j.index++;j.notice=r.t
  if(j.index===1)j.patrol={...point(c.s-17),v:Math.max(5,c.v*.68),light:r.t}
 }
 // Preserve the escort target for existing clients. The shared street unit
 // follows its own continuous route through restaging, cuts and retries.
 const unit=j.patrol
 if(unit){
  const gap=c.s-unit.s
  const desired=Math.max(-6,Math.min(21,c.vs+(gap-10)*1.2))
  unit.v+=Math.max(-16*dt,Math.min(9*dt,desired-unit.v))
  const s=Math.max(27,Math.min(c.s-6.5,unit.s+dt*unit.v))
  const track=point(s)
  Object.assign(unit,track)
  unit.x-=Math.min(3,Math.max(0,(147-s)/15))*Math.sin(Math.min(1,(r.t-unit.light)/2)*Math.PI/2)
  if(c.s<34)unit.x-=3
 }
 if(j.index===2&&c.s>=marks[2]-2&&c.s<=marks[2]+zone&&Math.hypot(c.vx,c.vs)<.6){
  Object.assign(c,{v:0,vx:0,vs:0,yaw:0,slip:0,braking:true})
  j.status='cut';j.paid=j.prize;j.notice=r.t;j.patrol=null
  const grade=j.paid===1200&&j.left>=20?'S':j.paid>=1000?'A':j.paid>=700?'B':'C'
  for(const p of r.players)if(!p.ai){
   p.result=receipt(grade,[{label:'Three marks',amount:400},{label:'Clean car bonus',amount:800},{label:'Panel damage',amount:j.paid-1200}])
   p.bank+=p.result.total
  }
  return true
 }
 return false
}
