// The two pedestrian courts straddle the solid port gate. All dimensions
// are world metres, also used by the approach markers and bank map.
export const courtX=10.65,readerS=17.88
export function courtPoint(x,s){
 return s>=16.89&&s<25.59&&Math.abs(Math.abs(x)-courtX)<=1.75
}
export const routeFor=p=>p.x<0?'gallery':'atrium'
export const atReader=p=>!p.ai&&!p.seat&&!p.board&&!p.jump&&!p.down&&!p.touch&&!p.slide&&
 Math.hypot(Math.abs(p.x)-courtX,p.s-readerS)<=1.5
export const together=(r,route)=>r.players.every(p=>p&&p.online&&(p.ai||atReader(p)&&routeFor(p)===route))
export const newEntry=()=>({route:null,step:0,progress:0,release:false,open:0})
export function stepCourt(r,keys,dt){
 const e=r.entry??=newEntry()
 const humans=r.players.filter(p=>!p.ai)
 const route=routeFor(humans[0])
 if(r.challenge?.phase==='active'||r.response||r.job?.status==='rolling'||!together(r,route)){
  if(e.route)Object.assign(e,newEntry())
  return
 }
 if(route!==e.route)Object.assign(e,newEntry(),{route})
 const held=humans.some((_,i)=>keys(i).includes('e'))
 if(e.release){if(!held)e.release=false;return}
 if(!held){e.progress=0;return}
 e.progress=Math.min(1,e.progress+dt+1e-9)
 if(e.progress<1)return
 if(route==='atrium'&&!e.step){Object.assign(e,{progress:0,step:1,release:true});return}
 // The door animation owns the last steps. Preserve left/right order
 // through the opening even if the joining player reached it first.
 const left=humans.length===2&&humans[0].x<=humans[1].x?humans[0]:humans[1]
 humans.forEach(p=>{
  p.ingress={x:p.x,s:p.s,offset:humans.length===1?0:p===left?-.54:.54}
  p.near=p.vaultHint=null;p.aim=false
 })
 return true
}
export function stepDoor(r,dt){
 const e=r.entry
 e.open=Math.min(1,e.open+dt+1e-9)
 for(const p of r.players)if(p.ingress){
  const q=p.ingress,u=Math.min(1,e.open/.72),v=Math.max(0,(e.open-.18)/.82)
  const x=q.x+((e.route==='gallery'?-courtX:courtX)+q.offset-q.x)*u*u*(3-2*u)
  const s=q.s+(15.84-q.s)*v*v*(3-2*v)
  const a=Math.atan2(x-p.x,s-p.s)
  p.moving=Math.hypot(x-p.x,s-p.s)>.001
  if(p.moving)p.a+=Math.atan2(Math.sin(a-p.a),Math.cos(a-p.a))*.52
  p.x=x;p.s=s
 }
 return e.open===1
}
