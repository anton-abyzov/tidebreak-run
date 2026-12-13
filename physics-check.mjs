// Focused simulation and paired room checks. No browser, network or persistent data.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine,moveRide,moveRunner} from './engine.mjs'
import {lane,gates} from './public/course.js'

const ride=(x,s,v=0,a=0)=>({x,s,v,a,vx:v*Math.sin(a)})
const run=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const speed=c=>Math.hypot(c.vx,c.vs)
const log=(what,data='')=>console.log('PASS',what,data)

for(const side of [-1,1]){
 const p={x:7*side,s:13.3}
 run(10,()=>moveRunner(p,'w',false))
 assert.equal(p.x,7*side)
 assert.equal(p.s,12.86)
 assert(!p.moving)
 run(30,()=>moveRunner(p,side===1?'wa':'wd',false))
 assert(p.s>14&&Math.abs(p.x)<4.5)
 run(36,()=>moveRunner(p,side===1?'d':'a',false))
 assert.equal(p.x,side*4.42)
 p.x=side*7;p.s=20.1
 run(9,()=>moveRunner(p,'s',false))
 assert.equal(p.s,20.16)
 assert.equal(p.x,7*side)
 p.s=0
 run(40,()=>moveRunner(p,'s',true))
 assert.equal(p.s,-1)
 run(120,()=>moveRunner(p,'w',true))
 assert.equal(p.s,12.86)
}
log('Runner slides on portico wings, cannot cross closed doors or back wall')

const base=ride(0,26),boosted=ride(0,26)
run(30,()=>{
 moveRide(base,false,'w',false)
 moveRide(boosted,false,'w',true)
})
assert(boosted.v>base.v*1.4&&base.v>8)
log('Passenger boost increases one-second speed in m/s',[base.v,boosted.v].map(v=>v.toFixed(2)))
const before=base.v
moveRide(base,false,'',false)
assert(base.v<before&&base.v>before*.9)
run(12,()=>moveRide(base,false,'s',false))
assert(base.v<before*.5)
const car=ride(0,26,10),boat=ride(0,230,10)
for(const [c,sail] of [[car,false],[boat,true]]){
 run(7,()=>moveRide(c,sail,'wd',false))
 assert(c.steer>.7&&c.yaw>0&&c.a>0)
 const yaw=c.a
 moveRide(c,sail,'w',false)
 assert(c.a>yaw,'turn release should not instantly reverse angular velocity')
}
assert(Math.abs(boat.slip)>Math.abs(car.slip))
log('Inertia, braking and lower lateral grip on water')

for(const side of [-1,1]){
 const car=ride(6.45*side,26,19,.65*side)
 moveRide(car,false,'w',false)
 assert.equal(car.contact,'curb')
 assert.equal(car.hitSide,side)
 assert(car.impact>.5&&speed(car)<19&&car.vs>0)
 const bank=ride(29*side,235,20,.5*side)
 run(6,()=>moveRide(bank,true,'w',false,gates[0]))
 assert.equal(bank.contact,'bank')
 assert.equal(bank.hitSide,side)
 assert(Math.abs(bank.x)<30.54&&bank.impact>0)
 const pole=ride(gates[0][1]+side*8,265.2,36)
 moveRide(pole,true,'w',true,gates[0])
 assert.equal(pole.contact,'buoy')
 assert(pole.vs<0&&pole.s<=265.5)
 run(30,()=>moveRide(pole,true,'',false,gates[0]))
 assert.equal(pole.impact,0)
 assert.equal(pole.contact,'')
}
log('Both curbs, shorelines and buoy posts deflect the hull, impulses decay')

const rooms=new Map()
class Peer extends EventEmitter{
 readyState=1
 send(raw){
  const message=JSON.parse(raw)
  if(message.state){this.state=message.state;assert(!('keys' in message.state))}
  if(message.token)this.token=message.token
 }
 input(payload){this.emit('message',JSON.stringify(payload))}
 close(){this.readyState=3;this.emit('close')}
}
const now=Date.now
let elapsed=now()
Date.now=()=>elapsed
try {
 const game=engine(rooms,()=>{},'ABCDEF')
 function connect(details){
  const peer=new Peer()
  game.connect(peer);peer.input(details)
  return peer
 }
 const sol=connect({create:true,name:'Sol'})
 let mar=connect({code:'ABCDEF',name:'Mar'})
 const room=rooms.get('ABCDEF')
 const step=(a='',b='')=>{
  sol.input({k:a});if(mar.readyState===1)mar.input({k:b})
  elapsed+=67;game.advance()
  if(mar.readyState===1)assert.deepEqual(sol.state,mar.state)
 }
 // East route. A single human controls both relays while the other observes.
 step()
 assert.equal(sol.state.stage,'entry')
 assert.deepEqual(sol.state.players.map(p=>[p.x,p.s]),[[-2,-14],[2,-14]])
 run(5,()=>step('','d'))
 run(18,()=>step('','w'))
 run(20,()=>step('','e'))
 assert.equal(sol.state.entry.route,'atrium')
 assert.equal(sol.state.entry.step,1)
 assert(sol.state.entry.release)
 assert.equal(sol.state.entry.progress,0)
 mar.close()
 run(5,()=>step())
 assert(sol.state.paused)
 mar=connect({code:'ABCDEF',token:mar.token})
 step()
 assert(!sol.state.entry.release)
 assert.equal(sol.state.entry.step,1)
 run(18,()=>step('','e'))
 assert(sol.state.entry.open>0&&sol.state.entry.open<1)
 run(14,()=>step())
 assert.equal(sol.state.stage,'vault')
 assert.equal(sol.state.entry.open,1)
 assert(sol.state.t<.25)
 assert.deepEqual(sol.state.players.map(p=>[p.x,p.s]),[[-2,0],[2,0]])
 log('Atrium release, partner-only completion, reconnect, synchronized opening and timer reset')

 // Test fixtures start on the verge, then in the bay. Only the room advances the simulation.
 Object.assign(room,{stage:'drive',ride:ride(6.45,26,19,.65),driver:0,pot:24000})
 room.players.forEach(p=>p.seat=true)
 step('w','f')
 assert.equal(sol.state.ride.contact,'curb')
 assert(sol.state.ride.boost)
 const crash=structuredClone(sol.state.ride)
 mar.close()
 run(6,()=>step('wd'))
 assert(sol.state.paused)
 assert.deepEqual(sol.state.ride,crash)
 mar=connect({code:'ABCDEF',token:mar.token})
 step()
 assert(!sol.state.paused)
 assert.equal(sol.state.run,mar.state.run)
 room.ride=ride(lane(225.95),225.95,20)
 step('w','f')
 assert.equal(sol.state.stage,'sail')
 assert.equal(sol.state.driver,1)
 assert.equal(sol.state.ride.impact,0)
 room.ride=ride(1,265.2,36)
 step('f','w')
 assert.equal(sol.state.ride.contact,'buoy')
 assert.equal(sol.state.gate,0)
 room.ride=ride(-15,275.95,15)
 step('f','w')
 assert.equal(sol.state.gate,0)
 assert.equal(sol.state.pot,24000)
 assert(sol.state.ride.s<270)
 for(const [i,[s,x]] of gates.entries()){
  room.ride=ride(x,s-2,20)
  step('f','w')
  assert.equal(sol.state.gate,i,'proximity alone must not award a gate')
  step('f','w')
  assert.equal(sol.state.gate,i+1)
  assert.equal(sol.state.pot,24000+2000*(i+1))
 }
 run(10,()=>step())
 assert.equal(sol.state.stage,'won')
 assert.deepEqual(sol.state.players.map(p=>p.bank),[16000,16000])
 log('Identical peer contacts, reconnect, pilot swap, missed gate, four crossings and single payout')

 const oldRun=sol.state.run
 sol.input({replay:true});mar.input({replay:true})
 step()
 assert.notEqual(sol.state.run,oldRun)
 assert.equal(sol.state.stage,'entry')
 assert.equal(sol.state.entry.route,null)
 assert.equal(sol.state.entry.step,0)
 assert.equal(sol.state.entry.open,0)
 run(2250,()=>step('as'))
 assert(sol.state.t>150&&sol.state.stage==='entry')
 assert.equal(sol.state.players[0].x,-7.6)
 assert.equal(sol.state.players[0].s,-16)
 assert(sol.state.players.every(p=>p.hp===100&&p.down===0))
 run(9,()=>step('d'))
 run(22,()=>step('w'))
 run(10,()=>step('e'))
 assert(sol.state.entry.progress>.5)
 step()
 assert.equal(sol.state.entry.progress,0)
 run(32,()=>step('e'))
 assert.equal(sol.state.stage,'vault')
 assert.equal(sol.state.entry.route,'gallery')
 assert.equal(sol.state.entry.open,1)
 assert(sol.state.players.every(p=>p.bank===16000))
 log('Replay, untimed entry, bounds, interrupted hold, gallery and preserved balance')
}finally{Date.now=now}
