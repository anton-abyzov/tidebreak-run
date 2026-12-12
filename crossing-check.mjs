// Host simulation at 30 Hz. No renderer, network, or persisted player data.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine,moveRide} from './engine.mjs'
import {lane} from './public/course.js'
import {innerCurb,outerRail,driveways,fixtures,surfaceHeight,dockWalk,dockEnd} from './public/curbs.js'
import {wheelOffsets,puddleDepth} from './public/road-feel.js'

const offset=c=>Math.abs(c.x-lane(c.s))
const car=(s,a=0,x=lane(s))=>({x,s,a,v:0,vx:0,vs:0})
const wheels=c=>wheelOffsets.map(([x,z])=>[
 c.x+x*Math.cos(c.a)+z*Math.sin(c.a),c.s+z*Math.cos(c.a)-x*Math.sin(c.a)])
const step=(c,k,roam=true)=>moveRide(c,false,k,false,null,roam)
for(const side of [-1,1]){
 for(const s of driveways){
  const c=car(s,side*Math.PI/2)
  for(let i=0;i<65&&!c.contact;i++)step(c,'w')
  assert.equal(c.contact,'barrier')
  assert(offset(c)>10&&offset(c)<outerRail-2)
  assert(wheels(c).every(([x,s])=>surfaceHeight(x,s)>0))
  assert.equal(c.wet,0)
  for(let i=0;i<50;i++)step(c,'s')
  assert(offset(c)<innerCurb-1,'reverse through opening')
 }
 for(const s of [55,126,195]){
  const c=car(s,side*Math.PI/2)
  for(let i=0;i<60&&!c.contact;i++)step(c,'w')
  assert.equal(c.contact,'curb')
  assert(offset(c)<innerCurb-2)
  assert(wheels(c).every(([x,s])=>surfaceHeight(x,s)===0))
 }
}
console.log('PASS all',driveways.length*2,'ramps, four tires on pavement, guardrails, reverse and six raised curbs')

const kinds=new Set()
for(const s of driveways)for(const side of [-1,1])for(const sign of [-1,1]){
 const a=Math.atan(lane(s+.5)-lane(s-.5))+(sign<0?Math.PI:0)
 const c=car(s,a,lane(s)+side*10.5)
 for(let i=0;i<100&&!c.contact;i++)step(c,'w')
 if(c.contact!=='barrier')continue
 for(const f of fixtures){
  const d=Math.hypot(c.x+1.35*Math.sin(c.a)-f.x,c.s+1.35*Math.cos(c.a)-f.s)-f.radius-.95
  if(Math.abs(d)<.01)kinds.add(f.kind)
 }
}
assert(kinds.has('car')&&kinds.has('palm')&&kinds.size>=4)
console.log('PASS collisions against',...kinds)

for(const [s,kind] of [[61,'barrier'],[70,'curb']]){
 const c=car(s)
 for(let i=0;i<100&&!c.contact;i++)step(c,'wd',false)
 assert.equal(c.contact,kind)
 assert.equal(offset(c)>innerCurb,kind==='barrier')
}
console.log('PASS mission steering through opening and into blocked curb')

const clock=Date.now
let now=0
Date.now=()=>now
try{
 for(const [turn,kind] of [[30,'curb'],[47,'barrier']]){
  const rooms=new Map(),host=engine(rooms,()=>{},'FF1234')
  const ws=Object.assign(new EventEmitter(),{readyState:1,send(){},terminate(){assert.fail('input limit')}})
  host.connect(ws)
  const send=m=>ws.emit('message',JSON.stringify(m))
  send({create:true,roam:true,solo:true})
  const room=rooms.get('FF1234'),c=room.ride
  const input=(k,count=1)=>{
   for(let j=0;j<count;j++){
    send({run:room.run,k});now+=1000/30+.0001;host.advance()
   }
  }
  input('d',8);input('e');input('',125)
  assert.equal(room.stage,'drive')
  let wet=0,dry=0
  for(let i=0;i<110;i++){
   input(i<turn||c.a>1.32?'w':'wd')
   const depth=wheels(c).reduce((sum,[x,s])=>sum+puddleDepth(x,s),0)/4
   assert(Math.abs(c.wet-depth)<1e-8)
   if(c.v>2&&depth>.2)wet++
   if(c.v>2&&depth===0)dry++
   if(c.contact===kind)break
  }
  assert.equal(c.contact,kind)
  assert.equal(offset(c)>innerCurb,kind==='barrier')
  assert(wet>0)
  if(kind==='barrier'){
   assert(dry>0)
   for(let j=0;j<180&&!room.players[0].canExit;j++)input('')
   assert(room.players[0].canExit)
   input('e');input('',50)
   assert.equal(room.stage,'roam')
   assert(offset(room.players[0])>innerCurb)
   input('e');input('',120)
   assert.equal(room.stage,'drive')
   input('r')
   assert(offset(c)<.01)
  }
  console.log('PASS controls from spawn, turn tick',turn,kind,{wet,dry})
 }
 for(const side of [-1,1]){
  const rooms=new Map(),host=engine(rooms,()=>{},'CC1234')
  const ws=Object.assign(new EventEmitter(),{readyState:1,send(){},terminate(){assert.fail('input limit')}})
  host.connect(ws)
  const send=m=>ws.emit('message',JSON.stringify(m))
  send({create:true,roam:true,solo:true})
  const room=rooms.get('CC1234'),p=room.players[0]
  const outward=side<0?'a':'d',inward=side<0?'d':'a'
  const walk=(k,n=1)=>{
   for(let i=0;i<n;i++){
    send({run:room.run,k});now+=1000/30+.0001;host.advance()
    if(p.s>225){
     assert(dockWalk(p.x,p.s));assert.equal(surfaceHeight(p.x,p.s),.401)
     assert(!p.canEnter)
    }
    assert(!fixtures.some(f=>Math.hypot(p.x-f.x,p.s-f.s)<f.radius+.36))
   }
  }
  // Reach both piers from the actual spawn without moving any fixture.
  for(let i=0;i<1200&&p.s<223;i++){
   const dx=lane(p.s)-3.5-p.x
   walk('w'+(Math.abs(dx)<.2?'':dx>0?'d':'a'))
  }
  assert(p.s>=223)
  for(let i=0;i<90&&side*p.x<10.4;i++)walk(outward)
  walk('w',72);assert.equal(p.s,dockEnd)
  walk(outward+'j',24);assert(Math.abs(p.x)>11.54&&Math.abs(p.x)<=11.75)
  walk(inward,36);assert(Math.abs(p.x)>=9.25&&Math.abs(p.x)<9.46)
  walk('s',60);assert(p.s<224)
  walk(inward,4);walk('w',30);assert(p.s<224.64,'return railing')
  walk('s',6);walk(inward,42);walk('w',40);assert.equal(p.s,225,'closed central gate')
  assert.equal(surfaceHeight(0,230),0)
  const roadCar=car(221)
  for(let i=0;i<50;i++)step(roadCar,'w')
  assert(roadCar.s<=223)
  for(let i=0;i<50;i++)step(roadCar,'w',false)
  assert(roadCar.s>226,'heist route must remain open')
 }
 console.log('PASS both docks from spawn, walk back, side and end railings, jumps, solid fixtures, gate and heist ramp')
}finally{Date.now=clock}
