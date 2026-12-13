// Exercise the same 30 Hz host and input messages used by the local game.
// No browser, network or render clock is involved.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'

const originalNow=Date.now
let now=0
Date.now=()=>now

function session(solo=true){
 const rooms=new Map(),wallets=new Map()
 const host=engine(rooms,()=>{},'NEON33',wallets)
 function join(hello){
  const peer=new EventEmitter()
  peer.readyState=1
  peer.send=text=>{
   const msg=JSON.parse(text)
   if(msg.error)assert.fail(msg.error)
   if(msg.state)peer.state=msg.state
   if(msg.token)peer.seat=msg
  }
  peer.input=data=>peer.emit('message',JSON.stringify(data))
  peer.close=()=>{peer.readyState=3;peer.emit('close')}
  host.connect(peer);peer.input(hello)
  return peer
 }
 const peers=[join({create:true,solo,roam:true,wallet:''})]
 if(!solo)peers.push(join({code:'NEON33',wallet:''}))
 const r=rooms.get('NEON33')
 function step(frames=1,first='',second=''){
  for(let j=0;j<frames;j++){
   peers.forEach((p,i)=>p.input({k:i?second:first,run:r.run}))
   now+=1000/30+.0001;host.advance()
   if(peers[1]?.state?.t===r.t)assert.deepEqual(peers[0].state,peers[1].state)
  }
 }
 function resume(i){
  const {token,code}=peers[i].seat
  peers[i].close()
  peers[i]=join({token,code})
  step(2)
  assert.equal(peers[i].state.run,r.run)
 }
 return {r,step,resume,peers,wallets}
}

// Give every input a finite deadline and expose the failing state without
// logging private seat or wallet identifiers.
function until(session,condition,limit,first='',second=''){
 for(let i=0;i<limit&&!condition();i++)session.step(1,first,second)
 assert(condition(),JSON.stringify({time:session.r.t,phase:session.r.challenge?.phase,stage:session.r.stage}))
}

function energyAndSafety(){
 const {r,step}=session(false),[p,q]=r.players
 step(240)
 assert.equal(r.challenge,null)
 assert.equal(r.bursts.length,0)
 step(1,'1f')
 assert.equal(p.energy,91)
 assert.equal(r.bursts.at(-1).kind,'pulse')
 step(3,'f')
 assert.equal(p.energy,91,'held input must respect the cooldown')
 step(5)
 step(1,'2f')
 assert.equal(p.energy,71)
 assert.equal(r.bursts.at(-1).kind,'scatter')
 step(16)
 step(1,'b')
 assert.equal(p.energy,39)
 assert(p.throwing)
 assert(!r.bursts.some(e=>e.kind==='launch'))
 step(10)
 const launch=r.bursts.find(e=>e.kind==='launch')
 assert(launch&&!launch.resolved)
 step(22)
 assert(!r.bursts.some(e=>e.kind==='orb'))
 step(5)
 const orb=r.bursts.find(e=>e.kind==='orb')
 assert(orb&&launch.resolved)
 assert(orb.t-launch.t>=.86&&orb.t-launch.t<.86+1/30)
 step(1,'r')
 assert.equal(p.charge,1.35)
 step(30,'f')
 assert(p.charge>0)
 assert.equal(p.energy,39)
 step(12)
 assert.equal(p.charge,0)
 assert.equal(p.energy,100)
 // Fire across the gap between the seats, then let all effects expire.
 step(90,'1f','2f')
 step(120)
 assert.equal(r.challenge,null)
 assert.deepEqual([p.hp,q.hp,p.bank,q.bank],[100,100,0,0])
 assert.deepEqual(r.bursts,[])
 console.log('PASS 9/20/32 energy costs, cooldown, timed orb, free recharge and safe play outside a round')
}

function cancelInFlight(){
 const host=session(),{r,step}=host,p=r.players[0]
 step(1,'n')
 assert.equal(r.challenge.phase,'active')
 step(1,'q')
 assert(p.aim&&Number.isInteger(p.lock))
 const initial=p.lock
 step(1,'qt')
 assert.notEqual(p.lock,initial)
 assert(r.challenge.drones.some(d=>d.id===p.lock))
 until(host,()=>r.bursts.some(e=>e.kind==='return'),120)
 const incoming=r.bursts.find(e=>e.kind==='return')
 assert.equal(incoming.recipient,0)
 assert(!incoming.resolved)
 step(1,'n')
 assert.equal(r.challenge.phase,'stopped')
 step(30)
 assert(incoming.resolved)
 assert.equal(p.hp,100,'a cancelled return cannot hurt an idle player')
 assert.equal(p.bank,0)
 console.log('PASS aim and cycle, cancellation before a return arrives')
}

function beachStart(){
 for(const solo of [true,false]){
  const {r,step}=session(solo),p=r.players[solo?0:1]
  Object.assign(p,{x:39,s:42})
  step(2,'n')
  assert(!r.challenge,'A crew member on dry sand must prevent a street round')
  step(3)
  Object.assign(p,{x:2,s:42})
  step(2,'n')
  assert.equal(r.challenge?.phase,'active')
  Object.assign(p,{x:39,s:42})
  step(2)
  assert.equal(r.challenge.phase,'stopped')
 }
 console.log('PASS Neon Circuit starts on street, stays off on beach, cancels on crossing in both modes')
}
function defeatAndRecovery(){
 const host=session(),{r,step}=host,[p,ai]=r.players
 step(1,'n')
 const losses=[]
 for(let i=0;i<600&&r.challenge.phase==='active';i++){
  const before=p.hp
  step()
  if(p.hp!==before)losses.push(before-p.hp)
  assert.equal(ai.hp,100)
  assert(r.bursts.every(e=>e.kind!=='return'||e.recipient===0))
 }
 assert.deepEqual(losses,[20,20,20,20,20])
 assert.equal(r.challenge.phase,'lost')
 assert.equal(p.hp,0);assert.equal(p.down,3)
 step(30,'n')
 assert.equal(r.challenge.round,1)
 assert(p.down>0)
 step(55)
 assert(p.down>0,'recovery must take the full three seconds')
 step(8)
 assert.deepEqual([p.down,p.hp,p.energy,p.bank],[0,100,100,0])
 assert(p.safeUntil>r.t)
 step(1,'n')
 assert.equal(r.challenge.round,2)
 until(host,()=>r.challenge.phase!=='active',260,'1f')
 assert.equal(r.challenge.phase,'won')
 assert.deepEqual([p.bank,ai.bank],[250,0])
 console.log('PASS solo human-only targeting, defeat, recovery, replay and reward')
}

function sharedAwards(){
 const host=session(false),{r,step,peers,resume,wallets}=host
 for(const round of [1,2]){
  step(1,'n','n')
  assert.equal(r.challenge.round,round)
  assert.equal(r.challenge.phase,'active')
  assert.equal(r.challenge.drones.length,3)
  assert(r.challenge.drones.every(d=>d.hp===100))
  step(5,'1f','2f')
  assert(r.players.every(p=>p.circuitHits>0))
  const shields=r.challenge.drones.map(d=>d.hp)
  assert(shields.some(hp=>hp<100))
  resume(1)
  assert.deepEqual(r.challenge.drones.map(d=>d.hp),shields)
  until(host,()=>r.challenge.phase!=='active',260,'1f','2f')
  assert.equal(r.challenge.phase,'won')
  assert(r.challenge.drones.every(d=>d.hp===0))
  assert.equal(r.bursts.filter(e=>e.kind==='clear').length,3)
  const check=()=>{
   for(const [i,p] of r.players.entries()){
    assert.equal(p.result.total,250)
    assert.equal(p.bank,round*250)
    assert.equal(wallets.get(peers[i].seat.wallet).bank,round*250)
   }
  }
  check()
  step(1,'n','n')
  assert.equal(r.challenge.phase,'won','replay has a release and cooldown')
  step(120)
  resume(0);resume(1)
  check()
  assert.deepEqual(peers[0].state.players.map(p=>p.bank),[round*250,round*250])
 }
 console.log('PASS paired replay, shared shield state, one 250 CR receipt per contributor per round across reconnects')
}

function spectator(){
 const host=session(false),{r,step,resume}=host
 step(1,'','n')
 assert.equal(r.challenge.source,1)
 until(host,()=>r.challenge.phase!=='active',260,'1f','')
 assert.equal(r.challenge.phase,'won')
 resume(1)
 assert(r.players[0].circuitHits>0)
 assert.equal(r.players[1].circuitHits,0)
 assert.equal(r.players[1].result,null)
 assert.deepEqual(r.players.map(p=>p.bank),[250,0])
 console.log('PASS starting a round without contributing does not award credits')
}

function lastLight(solo){
 const host=session(solo),{r,step}=host,p=r.players[0]
 step(8,'d','a')
 assert(p.canEnter)
 step(1,'e','e')
 until(host,()=>p.seat&&!p.board&&r.players.every(q=>q.ai||q.seat&&!q.board),122)
 step(1,'2')
 assert.equal(r.job.status,'rolling')
 step(3,'n','n')
 assert.equal(r.challenge,null)
 step(1,'e')
 until(host,()=>r.players.every(q=>!q.seat&&!q.board),64)
 assert.equal(r.job.status,'stopped')
 assert(p.canEnter)
 step(1,'n')
 assert.equal(r.challenge.phase,'active')
 step(1,'q')
 step(1,'e')
 assert.equal(p.board.kind,'enter')
 assert.equal(r.challenge.phase,'stopped')
 step(80)
 assert(p.seat&&!p.board)
 assert.equal(r.stage,'drive')
 assert(r.players.every(q=>q.hp===100&&!q.bank))
 console.log('PASS',solo?'solo':'paired','Last Light exit, on-foot round and cancellation upon boarding')
}

try{
 energyAndSafety()
 cancelInFlight()
 beachStart()
 defeatAndRecovery()
 sharedAwards()
 spectator()
 lastLight(true)
 lastLight(false)
}finally{
 Date.now=originalNow
}
