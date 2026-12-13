// Run with node hand-check.mjs. Each scenario starts at the street spawn.
// Only the simulation clock is controlled. Walk, face, tap, hold and release
// over the same socket protocol as a live client, without changing room state.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
import {kioskPoint} from './public/fixture-layout.js'

const original=Date.now
let now=0
const hz=30
const dist=(p,q)=>Math.hypot(p.x-q.x,p.s-q.s)
const at=(x,s)=>({x,s})
function start(solo=true){
 const rooms=new Map(),host=engine(rooms,()=>{},'AB1234')
 function connect(packet){
  const ws=Object.assign(new EventEmitter(),{
   readyState:1,
   send(raw){
    const m=JSON.parse(raw)
    if(m.token)this.auth=m
    if(m.state)this.state=m.state
   },
   terminate(){assert.fail('unexpected rate limit')},
   close(){this.emit('close')},
   input(m){this.emit('message',JSON.stringify(m))}
  })
  host.connect(ws);ws.input(packet);assert(ws.auth)
  return ws
 }
 const sockets=[connect({create:true,solo,roam:true,wallet:''})]
 if(!solo)sockets.push(connect({code:sockets[0].auth.code,wallet:''}))
 const r=rooms.get(sockets[0].auth.code)
 const send=(i,input)=>sockets[i].input({run:r.run,...(typeof input==='string'?{k:input}:{k:'',...input})})
 function step(k='',peer=''){
  send(0,k);if(!solo)send(1,peer)
  now+=1000/hz+.00001;host.advance()
  if(!solo&&sockets[0].state)assert.deepEqual(sockets[0].state,sockets[1].state)
  assert(!r.paused)
 }
 function wait(n,k='',peer=''){for(let i=0;i<n;i++)step(k,peer)}
 function walk(q,i=0){
  const p=r.players[i]
  for(let n=0;n<100&&dist(p,q)>.001;n++){
   const scale=Math.min(5,1/dist(p,q)),input={vector:[(q.x-p.x)*scale,(q.s-p.s)*scale]}
   step(i?'':input,i?input:'')
  }
  assert(dist(p,q)<.001,'blocked while walking '+JSON.stringify([at(p.x,p.s),q]))
 }
 wait(2)
 return {r,step,wait,walk,send,sockets,p:r.players[0],q:r.players[1],
  prop:kind=>r.objects.find(o=>o.kind===kind),coach:r.citizens.find(o=>o.role==='coach')}
}

function timed(sim,target,kind){
 const {r,p,step,wait}=sim
 const pos=at(target.x,target.s),startOpen=target.open
 step('x')
 const h=p.touch
 assert.equal(h.kind,kind);assert.equal(h.target,target.kind||target.role)
 wait(8,'x')
 assert(!h.result);assert.equal(dist(target,pos),0);assert.equal(target.open,startOpen)
 step('x')
 assert.equal(h.result,'contact')
 assert(h.contactAt-h.t>=.27&&h.contactAt-h.t<.27+1/hz)
 assert.equal(r.handCue.t,h.contactAt)
 assert.equal(r.handCue.kind,h.target)
 console.log('contact',h.target,'after',Number((h.contactAt-h.t).toFixed(3)),'seconds')
}
function props(){
 const sim=start(false),{step,wait,walk,p,q,prop,r,sockets}=sim
 const cooler=prop('cooler'),cart=prop('cart')
 walk(at(cooler.x+1.29,cooler.s))
 walk(at(cart.x-1.51,cart.s),1)
 const a=at(cooler.x,cooler.s),b=at(cart.x,cart.s)
 step('x','x')
 assert.equal(p.touch.target,'cooler');assert.equal(q.touch.target,'cart')
 wait(8,'x','x')
 assert(!p.touch.result&&!q.touch.result);assert.equal(dist(cooler,a)+dist(cart,b),0)
 step('x','x')
 assert.equal(p.touch.result,'contact');assert.equal(q.touch.result,'contact')
 assert.equal(p.touch.contactAt,q.touch.contactAt)
 assert(cooler.vx<0&&cart.vx>0)
 wait(3,'x','x')
 assert(sockets[1].state.players.every(x=>x.touch?.result==='contact'))
 const cue=r.handCue.t
 wait(50,'x','x')
 assert(!p.touch&&!q.touch);assert.equal(r.handCue.t,cue)
 assert(dist(cooler,a)>.5&&dist(cart,b)>.3)
 assert.equal(Math.hypot(cooler.vx,cooler.vs,cart.vx,cart.vs),0)
 console.log('co-op prop displacement',dist(cooler,a),dist(cart,b),'held inputs did not repeat')
}
function coach(){
 const sim=start(),{p,coach:c,walk,wait,step,r}=sim
 walk(at(c.x+.98,c.s))
 timed(sim,c,'spar')
 assert.equal(c.reaction.kind,'stagger');assert.equal(p.sparred,1)
 const x=p.x
 wait(21);assert(!c.touch);assert(!p.reaction)
 wait(2);assert.equal(c.touch.kind,'spar')
 wait(9);assert.equal(c.touch.result,'contact');assert.equal(p.guard,75)
 assert.equal(p.reaction.kind,'stagger')
 wait(16);assert(!p.slide);assert(p.x>x+.2)
 step('d');assert(p.moving)
 console.log('coach counter, stagger, returned control',r.t.toFixed(2))
 for(let i=2;i<=4;i++){
  wait(36)
  walk(at(c.x+.98,c.s))
  timed(sim,c,'spar')
  wait(32)
  assert.equal(p.sparred,i)
  assert.equal(p.guard,i===4?100:100-25*i)
 }
 assert.equal(p.reaction.kind,'defeat');assert(p.down>2.8)
 const rest=at(p.x,p.s)
 wait(80,'dx');assert(p.down>0&&!p.touch&&!p.moving);assert.equal(dist(rest,p),0)
 wait(12);assert.equal(p.down,0);assert.equal(p.reaction.kind,'relief')
 step('d');assert(p.moving)
 console.log('guard reset and three-second recovery after fourth exchange')
}
function door(){
 const sim=start(false),{walk,step,p,wait,prop}=sim
 walk(at(2,48));walk(at(10,48));walk(kioskPoint(-1.1,.56));walk(kioskPoint(-.8,.56))
 const leaf=prop('door')
 timed(sim,leaf,'reach')
 wait(22);assert.equal(leaf.goal,1)
 assert(leaf.open>0&&leaf.open<1,'door should yield to a player in its swing')
 wait(10,'a');wait(25);assert.equal(leaf.open,1)
 walk(kioskPoint(-.56,.80));walk(kioskPoint(-.56,.72))
 timed(sim,leaf,'reach')
 wait(18);assert.equal(leaf.goal,0);walk(kioskPoint(.65,.58));wait(26);assert.equal(leaf.open,0)
 console.log('door opened after obstruction cleared, then closed')
 walk(kioskPoint(.72,2.94));walk(kioskPoint(-.68,2.84));walk(kioskPoint(-.59,1.95))
 step('x');assert.equal(p.touch.kind,'miss')
 wait(13);assert.equal(p.touch.result,'miss');assert.equal(leaf.goal,0)
 console.log('solid kiosk jamb blocks a reach within range')
}
function occlusion(){
 const {p,q,walk,step,wait,prop,r}=start(false)
 const o=prop('cooler'),origin=at(o.x,o.s)
 walk(at(o.x+1.61,o.s))
 walk(at(5,47),1);walk(at(o.x+.818,47),1);walk(at(o.x+.818,o.s-.36),1)
 step('x')
 assert.equal(p.touch.target,'cooler')
 wait(2,'','w')
 assert(dist(q,o)<.9)
 wait(7);assert.equal(p.touch.result,'miss')
 wait(16);assert(!p.touch)
 step('x');assert.equal(p.touch.kind,'miss')
 wait(25);assert(!r.handCue);assert.equal(dist(origin,o),0)
 console.log('partner blocked target during wind-up and before a second attempt')
}
function miss(){
 const {p,r,wait,step,send}=start()
 send(0,'x');send(0,'')
 step()
 assert.equal(p.touch.kind,'miss')
 const t=p.touch.t
 for(let i=0;i<20;i++)step(i%2?'x':'')
 assert.equal(p.touch.t,t);assert.equal(p.touch.result,'miss')
 wait(6);assert(!p.touch&&!r.handCue)
 step('x');assert(p.touch.t>t)
 console.log('between-tick tap, miss, recovery lockout and rearm')
}
try{
 Date.now=()=>now
 miss();props();coach();door();occlusion()
}finally{Date.now=original}
