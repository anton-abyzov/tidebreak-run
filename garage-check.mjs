// Deterministic room and settlement tests. Position fixtures skip traversal,
// which is exercised separately in the boarding and physics checks.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {newTake,point} from './public/relay.js'
import {repairQuote} from './public/garage.js'
const realClock=Date.now
let now=0,serial=0,rooms=new Map(),wallets=new Map()
Date.now=()=>now
const boot=()=>engine(rooms,()=>{},undefined,wallets,()=> 'G'+String(++serial).padStart(5,'0'))
let game=boot()
function join(payload){
 const peer=Object.assign(new EventEmitter(),{
  readyState:1,send(raw){this.last=JSON.parse(raw)},
  input(m){this.emit('message',JSON.stringify(m))},
  close(){this.readyState=3;this.emit('close')},
  buy(id,ok){
   this.input({garage:id,run:this.room.run,price:0,i:1-this.auth.i})
   assert.equal(this.last.garage.ok,ok,this.last.garage.message)
  }
 })
 game.connect(peer);peer.input(payload)
 peer.auth=peer.last;peer.room=rooms.get(peer.auth.code)
 assert(peer.room)
 return peer
}
function tick(){now+=68;game.advance()}
function finish(r,damage=0){
 r.stage='drive';r.driver=0
 for(const p of r.players)if(!p.ai)p.seat=true
 newTake(r);r.job.index=2
 Object.assign(r.ride,point(209),{v:0,vs:0,vx:0})
 r.ride.damage.fl=damage
 tick()
 assert.equal(r.job.status,'cut')
}
function checkReceipt(p,total,grade){
 assert.equal(p.result.total,total);assert.equal(p.result.grade,grade)
 assert.equal(p.result.items.reduce((n,x)=>n+x.amount,0),total)
}
try{
 const a=join({create:true,roam:true,solo:false,wallet:'',bank:9999,gear:'gold'})
 const {code,wallet,token}=a.auth
 assert.match(code,/^G[0-9]{5}$/);assert.match(wallet,/^[0-9a-f]{48}$/)
 const b=join({code,wallet:''})
 assert.notEqual(b.auth.wallet,wallet)
 const r=a.room,[p,q]=r.players
 assert.equal(p.bank,0);assert.equal(p.gear,'stock')
 a.buy('gold',false);a.buy('unknown',false)
 tick()
 for(const peer of [a,b]){
  const raw=JSON.stringify(peer.last.state)
  for(const secret of [wallet,token,b.auth.wallet,b.auth.token,'walletKeys'])assert(!raw.includes(secret))
 }
 finish(r,.4)
 for(const runner of [p,q]){checkReceipt(runner,1000,'A');assert.equal(runner.bank,1000)}
 tick();assert.equal(p.bank,1000)
 const c=r.ride
 assert.equal(repairQuote(c),100)
 b.buy('repair',false);c.v=5;a.buy('repair',false);c.v=0
 c.broken[0]={time:1,x:0,s:1}
 a.buy('repair',true);a.buy('repair',false)
 assert.equal(repairQuote(c),0);assert(c.broken[0])
 assert.equal(p.bank,900);assert.equal(q.bank,1000)
 a.buy('gold',true);a.buy('gold',false);a.buy('aqua',false)
 a.buy('stock',true);a.buy('gold',true)
 assert.equal(p.bank,150);assert.equal(p.gear,'gold')
 b.buy('aqua',true);assert.equal(q.bank,550)
 newTake(r);r.job.left=.01;c.damage.fl=.2
 a.buy('repair',false);tick()
 checkReceipt(p,0,'F');assert.equal(p.bank,150)
 console.log('PASS paired receipts, damage, timed failure, stationary repairs, free re-equip, isolated purchases and private keys')
 const guest=join({create:true,roam:true,wallet})
 assert(guest.auth.temporary);assert(!guest.auth.wallet);assert.equal(guest.room.players[0].bank,0)
 finish(guest.room);assert.equal(wallets.get(wallet).bank,150)
 guest.close()
 const legacy=join({create:true,solo:true})
 assert(!legacy.auth.wallet);assert.equal(wallets.size,2);legacy.close()
 a.close();b.close()
 ;[rooms,wallets]=[rooms,wallets].map(m=>new Map(JSON.parse(JSON.stringify([...m]))))
 game=boot()
 const resumed=join({code,token,wallet:b.auth.wallet})
 assert.equal(resumed.auth.wallet,wallet)
 assert.equal(resumed.room.players[0].bank,150);resumed.close()
 const h=join({create:true,solo:true,wallet}),s=h.room,runner=s.players[0]
 assert.equal(runner.bank,150);assert.equal(runner.gear,'gold')
 h.buy('energy',false);s.stage='vault';runner.energy=10;runner.charge=1
 h.input({garage:'energy',run:'old'});h.input({garage:'energy'});assert.equal(runner.bank,150)
 h.buy('energy',true);h.buy('energy',false)
 assert.equal(runner.energy,100);assert.equal(runner.charge,0);assert.equal(runner.bank,70)
 Object.assign(s,{stage:'sail',gate:3,pot:30000,driver:0,t:45})
 Object.assign(s.ride,{s:404.95,x:0,v:10,vs:10})
 for(const player of s.players)player.seat=true
 tick();tick();checkReceipt(runner,16000,'S');assert.equal(runner.bank,16070)
 h.input({replay:true});assert.equal(s.stage,'entry');assert.equal(runner.result,null)
 assert.equal(runner.bank,16070)
 s.stage='vault';s.t=149.99;tick();checkReceipt(runner,0,'F')
 assert.equal(runner.bank,16070)
 const back=join({code,token})
 assert.equal(h.readyState,3);assert.equal(back.room.players[0].bank,16070)
 back.buy('aqua',true);assert.equal(wallets.get(wallet).bank,15620)
 h.input({garage:'stock',run:s.run})
 assert.equal(wallets.get(wallet).gear,'aqua')
 const other=join({code,token:b.auth.token})
 assert.equal(other.room.players[1].bank,550)
 assert.equal(other.room.players[1].gear,'aqua')
 back.input({k:'2',run:back.room.run});tick()
 assert.equal(back.room.job.status,'rolling')
 assert.equal(back.room.players[0].result,null)
 assert.equal(wallets.get(wallet).bank,15620)
 assert.equal(wallets.get(b.auth.wallet).bank,550)
 console.log('PASS guest isolation, legacy, restart, cross-room wallet, single writer, energy, solo grades, replay and stale requests')
}finally{Date.now=realClock}
