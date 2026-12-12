import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {lane} from './public/course.js'
import {patrolBay} from './public/traffic.js'
import {advancePatrol,intersectsPatrol,patrolBlocksWalker} from './public/patrol.js'

const clock=Date.now
let now=0
Date.now=()=>now
function session(){
 const rooms=new Map(),host=engine(rooms,()=>{},'AB1234')
 const ws=Object.assign(new EventEmitter(),{readyState:1,send(){},terminate(){assert.fail('rate')}})
 host.connect(ws)
 const send=m=>ws.emit('message',JSON.stringify(m))
 send({create:true,roam:true})
 const r=rooms.get('AB1234'),c=r.ride,u=r.patrol
 let min=Infinity,max=0
 function step(k='',n=1){
  for(let i=0;i<n;i++){
   const {x,s,a}=u
   send({run:r.run,k});now+=1000/30+.0001;host.advance()
   const travel=Math.hypot(u.x-x,u.s-s)
   if(!u.detached)assert(Math.abs(travel*30-Math.hypot(u.vx,u.vs))<1e-6)
   assert(travel<1.05&&Math.abs(u.a-a)<(u.detached?.24:.067))
   assert(Math.abs(u.x-lane(u.s))<6.8)
   const sep=Math.hypot(c.x-u.x,c.s-u.s)
   assert(!intersectsPatrol(u,c),'coupe entered cruiser footprint')
   for(const p of r.players)if(p&&!p.ai&&!p.seat)assert(!patrolBlocksWalker(u,p),'walker entered cruiser footprint')
   min=Math.min(min,sep);max=Math.max(max,travel)
  }
 }
 function board(){step('d',8);step('e');step('',125);assert(r.players[0].seat)}
 return {r,c,u,step,board,stats:()=>({minimumDistance:+min.toFixed(2),maxStep:+max.toFixed(2)})}
}
try{
 for(const reverse of [false,true]){
  const {c,u,step,board}=session()
  board()
  // Start on the same axis as the bay and drive directly at its bumper.
  const sign=reverse?1:-1
  Object.assign(c,{a:u.a,x:u.x+sign*8*Math.sin(u.a),s:u.s+sign*8*Math.cos(u.a)})
  const distance=()=>Math.hypot(u.x-c.x,u.s-c.s)
  for(let i=0;i<105&&!u.hit;i++)step(reverse?'s':'w')
  assert.equal(c.hit?.other,'patrol')
  assert.equal(u.hit?.other,'player')
  assert.equal(c.hit.time,u.hit.time)
  assert(u.detached&&Math.hypot(u.vx,u.vs)>1)
  assert(c.hit.front*(reverse?-1:1)>1.9&&u.hit.front*(reverse?1:-1)>1.9)
  assert(Object.values(c.damage).some(Boolean)&&Object.values(u.damage).some(Boolean))
  const at=u.s
  step(reverse?'w':'s',18)
  assert(Math.abs(u.s-at)>.3&&distance()>5)
  step('',540)
  assert(!u.detached&&!u.merge&&u.v>1,'cruiser must resume driving')
 }
 console.log('PASS front/rear contact, independent momentum, bilateral damage, clean disengagement')
 {
  const {c,r,step,board}=session()
  board()
  // Start inside the west opening and steer along the parking apron.
  Object.assign(c,{x:lane(72)-10.5,s:72,a:Math.atan(lane(72.5)-lane(71.5))})
  for(let i=0;i<90&&!c.hit;i++)step('w')
  assert.equal(c.hit?.other,'parked:1')
  assert.deepEqual(Object.keys(r.parked),['1'])
  const target=r.parked[1],at=target.s
  assert.equal(target.hit.other,'player')
  assert(Object.values(c.damage).some(Boolean)&&Object.values(target.damage).some(Boolean))
  step('',60)
  assert(target.s>at+.75)
  console.log('PASS drive through west bay, both panels dented, parked displacement',+(target.s-at).toFixed(3))
 }
 {
  const {r,u,step}=session(),p=r.players[0]
  Object.assign(p,{x:u.x-4,s:u.s})
  step('d',30)
  const x=p.x
  step('d',35);assert.equal(p.x,x)
  step('a',12);assert(p.x<x-2)
  assert(!u.lights)
  console.log('PASS on-foot body clearance and walk away')
 }
 {
  const {u,step,stats}=session()
  step('',270);assert.equal(u.mode,'park');assert.equal(u.s,patrolBay.s)
  let seen=false
  for(let i=0;i<2200;i++){
   step();assert(!u.lights)
   if(u.mode==='cruise')seen=true
   else if(seen&&u.mode==='park')break
  }
  assert(seen&&u.mode==='park');assert.equal(u.s,patrolBay.s)
  assert(stats().minimumDistance>2.5)
  console.log('PASS idle, lights off through complete circuit and return to bay',stats())
 }
 {
  const {u,c,r,step,board}=session()
  board()
  for(let i=0;i<100&&!c.broken[0];i++)step('w')
  assert(c.broken[0]);assert(u.lights&&u.mode==='respond')
  const start=u.light,station=u.incident
  step('s',30);step('',160)
  assert.equal(u.light,start);assert.equal(u.incident,station)
  assert(!u.lights&&r.t-start>6)
  console.log('PASS cone impact triggers temporary signal and fixed incident point')
 }
 {
  const {r,c,u,step,board,stats}=session()
  board();step('2')
  let escort=0
  for(let i=0;i<900&&r.job.status==='rolling';i++){
   // The solver runs before the finish line is settled. A new route cue
   // reaches the cruiser on the subsequent 30 Hz tick.
   const active=!!r.job.patrol
   step(c.s>=207?'s':'w')
   if(active){assert(u.lights&&u.mode==='escort');escort++}
   else assert(!u.lights)
  }
  step()
  assert.equal(r.job.status,'cut');assert(escort>100);assert(!u.lights)
  assert.equal(u.mode,'return');assert.equal(r.players[0].bank,1200)
  step('',60);step('2');assert.equal(r.job.take,2);assert(!u.lights)
  console.log('PASS staged start, first-arch escort, clean payout, cut and restage',stats())
 }
 const test={players:[],ride:{s:135,x:lane(135)+3.15,vs:0},t:0}
 let separation=Infinity
 for(let i=0;i<720;i++){
  test.t+=1/30;advancePatrol(test,1/30)
  separation=Math.min(separation,Math.hypot(test.ride.x-test.patrol.x,test.ride.s-test.patrol.s))
 }
 assert(separation>2.5)
 console.log('PASS parked coupe avoidance, closest approach',separation.toFixed(2))
 for(const delay of [7,15,20,26,34,44,52,58,64]){
  const {r,c,step,board}=session()
  board();step('',30*delay);step('2')
  for(let i=0;i<450&&r.job.status==='rolling';i++)step(c.s>=207?'s':'w')
  assert.equal(r.job.paid,1200,'clean assisted run after '+delay+'s')
 }
 console.log('PASS assisted film runs from nine patrol positions, full 1200 CR')
}finally{Date.now=clock}
