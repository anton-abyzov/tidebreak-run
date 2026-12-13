// node traverse-play.mjs <http(s) origin> <recording.json> [solo|pair|corner|beach|legacy|legacy-16]
// Only normal game packets. "legacy" recreates the south corner on the
// original release, "legacy-16" leaves the car in its initial position.
import WebSocket from 'ws'
import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {parkLimit} from './public/terrain.js'
import {lane} from './public/course.js'
const [url='http://127.0.0.1:4387',path,mode='solo']=process.argv.slice(2)
const origin=new URL(url).origin
const legacy=mode.startsWith('legacy'),corner=mode==='corner'||mode==='legacy',pair=mode==='pair'
const sockets=new Set(),tape=[],tracks=[new Map(),new Map()]
let failure,partner
const check=(ok,message)=>{if(!ok)throw Error(message)}
const round=x=>+x.toFixed(4)
const offset=p=>p.x-lane(p.s)
const reach=(p,c)=>Math.hypot(p.x-c.x,p.s-c.s)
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
 const peer={ws,get p(){return this.r.players[0]},get c(){return this.r.ride},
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
 },()=>remaining()<.075,'walk to waypoint')
}
async function hold(a,k,seconds){
 const end=a.r.t+seconds
 await drive(a,()=>a.input(k),()=>a.r.t>=end,'hold '+k)
}
async function relocate(a){
 await drive(a,()=>a.input('d'),()=>a.p.canEnter,'reach driver door')
 a.input('e');await until(()=>a.p.board,'begin entry');a.input()
 await until(()=>a.p.seat,'seated')
 // Follow the centreline in reverse and brake about 1 m before the mark.
 await drive(a,()=>{
  const c=a.c,heading=Math.atan2(c.x-lane(c.s-5),5)
  a.input('s',[Math.max(-1,Math.min(1,2.6*(c.a-heading)+.16*c.yaw)),0])
 },()=>a.c.s<=(legacy?35.45:35.94),'reverse to the bank')
 await drive(a,()=>a.input('w'),()=>a.c.v>=-.4,'brake')
 await until(()=>a.p.canExit&&Math.abs(a.c.v)<.25,'stationary')
 report('car parked',{x:a.c.x,s:a.c.s,a:a.c.a,cornerDistance:reach({x:12.54,s:25},a.c)})
 a.input('e');await until(()=>a.p.board,'begin exit');a.input()
 await until(()=>!a.p.seat&&!a.p.board,'on foot')
 await walk(a,a.p.x,26.3)
 await hold(a,'s',.65)
}
async function approach(a){
 if(corner)await relocate(a)
 else await walk(a,1.4,38.73)
 await hold(a,'d',3.25)
 const d=reach(a.p,a.c)
 report('blocked',{t:a.r.t,x:a.p.x,s:a.p.s,a:a.p.a,edge:offset(a.p),distance:d,hud:Math.ceil(d),returnRailGap:a.p.s-25})
 check(Math.ceil(d)===16,'Expected 16 m HUD')
 check(offset(a.p)>12&&offset(a.p)<13.025,'Expected near side of rail')
 if(!legacy&&corner)check(a.p.s>=25.35,'Runner intersects south return')
}
async function stalled(a){
 const p=a.p
 a.input('dj');await until(()=>a.p.jump>0,'jump started')
 let peak=0
 await drive(a,()=>{peak=Math.max(peak,a.p.jump);a.input('d')},()=>!a.p.jump,'jump ended')
 await hold(a,'d',.7)
 check(peak>.7&&!a.p.vault&&Math.abs(a.p.x-p.x)<.01,'Legacy rail did not block')
 if(corner)check(Math.abs(p.s-25)<.001,'No return rail overlap')
 report('PASS stalled jump',{t:a.r.t,peak,dx:a.p.x-p.x,s:a.p.s})
}
async function reconnect(a){
 await until(()=>a.p.vault&&a.p.jump>.2&&partner.p.vault,'shared takeoff',2000)
 const identity=partner.auth
 partner.close()
 await until(()=>a.r.paused,'pause')
 const t=a.r.t,progress=a.p.jump,v=a.p.vault
 check(v&&progress>0&&progress<1,'Pause missed the flight')
 await sleep(400)
 check(t===a.r.t&&progress===a.p.jump,'Flight advanced while paused')
 partner=await join(identity.code,identity.token)
 await until(()=>!a.r.paused&&!partner.r.paused,'resume')
 check(partner.auth.i===1&&partner.r.run===a.r.run&&partner.p.vault?.hx===v.hx&&
  partner.p.vault?.hs===v.hs&&partner.p.jump>=progress,'Reconnect lost the flight')
 report('PASS reconnect',{t,progress,resumed:partner.p.jump})
}
async function cross(a,side,n){
 const analog=n>2,key=analog?'':side>0?'d':'a',vector=analog?[side,0]:undefined
 const approach=()=>a.input(key,vector)
 const end=a.r.t+.72
 await drive(a,approach,()=>a.r.t>=end,'hold against fence')
 const start=a.p,edge=offset(start)
 check(!start.vault&&side*(edge-13.025)<-.3,'Walk crossed a solid span')
 a.input(key+'j',vector)
 await until(()=>a.p.vault,'vault start',2000)
 const v=a.p.vault
 a.input()
 check([v.x,v.s,v.ex,v.es,v.hx,v.hs,v.duration].every(Number.isFinite),'Missing vault coordinates')
 check(v.duration>0&&side*(v.ex-v.x)>0,'Wrong transfer direction')
 if(pair&&n===1)await reconnect(a)
 await until(()=>!a.p.vault&&!a.p.jump,'landing',3000)
 check(side*(offset(a.p)-13.025)>.35,'Failed to clear rail')
 report('vault',{n,t:a.r.t,input:analog?'stick':'keys',from:edge,to:offset(a.p),kind:v.kind,duration:v.duration})
 const landing=a.p,untilTime=a.r.t+.31
 await drive(a,approach,()=>a.r.t>=untilTime,'walk away')
 check(side*(offset(a.p)-offset(landing))>.45,'Cannot walk after landing')
}
try{
 check(['legacy','legacy-16','corner','solo','pair','beach'].includes(mode),'Unknown mode')
 const a=await join()
 if(pair)partner=await join(a.auth.code)
 await until(()=>a.r.stage==='roam'&&!a.r.paused,'active street')
 await approach(a)
 if(legacy)await stalled(a)
 else if(mode==='beach'){
  await cross(a,1,1)
  await walk(a,lane(42)+16,42)
  await walk(a,parkLimit(42)-.2,42)
  await hold(a,'d',.75)
  const left=parkLimit(a.p.s)-a.p.x
  check(left>=-1e-6&&left<.1,'Dry sand stop')
  report('PASS shore',{x:a.p.x,s:a.p.s,t:a.r.t,left})
  await hold(a,'n',.3)
  check(!a.r.challenge,'A drill started outside its street course')
  report('PASS no beach penalty',{x:a.p.x,s:a.p.s})
  await walk(a,lane(42)+15.2,42)
  await walk(a,lane(38.73)+14.2,38.73)
  await cross(a,-1,2)
 }else for(let n=0;n<4;n++)await cross(a,n%2?-1:1,n+1)
 if(pair){
  let count=0
  for(const [t,frame] of tracks[0])if(tracks[1].has(t)){
   check(tracks[1].get(t)===frame,'Peer disagreement at '+t)
   if(JSON.parse(frame)[3])count++
  }
  check(count>12,'Too few matching airborne snapshots')
  report('PASS both seats',{matchedFlightFrames:count})
 }
 if(failure)throw failure
 console.log('PASS',mode,tape.length,'frames')
}finally{
 for(const p of sockets){p.done=true;p.ws.terminate()}
 if(path)writeFileSync(path,JSON.stringify(tape))
}
