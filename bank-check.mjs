// Deterministic, in-memory host. The heist runs from the real street spawn
// to replay through ordinary socket inputs. Only the separate parking
// regression places the car directly at the reported curb offset.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {lane,gates} from './public/course.js'
import {courtX,readerS,courtPoint,atReader,stepCourt,stepDoor} from './public/bank-link.js'
import {hardClear,clearPoint,vaultPlan,advanceVault,sweep} from './public/traverse.js'
import {onBeach} from './public/challenge.js'

const dt=1/30
const point=(x,s)=>({x,s})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s)
const clock=Date.now
let now=0

function returns(){
 for(const sign of [-1,1]){
  const x=sign*courtX
  assert(courtPoint(x,17.9)&&hardClear(null,point(x,17.9)))
  assert(!courtPoint(x,16.88)&&!courtPoint(x+sign*1.76,18))
  assert(atReader(point(x,readerS+1.499))&&!atReader(point(x,readerS+1.501)))
  const p=point(x,26.12),mate=point(x,23.9)
  const r={players:[p,mate],objects:[],citizens:[],t:0}
  sweep(r,p,0,-6,[])
  assert(p.s>=25.59&&p.s<25.61)
  assert(!vaultPlan(r,p,0,-1,[]),'occupied landing')
  mate.x=x+.81
  assert(!vaultPlan(r,p,0,-1,[]),'landing radius')
  mate.x=x+1.08;mate.s=p.s
  assert(vaultPlan(r,p,0,-1,[])&&vaultPlan(r,mate,0,-1,[]))
  for(const dir of [-1,1]){
   assert(!vaultPlan(r,p,0,-dir,[]))
   p.vault=vaultPlan(r,p,0,dir,[])
   assert(p.vault?.court&&p.vault.kind==='rail')
   const dest=point(p.vault.ex,p.vault.es)
   assert(clearPoint(r,dest,p,[],null,true))
   for(let i=0;i<40&&p.vault;i++){advanceVault(r,p,[],dt);r.t+=dt}
   assert(!p.vault&&!p.jump&&distance(p,dest)<.001)
   assert.equal(courtPoint(p.x,p.s),dir<0)
   if(dir<0){
    sweep(r,p,0,8,[]);assert(p.s<=24.41)
    mate.x=x;mate.s=26.1
    assert(!vaultPlan(r,p,0,1,[]));mate.x=x+1.08
   }
  }
  p.s=26.1;p.vault=vaultPlan(r,p,0,-1,[])
  assert(p.vault)
  mate.x=x+.72;mate.s=p.s
  assert(!vaultPlan(r,mate,0,-1,[]),'competing reservation')
  Object.assign(mate,point(x,23.9));advanceVault(r,p,[],dt)
  assert(!p.vault&&p.s>=25.59)
 }
 console.log('PASS two-way returns, pad radius, blocked and reserved landings, abort')
}
// Both players can stand in a queue on the centre line, or arrive in
// reverse order. The door must assign different lanes to the two people.
function queued(){
 for(const offset of [0,.53]){
  const players=[point(-courtX+offset,17.4),point(-courtX-offset,18.6)]
  for(const p of players)p.online=true
  const r={players}
  for(let i=0;i<30;i++)stepCourt(r,()=>'e',dt)
  assert.equal(r.entry.progress,1)
  assert.notEqual(players[0].ingress.offset,players[1].ingress.offset)
  for(let i=0;i<30;i++){
   stepDoor(r,dt)
   assert(distance(...players)>.66,'overlap during paired entry')
  }
  assert.equal(r.entry.open,1)
 }
 console.log('PASS queued and reverse-order crew stay separated through doorway')
}
function room(solo){
 const rooms=new Map(),wallets=new Map(),code='BA1820'
 const host=engine(rooms,()=>{},code,wallets)
 function join(m){
  const ws=Object.assign(new EventEmitter(),{readyState:1,
   send(raw){
    const data=JSON.parse(raw)
    assert(!data.error,data.error)
    if(data.state){this.state=data.state;assert(!data.state.keys&&!data.state.walletKeys)}
    if(data.token)this.auth=data
   },close(){this.emit('close')},terminate(){assert.fail('rate limit')},
   input(o){this.emit('message',JSON.stringify(o))}
  })
  host.connect(ws);ws.input(m);assert(ws.auth)
  return ws
 }
 const peers=[join({create:true,solo,roam:true,wallet:''})]
 if(!solo)peers.push(join({code,wallet:''}))
 const r=rooms.get(code)
 function advance(){now+=dt*1000+.00001;host.advance()}
 function step(...input){
  peers.forEach((peer,i)=>{
   const k=input[i]||''
   peer.input({run:r.run,...(Array.isArray(k)?{k:'',vector:k}:{k})})
  })
  advance()
  assert(!r.paused)
  if(!solo&&peers[0].state?.t===peers[1].state?.t)assert.deepEqual(peers[0].state,peers[1].state)
 }
 function wait(n,...input){for(let i=0;i<n;i++)step(...input)}
 function walk(i,x,s){
  const p=r.players[i],q=point(x,s)
  for(let j=0;j<140&&distance(p,q)>.001;j++){
   const f=Math.min(5,1/distance(p,q)),v=[(x-p.x)*f,(s-p.s)*f]
   step(...(i?['',v]:[v]))
  }
  assert(distance(p,q)<.001,'walk blocked '+JSON.stringify([i,point(p.x,p.s),q]))
 }
 function reconnect(){
  const i=peers.length-1,old=peers[i],a=old.auth
  const {t,run}=r,open=r.entry.open
  old.close()
  for(let n=0;n<18;n++)advance()
  assert((r.solo||r.paused)&&r.t===t&&r.entry.open===open)
  peers[i]=join({code,wallet:a.wallet,token:a.token})
  assert.equal(peers[i].auth.i,i);assert.equal(r.run,run)
  wait(2)
  assert(peers[i].state.entry.open>open)
 }
 wait(2)
 return {r,peers,wallets,walk,step,wait,reconnect}
}
function route(sim,seat,side,offset){
 const {walk,step,wait,r}=sim,p=r.players[seat]
 const x=side*courtX+offset
 const line=seat?2.4:-2.4
 for(const s of [46,37,26.1])walk(seat,lane(s)+line,s)
 walk(seat,x,26.1)
 step(...(seat?['','sj']:['sj']))
 assert(p.vault?.court)
 wait(31);assert(courtPoint(p.x,p.s))
 walk(seat,x,17.9)
 assert(atReader(p))
}
function finish({r,step,wait,peers,wallets},run){
 const phases=new Set()
 for(let i=0;i<3000&&r.stage!=='won';i++){
  phases.add(r.stage)
  const keys=r.players.map((p,j)=>{
   if(r.stage==='vault')return (p.s<11.7?'w':'')+'2f'
   if(r.stage==='exit')return 'w'
   assert(['drive','sail'].includes(r.stage),r.stage)
   if(j!==r.driver)return 'f'
   const c=r.ride,goal=r.stage==='drive'?lane(c.s+11):gates[r.gate][1]
   const turn=goal-c.x-c.vx*.32-c.a*9
   return 'w'+(turn>1?'d':turn< -1?'a':'')
  })
  step(...keys)
 }
 assert.deepEqual([...phases],['vault','exit','drive','sail'])
 assert.equal(r.stage,'won')
 wait(10)
 assert.equal(r.gate,4);assert.equal(r.run,run)
 assert(r.players.every(p=>p.bank===16000&&p.result.total===16000&&p.badges.includes('Tidebreak')))
 for(const peer of peers){
  assert.equal(peer.state.stage,'won')
  assert.equal(wallets.get(peer.auth.wallet).bank,16000)
 }
 peers[0].input({replay:true})
 if(!r.solo){
  wait(2);assert.equal(r.run,run)
  peers[1].input({replay:true})
 }
 wait(4)
 assert.notEqual(r.run,run)
 assert(r.roam&&!r.fromStreet&&r.stage==='roam'&&r.entry.route===null&&r.gate===0&&r.pot===0)
 assert(r.players.every(p=>p.bank===16000&&!p.seat&&!p.result&&!p.ready&&!p.jump&&!p.ingress))
 assert(!r.bursts.length&&!r.challenge&&!r.response&&r.citizens.length===10)
 assert(r.players.every(p=>p.hp===100&&p.energy===100&&!p.throwing&&!p.lock&&!p.aim&&!p.cd))
 assert(peers.every(peer=>peer.state.run===r.run&&peer.state.code===r.code))
 assert.equal(wallets.size,peers.length)
}
function mission(solo,side){
 const sim=room(solo),{r,walk,step,wait,reconnect}=sim,run=r.run
 const x=side*courtX
 route(sim,0,side,solo?0:-.54)
 step('n','n');assert(!r.challenge)
 if(!solo){
  wait(38,'e');assert(!r.entry.route&&!r.entry.progress)
  step('','n');assert(!r.challenge,'street partner cannot start a circuit with a partner in court')
  route(sim,1,side,.54)
 }
 wait(14,'e','e');assert(r.entry.progress>.4&&r.entry.progress<.5)
 step();assert.equal(r.entry.progress,0)
 wait(8,'e')
 walk(0,x-(solo?0:.54),20.25)
 assert(!r.entry.route&&!r.entry.progress&&!r.entry.step)
 walk(0,x-(solo?0:.54),17.9)
 wait(30,'e','e')
 if(side>0){
  assert(r.entry.release&&r.entry.step===1&&!r.entry.progress)
  wait(34,'e','e');assert(r.entry.release&&!r.entry.progress)
  if(!solo){
   step('','e');assert(r.entry.release,'all participants must release the first hold')
   walk(1,x+.54,20.4)
   assert(!r.entry.step&&!r.entry.route&&!r.entry.release)
   walk(1,x+.54,17.9)
   wait(30,'','e');assert.equal(r.entry.step,1)
  }
  step();assert(!r.entry.release)
  wait(29,'e','e');step('eb','e')
 }
 assert.equal(r.entry.progress,1)
 wait(9);assert(r.entry.open>0&&r.entry.open<1)
 assert.equal(r.entry.route,side<0?'gallery':'atrium')
 reconnect()
 for(let i=0;i<40&&r.roam;i++)step('ejfx','ejfx')
 assert(r.fromStreet&&!r.roam&&r.stage==='vault'&&r.t===0&&r.run===run)
 assert(!r.patrol&&!r.response&&!r.occupant&&!r.citizens&&!r.challenge&&!r.objects&&!r.bursts.length)
 assert(r.players.every(p=>!p.vault&&!p.board&&!p.ingress&&!p.jump&&!p.touch&&!p.shot&&!p.aim&&!p.fire&&!p.selection&&!p.throwAt&&!p.throwing&&p.lock==null))
 wait(2);assert(r.players.every(p=>!p.fire&&p.s===0&&!p.jump))
 finish(sim,run)
 console.log('PASS',solo?'solo':'pair',side<0?'gallery':'atrium','walk, interruption, door reconnect, heist, four gates, 16000 CR and street replay')
}
function split(){
 const sim=room(false),{r,wait,walk,step}=sim
 route(sim,0,-1,0)
 route(sim,1,1,0)
 wait(65,'e','e')
 assert(r.players.every(atReader)&&!r.entry.route&&!r.entry.progress)
 step('n','n');assert(!r.challenge)
 for(const [i,p] of r.players.entries()){
  walk(i,p.x,23.93)
  step(...(i?['','wj']:['wj']))
  assert(p.vault?.court)
  wait(31);assert(!courtPoint(p.x,p.s)&&p.s>26)
 }
 console.log('PASS different terminals cannot combine readiness, both players vaulted back out')
}
function circuit(){
 const sim=room(true),{r,walk,step,wait}=sim
 for(const s of [46,37,26.1])walk(0,lane(s)-2.4,s)
 walk(0,-courtX,26.1)
 step('n');assert.equal(r.challenge.phase,'active')
 step('sj');assert(r.players[0].vault?.court)
 wait(31);assert.equal(r.challenge.phase,'stopped')
 walk(0,-courtX,17.9)
 step('n');assert.equal(r.challenge.phase,'stopped')
 console.log('PASS active Circuit stops on crossing and cannot restart in the court')
}
function parking(){
 for(const solo of [true,false])for(const sign of [-1,1]){
  const {r,wait,step}=room(solo)
  wait(8,'d','a');step('e','e');wait(126)
  const humans=r.players.filter(p=>!p.ai)
  assert(humans.every(p=>p.seat))
  const s=72
  const a=Math.atan(lane(s+.5)-lane(s-.5))+(sign<0?Math.PI:0)
  Object.assign(r.ride,{x:lane(s)+11.90,s,a,v:0,vx:0,vs:0,yaw:0})
  step()
  assert(humans.every(p=>p.canExit))
  step('e','e');assert(humans.some(p=>p.board?.kind==='exit'))
  // Shared-door exits may be staggered. Check the entire animation, not
  // just the position after the collision solver has separated the pair.
  let shared=0
  for(let i=0;i<125;i++){
   const active=humans.filter(p=>p.board?.kind==='exit'&&p.board.t>0)
   if(active.length===2&&active[0].board.side===active[1].board.side)shared++
   assert(humans.every(p=>!onBeach(p)),'passenger crossed the coast fence during exit')
   step()
  }
  assert(humans.every(p=>!p.seat&&!p.board&&hardClear(r,p)&&!onBeach(p)))
  if(!solo)assert(distance(...humans)>.65,'passengers overlapped after exiting')
  assert.equal(shared,0,'shared door had simultaneous exit animations')
 }
 console.log('PASS +11.90 m curb exit, both vehicle directions and both seats remain street-side')
}
try{
 Date.now=()=>now
 const cases=[returns,split,circuit,queued,parking]
 for(const solo of [true,false])for(const side of [-1,1])cases.push(()=>mission(solo,side))
 const failures=[]
 for(const check of cases){
  try{check()}catch(error){failures.push(error)}
 }
 if(failures.length)throw new AggregateError(failures,'Bank checks failed')
}finally{Date.now=clock}
