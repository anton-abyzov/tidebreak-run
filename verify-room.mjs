import { WebSocket } from 'ws'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const host=process.argv[2]||'http://127.0.0.1:4387'
const sockets=[]
async function seat(code,token){
 const ws=new WebSocket(host.replace('http','ws')+'/ws?room='+(code||'new'),{origin:host})
 sockets.push(ws)
 const c={ws}
 ws.on('open',()=>ws.send(JSON.stringify({code,create:!code,token,name:'Test'})))
 return new Promise((resolve,reject)=>{
  ws.on('error',reject)
  ws.on('message',data=>{
   const m=JSON.parse(data)
   if(m.state)c.state=m.state
   if(m.token||m.error)resolve(Object.assign(c,m))
  })
 })
}
try{
 const a=await seat(),b=await seat(a.code),other=await seat()
 assert.notEqual(other.code,a.code)
 assert.equal((await seat(a.code)).error,'Both seats are reserved')
 await delay(350)
 assert.equal(a.state.run,b.state.run)
 assert.notEqual(other.state.run,a.state.run)
 assert.equal(other.state.stage,'lobby')
 assert.equal(a.state.players.length,2)
 const prev=a.state.run
 const resumed=await seat(a.code,a.token)
 await delay(450)
 assert.equal(a.ws.readyState,3)
 assert.equal(resumed.state.run,prev)
 assert.equal(resumed.i,0)
 assert.equal(resumed.state.players[0].online,true)
 console.log('PASS: two independent rooms, third seat refused, replacement socket retained identity and run')
}finally{for(const ws of sockets)ws.terminate()}
