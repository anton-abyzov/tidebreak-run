// Run with node water-check.mjs. No network, wallets or saved game required.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {breakSpeed,gateStation,towSeconds,marinaContact,floatCar} from './public/immersion.js'
import {totalDamage,unavailable} from './public/garage.js'
import {ready} from './public/relay.js'
const time=Date.now
let now=0
Date.now=()=>now
function setup(x,vs,a=0,vx=0){
 const rooms=new Map(),host=engine(rooms,()=>{},'ABCDEF')
 const ws=Object.assign(new EventEmitter(),{readyState:1,send(){},terminate(){assert.fail('unexpected termination')}})
 host.connect(ws)
 const send=o=>ws.emit('message',JSON.stringify(o))
 send({create:true,solo:true,roam:true})
 const r=rooms.get('ABCDEF'),p=r.players[0],c=r.ride
 const tick=(k='')=>{send({k,run:r.run});now+=1000/30+.001;host.advance()}
 for(let i=0;i<7;i++)tick('d')
 tick('e')
 for(let i=0;i<120;i++)tick()
 assert(p.seat)
 Object.assign(c,{x,s:223.1,a,v:Math.cos(a)*vs+Math.sin(a)*vx,vs,vx})
 return {r,p,c,tick}
}
try{
 for(const vs of [breakSpeed-.01,breakSpeed,breakSpeed+.01]){
  const {r,c}=setup(0,vs)
  c.s=223.2
  let stopped=false
  marinaContact(r,c,()=>{stopped=true},()=>{})
  assert.equal(!!r.breach,vs>=breakSpeed)
  assert.equal(stopped,vs<breakSpeed)
  console.log('Threshold',vs,stopped?'stopped':'broke')
 }
 for(const [x,vs,vx] of [[0,5,0],[0,10,9],[-5,20,0],[5,20,0]]){
  const {r,c,tick}=setup(x,vs,0,vx)
  tick()
  assert(!r.breach&&!c.water&&c.vs<=0&&c.s<=gateStation-2.37)
  assert(totalDamage(c)>0)
  assert(c.hit.other==='barrier'&&c.hit.dirF>.98&&Math.abs(c.hit.dirR)<.15&&c.hit.impulse>0)
  assert(c.dents.fl.front>2&&c.dents.fr.front>2)
  console.log('Held',x,vs,vx,'rebound',c.vs.toFixed(3))
 }
 for(const [x,vs,vx,a] of [[0,13,0,0],[-1.4,18,3,.16],[1.4,18,-3,-.16],[0,20,0,0]]){
  const {r,c,p,tick}=setup(x,vs,a,vx)
  for(let n=0;n<22&&!c.water;n++)tick('w')
  assert(c.water&&r.breach)
  const t=c.water.t,damage=totalDamage(c)
  assert(c.hit.other==='rail'&&Math.abs(c.hit.dirF)>.95&&c.hit.impulse>0)
  assert(damage>0&&!ready(r)&&!p.canExit)
  assert.match(unavailable(r,0,'repair'),/Tow/)
  let depth=0,low=10,high=-10,drift=0
  let restored
  for(let n=0;n<260&&c.water;n++){
   if(n===30)restored=JSON.parse(JSON.stringify(c))
   tick(n===1?'e2':'w')
   if(!c.water)break
   if(restored){
    floatCar(restored,r.t,1/30)
    assert.deepEqual([restored.x,restored.s,restored.y,restored.roll],[c.x,c.s,c.y,c.roll])
   }
   assert(Number.isFinite(c.y+c.pitch+c.roll+c.v))
   assert(p.seat&&!p.canExit&&c.s>=226&&Math.abs(c.x)<8.53)
   depth=Math.max(depth,c.water.depth)
   if(n>90){low=Math.min(low,c.y);high=Math.max(high,c.y);drift=Math.max(drift,Math.abs(c.v))}
  }
  assert(depth>.4&&high-low>.05&&drift<3)
  assert(!c.water&&c.s<=221&&p.seat&&p.canExit&&totalDamage(c)===damage)
  assert(r.towed-t>=towSeconds&&r.breach)
  tick('2');assert(!r.breach&&r.job.status==='rolling')
  console.log('Breach, serialized buoyancy, safe tow, replay', {vs,vx,depth,low,high,drift})
 }
 const {r,c,tick}=setup(0,17)
 tick('w')
 for(let i=0;i<30;i++)tick('w')
 assert(c.water)
 tick('r')
 assert(!c.water&&r.towed&&r.breach&&totalDamage(c)>0&&c.s<221)
 console.log('PASS tow on demand with retained damage')
}finally{Date.now=time}
