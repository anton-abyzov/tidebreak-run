// Focused, deterministic checks of the same movement primitives used by the host.
import assert from 'node:assert/strict'
import {lane} from './public/course.js'
import {surfaceHeight,dockEnd,dockMouth,fixtures,outerRail} from './public/curbs.js'
import {lawn,parkHeight,parkLimit,parkSolids,shoreEdges,shoreLevels,tide} from './public/terrain.js'
import {fixtureLayout,kioskPoint,kioskPosts} from './public/fixture-layout.js'
import {pavements,props} from './public/traffic.js'
import {hardClear,clearPoint,sweep,vaultPlan,advanceVault,separate,reserved} from './public/traverse.js'

const rail=outerRail+.125,dt=1/30
const room=()=>({t:0,players:[],citizens:[],objects:structuredClone(fixtureLayout),ride:{broken:{}}})
const street=(s,d)=>({s,x:lane(s)+d})
const offset=p=>p.x-lane(p.s)
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' differs from '+b)
const r=room()
function walk(p,dx,ds,cars=[]){
 assert(clearPoint(r,p,p,cars),'Bad start '+JSON.stringify(p))
 sweep(r,p,dx,ds,cars)
 assert(clearPoint(r,p,p,cars),'Unsafe stop '+JSON.stringify(p))
 return p
}
function transfer(p,v){
 assert(v&&[v.hx,v.hs,v.a,v.top,v.ex,v.es].every(Number.isFinite))
 assert(reserved(v,p)&&reserved(v,{x:v.ex,s:v.es}))
 p.vault=v
 const start=r.t
 let previous=0
 for(let n=0;n<60&&p.vault;n++){
  const before={...p}
  advanceVault(r,p,[],dt);r.t+=dt
  assert(Math.hypot(p.x-before.x,p.s-before.s)<.35,'Jump discontinuity')
  if(p.vault)assert(p.jump>previous&&p.jump<1)
  previous=p.jump
 }
 close(r.t-start,v.duration);close(p.x,v.ex);close(p.s,v.es)
 assert(!p.vault&&!p.jump&&clearPoint(r,p,p,[]))
}

// Every rail chord and seam remains solid on both sides of the road.
for(let i=0;i<80;i++)for(const side of [-1,1]){
 const s=25+2.5*i,a=lane(s),b=lane(s+2.5)
 for(let j=0;j<=25;j++){
  const q={x:a+(b-a)*j/25+side*rail,s:s+j/10}
  assert(!hardClear(r,q),'Gap at '+q.s+' on side '+side)
 }
}
// Straight, slanted and exact shared endpoints of 2.5 m spans.
for(const s of [25.59,27.5,37.5,38.73,40,72.5,110,143,175,207.5,224.1]){
 for(const sign of [1,-1]){
  const p=walk(street(s,rail-sign*.95),sign*.75,0)
  assert(sign*(rail-offset(p))>.5)
  assert(!vaultPlan(r,p,-sign,0,[]))
  const v=vaultPlan(r,p,sign,0,[])
  assert.equal(v?.kind,'rail','rail at '+s+', direction '+sign)
  transfer(p,v)
  assert(sign*(offset(p)-rail)>.9)
 }
}
console.log('PASS two-way rail spans, seams, bends, both ends')

for(const side of [-1,1]){
 const p=walk(street(31,0),side*32,-17)
 assert(p.s>=25.59&&Math.abs(offset(p))<rail-.5)
 assert(!hardClear(r,street(25.589,side*10)))
 const wall=walk(street(38.73,side*11.5),side*40,0)
 assert(Math.abs(offset(wall))<rail-.5)
 if(side<0)assert(!vaultPlan(r,wall,-1,0,[]))
 const dock=walk(street(224,side*10.5),0,32)
 close(dock.s,dockEnd,.001)
 assert(Math.abs(walk(dock,side*22,0).x)<=11.75)
}
const corner=walk(street(27,0),0,-20)
close(corner.s,25.59)
walk(corner,30,0)
close(corner.s,25.59);close(corner.x,12.42,.002)
assert.equal(vaultPlan(r,corner,1,0,[])?.kind,'rail')
const diagonal=walk(street(38,12.3),1.8,2)
assert(diagonal.s>39&&offset(diagonal)<rail-.5)
assert(walk(street(224,0),0,20).s<=225)
assert(walk(street(223,17),0,20).s<dockMouth)
assert(walk(street(38.73,16),-34,0).x>lane(38.73)+rail+.5)
for(let s=26;s<224;s+=.5){
 const p=walk({x:parkLimit(s)-.5,s},13,0)
 assert(p.x<=parkLimit(p.s)&&p.x<tide(p.s))
 assert(!hardClear(r,{x:parkLimit(s)+.001,s}))
}
console.log('PASS high-speed sweeps, diagonal slide, bank, dock and sand boundaries')

const q=street(38.73,12.25),v=vaultPlan(r,q,1,0,[]),landing={x:v.ex,s:v.es}
for(const field of ['players','citizens','objects']){
 const scene=room()
 scene[field].push({...landing,radius:.4})
 assert(!vaultPlan(scene,q,1,0,[]),field+' must block transfer')
}
const reservedRoom=room()
reservedRoom.players.push({...q,vault:v})
assert(!clearPoint(reservedRoom,landing,{x:landing.x+2,s:landing.s},[]))
const moving={...landing,a:0,vx:-5,vs:0}
assert(!vaultPlan(r,q,1,0,[moving]))
q.vault=v
for(let i=0;i<10;i++){advanceVault(r,q,[],dt);r.t+=dt}
assert(q.jump>.25&&q.x>v.x)
advanceVault(r,q,[moving],dt)
assert(!q.jump&&!q.vault&&clearPoint(r,q,q,[moving]))
close(q.x,v.x);close(q.s,v.s)
const car={...street(50,0),a:.65,vx:1,vs:3},runner=street(50,0)
assert(!clearPoint(r,runner,runner,[car])&&separate(r,runner,[car]))
assert(clearPoint(r,runner,runner,[car])&&runner.reaction.kind==='stagger')
const cx=Math.cos(car.a),cs=-Math.sin(car.a)
const stop=walk({x:car.x-4*cx,s:car.s-4*cs},18*cx,18*cs,[car])
close(Math.hypot(stop.x-car.x,stop.s-car.s),.99+.39,.001)
console.log('PASS occupied landings, in-flight abort and moving car separation')

for(const o of [...parkSolids,...kioskPosts,...fixtures.filter(o=>!['car','bed','bench'].includes(o.kind))])
 assert(!hardClear(r,o),o.kind+' collider absent at '+o.s)
const opening=kioskPoint(0,.54)
assert(hardClear(r,opening)&&!clearPoint(r,opening,opening,[]))
const open=room();open.objects[2].open=1
assert(clearPoint(open,opening,opening,[]))
for(const o of r.objects)assert(!clearPoint(r,o,o,[]))
for(const kind of ['cone','drum','sign']){
 const o=props.find(o=>o.kind===kind),p={x:o.x-.94,s:o.s}
 assert(!hardClear(r,o)&&walk({...p},2,0).x<o.x)
 const plan=vaultPlan(r,p,1,0,[])
 if(kind==='sign')assert(!plan)
 else{assert.equal(plan?.kind,'prop');transfer(p,plan)}
 const scene=room();scene.ride.broken[props.indexOf(o)]={time:1}
 assert(hardClear(scene,o)&&!vaultPlan(scene,{x:o.x-.94,s:o.s},1,0,[]))
}
// The first planter has a blocked landing. The next one has a clear apron.
const [blocked,bed]=pavements[0].beds,p=street(bed,-9.1)
assert(!hardClear(r,street(blocked,-11.49)))
assert(!vaultPlan(r,street(blocked,-9.1),-1,0,[]))
assert(!hardClear(r,street(bed,-10.22)))
const plan=vaultPlan(r,p,-1,0,[])
assert.equal(plan?.kind,'bed');transfer(p,plan)
console.log('PASS solid fixtures, hinged kiosk, low props, tall signs and planter')

let maxStep=0
for(let s=25.625;s<=224.5;s+=.125){
 const x=lawn(s)
 close(surfaceHeight(x,s),.401)
 maxStep=Math.max(maxStep,Math.abs(surfaceHeight(x-1e-6,s)-surfaceHeight(x+1e-6,s)))
 close(surfaceHeight(x+1e-6,s),parkHeight(x+1e-6,s))
 if(Number.isInteger(2*s))for(const [i,edge] of shoreEdges.entries()){
  close(parkHeight(edge(s),s),shoreLevels[i])
  close(parkHeight(edge(s),s-1e-6),parkHeight(edge(s),s+1e-6))
 }
}
assert(maxStep<.0001,'Height discontinuity at lawn')
console.log('PASS shore bands and half-metre knots, max lawn step (m)',maxStep)
