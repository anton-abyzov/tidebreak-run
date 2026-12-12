// Deterministic 30 Hz host checks. Only the fixture clock is accelerated.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine,moveRide} from './engine.mjs'
import {props} from './public/traffic.js'
import {lane} from './public/course.js'

const savedNow=Date.now
let clock=0
Date.now=()=>clock
function session(create){
 const rooms=new Map()
 let game=engine(rooms,()=>{},'123ABC')
 function connect(init){
  const peer=Object.assign(new EventEmitter(),{
   readyState:1,
   input(msg){this.emit('message',JSON.stringify(msg))},
   send(raw){Object.assign(this,JSON.parse(raw))},
   close(){this.readyState=3;this.emit('close')}
  })
  game.connect(peer);peer.input(init)
  return peer
 }
 const peers=[connect({create:true,...create})]
 const r=rooms.get('123ABC')
 if(!r.solo){
  assert.equal(r.stage,'lobby')
  peers.push(connect({code:r.code}))
 }
 function tick(count=1,a='',b=''){
  for(let n=0;n<count;n++){
   peers.forEach((p,i)=>p.input({k:i?b:typeof a==='string'?a:a.k,vector:i?undefined:a.vector,run:r.run}))
   clock+=1000/30+.0001
   game.advance()
   if(peers.length===2&&peers[1].state)assert.deepEqual(peers[0].state,peers[1].state)
  }
 }
 function restart(){
  peers.forEach(p=>p.close())
  game=engine(rooms,()=>{},'123ABC')
  peers.forEach((p,i)=>peers[i]=connect({code:r.code,token:p.token}))
 }
 function resumePartner(pauseInput){
  peers[1].close()
  if(pauseInput)peers[0].input({k:''})
  peers[1]=connect({code:r.code,token:r.keys[1]})
 }
 return {r,peers,tick,restart,resumePartner}
}
function checkJump(test){
 const {r,tick,peers}=test,p=r.players[0]
 peers[0].input({k:'j'});peers[0].input({k:''})
 tick();assert(p.jump>0&&p.jump<.1)
 tick(11,'j');assert(Math.abs(p.jump-.5)<1e-6)
 tick(12,'j');assert.equal(p.jump,0)
 tick(4,'j');assert.equal(p.jump,0)
 tick()
}
try{
 const probe=session({roam:true}),actor=probe.r.players[0],at=actor.x
 probe.tick(5,{k:'',vector:[-.25,0]})
 assert(Math.abs(actor.x-at+.25)<1e-5)
 probe.tick(5,{k:'d',vector:[NaN,1]})
 assert(Math.abs(actor.x-at-.75)<1e-5)
 probe.tick(5,'a')
 assert(Math.abs(actor.x-at+.25)<1e-5)
 const steering=v=>{
  const c={s:50,x:lane(50),v:10,vx:0,vs:10,a:0}
  moveRide(c,false,{vector:[v,0],includes:()=>false},false,null,true)
  return c.steer
 }
 assert(Math.abs(steering(.25)/steering(1)-.25)<1e-5)
 assert(steering(-.5)<0)
 console.log('PASS partial walk and steering, invalid analog packet fallback, legacy controls')
 const solo=session({roam:true})
 const {r,tick}=solo,p=r.players[0],c=r.ride
 assert(r.solo&&r.occupant.state==='seated'&&!p.canEnter)
 assert(Math.abs(Math.hypot(p.x-c.x,p.s-c.s)-3.9)<1e-6)
 checkJump(solo)
 tick(1,'e');assert.equal(p.board,null)
 tick(8,'d');assert(p.canEnter)
 const origin={x:c.x,s:c.s,a:c.a}
 solo.peers[0].input({k:'e'});solo.peers[0].input({k:''})
 tick();assert.equal(p.board.kind,'take');assert.equal(p.board.side,-1)
 tick(39,'we');assert.equal(r.stage,'roam');assert.equal(c.v,0)
 assert.equal(r.occupant.state,'leaving')
 solo.restart()
 tick(71,'we');assert.equal(r.stage,'drive');assert(p.seat&&!p.board)
 tick(48,'w')
 assert.equal(r.occupant.state,'gone')
 for(const key in origin)assert.equal(r.occupant[key],origin[key])
 assert(c.broken[0]?.s>0);assert(c.damage.fr+c.damage.fl>0)
 const firstHit=structuredClone(c.broken[0])
 tick(1,'e');assert(!p.board&&!p.canExit)
 tick(45,'s');assert.equal(c.v,0);assert(p.canExit)
 const damage=structuredClone(c.damage)
 tick(1,'r');assert.deepEqual(c.broken[0],firstHit);assert.deepEqual(c.damage,damage)
 tick(1,'e');assert.equal(p.board.kind,'exit')
 tick(50,'e');assert.equal(r.stage,'roam');assert(!p.seat&&p.canEnter)
 tick(10,'e');assert(!p.board)
 tick();tick(1,'e');assert.equal(p.board.kind,'enter')
 tick(50);assert.equal(r.stage,'drive')
 console.log('PASS solo jump, takeover, resume, prop impact, brake, persistent dents, exit, re-entry',firstHit)
 const walk=session({roam:true})
 walk.tick(8,'d');walk.tick(1,'e');walk.tick(110)
 walk.tick(55,'w');walk.tick(52,'s')
 walk.tick(1,'e');walk.tick(50)
 const sideFoot=walk.r.players[0]
 const beforeWalk=sideFoot.s
 walk.tick(24,'s')
 assert(beforeWalk-sideFoot.s>3)
 console.log('PASS walking past an angled rear wheel after exit')
 for(const end of [-2.85,2.85]){
  for(const occupied of [true,false]){
   const near=session({roam:true,solo:true}),c=near.r.ride,p=near.r.players[0]
   if(!occupied)near.r.occupant.state='gone'
   p.x=c.x-1.62*Math.cos(c.a)+end*Math.sin(c.a)
   p.s=c.s+1.62*Math.sin(c.a)+end*Math.cos(c.a)
   near.tick(1,'e')
   assert.equal(p.board.t,0)
   let ticks=0
   while(p.board.t===0&&ticks++<15){
    const {x,s}=p
    near.tick()
    assert(Math.hypot(p.x-x,p.s-s)<=.301)
   }
   assert(ticks>=6&&ticks<15)
   assert(Math.abs((p.x-c.x)*Math.sin(c.a)+(p.s-c.s)*Math.cos(c.a))<.55)
  }
 }
 console.log('PASS front and rear bumper walk before occupied and empty door grip')
 const duo=session({roam:true,solo:false}),[one,two]=duo.r.players
 duo.tick(8,'d','a');assert(one.canEnter&&two.canEnter)
 duo.tick(1,'','e');assert.equal(duo.r.driver,1)
 function roundBumper(p,take){
  let ticks=0
  while(p.board?.t===0&&ticks<50){
   const c=duo.r.ride
   const right=(p.x-c.x)*Math.cos(c.a)-(p.s-c.s)*Math.sin(c.a)
   const front=(p.x-c.x)*Math.sin(c.a)+(p.s-c.s)*Math.cos(c.a)
   assert(Math.abs(right)>=1.3||Math.abs(front)>=2.7)
   if(take)assert.equal(duo.r.occupant.state,'seated')
   duo.tick();ticks++
  }
  assert(ticks>10&&ticks<50)
  const c=duo.r.ride
  assert(Math.abs((p.x-c.x)*Math.sin(c.a)+(p.s-c.s)*Math.cos(c.a))<.55)
  if(take){
   assert.equal(duo.r.occupant.state,'leaving')
   assert(Math.abs(duo.r.occupant.t-1/153)<1e-9)
  }
 }
 roundBumper(two,true)
 duo.tick(110);assert(two.seat&&!one.seat)
 const before=one.s
 duo.tick(4,'w');assert(one.s>before)
 duo.tick(4,'s')
 duo.tick(1,'e');assert.equal(one.board.kind,'enter')
 roundBumper(one,false)
 duo.tick(50,'','w');assert(one.seat);assert.equal(duo.r.ride.v,0)
 duo.tick(1,'e');duo.tick(50);assert(!one.seat&&two.seat)
 duo.tick(1,'e');duo.tick(50);assert(one.seat&&two.seat)
 duo.tick(1,'','e');assert(duo.r.players.every(x=>x.board.kind==='exit'))
 duo.tick(50);assert.equal(duo.r.driver,null);assert(duo.r.players.every(x=>!x.seat))
 console.log('PASS private duo, second player driving, moving on foot, passenger entry and exit, both disembark')
 for(const pauseInput of [false,true]){
  const paused=session({roam:true,solo:false})
  paused.tick(8,'d','a')
  paused.tick(111,'e')
  assert(paused.r.players[0].seat)
  paused.resumePartner(pauseInput)
  paused.tick(1,'e')
  assert.equal(paused.r.players[0].board?.kind,'exit')
  paused.tick(50)
  paused.peers[0].input({k:'e'})
  paused.resumePartner(pauseInput)
  paused.tick()
  assert.equal(paused.r.players[0].board,null)
 }
 console.log('PASS fresh and stale taps across pause, with and without a release packet')
 const race=session({roam:true,solo:false})
 race.tick(8,'d','a');race.tick(1,'e','e')
 assert.deepEqual(race.r.players.map(x=>x.board.kind),['take','enter'])
 race.tick(110);assert(race.r.players.every(x=>x.seat))
 console.log('PASS simultaneous boarding reserves distinct seats')
 // An input can arrive between reconnect and the first unpaused host tick.
 const resumed=session({roam:true,solo:false})
 resumed.tick(8,'d','a')
 resumed.peers[1].close()
 resumed.tick()
 assert(resumed.r.paused)
 resumed.restart()
 resumed.peers[0].input({k:'e'});resumed.peers[0].input({k:''})
 resumed.peers[1].input({k:'j'});resumed.peers[1].input({k:''})
 resumed.tick()
 assert.equal(resumed.r.players[0].board.kind,'take')
 assert(resumed.r.players[1].jump>0)
 const idle=session({roam:true})
 const ai=idle.r.players[1],originAI=[ai.x,ai.s]
 idle.tick(20,'w');idle.tick(20,'d')
 assert.deepEqual([ai.x,ai.s],originAI);assert(!ai.moving&&!ai.board)
 for(const dir of ['a','d']){
  const entry=session({solo:true})
  const [lead,rio]=entry.r.players
  function walk(k,n){
   for(let i=0;i<n;i++){
    entry.tick(1,k)
    assert(Math.hypot(lead.x-rio.x,lead.s-rio.s)>1.17)
   }
  }
  walk('d',50);walk('s',20);walk('a',85);walk('w',55)
  walk('d',dir==='a'?18:58);walk('e',32)
  if(dir==='d'){walk('',1);walk('e',30)}
  walk('',30)
  assert.equal(entry.r.stage,'vault')
 }
 console.log('PASS motorist waits for bumper clearance, fast E/J taps, solo companion separation and idle roam AI')
 const mission=session({solo:false})
 checkJump(mission)
 mission.tick(10,'a');mission.tick(35,'w');mission.tick(61,'e')
 assert.equal(mission.r.stage,'vault')
 checkJump(mission)
 mission.tick(100,'wf','wf')
 assert.equal(mission.r.stage,'exit')
 checkJump(mission)
 mission.tick(53,'w','w')
 assert(mission.r.players.every(x=>x.board?.kind==='enter'))
 mission.tick(51);assert.equal(mission.r.stage,'drive')
 assert.equal(mission.r.driver,0)
 const v=mission.r.ride
 Object.assign(v,{x:props[1].x,s:props[1].s-2.3,v:9,vx:0,vs:9,a:0})
 mission.tick();assert(v.broken[1]);assert(v.damage.fl+v.damage.fr>0)
 const dents=structuredClone(v.damage)
 Object.assign(v,{x:0,s:225.98,v:9,vx:0,vs:9,a:0})
 mission.tick();assert.equal(mission.r.stage,'sail');assert.deepEqual(v.damage,dents)
 console.log('PASS jump in entry, vault and exit, automatic parallel boarding, mission prop and marina transition')
 for(const side of [-1,1]){
  const car={x:lane(26)+side*6.45,s:26,v:19,vx:side*12,vs:15,a:side*.65}
  moveRide(car,false,'w',false)
  assert(car.damage[side>0?'fr':'fl']>0)
 }
 const reverse={x:0,s:26,v:-6,vx:0,vs:-6,a:0}
 moveRide(reverse,false,'s',false)
 assert(reverse.damage.rl+reverse.damage.rr>0)
 console.log('PASS left and right front curb impacts and rear barrier damage')
}finally{Date.now=savedNow}
