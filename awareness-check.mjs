// Scoped check for the street observers. Replay the real input path to the
// bay, then use deterministic scene fixtures to isolate short-range stimuli.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {ensureCitizens,stepCitizens} from './public/citizens.js'
import {advancePatrol,parkedUnit,patrolBlocksWalker} from './public/patrol.js'
import {stepCoach} from './public/hands.js'
import {lane} from './public/course.js'
import {hardClear} from './public/traverse.js'
import {fixtureLayout} from './public/fixture-layout.js'

const dt=1/30
const dist=(p,q)=>Math.hypot(p.x-q.x,p.s-q.s)
const point=(x,s)=>({x,s})
const angle=(p,q)=>Math.atan2(q.x-p.x,q.s-p.s)
const clock=Date.now
let now=0
try{
 Date.now=()=>now
 const rooms=new Map(),host=engine(rooms,()=>{},'AB1234')
 const socket=Object.assign(new EventEmitter(),{readyState:1,
  send(packet){const m=JSON.parse(packet);if(m.state)this.state=m.state},
  terminate(){assert.fail('input limit')}
 })
 const send=m=>socket.emit('message',JSON.stringify(m))
 host.connect(socket);send({create:true,roam:true,solo:true})
 const r=rooms.get('AB1234'),p=r.players[0],o=r.citizens[8],u=r.patrol
 const events=new Set()
 function tick(k='',vector){
  const old=o.a,visible=!o.hidden
  send({run:r.run,k,vector})
  now+=dt*1000+.0001;host.advance()
  assert(!r.response&&!u.lights)
  if(visible&&!o.hidden)assert(Math.abs(o.a-old)<=6*dt+.0001)
  if(o.notice)events.add(o.notice.kind)
 }
 function walk(q){
  for(let i=0;i<150&&dist(p,q)>.01;i++){
   const speed=Math.min(5,1/dist(p,q))
   tick('',[(q.x-p.x)*speed,(q.s-p.s)*speed])
  }
  assert(dist(p,q)<.01,'route blocked '+JSON.stringify([point(p.x,p.s),q]))
 }
 for(const s of [59,65,73,79,85])walk(point(lane(s)-1.8,s))
 walk(point(u.x+1.65,u.s-3.4))
 assert(o.onDuty&&!o.hidden&&o.action==='watch'&&events.has('approach'))
 assert(!patrolBlocksWalker(u,o))
 const from=point(o.x,o.s)
 tick('j')
 for(let i=0;i<14;i++)tick()
 assert.equal(socket.state.citizens[8].notice.kind,'jump')
 assert(o.notice.high>.7)
 for(let i=0;i<235;i++)tick()
 assert(!o.notice&&!o.reaction&&o.action==='patrol'&&dist(o,from)<.001)
 assert.equal(u.mode,'park')
 assert.equal(p.hp,100)
 console.log('PASS real solo walk, observer and jump at',point(p.x,p.s),'officer',from,'idle recovery',r.t)
 walk(point(lane(85),85));walk(point(lane(75),75));walk(point(lane(65),65))
 for(let i=0;i<80;i++)tick()
 assert(o.hidden&&u.d>0)
 console.log('PASS unobstructed departure resumes the scheduled circuit')
}finally{Date.now=clock}

function scene(){
 const r={t:0,roam:true,stage:'roam',players:[{x:lane(52),s:52,a:0},{x:0,s:34,a:0}],
  ride:{x:lane(52),s:52,a:0,v:0,vx:0,vs:0},patrol:parkedUnit(0),
  objects:structuredClone(fixtureLayout),bursts:[]}
 ensureCitizens(r)
 return r
}
function step(r,n=1){
 for(let i=0;i<n;i++){
  r.t+=dt;advancePatrol(r,dt);stepCitizens(r,dt)
  assert(!r.response&&!r.patrol.lights)
 }
}
{
 const r=scene(),p=r.players[1],w=r.citizens[0]
 const origin=point(w.x,w.s)
 Object.assign(p,{x:w.x,s:w.s-2.1,moving:true});p.a=angle(p,w)
 step(r,6)
 assert.equal(w.notice.source,1);assert.equal(w.action,'yield')
 assert(dist(w,origin)>.19&&hardClear(r,w,null,.37))
 Object.assign(p,{jump:.41,vault:{x:p.x,s:p.s,ex:p.x-1.8,es:p.s},moving:false})
 step(r);assert.equal(w.notice.kind,'vault');assert(w.notice.high>.8)
 assert(!r.citizens[6].notice)
 const copy=JSON.parse(JSON.stringify(r))
 for(const q of [r,copy]){
  Object.assign(q.players[1],{x:0,s:34,jump:0,vault:null})
  step(q,69)
 }
 assert.deepEqual(JSON.parse(JSON.stringify(w)),JSON.parse(JSON.stringify(copy.citizens[0])))
 assert(!w.notice&&w.action==='walk')
 console.log('PASS second player approach, sidestep, vault attention, distance limit and resumed walk after restoration')
}
{
 const r=scene(),w=r.citizens[0],cooler=r.objects[1]
 Object.assign(cooler,{x:w.x+1.86,s:w.s,vx:-1.8,vs:0})
 step(r);assert.equal(w.notice.kind,'rolling');assert.equal(w.reaction.kind,'brace')
 cooler.vx=0;step(r,50)
 assert(!w.reaction&&!w.notice)
 Object.assign(r.ride,{x:w.x+4,s:w.s,hit:{x:w.x+3,s:w.s,time:r.t+dt,speed:6}})
 step(r);assert.equal(w.notice.kind,'impact');assert.equal(w.reaction.kind,'brace')
 step(r,60);assert(!w.notice&&!w.reaction)
 console.log('PASS moving cargo, stationary cargo, nearby vehicle impact and recovery')
}
{
 const r=scene(),c=r.citizens[9],home=point(c.x,c.s)
 c.x-=.68;c.a=-Math.PI/2
 let walking=0,peak=0
 for(let i=0;i<85;i++){
  const old={...c}
  stepCoach(r,[],dt)
  if(c.moving){
   assert.equal(c.action,'return');assert(Math.cos(c.a-angle(old,c))>.48)
   assert(Math.abs(dist(c,old)/dt-c.speed)<.001)
   walking++;peak=Math.max(peak,c.speed)
  }
  assert(Math.abs(c.a-old.a)<=4.8*dt+.001)
 }
 assert(dist(c,home)<.016&&!c.moving&&!c.speed&&walking>15&&peak>.78)
 console.log('PASS coach turned, walked and settled in',walking,'steps at peak',peak,'m/s')
}
{
 const r=scene()
 r.players=[point(-10.65,17.9),point(10.65,17.9)]
 for(let i=0;i<1050;i++){
  step(r)
  assert(r.citizens.every(p=>p.hidden||p.s>25.45))
 }
 console.log('PASS west and east court occupants remained clear of pedestrian traffic')
}
{
 const r=scene(),u=r.patrol,o=r.citizens[8],visitor=r.players[1]
 Object.assign(visitor,point(u.x+1.65,u.s-3.4))
 step(r,6);assert(o.onDuty&&!o.hidden)
 const cart=r.objects[0]
 Object.assign(cart,{x:o.x+2.4,s:o.s,vx:.91,vs:0})
 step(r);assert.equal(o.notice.kind,'rolling')
 cart.vx=0
 r.ride.hit={time:r.t+dt,x:o.x+3,s:o.s,speed:8}
 step(r);assert.equal(o.notice.kind,'impact');assert.equal(o.reaction.kind,'brace')
 step(r,70);assert(!o.notice&&!o.reaction&&o.action==='patrol')
 assert(!visitor.down&&!visitor.slide&&!visitor.reaction)
 console.log('PASS parked observer acknowledged moving cart and nearby impact without a stop')
}
{
 // The previous officer visibility radius exceeded the cruiser's dwell
 // radius. A spectator 18 m away saw the officer vanish at second ten.
 const r=scene(),u=r.patrol,o=r.citizens[8],visitor=r.players[1]
 Object.assign(visitor,point(u.x,u.s-18))
 for(let i=0;i<390;i++){
  step(r)
  assert(o.onDuty&&!o.hidden&&u.mode==='park'&&u.d===0,
   'officer left the parked bay with a spectator 18 m away at '+r.t.toFixed(2)+' s')
 }
 visitor.s=u.s-26
 step(r,70)
 assert(o.hidden&&u.mode==='cruise'&&u.d>0)
 console.log('PASS observer visible for 13 s at 18 m, departed after spectator left the bay')
}
