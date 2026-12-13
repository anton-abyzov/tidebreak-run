import {burstSound} from './bursts.js'
// Three original 8-bar loops, synthesized from scratch. Schedule sample-accurate
// repeats on the audio clock, with a short fade between room changes.
export function renderLoop(ctx,cue){
 const roam=cue===true||cue==='cruise',tense=cue==='tension'
 const bpm=roam?104:tense?112:126,beat=60/bpm,sr=24000
 const buffer=ctx.createBuffer(2,Math.round(32*sr*beat),sr)
 const l=buffer.getChannelData(0),r=buffer.getChannelData(1),tau=2*Math.PI
 const chords=tense?[[47,54,60,62],[43,50,57,59],[40,47,54,55],[42,49,52,58]]:
  roam?[[50,57,61,65],[47,54,57,62],[43,50,54,59],[45,52,55,61]]:
  [[45,52,55,60],[41,48,52,57],[48,55,59,62],[43,50,53,59]]
 let seed=43103
 function note(at,midi,len,gain,pan,mode){
  const freq=440*2**((midi-69)/12),n=Math.round(at*beat*sr),duration=len*beat
  for(let i=0;i<duration*sr;i++){
   const t=i/sr,u=t/duration,w=t*tau*freq
   const click=Math.min(1,t*450, (duration-t)*150)
   let v
   if(mode==='kick')v=Math.sin(tau*(49*t+1.8*(1-Math.exp(-60*t))))*Math.exp(-13*t)
   else if(mode==='hat'||mode==='clap'){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    v=(seed/2147483648-1)*Math.exp(-t*(mode==='hat'?62:22))
   }else v=(Math.sin(w)+.2*Math.sin(2*w+.2*Math.sin(w))+.08*Math.sin(3*w))*
     (mode==='pad'?Math.sin(Math.PI*u)**.6:Math.exp(-3.3*u))
   const k=(n+i)%l.length,sample=gain*v*click
   l[k]+=sample*(1-pan);r[k]+=sample*(1+pan)
  }
 }
 for(let bar=0;bar<8;bar++){
  const start=bar*4,c=chords[bar%4]
  c.forEach((key,i)=>note(start,key+12,4.4,.037,(i-1.5)*.28,'pad'))
  if(tense){
   // Half-time pulse, muted alternating bass and an offset high answer.
   for(let i=0;i<8;i++){
    const at=start+i*.5
    if(i===0||i===5)note(at,0,.52,.21,0,'kick')
    if(i===4)note(at,0,.41,.083,-.11,'clap')
    note(at,c[0]-12+(i===7?7:0),.41,i%2?.061:.134,0,'bass')
    note(at+.25,c[[1,2,1,3][i%4]]+12,.39,.043,i%2?.36:-.36,'pluck')
    note(at+.25,0,.12,i%2?.036:.055,.21,'hat')
   }
   continue
  }
  for(let b=0;b<4;b++){
   const at=start+b
   if(!roam||b%2===0)note(at,0,.62,.26,0,'kick')
   if(b%2)note(at,0,.35,.11,.05,'clap')
   note(at+.5,0,.2,.086,b%2?.22:-.22,'hat')
   note(at+(b===3?.25:0),c[0]-12+(b===2?7:0),.76,.145,0,'bass')
   if(!roam||b!==1)note(at+.5,c[(bar+b*3)%4]+24,.49,.051,Math.sin(bar+b)*.39,'lead')
  }
 }
 return buffer
}

export function musicCue(r,seat=0){
 if(r.paused||['won','lost','lobby'].includes(r.stage))return null
 if(r.response?.phase==='pursuit'||r.job?.status==='rolling'||r.stage==='sail'||
    r.stage==='exit'||(!r.roam&&r.stage==='drive'))return 'pursuit'
 if(r.stage==='entry'||r.stage==='vault'||r.challenge?.phase==='active'||
    (r.roam&&r.players?.[seat]?.s<25.59))return 'tension'
 return 'cruise'
}

function soundtrack(ctx,master){
 const bus=ctx.createGain(),playing=new Set(),buffers=new Map()
 bus.connect(master)
 let selected=true,wanted=null,current=null,bookmark=null
 function load(track){
  if(!buffers.has(track))buffers.set(track,renderLoop(ctx,track))
  return buffers.get(track)
 }
 function preloadMusic(roam=false){
  if(selected)return load(roam?'cruise':'tension')
 }
 function fadeOut(node,now,duration){
  // Do not reschedule an already finished or earlier stop while the
  // audio thread is delivering its ended event.
  const end=node.release?.end??Infinity
  if(now>=end||node.release&&now+duration>=end)return
  duration=Math.min(duration,end-now)
  const g=node.envelope.gain
  // Hold the exact value on the attack or release ramp, even on browsers
  // without cancelAndHoldAtTime. This also handles a scheduled future start.
  const level=node.release
   ?node.release.level*Math.max(0,(node.release.end-now)/node.release.duration)
   :.31*Math.max(0,Math.min(1,(now-node.start)/node.attack))
  g.cancelScheduledValues(now)
  g.setValueAtTime(level,now)
  g.linearRampToValueAtTime(0,now+duration)
  node.release={level,end:now+duration,duration}
  node.source.stop(now+duration)
 }
 function stop(){
  if(!wanted&&!current)return
  const now=ctx.currentTime
  if(current){
   const {cue,run,start,offset,source}=current
   const pos=offset+Math.max(0,now-start)
   bookmark={cue,run,offset:pos%source.buffer.duration}
  }
  current=wanted=null
  for(const node of playing)fadeOut(node,now,.09)
 }
 function setMusic(on){selected=on;if(!on)stop()}
 function duck(duration){
  if(!current)return
  const now=ctx.currentTime
  bus.gain.cancelScheduledValues(now)
  bus.gain.setTargetAtTime(.46,now,.012)
  bus.gain.setTargetAtTime(1,now+duration,.12)
 }
 function start(buffer,offset,at,attack){
  const source=ctx.createBufferSource(),envelope=ctx.createGain()
  const node={...wanted,source,envelope,start:at,attack,offset}
  source.buffer=buffer
  source.connect(envelope);envelope.connect(bus)
  const gain=envelope.gain
  gain.setValueAtTime(0,at)
  gain.linearRampToValueAtTime(.31,at+attack)
  source.loop=true
  source.onended=()=>{
   playing.delete(node);source.disconnect();envelope.disconnect()
   if(current===node)current=null
   schedule()
  }
  playing.add(node)
  source.start(at,offset)
  current=node;bookmark=null
 }
 function schedule(){
  // Only the outgoing and incoming voices may coexist. If the user crosses
  // back immediately, wait for the release and play only the latest request.
  if(!wanted||playing.size>=2||(!current&&playing.size))return
  if(current?.cue===wanted.cue&&current.run===wanted.run)return
  const buffer=load(wanted.cue),now=ctx.currentTime
  const offset=bookmark?.cue===wanted.cue&&bookmark.run===wanted.run?bookmark.offset:0
  if(current)fadeOut(current,now,1.5)
  start(buffer,offset,now,current?1.5:.12)
 }
 function update(r,seat){
  const cue=selected&&musicCue(r,seat)
  if(!cue)return stop()
  if(wanted?.cue!==cue||wanted.run!==r.run)wanted={cue,run:r.run}
  schedule()
 }
 return {update,stop,duck,setMusic,preloadMusic,get cue(){return current?.cue??null}}
}

export function createSound(ctx){
 const master=ctx.createGain()
 master.gain.value=0
 master.connect(ctx.destination)
 const music=soundtrack(ctx,master)
 let motor=null,run,gate=0,lastContact=-1,lastImpact=0,enabled=false
 function tone(freq=500,d=.13,type='sine',volume=.048,delay=0,end=freq){
  if(!enabled)return
  if(d>=.15&&volume>=.01)music.duck(d+delay)
  const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain()
  o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.007)
  g.gain.exponentialRampToValueAtTime(.0001,t+d)
  o.connect(g);g.connect(master);o.start(t);o.stop(t+d)
 }
 function enable(on){
  if(enabled===on)return
  enabled=on
  master.gain.setTargetAtTime(on?1:0,ctx.currentTime,.007)
  if(!on)stop()
 }
 function stop(){music.stop();stopMotor()}
 function stopMotor(){
  if(!motor)return
  const t=ctx.currentTime
  motor.level.gain.setTargetAtTime(0,t,.012)
  for(const source of motor.sources)source.stop(t+.08)
  motor=null
 }
 let noise
 function start(boat){
  const level=ctx.createGain(),filter=ctx.createBiquadFilter(),hiss=ctx.createGain()
  filter.type='lowpass';filter.Q.value=.65
  level.gain.value=0;filter.connect(level);level.connect(master)
  const low=ctx.createOscillator(),high=ctx.createOscillator(),partial=ctx.createGain()
  low.type='triangle';high.type='sawtooth';partial.gain.value=boat?.32:.21
  low.connect(filter);high.connect(partial);partial.connect(filter)
  if(!noise){
   noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
   const samples=noise.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  const wind=ctx.createBufferSource(),band=ctx.createBiquadFilter()
  wind.buffer=noise;wind.loop=true;band.type='bandpass';band.Q.value=.54
  wind.connect(band);band.connect(hiss);hiss.connect(level)
  const sources=[low,high,wind]
  for(const s of sources)s.start()
  motor={sources,level,filter,low,high,hiss,band,boat}
 }
 // Play the contact once per room event. A short metal scrape follows
 // the body thump. Water uses a longer roar and silences the motor.
 let lastBurst=0,handTime=-1,eventTime=-1
 function transient(hz,duration,volume,end){
  if(!noise||volume<.001)return
  const at=ctx.currentTime,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain()
  source.buffer=noise;source.loop=true
  filter.type='bandpass';filter.Q.value=.72
  filter.frequency.setValueAtTime(hz,at)
  filter.frequency.exponentialRampToValueAtTime(end,at+duration)
  level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(volume,at+.012)
  level.gain.exponentialRampToValueAtTime(.0001,at+duration)
  source.connect(filter);filter.connect(level);level.connect(master)
  source.start(at);source.stop(at+duration+.02)
 }
 function update(r,seat=0){
  if(enabled)music.update(r,seat)
  const boat=r.stage==='sail',c=r.ride,active=boat||r.stage==='drive'
  if(r.run!==run){run=r.run;gate=r.gate;lastImpact=0;lastContact=-1;eventTime=-1;lastBurst=0;handTime=-1}
  if(r.gate>gate&&enabled&&!r.paused){
   const note=523.25*2**((r.gate-1)/12)
   tone(note,.17,'sine',.048)
   tone(note*1.5,.23,'sine',.036,.07)
  }
  gate=r.gate
  if(r.roam&&enabled&&!r.paused){
   const self=r.players[seat]
   for(const e of r.bursts||[])if(e.id>lastBurst){
    lastBurst=e.id
    if(r.t-e.t<.32)burstSound(ctx,master,e,1/(1+Math.hypot(self.x-e.x,self.s-e.s)/14))
   }
   // A single host tick can contain contacts from both seats and the coach.
   let heard=handTime
   for(const actor of [...r.players,...(r.citizens||[])]){
    const h=actor?.touch
    if(!(h?.contactAt>handTime))continue
    heard=Math.max(heard,h.contactAt)
    if(r.t-h.contactAt<.25)tone(({door:118,cart:143,cooler:194,coach:83})[h.target]||83,.19,'triangle',.048,0,51)
   }
   handTime=heard
  }
  if(!enabled||!active||r.paused){stopMotor();return}
  if(motor?.boat!==boat){stopMotor();start(boat)}
  const t=ctx.currentTime,speed=Math.min(1,Math.abs(c.v)/36),boost=c.boost?1:0
  // Pitch follows simulated speed with a small load component and a lower idle on land.
  const pitch=(boat?58:43)+speed*(boat?123:102)+boost*9+Math.min(4,Math.max(0,c.accel||0)*.22)
  const m=motor
  m.low.frequency.setTargetAtTime(pitch,t,.064)
  m.high.frequency.setTargetAtTime(pitch*(boat?2.035:2.98),t,.048)
  m.filter.frequency.setTargetAtTime(205+speed*625+boost*375,t,.05)
  m.band.frequency.setTargetAtTime((boat?1430:680)+boost*900,t,.08)
  m.hiss.gain.setTargetAtTime(speed*(boat?.43:.18)+boost*.36,t,.046)
  const p=r.players[seat]
  const distance=r.roam&&!p?.seat&&p?Math.hypot(c.x-p.x,c.s-p.s):0
  const gain=1/(1+(distance/9)**2)
  m.level.gain.setTargetAtTime(c.water?0:gain*(.013+speed*.025+boost*.01),t,.04)
  const splash=c.water?.splash,rail=r.breach?.t,crash=c.hit?.time
  const event=Math.max(splash??-1,rail??-1,crash??-1)
  if(event>eventTime&&r.t-event<.2){
   eventTime=event
   if(event===splash){
    const strength=gain*Math.min(.48,.08+c.water.speed*.022)
    transient(1450,1.28,strength,210);transient(310,1.6,strength,90)
   }else if(event===rail)transient(2700,.67,gain*.27,310)
   else transient(1800,.43,gain*Math.min(.3,c.hit.impulse/42000),240)
  }
  if(c.impact>.16&&c.impact>lastImpact+.1&&r.t-lastContact>.2){
   const volume=gain*Math.min(.07,c.impact*.082)
   if(volume>.0015)tone(boat?138:104,.18,'triangle',volume,0,45)
   lastContact=r.t
  }
  lastImpact=c.impact||0
 }
 return {tone,update,enable,stop,get cue(){return music.cue},setMusic:music.setMusic,preloadMusic:music.preloadMusic}
}
