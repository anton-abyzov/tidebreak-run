import fs from 'node:fs'
const tape=[]
import ws from 'ws'
import {repairQuote} from './public/garage.js'
import {lane} from './public/course.js'
import {setTimeout as sleep} from 'node:timers/promises'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4387').origin
const peers=new Set(),secrets=new Set()
let error,frames=0
const check=(condition,reason)=>{if(!condition)throw Error(reason)}
const wait=async (condition,label,limit=12000)=>{
 const until=Date.now()+limit
 while(true){
  if(error)throw Error(error)
  if(condition())return
  check(Date.now()<until,'Timeout: '+label)
  await sleep(15)
 }
}
async function join(solo,code,wallet='',resume){
 const url=new URL('/ws',origin)
 url.protocol=url.protocol==='https:'?'wss:':'ws:'
 url.searchParams.set('room',code||'new')
 const socket=new ws(url,{origin,handshakeTimeout:9000})
 const peer={socket,k:'',send(o){if(socket.readyState===1)socket.send(JSON.stringify(o))},
  hold(k){this.k=k;this.send({k,vector:this.vector,run:this.state?.run})},
  get player(){return this.state?.players[this.auth.i]}}
 peers.add(peer)
 socket.on('error',()=>{error='WebSocket transport failed'})
 socket.on('close',()=>{if(!peer.finished)error='Unexpected close'})
 socket.on('open',()=>peer.send({create:!code,code,solo,roam:true,wallet,token:resume,name:code?'Partner':'Driver'}))
 socket.on('message',raw=>{
  try{
   const text=raw.toString(),message=JSON.parse(text)
   if(!peer.auth){
    check(/^[a-f0-9]{48}$/.test(message.wallet)&&/^[a-f0-9]{48}$/.test(message.token)&&!message.temporary,'Missing private handshake')
    check(wallet?wallet===message.wallet:!secrets.has(message.wallet),'Incorrect wallet binding')
    check(resume?resume===message.token:!secrets.has(message.token),'Duplicate seat token')
    check(Object.keys(message).every(k=>['wallet','token','temporary','code','i'].includes(k)),'Unexpected handshake fields')
    secrets.add(message.wallet);secrets.add(message.token)
    peer.auth=message
    return
   }
   check(!/"(keys|walletKeys|wallet|token)"\s*:/.test(text)&&!/[0-9a-f]{48}/i.test(text)&&![...secrets].some(x=>text.includes(x)),'Private data in public packet')
   if(message.state){
    peer.state=message.state;frames++
    if(peer.auth.i===0){
     const frame=structuredClone(peer.state)
     delete frame.code
     frame.run='demo'
     tape.push(frame)
    }
    if(peer.autopilot)peer.autopilot(peer.state)
    if(peer.driving&&peer.state.ride.s>=207&&peer.k==='w')peer.hold('s')
    if(peer.state.job?.status==='cut'&&peer.driving){peer.driving=false;peer.hold('')}
   }
   if(message.garage)peer.receipt=message.garage
  }catch{error='Invalid handshake or private data in packet'}
 })
 await wait(()=>peer.auth&&peer.state,'first state')
 return peer
}
const timer=setInterval(()=>{for(const p of peers)if(p.state&&!p.finished)p.hold(p.k)},100)
async function close(p){
 p.finished=true;p.socket.close()
 await wait(()=>p.socket.readyState===3,'close',5000)
 peers.delete(p)
}
async function board(group){
 await wait(()=>group.every(p=>p.state.stage==='roam'&&!p.state.paused),'partners online')
 await Promise.all(group.map(async(p,i)=>{
  p.hold(i?'a':'d')
  await wait(()=>p.player.canEnter,'walk to door')
  p.hold('')
 }))
 for(const p of group){
  p.hold('e')
  await wait(()=>p.player.board||p.player.seat,'board')
  p.hold('')
 }
 await wait(()=>group.every(p=>p.player.seat&&p.state.stage==='drive'),'seated')
 check(group[0].state.driver===0,'Unexpected driver')
}
const solo=process.argv[3]==='solo',path=process.argv[4]
const say=(name,o)=>console.log(name,JSON.stringify(o,(k,v)=>typeof v==='number'?+v.toFixed(4):v))
const limit=v=>Math.max(-1,Math.min(1,v))
const direction=(c,x,s)=>limit(2.9*(Math.atan2(x-c.x,s-c.s)-c.a)-.19*c.yaw)
// These drives use only the same analogue stick packets as the game. Setting
// up the west-bay turn is sensitive to input latency on a remote host.
async function driveContact(a,b,kind){
 const parked=kind==='parked'
 a.autopilot=({ride:c})=>{
  if(c.hit?.other.startsWith(kind)){a.autopilot=null;a.vector=null;a.hold('');return}
  const d=Math.min(11,6+c.v*.23)
  const x=lane(c.s+d)+3.18*Math.max(0,Math.min(1,(c.s-59)/10))
  const steer=parked?(c.s<58.76?-.1:c.s<66.05?-1:.8):limit(2.75*(Math.atan2(x-c.x,d)-c.a)-.18*c.yaw)
  a.vector=[steer,0];a.hold('w')
 }
 await wait(()=>a.state.ride.hit?.other.startsWith(kind),'drive to '+kind,6500)
 const state=a.state,c=state.ride,hit=c.hit
 const counterpart=r=>parked?r.parked[hit.other.split(':')[1]]:r.patrol
 const u=counterpart(state)
 const delta=v=>Object.values(v.damage).reduce((x,y)=>x+y)
 check(hit.other.startsWith(kind)&&u?.hit?.other==='player','Wrong contact')
 check(delta(c)>0&&delta(u)>0&&hit.impulse>0,'Missing deformation')
 say(kind,{time:hit.time,closing:hit.speed,impulse:hit.impulse,yaw:[c.yaw,u.yaw],panels:[c.damage,u.damage]})
 if(b){
  await wait(()=>b.state.ride.hit?.other.startsWith(kind)&&counterpart(b.state)?.hit,'passenger sees contact')
  check(b.state.ride.hit.time===hit.time&&counterpart(b.state).hit.time===u.hit.time,'Contact clock mismatch')
 }
 await sleep(1750)
 const end=counterpart(a.state)
 const travel=Math.hypot(end.x-u.x,end.s-u.s)
 check(travel>.1,'Other vehicle did not move')
 if(b){
  const id=b.auth
  await close(b);await wait(()=>a.state.paused,'contact pause')
  const before=counterpart(a.state)
  b=await join(false,id.code,id.wallet,id.token)
  check(JSON.stringify(before.damage)===JSON.stringify(counterpart(b.state).damage),'Other car damage lost on reconnect')
 }
 say('PASS shared impact',{solo:!b,travel,frames})
}
try{
 const a=await join(solo)
 let b=solo?null:await join(false,a.auth.code)
 await board(b?[a,b]:[a])
 say('on board',{solo,t:a.state.t})
 if(['patrol','parked'].includes(process.argv[5]))await driveContact(a,b,process.argv[5])
 else {
 a.hold('2');await wait(()=>a.state.job?.status==='rolling','start')
 a.driving=true;a.hold('w')
 await wait(()=>a.state.job.status==='cut','cut',30000)
 check(a.player.bank===1200,'Expected clean take')
 say('take',{cr:a.player.bank,at:a.state.ride.s,heading:a.state.ride.a})
 await sleep(450)
 a.autopilot=({ride:c})=>{
  a.vector=[direction(c,0,228),0];a.hold('w')
  if(c.water){a.autopilot=null;a.vector=null;a.hold('')}
 }
 await wait(()=>a.state.ride.water?.splash,'entry',5000)
 const r=a.state
 say('splash',{rail:r.breach,water:r.ride.water,damage:r.ride.damage})
 check(r.breach.vs>=12.5&&!a.player.canExit,'Breach or exit')
 a.hold('e');a.send({garage:'repair',run:r.run})
 await wait(()=>a.receipt,'underwater repair response')
 a.hold('');check(!a.receipt.ok&&a.player.seat,'Repair or exit while afloat')
 if(b){
  await wait(()=>b.state.ride.water?.splash,'passenger splash')
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
  check(same(b.state.breach,r.breach)&&same(b.state.ride.damage,r.ride.damage),'Divergent impact')
  const identity=b.auth
  await close(b)
  await wait(()=>a.state.paused,'pause')
  const frozen=a.state.t
  await sleep(280)
  check(a.state.t===frozen,'Pause must hold water time')
  b=await join(false,identity.code,identity.wallet,identity.token)
  check(b.player.seat&&b.player.bank===1200&&same(b.state.breach,r.breach),'Passenger restore')
  await wait(()=>!a.state.paused,'resume')
  say('resumed',{at:frozen,passenger:b.player.bank})
 }
 await wait(()=>a.state.t-r.ride.water.t>3.1,'float')
 const c=a.state.ride
 say('drift',{s:c.s,y:c.y,depth:c.water.depth,v:c.v,pitch:c.pitch,roll:c.roll})
 check(c.water.depth>0&&c.y<0&&Math.abs(c.v)<r.ride.water.speed*.55,'Missing buoyancy or drag')
 if(solo)a.hold('r')
 await wait(()=>!!a.state.towed,'tow',8500);a.hold('')
 const tow=a.state
 const cost=repairQuote(tow.ride)
 check(!tow.ride.water&&tow.ride.s<221&&a.player.seat&&cost>0,'Tow lost damage or crew')
 say('tow',{manual:solo,at:tow.ride.s,seconds:tow.towed-r.ride.water.t,cost})
 check(solo?tow.towed-r.ride.water.t<6:tow.towed-r.ride.water.t>=8,'Tow timing')
 a.receipt=null;a.send({run:tow.run,garage:'repair'})
 await wait(()=>a.receipt&&a.player.bank===1200-cost,'repair after recovery')
 check(a.receipt.ok&&repairQuote(a.state.ride)===0,'Repair failed')
 if(b)await wait(()=>b.player.bank===1200&&b.state.towed===tow.towed&&!repairQuote(b.state.ride),'Shared repair')
 a.hold('2');await wait(()=>a.state.job.take===2,'restart');a.hold('')
 check(!a.state.breach&&!a.state.ride.water&&a.state.ride.s<54,'Restart failed')
 console.log('PASS',solo?'solo':'two seats',frames,'frames, receipt, repair and reset')
 }
}finally{
 clearInterval(timer);for(const p of peers){p.finished=true;p.socket.terminate()}
 if(path)fs.writeFileSync(path,JSON.stringify(tape))
}
