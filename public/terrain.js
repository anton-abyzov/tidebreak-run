import {lane} from './course.js'

// World metres. Each row runs east from the outer edge of the pavement.
// Wrap the promenade around the bank, then follow the coast out of view.
const ease=v=>{const u=Math.min(1,Math.max(0,v));return u*u*(3-2*u)}
export const lawn=s=>lane(s)+13.5
export const path=s=>lawn(s)+4.95+2*Math.sin(.103*s)+28*ease((24-s)/12)
export const dune=s=>lawn(s)+12.8+1.23*Math.sin(.22*s)+28*ease((24-s)/12)
export const tide=s=>48+.45*lane(s)+1.45*Math.sin(.17*s)+29*ease((32-s)/32)
export const shoreEdges=[lawn,path,s=>path(s)+2.65,dune,tide,s=>tide(s)+7]
export const shoreLevels=[.401,.435,.435,.55,-.64,-1.47]
// Extra rows beyond the playing area use progressively coarser spacing.
export const shoreRows=[]
for(let s=-660;s< -60;s+=12)shoreRows.push(s)
for(let s=-60;s<24;s+=2)shoreRows.push(s)
for(let s=24;s<=226;s+=.5)shoreRows.push(s)

// Barycentric interpolation on the same diagonal as the rendered triangles.
// Level changes run across each band. No height change along either edge.
export function parkHeight(x,s){
 const a=Math.floor(s*2)/2,b=a+.5,u=(s-a)*2
 let left=lawn(a)
 if(x<=left*(1-u)+lawn(b)*u)return shoreLevels[0]
 for(let i=1;i<shoreEdges.length;i++){
  const right=shoreEdges[i](a),end=shoreEdges[i](b)
  if(x<=right*(1-u)+end*u){
   const diag=right*(1-u)+shoreEdges[i-1](b)*u
   const f=1-u+(x-diag)/(x<diag?right-left:end-shoreEdges[i-1](b))
   return shoreLevels[i-1]+(shoreLevels[i]-shoreLevels[i-1])*f
  }
  left=right
 }
 return shoreLevels.at(-1)
}
// Stay on the dry side of the high run-up, even at the widest bend.
export const parkLimit=s=>dune(s)+.62*(tide(s)-dune(s))
export const parkSolids=[],groves=[],pavilions=[75,167],parasols=[]
for(let i=0;i<25;i++){
 const s=30+i*7.95
 const trees=[]
 function tree(x,s,tall){
  const trunk={x,s,tall,radius:Math.sin(s*1.3)>.16?.44:.62,kind:'palm'}
  trees.push(trunk);parkSolids.push(trunk)
 }
 if(i%4!==1)tree(lawn(s)+2.22,s,false)
 if(i%4!==2)tree(Math.max(dune(s+1)-1.84,path(s+1)+3.44),s+1,true)
 groves.push({s,trees})
}
for(const s of pavilions){
 const x=dune(s)+3.2
 // The cross-braced base and its staircase are closed to walkers.
 for(const dx of [-1.68,0,1.68])for(const ds of [-1.49,0,1.49])
  parkSolids.push({x:x+dx,s:s+ds,radius:.99,kind:'pavilion'})
 for(let i=0;i<5;i++)parkSolids.push({x,s:s-2.5-i*.7,radius:.87,kind:'stair'})
}
for(const s of [34,49,54,89,111,125,148,181,188,211]){
 const x=dune(s)+(parkLimit(s)-dune(s))*(.45+.18*Math.sin(s))
 const pole={x,s,radius:.075,kind:'parasol'}
 parkSolids.push(pole);parasols.push(pole)
}
