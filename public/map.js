import {path,dune,parkLimit} from './terrain.js'
import {marks,names,point} from './relay.js'
import {lane,gates} from './course.js'

const $=id=>document.getElementById(id)
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const routeName={gallery:'Gallery',atrium:'Atrium'}
const xy=(x,s)=>[184+x,458-s]
const line=points=>points.map(a=>xy(...a).join(',')).join(' ')
const road=Array.from({length:101},(_,i)=>[lane(26+2*i),26+2*i])
const building=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" fill="#bdc2ad" stroke="#e9e2ca" stroke-width="2"/>'
function chart(){
 const city=[]
 for(let row=0;row<8;row++){
  const y=239+row*33
  const x=lane(458-y)+151
  for(let i=0;i<4;i++){
   const left=x-36*(i+1)
   city.push(building(left,y,30,12),building(left,y+14,20+(i%3)*4,11))
  }
  city.push(building(x+1,y,13,25))
 }
 const gate=gates.map(([s,x],i)=>'<g transform="translate('+xy(x,s)+')"><circle id="buoy'+i+'" r="10" fill="#132d3a" stroke="#ffe08c" stroke-width="2"/><text x="17" y="4">G'+(i+1)+'</text></g>').join('')
 return `<svg viewBox="0 0 370 510" role="img" aria-label="Waterfront district from Tide Bank north to the four gates">
 <defs>
 <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#f8fcff" opacity=".13"/></pattern>
 <linearGradient id="ocean" x2="1" y2=".25"><stop stop-color="#398c9a"/><stop offset="1" stop-color="#125072"/></linearGradient>
 </defs>
 <path fill="url(#ocean)" d="M0 0H370V510H0Z"/>
 <path fill="#73c8bd" d="M0 0H107L129 72 88 133 142 218 235 216 247 272 232 357 256 510H0Z"/>
 <path fill="#efdfbd" d="M0 0H101L118 72 77 133 133 224 224 224 239 275 221 358 246 510H0Z"/>
 <path fill="#92b59a" d="M0 0H95L112 72 71 133 128 231 217 231 233 275 215 358 239 510H0Z"/>
 <path fill="#eee6cf" d="M0 229H185V510H0Z"/>
 <path fill="#9cc3a1" d="M302 37L363 14 396 91 327 134 287 85Z" stroke="#7ac4bb" stroke-width="7"/>
 <path stroke="#f2f0e2" stroke-width="4" fill="none" d="M0 28H76L94 72 45 139 111 235M18 0V224M0 83H85M0 176H69M271 0V65L370 130"/>
 ${city.join('')}
 <path d="M0 0H370V510H0Z" fill="url(#grid)"/>
 <polygon points="${line([...road.map(([,s])=>[dune(s),s]),...road.map(([,s])=>[parkLimit(s),s]).reverse()])}" fill="#efdfbd"/>
 <polyline points="${line(road.map(([,s])=>[path(s)+1.3,s]))}" stroke="#ffedc6" stroke-width="2.6" fill="none"/>
 <polyline points="${line(road.map(([x,s])=>[x+13.025,s]))}" stroke="#1a6559" stroke-dasharray="3 2" stroke-width="1.5" fill="none"/>
 <polyline points="${line(road)}" stroke="#fcf7df"  stroke-width="21" fill="none"/>
 <polyline points="${line(road)}" stroke="#526778" stroke-width="15" fill="none"/>
 <polyline id="roadPath" points="${line([[0,-14],[0,12],...road])}" stroke="#ff6c48" stroke-width="4" fill="none"/>
 <polyline id="seaPath" points="${line([[0,226],...gates.map(([s,x])=>[x,s])])}" stroke="#ffdf92" stroke-width="3" stroke-dasharray="5 5" fill="none"/>
 <g class="waterLabels">${gate}<text x="259" y="172">BISCAYNE</text><text x="281" y="188">BAY</text>
 <path d="M337 65l7 -23 7 23 -7 -4z" fill="#fff"/><text x="339" y="35">N</text></g>
 <g class="landLabels"><text x="21" y="468">Tide Bank</text><text x="18" y="360">Ocean Drive</text><text x="18" y="255">Marina</text></g>
 <g fill="#122d38" stroke="#fff1d8" stroke-width="2"><rect x="175" y="453" width="18" height="19" rx="3"/><path d="M173.5 222.5V232H194.5V222.5" fill="none" stroke-width="3.6"/></g>
 <g id="relayMarks" style="display:none">${marks.map((station,i)=>'<g transform="translate('+xy(lane(station),station)+')"><circle r="6" id="mark'+i+'" fill="#ffdb89"/><text x="21" y="4">'+names[i]+'</text></g>').join('')}</g>
 <g id="streetPlaces" style="display:none"><g fill="#092b36" stroke-width="2.4"><circle cx="173.35" cy="440.12" r="4" stroke="#ff9479"/><circle cx="194.65" cy="440.12" r="4" stroke="#68ffeb"/></g><text x="161" y="445" text-anchor="end">Gallery</text><text x="207" y="445">Atrium</text><g id="coachPin"><circle fill="#ffdc6f" r="3"/><text text-anchor="end" x="-12" y="4">Sparring</text></g><g id="kioskPin"><circle fill="#93ffe7" r="3"/><text x="13" y="4">Kiosk</text></g></g>
 <circle id="mapPatrol" style="display:none" r="5" fill="#2d56c8" stroke="#ff776d" stroke-width="3"/>
 <circle id="mapTarget" r="11" fill="none" stroke="#ffd96d" stroke-width="3"/>
 <circle id="mapPartner" r="5" fill="#ffd56b" stroke="#0f2a38" stroke-width="2"/>
 <g id="mapMe"><circle r="13" fill="#051c30" opacity=".48"/><path fill="#69ffe9" stroke="#0c2632" stroke-width="2" d="M0 -11L9 9 0 5 -9 9Z"/></g>
 <path d="M268 475v5h50v-5" stroke="white" fill="none" stroke-width="2"/><text x="277" y="469" fill="white">50 m</text>
 </svg>`
}
export function installMap(read,seat,reset){
 const panel=$('districtMap')
 $('chart').innerHTML=chart()
 let choice='gallery',run='',last=0
 function select(name){
  choice=name
  for(const key of Object.keys(routeName))$(key).setAttribute('aria-pressed',String(key===name))
  if(read())update(read(),true)
 }
 function close(){panel.close();$('openMap').blur()}
 $('closeMap').onclick=close
 $('openMap').onclick=()=>{
  if(panel.open)return close()
  if($('garage').open||!read()||!$('veil').hidden||$('guide').open)return
  reset();panel.showModal();update(read(),true)
 }
 for(const k of ['gallery','atrium'])$(k).onclick=()=>select(k)
 addEventListener('keydown',e=>{
  if(e.repeat||e.target.tagName==='INPUT')return
  if(e.code==='KeyM'&&!$('hud').hidden)$('openMap').click()
  if(!panel.open)return
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
   e.preventDefault();select(e.code==='ArrowLeft'?'gallery':'atrium')
  }else if(e.code==='Enter'){e.preventDefault();close()}
 })
 function update(r,force=false){
  if(run!==r.run){run=r.run;choice='gallery'}
  const entry=r.stage==='entry',e=r.entry||{},p=r.players[seat()]
  if(!p)return
  if(e.route)choice=e.route
  const x=choice==='gallery'?-4:4
  const distance=Math.hypot(p.x-x,p.s+7)
  const onPad=Math.abs(Math.abs(p.x)-4)**2+(p.s+7)**2<=4
  const pad=document.body.classList.contains('controller'),touch=!pad&&matchMedia('(pointer:coarse)').matches,action=pad?'Triangle':touch?'Unlock':'E'
  if(entry){
   const route=onPad?(p.x<0?'gallery':'atrium'):choice
   const near=onPad
   const name=routeName[e.route||route]
   text('phase','00   /   TIDE BANK PLAZA')
   text('task',e.open>0?'Entering '+name:e.release?'Release & hold again':e.progress>0?'Unlocking '+name:near?'Hold '+action+' · '+name:routeName[choice]+'  ·  '+Math.ceil(distance)+' m')
   text('hint',pad?'Left stick move · ↓ map · Triangle unlock':'WASD move · M map · Hold E on a ring · H help')
   text('gear',e.progress>0?Math.round(e.progress*100)+'%   /   '+name:route==='gallery'?'One seal':'Relay '+(e.step+1)+' / 2')
   text('action',e.release?'Release':'Unlock')
   text('flash',e.open>0?'Door open':e.release?'Release '+action:near&&e.progress>0?'Unlocking '+Math.round(e.progress*100)+'%':'')
  }
  if(!panel.open||(!force&&performance.now()-last<90))return
  last=performance.now()
  const ride=r.roam?p.seat:['drive','sail','won'].includes(r.stage),position=ride?r.ride:p
  const loc=(node,o)=>$(node).setAttribute('transform','translate('+xy(o.x,o.s)+') rotate('+(o.a||0)*180/Math.PI+')')
  loc('mapMe',position)
  const kiosk=r.objects?.find(o=>o.kind==='door'),coach=r.citizens?.find(o=>o.role==='coach')
  $('streetPlaces').style.display=r.roam&&!ride&&kiosk&&coach?'':'none'
  if(coach&&kiosk){
   loc('coachPin',{x:coach.x,s:coach.s});loc('kioskPin',{x:kiosk.x,s:kiosk.s})
  }
  const other=r.players[1-seat()]
  $('mapPartner').style.display=!other||other.ai&&r.roam||ride&&(!r.roam||other.seat)?'none':''
  document.querySelector('.legend span').hidden=!!(r.solo&&r.roam)
  if(other)loc('mapPartner',r.roam&&other.seat?r.ride:other)
  const [s,gx]=gates[Math.min(r.gate,3)]
  const j=r.job,active=j?.status==='rolling'
  $('relayMarks').style.display=active?'':'none'
  const cruiser=r.patrol||j?.patrol
  $('mapPatrol').style.display=cruiser?'':'none'
  if(cruiser){
   loc('mapPatrol',cruiser)
   $('mapPatrol').setAttribute('stroke',cruiser.lights===false?'#a3cedc':'#ff776d')
  }
  if(active)for(let i=0;i<3;i++)$('mark'+i).setAttribute('fill',i<j.index?'#49fbcf':'#ffdb89')
  const target=active?point(marks[j.index]):r.roam?r.ride:entry?{x,s:-7}:r.stage==='vault'?{x:seat()?2:-2,s:12}:r.stage==='exit'?r.ride:r.stage==='drive'?{x:0,s:226}:{x:gx,s}
  loc('mapTarget',target)
  $('mapTarget').style.display=r.roam&&ride&&!active?'none':''
  for(let i=0;i<4;i++)$('buoy'+i).setAttribute('fill',r.gate>i?'#49fbcf':'#132d3a')
  for(const id of ['seaPath','roadPath'])$(id).style.opacity=r.roam?'.16':'1'
  $('approaches').hidden=!entry
  for(const k of ['gallery','atrium']){
   $(k).setAttribute('aria-pressed',String(k===choice))
   $(k).disabled=!!e.route&&e.route!==k
  }
  $('plazaMe').setAttribute('transform','translate('+(150+p.x*15)+' '+(10+(-p.s-5)*8)+')')
  $('plazaWay').setAttribute('d','M'+(150+p.x*15)+' '+(10+(-p.s-5)*8)+' L'+(150+x*15)+' 26')
  text('mapTitle',r.roam?'Free roam':entry?'Choose a door':routeName[choice]+' route')
  text('mapGoal',entry?(choice==='gallery'?'West ring · Hold '+action+' once.':'East ring · Hold '+action+', release, then hold again.')+' Either player can unlock the door.':r.roam?r.ride.water?'Marina recovery · Free tow back to Ocean Drive':position.x>lane(position.s)+13.025?'Beach park · Face the low rail and tap '+(pad?'Cross':'J')+' to return.':position.s>202?r.breach?'Marina · Gate open. Walk out along either dock.':'Marina · Amber centre gives way at 45 km/h. Solid ends.':ride?'Follow Ocean Drive. Brake to a stop to exit.':'Gold ring · Coupe. Vault the low ocean rail with '+(pad?'Cross.':'J.'):$('task').textContent)
  text('mapProgress',r.roam?'Waterfront  /  '+Math.max(0,Math.round(position.s-24))+' m from the bank':(entry?'Plaza':r.stage==='vault'?'Bank':r.stage==='exit'?'Getaway':ride?'Waterfront':'Finish')+'   /   '+r.gate+' of 4 gates')
  text('mapKeys',touch?'Tap a door, then Resume':pad?'D-pad ← → select · Cross resume':'← → select · Enter or M resume')
  $('mapKeys').hidden=!entry
  if(active){
   text('mapTitle','Last Light')
   text('mapGoal',j.index===2?'Stop in the gold zone at Pier Cinema.':'Follow the road to '+names[j.index]+'. '+(j.patrol?'Patrol is following.':'Patrol joins at the first arch.'))
   text('mapProgress',Math.ceil(j.left)+' s  /  '+j.prize+' CR each')
   $('roadPath').style.opacity='1'
  }else if(r.roam&&ride&&!r.ride.water&&position.s<=202)text('mapGoal','Stop with everyone aboard. '+(pad?'R1':touch?'Tap Last Light':'Press 2')+' starts a 45-second film delivery. Up to 1,200 CR each.')

  if(r.roam&&!active&&!ride&&coach&&!r.ride.water&&Math.abs(position.s-coach.s)<9&&position.x<lane(position.s)+9)text('mapGoal','Spar with the coach on the west sidewalk. Swing the kiosk door on the east. '+(pad?'Circle':'X')+' within reach.')
  if(r.roam&&!active&&!ride&&position.s<80&&position.x<=lane(position.s)+13.025){
   text('mapTitle','Tide Bank · 16,000 CR each')
   text('mapGoal',position.s<25.59?'Meet at the lit door. Hold '+action+(position.x<0?' once.':', release, then hold again.'):'South on either sidewalk · '+(pad?'Cross':touch?'Jump':'J')+' over the low fence. West Gallery or east Atrium.')
  }
  $('routeProgress').value=r.roam?Math.max(0,(position.s-24)/202):entry?.1*(e.progress||0):r.stage==='vault'?.1+r.sync*.12:r.stage==='exit'?.23:r.stage==='drive'?.28+.32*(position.s-26)/200:.6+.1*r.gate
 }
 return {update,close:()=>{if(panel.open)close()}}
}
