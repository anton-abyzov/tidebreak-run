// node circuit-play.mjs <http(s) origin> <optional replay.json>
// Two ordinary seats, including a reconnect during a live orb flight.
import WebSocket from 'ws'
import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4387').origin
const clients=[],tape=[],pending=new Map(),events=[new Map(),new Map()]
let error,matched=0
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
async function until(test,label,ms=6500){
 const deadline=Date.now()+ms
 for(;;){
  if(error)throw error
  if(test())return
  check(Date.now()<deadline,'Timed out: '+label)
  await sleep(10)
 }
}

function record(i,r){
 if(r.paused||r.stage==='lobby')return
 // Compare full, simultaneous snapshots before removing transient connection
 // metadata. Only active ticks belong in the 15 Hz replay.
 const tick=Math.round(r.t*30),other=pending.get(tick)
 if(other){
  check(other.i!==i&&other.state===JSON.stringify(r),'Client state mismatch at tick '+tick)
  pending.delete(tick);matched++
 }else pending.set(tick,{i,state:JSON.stringify(r)})
 for(const event of r.bursts||[])events[i].set(event.id,event)
 if(i===0){
  const {code,run,updated,...frame}=r
  frame.run='demo'
  tape.push(frame)
 }
}

async function join(code,token){
 const url=new URL('/ws',origin)
 url.protocol=url.protocol==='https:'?'wss:':'ws:'
 url.searchParams.set('room',code||'new')
 const socket=new WebSocket(url,{origin,handshakeTimeout:8000})
 const p={socket,hold:'',closed:false,
  key(k){socket.send(JSON.stringify({k,run:p.state.run}))},
  tap(k){p.key(k);p.key(p.hold)},
  close(){p.closed=true;socket.close()}}
 clients.push(p)
 socket.on('open',()=>socket.send(JSON.stringify({create:!code,code,token,roam:true,solo:false,name:code?'East':'West'})))
 socket.on('close',()=>{if(!p.closed)error=Error('Unexpected disconnect')})
 socket.on('error',()=>{if(!p.closed)error=Error('WebSocket transport failed')})
 socket.on('message',raw=>{
  if(p.closed)return
  try{
   const msg=JSON.parse(raw)
   check(!msg.error,'Room refused')
   if(msg.token){p.auth=msg;return}
   if(!msg.state)return
   check(!/"(keys|walletKeys|wallet|token)"\s*:|[a-f0-9]{48}/i.test(String(raw)),'Private fields in shared state')
   p.state=msg.state;record(p.auth.i,p.state)
   if(!p.state.paused&&p.hold)p.key(p.hold)
  }catch(e){error=e}
 })
 await until(()=>p.auth&&p.state,'join')
 return p
}

const seen=(kind,owner)=>events.every(list=>[...list.values()].some(e=>e.kind===kind&&e.owner===owner))
try{
 const west=await join()
 let east=await join(west.auth.code)
 const both=test=>[west,east].every(p=>!p.state.paused&&test(p.state))
 await until(()=>both(r=>r.stage==='roam'&&r.players.every(p=>p.online&&!p.seat)),'both players on foot')
 check(west.auth.i===0&&east.auth.i===1,'Wrong seats')
 const before=west.state.players.map(p=>p.bank)
 const through=async seconds=>{
  const end=west.state.t+seconds
  await until(()=>both(r=>r.t>=end),'active simulation frames')
 }
 await through(.4)
 west.tap('n')
 await until(()=>both(r=>r.challenge?.phase==='active'&&r.challenge.source===0),'player initiated Neon Circuit')
 for(const p of [west,east])p.hold='q'
 await until(()=>both(r=>r.players.every(p=>p.aim&&Number.isInteger(p.lock))),'two target locks')
 await through(.36)
 west.tap('1f');east.tap('1f')
 await until(()=>seen('pulse',0)&&seen('pulse',1)&&both(r=>r.players.every(p=>p.circuitHits>0)),'both pulse contacts')
 await through(.38)
 west.tap('b')
 await until(()=>seen('launch',0),'first orb launch')
 await through(.14)
 east.close()
 await until(()=>west.state.paused,'other seat disconnect')
 const freeze=west.state.t,shields=west.state.challenge.drones.map(d=>d.hp)
 const flying=west.state.bursts.find(e=>e.kind==='launch'&&!e.resolved)
 check(flying,'Orb must be in flight before disconnect')
 const pausedAt=Date.now()
 await sleep(320)
 check(west.state.paused&&freeze===west.state.t,'Paused room advanced')
 const pauseMs=Date.now()-pausedAt
 east=await join(east.auth.code,east.auth.token)
 check(east.auth.i===1,'Partner did not reclaim the original seat')
 await until(()=>both(r=>r.challenge?.phase==='active'),'rejoined round')
 check(both(r=>r.challenge.drones.every((d,i)=>d.hp===shields[i])&&
  r.bursts.some(e=>e.id===flying.id&&e.t===flying.t)),'Lost shields or original launch during reconnect')
 east.hold='q'
 await until(()=>seen('orb',0),'first shared detonation')
 console.log('PASS two contributors, in-flight pause',pauseMs,'ms, same launch and shields on reconnect')
 await through(.35)
 east.tap('b')
 await until(()=>seen('launch',1)&&seen('orb',1),'second shared detonation')
 await through(.32)
 if(west.state.challenge.phase==='active'){
  west.hold='2f';east.hold='1f'
 }
 await until(()=>both(r=>r.challenge?.phase==='won'),'shared win')
 for(const p of [west,east]){p.hold='';p.key('')}
 await through(1.1)
 check(both(r=>r.challenge.drones.every(d=>d.hp===0)&&r.players.every((p,i)=>
  p.circuitHits>0&&p.bank===before[i]+250&&p.result?.total===250)),'Missing or repeated award')
 check(matched>45,'Too few synchronized states')
 for(const list of events){
  const all=[...list.values()]
  check(all.filter(e=>e.kind==='clear').length===3,'Drone defeat count')
  for(const owner of [0,1]){
   const launched=all.find(e=>e.owner===owner&&e.kind==='launch')
   const detonation=all.find(e=>e.owner===owner&&e.kind==='orb')
   check(detonation.t-launched.t>=.86&&detonation.t-launched.t<.86+1/30,'Orb timing')
   check(tape.filter(r=>r.t>=detonation.t&&r.t<detonation.t+.36&&
    r.bursts.some(e=>e.id===detonation.id)).length>=4,'Replay omits orb expansion')
  }
 }
 const seconds=tape.at(-1).t-tape[0].t,hz=(tape.length-1)/seconds
 check(Math.abs(hz-15)<.4&&tape.every((r,i)=>!i||r.t>tape[i-1].t),'Unexpected replay cadence')
 const payload=JSON.stringify(tape)
 check(!/"(code|token|wallet|walletKeys|keys|updated)"\s*:|[a-f0-9]{48}/i.test(payload),'Private metadata in tape')
 if(process.argv[3])writeFileSync(process.argv[3],payload)
 console.log('PASS 3 drones, two orb detonations, credits',west.state.players.map((p,i)=>p.bank-before[i]))
 console.log('PASS',matched,'matching snapshots,',tape.length,'frames,',seconds.toFixed(2),'seconds,',hz.toFixed(2),'Hz')
}finally{
 for(const p of clients){p.closed=true;p.socket.terminate()}
}
