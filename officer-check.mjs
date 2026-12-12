// Deterministic room test. Drive exclusively through the normal client input
// protocol, including the steering correction and a held brake after impact.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {lane} from './public/course.js'
const clock=Date.now
let now=0
Date.now=()=>now
function trial(solo){
 const rooms=new Map(),host=engine(rooms,()=>{},'AB1234')
 function connect(join){
  const socket=Object.assign(new EventEmitter(),{
   readyState:1,send(raw){
    const m=JSON.parse(raw)
    if(m.token)this.auth=m
    if(m.state)this.state=m.state
   },
   close(){this.emit('close')},
   terminate(){assert.fail('rate limit')},
   input(packet){this.emit('message',JSON.stringify(packet))}
  })
  host.connect(socket);socket.input(join)
  return socket
 }
 const driver=connect({create:true,solo,roam:true,wallet:''})
 const peers=[driver]
 if(!solo)peers.push(connect({code:driver.auth.code,wallet:''}))
 function step(k='',vector,partner=''){
  peers.forEach((p,i)=>p.input({k:i?partner:k,run:p.state?.run,...(!i&&vector?{vector}:{})}))
  now+=1000/15+.0001;host.advance()
  if(!solo&&peers[1].state&&!peers[1].closed)assert.deepEqual(driver.state,peers[1].state)
  assert(!('approach' in driver.state))
  return driver.state
 }
 let r=step()
 for(let n=0;n<18&&!r.players.every(p=>p.ai||p.canEnter);n++)r=step('d',null,'a')
 assert(r.players.every(p=>p.ai||p.canEnter))
 r=step('e',null,'e')
 for(let n=0;n<100&&!r.players.every(p=>p.ai||p.seat);n++)r=step()
 assert.equal(r.driver,0);assert(r.players.every(p=>p.ai||p.seat))
 const balances=r.players.map(p=>p.bank)
 for(let i=0;i<105&&r.ride.hit?.other!=='patrol';i++){
  const c=r.ride,d=Math.min(11,6+c.v*.23)
  const x=lane(c.s+d)+3.18*Math.max(0,Math.min(1,(c.s-59)/10))
  const turn=Math.max(-1,Math.min(1,2.75*(Math.atan2(x-c.x,d)-c.a)-.18*c.yaw))
  r=step('w',[turn,0])
 }
 const hit=r.ride.hit
 assert.equal(hit?.other,'patrol');assert(hit.front>1&&hit.impulse>2200)
 assert.equal(r.patrol.hit?.other,'player')
 assert.equal(r.response?.phase,'warning')
 const phases=[],at={}
 let held=0,frozen=false,walked=0
 for(let i=0;i<420&&!r.released;i++){
  const phase=r.response?.phase
  if(phase!==phases.at(-1)){
   phases.push(phase);at[phase]=r.t
  }
  if(phase==='stop'){
   const o=r.citizens[8]
   assert(!o.hidden&&o.role==='officer')
   if(o.moving)walked+=o.speed/15
   if(!solo&&!frozen){
    const peer=peers[1],auth=peer.auth,prior=r.t
    peer.closed=true;peer.close()
    now+=200;host.advance();assert(driver.state.paused);assert.equal(driver.state.t,prior)
    peers[1]=connect({code:auth.code,token:auth.token,wallet:auth.wallet})
    frozen=true
   }
  }
  if(phase==='arrest'){
   assert(Math.abs(r.ride.v)<.8&&r.citizens[8].action==='detain')
   assert(r.players.every(p=>p.ai||p.seat))
  }
  assert.deepEqual(r.players.map(p=>p.bank),balances)
  const brake=r.ride.v>.35?'s':r.ride.v<-.65?'w':''
  if(brake==='s')held++
  r=step(phase==='arrest'?'we2r':brake)
 }
 assert.deepEqual(phases,['warning','pursuit','stop','arrest','release'])
 assert(held>0&&walked>1&&r.released&&!r.response&&r.citizens[8].hidden)
 assert(at.release-at.arrest>2.3&&at.release-at.arrest<2.55)
 assert(!r.job&&r.driver===0&&r.players.every(p=>p.ai||p.seat))
 assert.deepEqual(r.players.map(p=>p.bank),balances)
 assert(Object.values(r.ride.damage).some(Boolean),'damage should survive release')
 const released=r.released,station=r.ride.s
 for(let i=0;i<12;i++)r=step('w')
 assert(r.ride.s>station+1&&r.ride.v>2&&!r.response)
 for(let i=0;i<45&&Math.abs(r.ride.v)>.3;i++)r=step('s')
 r=step('')
 assert.equal(r.released,released)
 r=step('2');assert.equal(r.job?.status,'rolling')
 assert(!r.response&&r.ride.s<54)
 console.log('PASS',solo?'solo':'duo + reconnect',{
  speed:+hit.speed.toFixed(2),front:+hit.front.toFixed(2),brakeFrames:held,
  walked:+walked.toFixed(2),phases,arrestSeconds:+(at.release-at.arrest).toFixed(2),
  released:+released.toFixed(2),credits:balances,aftercare:'drive and start Last Light'})
}
try{trial(true);trial(false)}finally{Date.now=clock}
