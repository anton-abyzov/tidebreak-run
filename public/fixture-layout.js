import {lane} from './course.js'

// World convention: s points down the boulevard, z = -s. The kiosk's open
// back and wide doorway leave a walkable space between the corner posts.
const tangent=s=>Math.atan(lane(s+.5)-lane(s-.5))
export const fixtureLayout=[
 {kind:'cart',x:lane(57)+6.6,s:57,a:tangent(57)-.18,radius:.71},
 {kind:'cooler',x:lane(49)-6.6,s:49,a:tangent(49)+.24,radius:.49},
 {kind:'door',x:lane(51.5)+10.68,s:51.5,a:tangent(51.5),radius:.08,open:0}
]
export const doorWidth=1.12
export function doorSegment(o){
 const a=o.a-Math.PI*.5*(o.open||0)
 return {x:o.x,s:o.s,endX:o.x+doorWidth*Math.sin(a),endS:o.s+doorWidth*Math.cos(a),radius:.055}
}
const hinge=fixtureLayout[2],sn=Math.sin(hinge.a),cs=Math.cos(hinge.a)
export function kioskPoint(across,along){
 return {x:hinge.x+across*cs+along*sn,s:hinge.s-across*sn+along*cs}
}
export const kioskPosts=[]
for(const u of [0,1.59])for(const v of [-.34,2.14])kioskPosts.push({...kioskPoint(u,v),radius:.087})
// Counter and front jambs. The rear between the far posts stays open.
for(const v of [-.16,0,1.18,1.41,1.64,1.87,2.05])kioskPosts.push({...kioskPoint(0,v),radius:v<1?.1:.186})
