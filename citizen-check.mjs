// Exercise the authoritative street tick with the same patrol and traffic solver
// as a hosted room. No display, timers, networking or local data required.
import assert from 'node:assert/strict'
import {ensureCitizens,guideResponse,stepCitizens,coachSpot} from './public/citizens.js'
import {parkedUnit,advancePatrol,patrolBlocksWalker} from './public/patrol.js'
import {parkedBodies,stepTraffic} from './public/impact.js'
import {lane} from './public/course.js'
import {fixtures,outerRail} from './public/curbs.js'
import {fixtureLayout,kioskPosts} from './public/fixture-layout.js'
const dt=1/30
const dist=(p,q)=>Math.hypot(p.x-q.x,p.s-q.s)
const clone=r=>JSON.parse(JSON.stringify(r))
function room(){
 const r={t:0,roam:true,driver:0,stage:'drive',players:[{seat:true,bank:490},{seat:true,bank:110}],
  ride:{x:lane(52),s:52,a:0,v:0,vx:0,vs:0},patrol:parkedUnit(0),
  objects:clone(fixtureLayout),bursts:[]}
 ensureCitizens(r)
 return r
}
function tick(r){
 r.t+=dt
 if(!guideResponse(r,dt))advancePatrol(r,dt)
 r.approach={vx:r.ride.vx,vs:r.ride.vs}
 stepTraffic(r,dt)
 return stepCitizens(r,dt)
}
function hit(sign=-1,velocity=8){
 const r=room(),u=r.patrol,sn=Math.sin(u.a),cs=Math.cos(u.a)
 Object.assign(r.ride,{x:u.x+sign*4.75*sn,s:u.s+sign*4.75*cs,a:u.a,
  v:-sign*velocity,vx:-sign*velocity*sn,vs:-sign*velocity*cs})
 return r
}
function yieldCar(r){
 Object.assign(r.ride,{v:0,vx:0,vs:0,yaw:0})
}
{
 const r=room(),walkers=r.citizens.slice(0,8),coach=r.citizens[9]
 const extents=walkers.map(p=>[p.s,p.s])
 const obstacles=[...fixtures.filter(f=>f.kind!=='car'),...kioskPosts]
 const cars=parkedBodies(r)
 assert.equal(coach.role,'coach');assert.equal(dist(coach,coachSpot),0)
 coach.action='training'
 for(let i=0;i<2400;i++){
  const prior=walkers.map(p=>({x:p.x,s:p.s}))
  r.objects[2].open=(1+Math.sin(r.t))/2
  tick(r)
  assert(!r.response&&!r.citizens[8].moving&&r.citizens[8].hidden)
  for(const p of walkers){
   const edge=Math.abs(p.x-lane(p.s))
   assert(edge>=8.62&&edge<outerRail-.37&&p.s>=25.5&&p.s<224.35)
   assert(!obstacles.some(f=>dist(p,f)<f.radius+.36))
   assert(!cars.some(c=>patrolBlocksWalker(c,p)))
   assert(dist(prior[p.id],p)<.14)
   const e=extents[p.id]
   e[0]=Math.min(p.s,e[0]);e[1]=Math.max(p.s,e[1])
  }
 }
 assert.equal(coach.action,'training')
 assert(extents.every(([low,high])=>high-low>10))
 console.log('PASS 80 seconds idle, no incidents, eight walker spans (m)',extents.map(([a,b])=>+(b-a).toFixed(1)))
}
{
 const r=room(),p=r.citizens[0]
 r.bursts.push({id:1,kind:'orb',t:dt,x:p.x-.5,s:p.s,y:.3})
 tick(r)
 assert.equal(p.action,'stagger')
 const source={...p.reaction},actions=new Set()
 for(let i=0;i<48;i++){tick(r);actions.add(p.action)}
 assert(actions.has('avoid')&&actions.has('recover')&&actions.has('walk'))
 assert(!p.reaction&&dist(source,p)>.5)
 r.bursts.push({id:2,kind:'pulse',t:r.t+dt,fromX:p.x-5,fromS:p.s+2,fromY:1,x:p.x+6,s:p.s+2,y:1})
 tick(r);assert.equal(p.action,'brace')
 const q=r.citizens[3]
 Object.assign(r.ride,{x:q.x,s:q.s-5,a:0,v:10,vx:0,vs:10})
 tick(r);assert.equal(q.reaction?.kind,'brace')
 assert.deepEqual(r.players.map(p=>p.bank),[490,110])
 console.log('PASS energy path, orb stagger, escape, recovery, moving vehicle anticipation, coach ownership')
}
{
 for(const sign of [-1,1]){
  const r=hit(sign)
  tick(r);assert.equal(r.response?.phase,'warning')
  const phases=[r.response.phase]
  let saved,restored,returns=0,approach=0
  for(let n=0;n<480;n++){
   yieldCar(r)
   if(tick(r))returns++
   const state=r.response?.phase
   if(state&&state!==phases.at(-1))phases.push(state)
   if(state==='stop'){
    const officer=r.citizens[8]
    assert(!officer.hidden&&!patrolBlocksWalker(r.patrol,officer)&&!patrolBlocksWalker(r.ride,officer))
    if(officer.moving)approach+=officer.speed*dt
    if(!saved){saved=clone(r);restored=clone(saved)}
   }
   if(state==='arrest')assert(dist(r.citizens[8],r.ride)<2.35)
  }
  assert(approach>1)
  assert.deepEqual(phases,['warning','pursuit','stop','arrest','release'])
  assert.equal(returns,1);assert(!r.response&&r.citizens[8].hidden)
  assert.deepEqual(r.players.map(p=>p.bank),[490,110])
  let replayed=0
  for(let i=0;i<350;i++){yieldCar(restored);if(tick(restored))replayed++}
  assert.equal(replayed,1)
  console.log('PASS',sign>0?'reverse':'forward',phases.join(' → '),'walk',+approach.toFixed(2),'m, restored and released exactly once')
 }
}
{
 const light=hit(-1,3.5);tick(light);assert(!light.response)
 const parked=hit()
 tick(parked);parked.response=null
 parked.approach={vx:0,vs:0};stepCitizens(parked,dt);assert(!parked.response)
 for(const kind of ['film','water','exit','heist']){
  const r=hit()
  if(kind==='heist'){r.roam=false;assert(!stepCitizens(r,dt));continue}
  tick(r);assert(r.response)
  if(kind==='film')r.job={status:'rolling'}
  if(kind==='water')r.ride.water=true
  if(kind==='exit')r.players[0].board={kind:'exit'}
  assert(!guideResponse(r,dt));assert(!stepCitizens(r,dt));assert(!r.response)
 }
 console.log('PASS low-speed contact, idle, film job, water, driver exit and heist exemptions')
}
for(const dir of [-1,1]){
 const r=hit(),u=r.patrol,c=r.ride
 tick(r)
 const start=c.s,from=u.s
 let traveled=0,releases=0
 for(let i=0;i<720;i++){
  // A moving target traverses a bend before yielding. Keep both seats in
  // the car and give the officer a stationary window for the final approach.
  const s=start+dir*Math.min(r.t,6)*9
  Object.assign(c,{s,x:lane(s),a:Math.atan(lane(s+.5)-lane(s-.5)),vs:r.t<6?dir*9:0,vx:0})
  if(tick(r))releases++
  if(r.response?.phase==='pursuit')traveled=Math.max(traveled,Math.abs(u.s-from))
  if(r.t<6)assert(!['stop','arrest','release'].includes(r.response?.phase))
 }
 assert(traveled>30)
 assert.equal(releases,1)
 console.log('PASS moving pursuit, driver yields after bend, direction',dir,'patrol travel',+traveled.toFixed(2))
}
