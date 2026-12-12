import ws from 'ws'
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
async function join(solo,code,wallet=''){
 const url=new URL('/ws',origin)
 url.protocol=url.protocol==='https:'?'wss:':'ws:'
 url.searchParams.set('room',code||'new')
 const socket=new ws(url,{origin,handshakeTimeout:9000})
 const peer={socket,k:'',send(o){if(socket.readyState===1)socket.send(JSON.stringify(o))},
  hold(k){this.k=k;this.send({k,run:this.state?.run})},
  get player(){return this.state?.players[this.auth.i]}}
 peers.add(peer)
 socket.on('error',()=>{error='WebSocket transport failed'})
 socket.on('close',()=>{if(!peer.finished)error='Unexpected close'})
 socket.on('open',()=>peer.send({create:!code,code,solo,roam:true,wallet,name:code?'Partner':'Driver'}))
 socket.on('message',raw=>{
  try{
   const text=raw.toString(),message=JSON.parse(text)
   if(!peer.auth){
    check(/^[a-f0-9]{48}$/.test(message.wallet)&&/^[a-f0-9]{48}$/.test(message.token)&&!message.temporary,'Missing private handshake')
    check(wallet?wallet===message.wallet:!secrets.has(message.wallet),'Incorrect wallet binding')
    check(!secrets.has(message.token),'Duplicate seat token')
    check(Object.keys(message).every(k=>['wallet','token','temporary','code','i'].includes(k)),'Unexpected handshake fields')
    secrets.add(message.wallet);secrets.add(message.token)
    peer.auth=message
    return
   }
   check(!/"(keys|walletKeys|wallet|token)"\s*:/.test(text)&&!/[0-9a-f]{48}/i.test(text)&&![...secrets].some(x=>text.includes(x)),'Private data in public packet')
   if(message.state){
    peer.state=message.state;frames++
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
async function buy(p,id,expected){
 p.receipt=null;p.send({garage:id,run:p.state.run})
 await wait(()=>p.receipt,'garage acknowledgement')
 check(p.receipt.ok,'Garage purchase rejected')
 await wait(()=>p.player.bank===expected,'purchase balance')
}
async function play(solo){
 const a=await join(solo),group=[a]
 if(!solo)group.push(await join(false,a.auth.code))
 await board(group)
 check(group.every(p=>p.player.bank===0),'Starting balance')
 a.hold('2');await wait(()=>a.state.job?.status==='rolling','start Last Light')
 a.driving=true;a.hold('w')
 await wait(()=>group.every(p=>p.state.job?.status==='cut'),'Last Light finish',40000)
 for(const p of group){
  const j=p.state.job,r=p.player.result
  check(j.index===2&&j.paid===1200&&p.player.bank===j.paid&&r.total===j.paid&&r.items.reduce((n,x)=>n+x.amount,0)===j.paid,'Payout mismatch')
 }
 await buy(a,'aqua',750)
 await wait(()=>group.every(p=>p.state.players[0].gear==='aqua'&&p.state.players[0].bank===750),'gear synchronization')
 if(!solo)check(group[1].player.bank===1200&&group[1].player.gear==='stock','Passenger charged')
 console.log('PASS',solo?'solo':'co-op','1200 CR per human, Lagoon Blue −450 CR driver only, grade',a.player.result.grade,'stop',a.state.ride.s.toFixed(2))
 await Promise.all(group.map(close))
 return a.auth.wallet
}
async function repair(wallet){
 const a=await join(true,undefined,wallet)
 check(a.player.bank===750&&a.player.gear==='aqua','New room restoration')
 await board([a]);a.hold('w')
 await wait(()=>a.state.ride.broken[0],'free roam cone')
 a.hold('s')
 await wait(()=>Math.hypot(a.state.ride.vx,a.state.ride.vs)<.1,'stop for repairs')
 a.hold('')
 const quote=()=>Math.ceil(Object.values(a.state.ride.damage).reduce((sum,x)=>sum+x,0)*25)*10
 const cost=quote()
 check(cost>0&&cost<=750,'Invalid repair quote')
 await buy(a,'repair',750-cost)
 check(quote()===0&&a.state.ride.broken[0],'Repair effects')
 await close(a)
 const b=await join(true,undefined,wallet)
 check(b.player.bank===750-cost&&b.player.gear==='aqua','Repair debit failed to persist')
 await close(b)
 console.log('PASS cross-room gear and wallet, cone repair',cost,'CR, persisted balance',750-cost,'CR')
}
try{
 const [wallet]=await Promise.all([play(true),play(false)])
 await repair(wallet)
 check(!error,'Network error')
 console.log('PASS checked',frames,'state frames for private fields and key leakage')
}catch(e){
 console.error('FAIL',e.message);process.exitCode=1
}finally{
 clearInterval(timer)
 for(const p of peers){p.finished=true;p.socket.terminate()}
}
