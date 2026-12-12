// A two-seat room with deterministic post-impact initial conditions. Simulate
// the entire slide and recovery through the normal host clock and input path.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {parkedBodies} from './public/impact.js'
import {patrolBlocksWalker} from './public/patrol.js'

const clock=Date.now
let now=0
const point=({x,s})=>({x,s})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s)
function trial(kind){
 const rooms=new Map(),host=engine(rooms,()=>{},'AA0111')
 function join(packet){
  const ws=Object.assign(new EventEmitter(),{
   readyState:1,send(text){const m=JSON.parse(text);if(m.state)this.state=m.state},
   terminate(){assert.fail('rate limit')},input(m){this.emit('message',JSON.stringify(m))}
  })
  host.connect(ws);ws.input(packet);return ws
 }
 const driver=join({create:true,roam:true,solo:false}),partner=join({code:'AA0111'})
 const r=rooms.get('AA0111'),walker=r.players[1]
 function tick(k='',driverKeys=''){
  driver.input({run:r.run,k:driverKeys});partner.input({run:r.run,k})
  now+=1000/30+.0001;host.advance()
 }
 for(let i=0;i<8;i++)tick('','d')
 tick('','e')
 for(let i=0;i<125;i++)tick()
 assert(r.driver===0&&r.players[0].seat&&!walker.seat&&!walker.board)
 const police=kind==='patrol'
 const body=police?r.patrol:parkedBodies(r)[1]
 if(police)Object.assign(body,{detached:true,mode:'coast',recoverAt:r.t+.6})
 else r.parked={1:body}
 // A walker 3.35 m ahead starts outside the bumper. The free body will
 // cover this point before braking to rest, without any more steering.
 const v=police?5.6:6.8,sn=Math.sin(body.a),cs=Math.cos(body.a)
 Object.assign(body,{v,vx:v*sn,vs:v*cs,yaw:0,stun:.6})
 Object.assign(walker,{x:body.x+3.35*sn,s:body.s+3.35*cs})
 const origin=point(walker),initial=point(body)
 assert(!patrolBlocksWalker(body,origin))
 let crossed=false,blockedTicks=0,rescueSeen=false
 const inspect=()=>{
  crossed||=patrolBlocksWalker(body,origin)
  rescueSeen||=walker.reaction?.kind==='stagger'&&walker.reaction.t===r.t
  if(patrolBlocksWalker(r.patrol,walker)||parkedBodies(r).some(b=>patrolBlocksWalker(b,walker)))blockedTicks++
 }
 for(let i=0;i<135;i++){tick();inspect()}
 const settled=point(body),start=point(walker)
 const blocked=patrolBlocksWalker(body,walker),waiting=!!body.merge
 let travel=0,bodyTravel=0,peak=0
 for(const k of ['w','s','a','d','wa','wd','sa','sd']){
  for(let i=0;i<45;i++){
   const p=point(walker),b=point(body)
   tick(k);inspect()
   travel+=dist(walker,p);bodyTravel+=dist(body,b)
   peak=Math.max(peak,dist(start,walker))
  }
 }
 assert.deepEqual(driver.state.players[1],partner.state.players[1])
 const round=x=>+x.toFixed(4)
 return {kind,crossed,initialTravel:round(dist(initial,settled)),blocked,waiting,blockedTicks,rescueSeen,
  rescued:round(dist(origin,start)),walk:round(travel),peak:round(peak),vehicleTravel:round(bodyTravel),merging:!!body.merge}
}
try{
 Date.now=()=>now
 const results=['patrol','parked:1'].map(trial)
 for(const result of results)console.log(JSON.stringify(result))
 const pinned=results.filter(r=>r.blocked||r.blockedTicks).map(r=>r.kind)
 assert.deepEqual(pinned,[],'vehicles that pinned the walking partner')
 for(const result of results){
  assert(result.crossed&&result.initialTravel>1,'vehicle never reached the original walker position')
  assert(result.rescueSeen,'missing rescue reaction')
  assert(result.rescued>.5&&result.peak>1&&result.walk>5,'walker did not regain control')
  if(result.kind==='patrol')assert(!result.waiting&&!result.merging&&result.vehicleTravel>1,'patrol never resumed')
 }
 console.log('PASS both free bodies cleared the walking partner, 360 input ticks each, both peers agree')
}finally{Date.now=clock}
