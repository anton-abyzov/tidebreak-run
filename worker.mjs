import {engine} from './engine.mjs'
export default {
 async fetch(req,env){
  const u=new URL(req.url)
  if(u.pathname==='/healthz')return new Response('ok')
  if(u.pathname!=='/ws'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Not found',{status:404})
  if(req.headers.get('Origin')!==u.origin)return new Response('Origin refused',{status:403})
  const requested=u.searchParams.get('room')
  // Hex invites predate the shared arcade. Keep routing them to their
  // original matches, including browser tabs open during an update.
  const arcade=requested==='new'||/^G[A-F0-9]{5}$/.test(requested)
  if(!arcade&&!/^[A-F0-9]{6}$/.test(requested))return new Response('Invalid room',{status:400})
  return env.MATCH.get(env.MATCH.idFromName(arcade?'arcade':requested)).fetch(req)
 }
}
const lifetime=3600000
export class TideMatch {
 constructor(ctx){
  this.ctx=ctx;this.clients=new Set()
  const store=ctx.storage
  ctx.blockConcurrencyWhile(async()=>{
   const shared=this.shared=ctx.id.name==='arcade'
   const dirty=new Set()
   class Accounts extends Map {
    set(k,v){dirty.add(k);return super.set(k,v)}
   }
   const rooms=this.rooms=new Map(),wallets=new Accounts()
   const prior=new Map()
   if(shared){
    for(const [key,value] of await store.list({prefix:'w:'})){
     if(value.bank||value.owned?.length>1)wallets.set(key.slice(2),value)
    }
    dirty.clear()
    for(const [key,r] of await store.list({prefix:'r:'})){
     if(Date.now()-r.updated<lifetime)rooms.set(r.code,r)
     else await store.delete(key)
    }
   }else{
    const r=await store.get('match')
    if(r&&Date.now()-r.updated<lifetime)rooms.set(r.code,r)
   }
   const persisted=new Set(rooms.keys())
   const save=this.save=()=>{
    if(!shared){
     const room=rooms.get(ctx.id.name)
     if(room)return store.put('match',room)
     return
    }
    const pending=[]
    for(const key of persisted)if(!rooms.has(key)){
     pending.push(store.delete('r:'+key));persisted.delete(key);prior.delete('r:'+key)
    }
    const updates=[]
    for(const [key,room] of rooms){
     persisted.add(key)
     const id='r:'+key,s=JSON.stringify(room)
     if(s!==prior.get(id)){updates.push([id,room]);prior.set(id,s)}
    }
    for(const key of dirty)updates.push(['w:'+key,wallets.get(key)])
    dirty.clear()
    for(let i=0;i<updates.length;i+=64)pending.push(store.put(Object.fromEntries(updates.slice(i,i+64))))
    return Promise.all(pending)
   }
   this.game=engine(rooms,save,shared?undefined:ctx.id.name,wallets,()=> 'G'+crypto.randomUUID().slice(0,5).toUpperCase())
  })
 }
 async alarm(){
  if(!this.clients.size){
   if(!this.shared){this.rooms.clear();await this.ctx.storage.delete('match');return}
   for(const [key,r] of this.rooms)if(Date.now()-r.updated>=lifetime)this.rooms.delete(key)
   await this.save()
   if(this.rooms.size)await this.ctx.storage.setAlarm(Date.now()+lifetime)
  }
 }
 fetch(req){
  if(this.clients.size>=(this.shared?300:6))return new Response('Busy',{status:429})
  const [client,server]=Object.values(new WebSocketPair())
  server.accept()
  const listeners={}
  const peer={at:Date.now(),get readyState(){return server.readyState},send:s=>{if(!peer.room)peer.room=JSON.parse(s).code;server.send(s)},
   on:(type,fn)=>listeners[type]=fn,close:(code=1000)=>{try{server.close(code)}finally{done()}},terminate:()=>peer.close(4000)}
  this.clients.add(peer);this.game.connect(peer)
  const done=()=>{
   if(!this.clients.delete(peer))return
   listeners.close()
   if(!this.clients.size){clearInterval(this.timer);this.timer=null;this.active=null;if(this.rooms.size)this.ctx.storage.setAlarm(Date.now()+3600000)}
  }
  server.addEventListener('message',e=>{
   if(!this.clients.has(peer))return
   if(typeof e.data!=='string'||e.data.length>1024)return peer.terminate()
   if(!peer.started){
    let msg;try{msg=JSON.parse(e.data)}catch{return peer.terminate()}
    const requested=new URL(req.url).searchParams.get('room')
    if(!msg||!!msg.create!==(requested==='new')||(!msg.create&&msg.code!==requested))return peer.terminate()
    if(!this.shared){delete msg.wallet;peer.started=true;listeners.message(JSON.stringify(msg));return}
    peer.started=true
   }
   listeners.message(e.data)
  })
  server.addEventListener('close',done);server.addEventListener('error',done)
  this.timer??=setInterval(()=>{
   this.game.advance()
   for(const p of this.clients){
    const room=this.rooms.get(p.room)
    if(room&&!room.paused&&['entry','vault','drive','exit','sail','roam'].includes(room.stage))p.active=Date.now()
    p.active??=Date.now()
    if(Date.now()-p.active>600000)p.close(4002)
    else if(Date.now()-p.at>15000)p.terminate()
   }
  },30)
  return new Response(null,{status:101,webSocket:client})
 }
}
