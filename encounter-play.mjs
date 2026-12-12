// node encounter-play.mjs <http(s) origin> <optional replay.json>
// Two ordinary clients. No room edits, simulation clocks or privileged inputs.
import WebSocket from 'ws'
import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {doorSegment} from './public/fixture-layout.js'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4387').origin
const tape=[],clients=new Set(),events=['coach','counter','cooler','door']
const delay=Math.min(150,Math.max(0,Number(process.env.TIDEBREAK_INPUT_MS)||0))
let failure
const check=(ok,message)=>{if(!ok)throw Error(message)}
const dist=(p,q)=>Math.hypot(p.x-q.x,p.s-q.s)
const coach=r=>r.citizens?.find(p=>p.role==='coach')
const prop=(r,kind)=>r.objects?.find(o=>o.kind===kind)
const fixed=n=>Number(n.toFixed(3))
async function until(predicate,label,ms=7500){
 const end=Date.now()+ms
 while(!predicate()){
  if(failure)throw failure
  check(Date.now()<end,'Timed out: '+label)
  await sleep(12)
 }
}
function note(peer,r){
 const remember=(kind,h)=>{if(h?.result==='contact'&&!peer.seen[kind])peer.seen[kind]=h.contactAt}
 for(const p of r.players)if(p?.touch?.target)remember(p.touch.target,p.touch)
 remember('counter',coach(r)?.touch)
 if(peer.auth.i===0&&process.argv[3]){
  const frame=structuredClone(r)
  delete frame.code;frame.run='demo'
  tape.push(frame)
 }
 peer.drive?.(r)
}
async function connect(code,token){
 const socket=new WebSocket(origin.replace(/^http/,'ws')+'/ws?room='+(code||'new'),{origin,handshakeTimeout:9000})
 const p={socket,seen:{},get player(){return this.state.players[this.auth.i]},
  send(k='',vector=[0,0]){
   const packet=JSON.stringify({k,vector,run:this.state.run})
   const emit=()=>{if(!p.closed&&socket.readyState===WebSocket.OPEN)socket.send(packet)}
   if(delay)setTimeout(emit,delay);else emit()
  }}
 clients.add(p)
 socket.on('open',()=>socket.send(JSON.stringify({create:!code,solo:false,roam:true,code,token,name:code?'East':'West'})))
 socket.on('error',()=>{failure=Error('WebSocket transport failed')})
 socket.on('close',()=>{if(!p.closed)failure=Error('Unexpected disconnect')})
 socket.on('message',raw=>{
  try{
   const m=JSON.parse(raw)
   check(!m.error,'Room refused')
   if(m.token){p.auth=m;return}
   if(!m.state)return
   check(!/"(keys|walletKeys|wallet|token)"\s*:|[a-f0-9]{48}/i.test(raw.toString()),'Private data in shared packet')
   p.state=m.state
   note(p,p.state)
  }catch(e){failure=e}
 })
 await until(()=>p.auth&&p.state,'join')
 return p
}
// Slow near the destination. Use the host's candidate, not just distance,
// so neither a delayed input nor a bystander can silently turn a miss into a pass.
async function walk(p,target,range,kind){
 let arrived=false
 p.drive=()=>{
  const d=dist(target,p.player)
  if(d<=range&&(!kind||p.player.near===kind)){
   p.drive=null;p.send();arrived=true;return
  }
  const scale=Math.min(1,Math.max(.085,(d-range+.2)*.55))/Math.max(.01,d)
  p.send('',[(target.x-p.player.x)*scale,(target.s-p.player.s)*scale])
 }
 await until(()=>arrived,'approach '+(kind||'waypoint'))
 await until(()=>!p.player.moving,'settle')
}
async function act(actor,other,kind){
 check(actor.player.near===kind,'Lost '+kind+' reach')
 actor.send('x')
 await until(()=>actor.player.touch?.target===kind,kind+' wind-up')
 actor.send()
 await until(()=>actor.seen[kind]&&other.seen[kind],kind+' contact on both peers',2200)
 check(actor.seen[kind]===other.seen[kind],kind+' clock disagreement')
 console.log('PASS',kind,'shared contact at',fixed(actor.seen[kind]))
}
try{
 const west=await connect(),east=await connect(west.auth.code)
 await until(()=>[west,east].every(p=>p.state.stage==='roam'&&!p.state.paused&&coach(p.state)),'street cast')
 const start=structuredClone(prop(west.state,'cooler')),guard=west.player.guard??100
 await walk(west,coach(west.state),1.16,'coach')
 await act(west,east,'coach')
 await until(()=>west.seen.counter&&east.seen.counter,'coach returns contact')
 check(west.seen.counter===east.seen.counter&&west.player.guard===guard-25,'Missing shared guard response')
 console.log('PASS coach counter at',fixed(west.seen.counter),'guard',west.player.guard)
 await until(()=>!west.player.slide&&!west.player.touch&&!coach(west.state).touch,'recover')
 await walk(west,start,1.44,'cooler')
 await act(west,east,'cooler')
 await until(()=>dist(start,prop(west.state,'cooler'))>.35&&Math.hypot(prop(west.state,'cooler').vx,prop(west.state,'cooler').vs)<.01,'cooler settles')
 const moved=prop(west.state,'cooler')
 console.log('PASS cooler travel',fixed(dist(start,moved)),'m')
 const door=prop(east.state,'door'),leaf=doorSegment(door)
 const handle={x:(leaf.x+leaf.endX)/2,s:(leaf.s+leaf.endS)/2}
 const along=d=>({x:handle.x-d*Math.cos(door.a),s:handle.s+d*Math.sin(door.a)})
 await walk(east,along(2.25),.18)
 await walk(east,handle,1.01,'door')
 await act(east,west,'door')
 await until(()=>!east.player.touch,'hand release')
 // Clear the swinging panel. Its hinge pauses while a person blocks it.
 await walk(east,along(2.45),.23)
 await until(()=>[west,east].every(p=>prop(p.state,'door').open>.999),'open door')
 check(events.every(e=>east.seen[e]===west.seen[e]&&west.seen[e]),'Unconfirmed event')
 east.closed=true;east.socket.close()
 await until(()=>west.state.paused,'partner disconnect')
 const frozen=west.state.t
 await sleep(280)
 check(west.state.t===frozen,'Pause failed')
 const rejoined=await connect(east.auth.code,east.auth.token)
 await until(()=>!west.state.paused&&!rejoined.state.paused,'resume')
 for(const p of [west,rejoined]){
  check(p.state.players[0].sparred===1&&p.state.players[0].guard===guard-25,'Training progress lost')
  check(prop(p.state,'door').open>.999&&dist(prop(p.state,'cooler'),moved)<.02,'Prop state lost')
 }
 console.log('PASS door open, paused clock, resumed both seats, replay frames',tape.length)
}finally{
 for(const p of clients){p.closed=true;p.socket.terminate()}
 if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(tape))
}
