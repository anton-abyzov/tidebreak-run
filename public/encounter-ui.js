import {canStartCircuit,onBeach} from './challenge.js'
const $=id=>document.getElementById(id)
function text(id,value){if($(id).textContent!==value)$(id).textContent=value}
export function encounterUI(r,p,pad){
 const j=r.challenge,active=j?.phase==='active',walk=!p.seat&&!p.board&&!p.down
 const controller=pad?'L2 + ↑':'N',manual=pad?'Circle':'X'
 const names={cart:'Push cart',cooler:'Push cooler',door:'Swing door',coach:'Spar with coach'}
 const canStart=walk&&canStartCircuit(r,p)
 $('circuit').hidden=!canStart&&!active
 text('circuit',active?'End drill':'Neon Circuit')
 $('hands').hidden=!walk||active
 text('hands',p.near?names[p.near]:'Reach')
 for(const id of ['cycle','orb','project'])$(id).hidden=!walk||!active
 if(walk){
  if(canStart&&!active&&p.s<=204)text('hint',pad?'Circle contact · L2 + ↑ Neon Circuit · Options help':'X contact · N Neon Circuit · H controls')
  if(!active&&onBeach(p))text('hint',pad?'Beach park · Cross at the low rail to return':'Beach park · Jump at the low rail to return')
  if(!active&&p.vault){
   text('task',p.vault.kind==='rail'?'Over the rail':'Clear the obstacle')
   text('hint',p.jump<.78?'Keep moving to run on landing':'Landing')
   text('gear','Free roam')
  }else if(!active&&p.vaultHint){
   const key=pad?'Cross':matchMedia('(pointer:coarse)').matches?'Jump':'J'
   text('hint',key+'  ·  '+(p.vaultHint==='rail'?'Vault rail':'Clear obstacle')+'   /   Hold direction to run on')
  }
  if(p.near&&!active&&!p.vault){
   text('task',names[p.near]+'  ·  '+manual)
   text('hint',p.near==='coach'?'Practice only  /  Step back to dodge the reply':'Press once, then let the movement finish')
   if(p.near==='coach')text('gear','Balance  '+(p.guard??100)+'%')
  }
  if(p.touch?.result==='miss')text('flash','Out of reach')
  if(p.touch?.result==='contact'&&p.touch.kind==='spar')text('flash','Contact  ·  Step back')
  if(!active&&(p.aim||r.t-(p.shot??-5)<1.2||p.charge>0)){
   text('gear',(p.mode===1?'Pulse':'Scatter')+'   /   '+Math.round(p.energy)+'%')
   text('hint',(pad?'R2 project · L1 / R1 select · L2 + Circle orb':'F project · 1 / 2 select · B orb')+(canStart?'  ·  '+controller+' drill':''))
  }
 }
 if(active&&walk){
  const flying=j.drones.filter(d=>d.hp>0)
  text('phase','NEON CIRCUIT   /   '+(3-flying.length)+' OF 3')
  text('task',p.lock!=null?'Beacon '+(p.lock+1)+'   ·   '+j.drones[p.lock].hp+'%':'Find a clear line')
  text('hint',pad?'L2 aim · L2 + R3 next · R2 pulse · L2 + Circle orb':'Shift aim · T next · F pulse · B orb · 1 / 2 switch')
  text('gear',(p.charge>0?'Charging':p.mode===2?'Scatter':'Pulse')+'   /   '+Math.ceil(p.energy)+'%')
  text('time',Math.max(0,Math.ceil(48-r.t+j.start))+'s')
  text('pot','SHIELD '+p.hp+'%')
  $('mode').hidden=$('charge').hidden=false
  $('mode').dataset.k=p.mode===1?'2':'1';text('mode',p.mode===1?'Scatter':'Pulse')
  text('charge','Refill')
  if(p.energy<32&&!p.charge)text('flash',(pad?'Square':'R')+'   /   Recharge')
  else if(p.reaction?.kind==='flinch'&&r.t-p.reaction.t<.64)text('flash','Move or jump to dodge')
 }else if(j&&!active&&r.t-j.done<3.8&&!p.seat){
  text('phase','NEON CIRCUIT')
  text('task',j.phase==='won'?'All clear'+(p.circuitHits?'   /   +250 CR':''):j.phase==='lost'?'Training complete':'Drill stopped')
  text('hint',controller+' replay   ·   No entry fee')
 }
 if(p.down){
  text('task','Recovering   ·   '+Math.ceil(p.down)+' s')
  text('hint','Stand by   /   Your credits are safe')
  text('gear','Regaining balance')
  $('action').hidden=true
 }
 const q=r.response
 if(q&&p.seat){
  const stop=pad?'L2':'S'
  const state={
   warning:['Patrol contact','Slow down and stop  ·  '+stop],
   pursuit:['Pull over','Brake with '+stop+' and stop near the cruiser'],
   stop:['Officer approaching','Keep the coupe still'],
   arrest:['Detained','Release follows automatically  ·  No fine'],
   release:['Cleared','Returning to the street']
  }[q.phase]
  text('phase','BISCAYNE PATROL')
  text('task',state[0]);text('hint',p===r.players[r.driver]?state[1]:'Stay with your driver')
  text('flash',q.phase==='arrest'?'Release in '+Math.max(1,Math.ceil(q.until-r.t))+' s':'')
  $('job').hidden=$('charge').hidden=true
  if(q.phase==='arrest'||q.phase==='release'){
   $('gas').hidden=$('brake').hidden=$('action').hidden=true
   text('gear',q.phase==='arrest'?'Wait for release':'All clear')
  }
 }
 if(p.seat&&r.t-r.released<2.1)text('flash','Released  ·  Back on Ocean Drive')
}
