// node bank-play.mjs <origin> <optional recording.json> [solo|pair] [gallery|atrium]
// End-to-end using only normal gameplay packets, no room edits or shortcuts.
import WebSocket from 'ws'
import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {lane,gates} from './public/course.js'
const [url='http://127.0.0.1:4387',path,mode='solo']=process.argv.slice(2)
const origin=new URL(url).origin
const pair=mode==='pair',route=process.argv[5]||(pair?'atrium':'gallery')
const sockets=new Set(),tape=[],tracks=[new Map(),new Map()]
let failure,partner
const check=(ok,message)=>{if(!ok)throw Error(message)}
const round=x=>+x.toFixed(4)
const report=(label,data)=>console.log(label,JSON.stringify(data,(_,v)=>typeof v==='number'?round(v):v))
async function until(ready,label,timeout=9500){
 const end=Date.now()+timeout
 while(!ready()){
  if(failure)throw failure
  check(Date.now()<end,'Timed out: '+label)
  await sleep(10)
 }
}
async function join(code,token){
 const ws=new WebSocket(origin.replace(/^http/,'ws')+'/ws?room='+(code||'new'),{origin,handshakeTimeout:10000})
 const peer={ws,get p(){return this.r.players[this.auth.i]},get c(){return this.r.ride},
  input(k='',vector){if(ws.readyState===1)ws.send(JSON.stringify({run:this.r?.run,k,vector}))},
  close(){this.done=true;ws.close()}}
 sockets.add(peer)
 ws.on('error',()=>{failure=Error('WebSocket transport error')})
 ws.on('close',()=>{if(!peer.done)failure=Error('Unexpected disconnect')})
 ws.on('open',()=>ws.send(JSON.stringify({create:!code,code,token,roam:true,solo:!pair,name:code?'Partner':'Runner'})))
 ws.on('message',raw=>{
  try{
   const m=JSON.parse(raw)
   if(m.token){peer.auth=m;return}
   check(!m.error,'Room refused')
   if(!m.state)return
   check(!/"(keys|walletKeys|token|wallet)"\s*:|[0-9a-f]{48}/i.test(raw.toString()),'Private field in broadcast')
   peer.r=m.state
   if(pair&&!m.state.paused&&m.state.stage==='roam'){
    const p=m.state.players[0]
    tracks[peer.auth.i].set(m.state.t,JSON.stringify([p.x,p.s,p.jump,p.vault]))
   }
   if(peer.auth.i===0&&path){
    const frame=structuredClone(m.state)
    delete frame.code;frame.run='demo';tape.push(frame)
   }
   peer.step?.()
  }catch(e){failure=e}
 })
 await until(()=>peer.auth&&peer.r,'connect')
 return peer
}
async function drive(a,control,ready,label){
 a.step=()=>{if(!a.r.paused)control()}
 a.step()
 try{await until(ready,label)}finally{a.step=null;a.input()}
}
async function walk(a,x,s){
 const remaining=()=>Math.hypot(x-a.p.x,s-a.p.s)
 await drive(a,()=>{
  const scale=Math.min(.72,1/Math.max(.001,remaining()))
  a.input('',[(x-a.p.x)*scale,(s-a.p.s)*scale])
 },()=>remaining()<.075,'walk to '+x+','+s)
}
async function hold(a,k,seconds){
 const end=a.r.t+seconds
 await drive(a,()=>a.input(k),()=>a.r.t>=end,'hold '+k)
}
async function approach(a,i){
 const x=(route==='atrium'?10.65:-10.65)+(pair?(i?.54:-.54):0)
 for(const s of [46,37,26.1])await walk(a,lane(s)+(i?2.4:-2.4),s)
 // The human on the far side goes first, clearing the second seat's approach.
 if(pair&&((i===1)===(route==='gallery')))await until(()=>a.r.players[1-i].s<24,'first across')
 await walk(a,x,26.1)
 await hold(a,'s',.65)
 check(a.p.s>=25.59&&a.p.s<25.61,'Walked through the fence')
 check(a.p.vaultHint==='rail','No safe vault')
 a.input('sj')
 await until(()=>a.p.vault?.court,'street vault');a.input()
 report('fence',{seat:i,s:a.p.s,landing:a.p.vault.es,top:a.p.vault.top})
 await until(()=>!a.p.vault&&a.p.s<24,'land')
 await walk(a,x,17.9)
}
try{
 const a=await join()
 if(pair)partner=await join(a.auth.code)
 await until(()=>a.r.stage==='roam'&&!a.r.paused,'street')
 const run=a.r.run,initial=a.r.players.map(p=>p.bank)
 report('start',{route,pair,version:a.r.streetVersion,build:a.r.streetBuild})
 check(a.r.streetVersion===1843&&a.r.streetBuild==='1.4.1','Old host')
 await Promise.all([approach(a,0),...(pair?[approach(partner,1)]:[])])
 await until(()=>a.r.entry?.route===route,'crew together')
 if(route==='atrium'){
  await drive(a,()=>a.input('e'),()=>a.r.entry.release,'first seal')
  await until(()=>!a.r.entry.release,'release')
 }
 await drive(a,()=>a.input('e'),()=>a.r.entry.progress===1,'unlock')
 if(pair){
  const {code,token}=partner.auth
  partner.close()
  await until(()=>a.r.paused,'paused')
  const open=a.r.entry.open
  await sleep(250)
  check(open===a.r.entry.open&&a.r.roam,'Door moved during pause')
  partner=await join(code,token)
  await until(()=>!a.r.paused&&partner.r.run===run,'resumed')
  report('reconnected',{open,seat:partner.auth.i})
 }
 await until(()=>a.r.stage==='vault','vault')
 const group=pair?[a,partner]:[a]
 const seen=new Set()
 const steer=()=>{
  const r=a.r
  check(r.run===run&&r.fromStreet&&r.entry.route===route,'Room restarted')
  if(!seen.has(r.stage)){report(r.stage,{t:r.t,gate:r.gate});seen.add(r.stage)}
  check(r.stage!=='lost','Heist expired')
  if(r.stage==='won'||r.paused)return
  group.forEach((peer,i)=>{
   const p=r.players[i]
   if(r.stage==='vault')return peer.input((p.s<11.6?'w':'')+'2f')
   if(r.stage==='exit')return peer.input('w')
   const c=r.ride,x=r.stage==='drive'?lane(c.s+11):gates[r.gate][1]
   const diff=x-c.x-c.vx*.32-c.a*9
   peer.input(i===r.driver?'w'+(diff>1?'d':diff< -1?'a':''):'f')
  })
 }
 a.step=steer;steer()
 await until(()=>group.every(t=>t.r.stage==='won'),'payout',165000)
 a.step=null
 for(const c of group){
  check(c.r.gate===4&&c.r.run===run&&c.p.bank===initial[c.auth.i]+16000,'Wrong credit')
  check(c.r.players.every(p=>p.result.total===16000),'Shared results differ')
 }
 report('payout',{wallet:group.map(c=>c.p.bank),frames:tape.length,shared:pair?[...tracks[0].keys()].filter(t=>tracks[1].get(t)===tracks[0].get(t)).length:0})
 if(pair)check([...tracks[0].keys()].some(t=>tracks[1].get(t)===tracks[0].get(t)&&JSON.parse(tracks[0].get(t))[3]?.court),'No matching vault')
 for(const p of group)p.ws.send(JSON.stringify({replay:true}))
 await until(()=>group.every(t=>t.r.stage==='roam'&&t.r.run!==run),'street again')
 check(group.every(c=>c.p.bank===initial[c.auth.i]+16000&&!c.r.entry.route&&!c.p.ingress),'Replay changed payout or entry state')
 console.log('PASS',mode,route,'same room, 4 gates, +16000 CR each, replay')
}finally{
 if(path)writeFileSync(path,JSON.stringify(tape))
 for(const s of sockets){if(!s.done&&s.r?.stage!=='roam')report('final',{stage:s.r?.stage});else if(s.r?.stage==='roam'&&!s.done)report('position',{x:s.p.x,s:s.p.s});s.close()}
}
