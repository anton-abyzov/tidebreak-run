import {writeFileSync} from 'node:fs'
import WS from 'ws'
import {lane} from './public/course.js'
const origin=new URL(process.argv[2]).origin
const ws=new WS(origin.replace(/^http/,'ws')+'/ws?room=new',{origin,handshakeTimeout:10000})
const tape=[],phases=[],expected=['warning','pursuit','stop','arrest','release']
let done=false,balance,hit,released,officer=false
const deadline=setTimeout(()=>finish('Timed out'),42000)
function finish(error){
 if(done)return
 done=true;clearTimeout(deadline);ws.terminate()
 if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(tape))
 if(error){console.error('FAIL',error);process.exitCode=1}
 else console.log('PASS controlled again, no charge, frames',tape.length)
}
ws.on('open',()=>ws.send(JSON.stringify({create:true,solo:true,roam:true,name:'Driver'})))
ws.on('close',()=>finish('Connection closed'))
ws.on('error',()=>finish('WebSocket error'))
ws.on('message',raw=>{
 if(done)return
 const m=JSON.parse(raw)
 if(m.error)return finish('Room refused')
 if(!m.state)return
 const r=m.state,p=r.players[0],c=r.ride,o=r.citizens?.find(q=>q.role==='officer')
 if(/"(keys|walletKeys|wallet|token)"\s*:|[a-f0-9]{48}/i.test(JSON.stringify(r)))return finish('Private field')
 const frame=structuredClone(r);delete frame.code;frame.run='demo';tape.push(frame)
 const send=(k,steer=0)=>ws.send(JSON.stringify({run:r.run,k,...(k==='w'?{vector:[steer,0]}:{})}))
 if(!p.seat)return send(p.board?'':p.canEnter?'e':'d')
 balance??=p.bank
 if(p.bank!==balance)return finish('Balance changed')
 if(r.released){
  released??=c.s
  if(r.response||!o?.hidden||phases.join()!=expected.join()||!officer)return finish('Incomplete release')
  if(c.s>released+1.1&&c.v>2)return finish()
  return send('w')
 }
 if(!hit&&c.hit?.other==='patrol'){
  hit=c.hit
  console.log('impact',hit.time.toFixed(2),'closing',hit.speed.toFixed(2),'m/s')
  if(hit.front<1||hit.impulse<2200)return finish('Expected front impact')
 }
 if(!hit){
  if(r.t>11)return finish('Missed parked patrol')
  const d=Math.min(11,6+c.v*.23),x=lane(c.s+d)+3.18*Math.max(0,Math.min(1,(c.s-59)/10))
  return send('w',Math.max(-1,Math.min(1,2.75*(Math.atan2(x-c.x,d)-c.a)-.18*c.yaw)))
 }
 const phase=r.response?.phase
 if(phase&&phase!==phases.at(-1)){phases.push(phase);console.log(phase,r.t.toFixed(2),'speed',c.v.toFixed(2))}
 if(phase==='stop'&&o&&!o.hidden&&o.moving)officer=true
 if(r.t>hit.time+24)return finish('No release')
 send(c.v>.35?'s':c.v<-.65?'w':'')
})
