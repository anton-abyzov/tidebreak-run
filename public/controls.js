// Keep the Web Gamepad API private to the page. No hardware names or serials.
export function controller(state,seat,change){
 const $=id=>document.getElementById(id),guide=$('guide'),menu=$('mapping')
 const names=['Cross · jump / boost','Circle · reach / orb with L2 / back','Square · recharge / straighten','Triangle · use','L1 · Pulse','R1 · Scatter / Surge / Last Light','L2 · aim / brake','R2 · gas / band','Share · map','Options · guide','L3 · garage','R3 · view / L2 next','Up · portrait / L2 Circuit','Down · map','Left · zoom in','Right · zoom out',null,'Touchpad · map','Run right','Run down','Look right','Look down']
 names.forEach((name,i)=>{if(name)menu.add(new Option(name,i))})
 let circle=''
 let rest=[],layout='',hat='',centers=[],active,previous=[],raw=[],saved={},defaults=[],profile='',learn=false,neutral=[],lastTime=0,lastUI=0
 const block=new Set(),activity=new Map()
 const set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
 const display=()=>{const k=+menu.value;set('feedback',names[k]+' → '+(saved[k]??defaults[k]??'unassigned'))}
 function cancel(){learn=false;set('learn','Learn');display()}
 function save(){
  cancel()
  try{localStorage[profile]=JSON.stringify(saved)}catch{set('feedback','Mapping active for this tab only.')}
 }
 menu.onchange=cancel
 $('learn').onclick=()=>{
  if(learn)return cancel()
  if(!active)return set('feedback','Press a button to connect first.')
  learn=true;set('learn','Cancel')
  set('feedback',+menu.value>=18?'Move the stick in the named direction.':'Press the new button or squeeze the trigger.')
 }
 $('calibrate').onclick=()=>{
  if(!active)return
  centers=neutral.slice()
  saved.center=centers;save();set('feedback','Center saved. Move the sticks to check the axes.')
 }
 $('restore').onclick=()=>{if(active){saved={};centers=[];save()}}
 guide.addEventListener('close',()=>{cancel();$('binding').open=false})
 function clear(){circle='';previous=[];raw=[];block.clear();change('')}
 addEventListener('blur',clear)
 function poll(){
  const now=performance.now(),dt=Math.min(.07,(now-lastTime)/1000);lastTime=now
  let pads=[]
  try{pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected&&p.buttons.length)}catch{}
  let pad=pads.find(p=>p.index===active?.index)||pads.find(p=>p.mapping==='standard')||pads[0]
  for(const p of pads){
   const b=p.buttons.map(x=>x.value>.35||x.pressed),old=activity.get(p.index)
   if(b.some((v,i)=>v&&!old?.b[i])||p.axes.some((v,i)=>old&&Math.abs(v-old.a[i])>.2))pad=p
   activity.set(p.index,{a:[...p.axes],b})
  }
  for(const i of activity.keys())if(!pads.some(p=>p.index===i))activity.delete(i)
  const standard=pad?.mapping==='standard',focused=!document.hidden&&document.hasFocus()
  const shape=pad?[pad.index,pad.mapping,pad.buttons.length,pad.axes.length].join('/'):''
  if(shape!==layout){
   layout=shape
   clear();active=pad;document.body.classList.toggle('controller',!!pad)
   if(pad){
    const n=pad.buttons.length,m=pad.axes.length
    profile='tb.pad.'+(standard?'standard':'raw')+'.'+n+'.'+m
    try{saved=JSON.parse(localStorage[profile]||'{}')||{}}catch{saved={}}
    // Raw PlayStation HID orders the face buttons from Square and puts RY after triggers.
    rest=[...pad.axes]
    const centered=i=>Math.abs(rest[i])<.45
    // A single POV axis rests beyond its -1..1 direction range. Paired hats rest at zero.
    hat=!standard&&m>=7&&Math.abs(rest.at(-1))>1.05?'pov':
     !standard&&m>=8&&centered(m-1)&&centered(m-2)?'paired':''
    const ps=!standard&&n>=14&&m>=6&&centered(5)&&(hat==='pov'||(!centered(3)&&!centered(4)))
    const look=[2,3,4,5].filter(i=>centered(i)&&!(hat==='paired'&&i>=m-2))
    defaults=Array.from({length:18},(_,i)=>'B'+i)
    if(ps)Object.assign(defaults,{0:'B1',1:'B2',2:'B0',3:'B3',12:null,13:null,14:null,15:null,17:'B13'})
    defaults.push('A0','A1',standard||ps?'A2':look[0]==null?'':'A'+look[0],standard?'A3':ps?'A5':look[1]==null?'':'A'+look[1])
    if(hat)for(let i=12;i<=15;i++)defaults[i]='H'+i
    neutral=[...pad.axes];centers=saved.center||[]
   }
   cancel()
  }
  const status=!focused?'Click the game to focus':!pad?'Press a controller button to connect':'Controller connected · '+(standard?'Standard':'Custom · check mapping')
  set('padStatus',status);set('padHome',status);$('focusHint').hidden=focused||!pad
  if(!pad||!focused){change('');set('telemetry','');return}
  const axes=pad.axes,buttons=pad.buttons.map((b,i)=>b.value>(raw[i]?.2:.35)||b.pressed&&b.value===0)
  const fresh=buttons.findIndex((v,i)=>v&&!raw[i])
  if(fresh>=0)dispatchEvent(new Event('controllerinput'))
  if(guide.open&&now-lastUI>55){
   set('telemetry','Buttons  '+(buttons.flatMap((v,i)=>v?['B'+i]:[]).join(' ')||'—')+'\nAxes  '+axes.map((v,i)=>'A'+i+' '+v.toFixed(2)).join('  '))
   lastUI=now
  }
  if(!learn)neutral=[...axes]
  if(learn){
   const k=+menu.value,i=axes.findIndex((v,j)=>Math.abs(v-neutral[j])>.68&&Math.abs(v)<=1)
   const axis=i<0?null:(axes[i]<neutral[i]?'-':'')+'A'+i
   const next=k>=18?axis:fresh>=0?'B'+fresh:k===6||k===7?axis:null
   if(next){
    const other=names.findIndex((n,j)=>n&&j!==k&&(saved[j]??defaults[j])?.replace('-','')===next.replace('-',''))
    if(other>=0)saved[other]=(other>=18)===(k>=18)?saved[k]??defaults[k]??'':''
    if(next.includes('A')){
     centers[i]=neutral[i];saved.center=centers
    }
    saved[k]=next;save()
   }
  }
  raw=buttons
  const binding=i=>saved[i]??defaults[i]
  const stick=i=>{
   const b=binding(i)
   if(!b||!b.includes('A'))return 0
   const j=+b.replace('-','').slice(1),v=axes[j]
   if(!Number.isFinite(v))return 0
   // Ignore off-centre raw axes until released or deliberately assigned.
   if(!standard&&centers[j]==null&&Math.abs(rest[j])>.45){
    if(Math.abs(v)>.18)return 0
    rest[j]=0
   }
   const delta=(v-(centers[j]||0))*(b[0]==='-'?-1:1)
   return Math.max(-1,Math.min(1,delta))
  }
  const directions=new Set()
  if(hat==='pov'){
   const v=axes.at(-1),d=Math.round((v+1)*3.5)
   if(d>=0&&d<=7&&Math.abs(v-(-1+2*d/7))<.06){
    if(d===7||d<2)directions.add(12)
    if(d>=3&&d<=5)directions.add(13)
    if(d>=5)directions.add(14)
    if(d>0&&d<=3)directions.add(15)
   }
  }else if(hat==='paired'){
   const x=axes.at(-2),y=axes.at(-1)
   if(Math.abs(x)>.65)directions.add(x<0?14:15)
   if(Math.abs(y)>.65)directions.add(y<0?12:13)
  }
  const held=names.map((n,i)=>{
   const b=binding(i)
   if(!n||i>=18||!b)return false
   if(b[0]==='B')return !!buttons[+b.slice(1)]
   if(b[0]==='H')return directions.has(+b.slice(1))
   return stick(i)>(previous[i]?.22:.4)
  })
  for(const i of block)if(!held[i])block.delete(i)
  const edge=i=>held[i]&&!previous[i]&&!block.has(i),down=i=>held[i]&&!block.has(i)
  const r=state(),map=edge(8)||edge(13)||edge(17),x=stick(18),y=stick(19)
  let keys='',modal=true,vector=null
  const shop=$('garage')
  if(shop.open){
   if(edge(1)||edge(9)||edge(10))$('pitClose').click()
   else if(edge(12)||edge(13)||edge(0))shop.dispatchEvent(new CustomEvent('pitpad',{detail:edge(12)?-1:edge(13)?1:0}))
  }else if(edge(10)&&r&&r.stage!=='lobby'&&!guide.open&&!$('districtMap').open&&$('veil').hidden)$('wallet').click()
  else if(guide.open&&$('binding').open){
   // Leave all buttons available to the tester until the setup panel closes.
  }else if(edge(9))$('help').click()
  else if(guide.open){
   if(edge(1))guide.close()
   else if(edge(3))$('street').click()
   else if(edge(2))$('menu').click()
   else if(Math.abs(y)>.18)guide.scrollTop+=y*dt*480
  }else if($('districtMap').open){
   if(edge(14))$('gallery').click()
   if(edge(15))$('atrium').click()
   if(map||edge(0)||edge(1))$('closeMap').click()
  }else if(map&&r&&r.stage!=='lobby')$('openMap').click()
  else if(!r){
   if(edge(0))$('solo').hidden?$('go').click():$('solo').click()
   else if(edge(2))$('go').click()
   else if(edge(1)&&!$('duo').hidden)$('duo').click()
   else if(edge(3))$('roam').hidden?$('street').click():$('roam').click()
  }else if(!$('veil').hidden){
   if(edge(0)&&!$('again').hidden)$('again').click()
   if(edge(1))$('leave').click()
  }else if(r.stage!=='lobby'){
   modal=false
   const ride=r.roam?r.players[seat()]?.seat:['drive','sail'].includes(r.stage)
   const len=ride?Math.abs(x):Math.hypot(x,y)
   if(len>.15){
    const gain=Math.min(1,(len-.15)/.8)/len
    vector=[x*gain,ride?0:-y*gain]
   }
   if(x<-.25)keys+='a'
   if(x>.25)keys+='d'
   if(ride?down(7):y<-.25)keys+='w'
   if(ride?down(6):y>.25)keys+='s'
   if(ride?down(0):down(7))keys+='f'
   if(!ride&&down(0))keys+='j'
   if(down(2))keys+='r'
   if(down(4))keys+='1'
   if(down(5))keys+='2'
   if(down(3))keys+='e'
   const foot=r.roam&&!ride,aim=foot&&down(6)
   if(aim)keys+='q'
   if(edge(1))circle=foot?(aim?'b':'x'):''
   if(foot&&down(1))keys+=circle
   if(edge(11)){if(aim)keys+='t';else $('camera').click()}
   if(edge(12)){if(aim)keys+='n';else $('portrait').click()}
   const turn=a=>Math.sign(a)*Math.pow(Math.max(0,(Math.abs(a)-.14)/.86),1.45)*dt*2.85
   const u=turn(stick(20)),v=turn(stick(21))
   if(u||v)dispatchEvent(new CustomEvent('padlook',{detail:[u,v]}))
   if(down(14)||down(15))dispatchEvent(new CustomEvent('padzoom',{detail:(down(14)?-1:1)*dt*1.7}))
  }
  if(modal)held.forEach((v,i)=>{if(v)block.add(i)})
  change(keys,vector);previous=held
 }
 // Poll independently of expensive scene draws. Browsers may coalesce input in background tabs.
 setInterval(poll,12)
 addEventListener('gamepadconnected',poll)
 addEventListener('gamepaddisconnected',poll)
 poll()
}
