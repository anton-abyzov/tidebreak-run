// Host clock and inputs only. No render timing is inferred from this fixture.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {duration,doorAngle,handlePoint,NPC_SECONDS} from './public/transfer.js'
import {tyreGrip} from './public/road-feel.js'
import {lane} from './public/course.js'
import {safeBoom} from './public/orbit.js'
import * as T from 'three'

const original=Date.now
let now=0
Date.now=()=>now
function session(solo){
 const rooms=new Map()
 const host=engine(rooms,()=>{},'B15CA9')
 function join(init){
  const p=Object.assign(new EventEmitter(),{readyState:1,send(v){this.latest=JSON.parse(v)},close(){this.emit('close')},input(msg){this.emit('message',JSON.stringify(msg))}})
  host.connect(p);p.input(init);return p
 }
 const peers=[join({create:true,roam:true,solo})]
 if(!solo)peers.push(join({code:'B15CA9'}))
 const r=rooms.get('B15CA9')
 function step(count=1,a='',b=''){
  for(let i=0;i<count;i++){
   peers.forEach((p,j)=>p.input({k:j?b:a,run:r.run}))
   now+=1000/30+.0001;host.advance()
   if(peers[1]?.latest.state)assert.deepEqual(peers[0].latest.state,peers[1].latest.state)
  }
 }
 return {step,r}
}
try{
 for(const sign of [-1,1]){
  let prev
  for(let i=0;i<=111;i++){
   const t=i/111,a=doorAngle('take',t,sign)
   assert(a*sign<=0&&Math.abs(a)<1.19)
   const p=handlePoint('take',t,sign)
   assert(Math.abs(Math.hypot(p.x-sign*.878,p.z-.68)-Math.hypot(.057,1.2))<1e-6)
   if(prev)assert(Math.hypot(p.x-prev.x,p.z-prev.z)<.135)
   prev=p
   assert(Math.abs(doorAngle('enter',t,sign)-doorAngle('exit',1-t,sign))<1e-6)
  }
 }
 assert(tyreGrip(7.6,126)<tyreGrip(0,116))
 const cam=new T.PerspectiveCamera(),focus=new T.Vector3(0,1,-126),car=new T.Group()
 cam.position.set(7,1,-126);car.position.set(4,0,-126);car.rotation.y=.44
 safeBoom(cam,focus,[car],lane)
 assert(cam.position.x>1&&cam.position.x<3)
 const ahead=new T.Vector3(0,1.02,-222)
 cam.position.set(0,2.05,-231);cam.lookAt(ahead)
 safeBoom(cam,new T.Vector3(0,1.02,-225),[],()=>0,ahead)
 const ray=cam.getWorldDirection(new T.Vector3())
 assert(ray.angleTo(ahead.clone().sub(cam.position))<.001,'clearance should retain the intended aim')
 console.log('PASS mirrored hinge, handle continuity, road grip and oriented camera sweep')
 for(const solo of [true,false]){
  const {step,r}=session(solo),c=r.ride,p=r.players[0]
  step(65,'2');assert(!r.job)
  step(8,'d','a');step(1,'e','e')
  for(let i=1;i<111;i++){
   assert.equal(p.board.kind,'take')
   assert(Math.abs(r.occupant.t*NPC_SECONDS-p.board.t*duration('take'))<1e-6)
   step()
  }
  assert.equal(p.seat,true);assert.equal(r.job,null)
  step(60,'','2');assert(!r.job)
  step(1,'2');assert.equal(r.job.status,'rolling')
  step(60,'2');assert.equal(r.job.take,1)
  step(1300);assert.equal(r.job.status,'late');assert.equal(p.bank,0)
  step(1,'2');step(1,'e');assert.equal(r.job.status,'stopped')
  step(50);step(1,'e','e');step(50);assert(p.seat)
  step(1,'2');assert.equal(r.job.take,3)
  let patrol=0,roll=0,bounce=0,marks=new Set()
  for(let i=0;i<1100&&r.job.status==='rolling';i++){
   // Aim for the relocated right-side cone, then return to centre.
   const aim=lane(c.s+Math.max(6,c.v*.48))+(c.s<60?6:0)
   const diff=aim-c.x-c.vx*.18-c.a*7
   const input=(c.s>207?'s':'w')+(diff>.65?'d':diff<-.65?'a':'')
   step(1,input)
   if(r.job.patrol){
    patrol++;assert(c.s-r.job.patrol.s>=6.48)
   }
   roll=Math.max(roll,Math.abs(c.roll));bounce=Math.max(bounce,Math.abs(c.heave))
   marks.add(r.job.index)
  }
  assert.deepEqual([...marks],[0,1,2]);assert(patrol>100&&roll>.01&&bounce>.002)
  assert.equal(r.job.status,'cut',JSON.stringify({j:r.job,x:c.x,s:c.s,v:c.v}))
  const paid=r.job.paid
  assert(paid>=400&&paid<1200&&c.broken[0],JSON.stringify({paid,damage:c.damage,broken:c.broken}))
  assert.equal(r.job.patrol,null)
  step(120)
  for(const q of r.players)assert.equal(q.bank,q.ai?0:paid)
  step(1,'2');assert.equal(r.job.take,4);assert.equal(r.job.prize,1200)
  assert.equal(c.s,52);assert.deepEqual(c.broken,{})
  assert.equal(p.bank,paid)
  // A new driver can follow the cues using gas, then brake. Explicit
  // steering was exercised on the preceding run and overrides assistance.
  let peakOffset=0
  for(let i=0;i<600&&r.job.status==='rolling';i++){
   if(c.s>=207&&c.v>7&&c.s<207.7){
    step(1,'r')
    assert.equal(r.job.status,'rolling','straighten must not award a moving finish')
   }
   step(1,c.s<207?'w':'s')
   peakOffset=Math.max(peakOffset,Math.abs(c.x-lane(c.s)))
  }
  assert.equal(r.job.status,'cut',JSON.stringify({s:c.s,v:c.v,a:c.a}))
  assert.equal(p.bank,paid+r.job.paid)
  assert.equal(r.job.paid,1200);assert.deepEqual(c.broken,{})
  assert(peakOffset<4)
  console.log('PASS',solo?'solo':'pair','sync, timeout, exit, three marks, pursuit, damage, cut, single payout and replay',{paid,patrol,roll,bounce,peakOffset,assistedFinish:c.s})
 }
}finally{Date.now=original}
