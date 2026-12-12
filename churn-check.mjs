// A local simulation. No network, room data or stored identities.
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {engine} from './engine.mjs'
const rooms=new Map(),wallets=new Map()
const host=engine(rooms,()=>{},undefined,wallets)
function join(m={}){
 const p=Object.assign(new EventEmitter(),{readyState:1,send(str){this.reply=JSON.parse(str)},close(){this.readyState=3;this.emit('close')}})
 host.connect(p);p.post=msg=>p.emit('message',JSON.stringify(msg))
 p.post({create:true,roam:true,solo:true,wallet:'',...m})
 assert(p.reply.token&&!p.reply.error)
 return p
}
const pair=join({solo:false}),key=pair.reply.wallet
pair.close()
const live=join()
for(let n=0;n<242;n++){
 const c=join()
 assert(!c.reply.temporary)
 c.close()
}
assert(rooms.has(pair.reply.code)&&rooms.has(live.reply.code))
assert(rooms.size<=200&&wallets.size===0)
const stale=join()
wallets.set(stale.reply.wallet,{bank:450,gear:'stock',owned:['stock']})
const guest=join({wallet:stale.reply.wallet})
assert(guest.reply.temporary)
const next=join({wallet:stale.reply.wallet,leaving:stale.reply.token})
assert.equal(stale.readyState,3)
assert(!next.reply.temporary)
assert.equal(rooms.get(next.reply.code).players[0].bank,450)
next.post({leave:true})
assert.equal(next.readyState,3)
const after=join({wallet:stale.reply.wallet})
assert(!after.reply.temporary)
assert.equal(rooms.get(after.reply.code).players[0].bank,450)
assert.equal(wallets.size,1)
assert(!wallets.has(key))
console.log('PASS 242 fresh solo connections with no zero-wallet growth, retained co-op and active solo, reload, leave and guest isolation')
