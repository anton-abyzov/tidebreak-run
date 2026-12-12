// Both the menu and the host use these prices. Only the host settles purchases.
export const catalog=[
 {id:'repair',name:'Body shop',price:0,description:'Repair your coupe at rest. Other cars and the rail keep their damage.'},
 {id:'energy',name:'Instant charge',price:80,description:'Restore 100% energy immediately. R still recharges for free.'},
 {id:'gold',name:'Sunset Gold',price:750,description:'Permanent gold accent. Cosmetic only.'},
 {id:'aqua',name:'Lagoon Blue',price:450,description:'Permanent blue accent. Cosmetic only.'},
 {id:'stock',name:'Factory finish',price:0,description:'Return to your original look. Keep your unlocked colors.'}
]
export const totalDamage=ride=>Object.values(ride?.damage||{}).reduce((sum,x)=>sum+x,0)
export const repairQuote=ride=>Math.ceil(totalDamage(ride)*25)*10
export function priceFor(p,ride,id){
 if(id==='repair')return repairQuote(ride)
 if(p.owned?.includes(id))return 0
 return catalog.find(item=>item.id===id)?.price??Infinity
}
export function unavailable(r,i,id){
 const p=r.players[i],c=r.ride
 if(!p||p.ai||!catalog.some(item=>item.id===id))return 'Unavailable'
 if(id==='repair'){
  if(c?.water)return 'Tow the car ashore first'
  if(!repairQuote(c))return 'No damage'
  if(r.job?.status==='rolling')return 'Finish Last Light first'
  if(r.stage!=='drive'||r.driver!==i||!p.seat||r.players.some(q=>q?.board))return 'Driver only · get in the car'
  if(Math.hypot(c.vx,c.vs)>=.6||Math.abs(c.v)>=.6)return 'Stop the car first'
 }else if(id==='energy'){
  if(r.roam||!['vault','drive','sail'].includes(r.stage)||p.down>0)return 'Available on a heist'
  if(p.energy>=100)return 'Energy full'
 }else if((p.gear||'stock')===id)return 'Equipped'
 const short=priceFor(p,c,id)-p.bank
 return short>0?'Need '+short+' more CR':''
}
export function receipt(grade,items){
 return {grade,items,total:items.reduce((sum,line)=>sum+line.amount,0)}
}
