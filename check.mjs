import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
import {lane,gates} from './public/course.js'
import {setTimeout as delay} from 'node:timers/promises'
const url=process.argv[2]||'http://127.0.0.1:4391'
let child
async function boot(){
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:4391,DATA_DIR:process.env.TEST_DIR||'.data/test'}})
 await new Promise(ok=>child.stdout.once('data',ok))
}
const clients=[{},{}]
async function connect(i){
 const c=clients[i],ws=c.ws=new WebSocket(url.replace('http','ws')+'/ws?room='+(clients[0].code||'new'),{origin:url})
 ws.on('open',()=>ws.send(JSON.stringify({name:i?'Mar':'Sol',create:!i&&!c.token,token:c.token,code:clients[0].code})))
 await new Promise((ok,fail)=>{
 ws.on('error',fail)
 ws.on('message',raw=>{
  const m=JSON.parse(raw);if(m.error)fail(Error(m.error))
  if(m.token){assert.equal(m.i,i);Object.assign(c,m);ok()}
  if(m.state){assert(!m.state.keys);c.r=m.state}
 })
 })
}
const log=(...args)=>console.log(new Date().toISOString(),...args)
let phase='',recovered=false,stopped=false,damage=false,charged=false,selected=false,won=false
try{
 if(!process.argv[2])await boot()
 await connect(0);await connect(1)
 for(let n=0;n<1400;n++){
  await delay(90)
  const r=clients[0].r
  if(!r||r.paused||!r.players[1])continue
  if(phase!==r.stage){phase=r.stage;log(phase,r.t,r.pot)}
  if(phase==='lost')throw Error('timeout')
  if(phase==='won'){
   if(clients[1].r?.stage!=='won')continue
   assert(r.players.every(p=>p.bank===16000&&p.badges.includes('Tidebreak')))
   assert(damage&&selected&&charged&&recovered)
   log('payout, badges, damage, selection, recharge, resume passed',r.players.map(p=>p.bank))
   for(const c of clients)c.ws.send('{"replay":true}')
   await delay(500)
   assert(clients.every(c=>c.r.run!==r.run&&c.r.stage==='entry'&&!c.r.entry.route&&c.r.players.every(p=>p.bank===16000)))
   won=true;log('replay passed');break
  }
  if(!recovered&&phase==='vault'&&r.t>3){
   clients[1].ws.terminate();await delay(700)
   assert(clients[0].r.paused);const t=clients[0].r.t;await delay(400);assert.equal(clients[0].r.t,t)
   await connect(1);recovered=true;log('resumed at',t);continue
  }
  if(child&&!stopped&&phase==='drive'&&r.ride.s>65){
   clients.forEach(c=>c.ws.close());await delay(300);child.kill();await delay(400);await boot()
   await connect(0);await connect(1);await delay(400)
   assert.equal(clients[0].r.run,r.run);assert.equal(clients[0].r.stage,'drive');stopped=true;log('restart recovered');continue
  }
  for(const [i,c] of clients.entries()){
   const p=r.players[i];let k=''
   damage||=p.hp<100;charged||=p.charge>0;selected||=p.mode===2
   if(phase==='entry'&&!i&&r.entry.progress<1){
    k=Math.hypot(p.x+4,p.s+7)<1.75?'e':p.x> -3.45?'a':p.x< -4.55?'d':'w'
   }
   if(phase==='vault')k=(p.s<11.6?'w':'')+(r.t>3.2?'2f':'2')
   if(phase==='exit')k='w'
   if(phase==='drive'||phase==='sail'){
    const v=r.ride,x=phase==='drive'?lane(v.s+11):gates[r.gate][1]
    const diff=x-v.x-v.vx*.32-v.a*9
    k=i===r.driver?'w'+(diff>1?'d':diff< -1?'a':''):'f'
   }
   c.ws.send(JSON.stringify({k}))
  }
 }
 assert(won)
}finally{clients.forEach(c=>c.ws?.terminate());child?.kill()}
