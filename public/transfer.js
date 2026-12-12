// A single normalized timeline for the room, hand rig and both hinged panels.
export const NPC_SECONDS=5.1
// Shared steering column for the wheel spokes and both glove targets.
export const steeringAngle=steer=>.64*steer
export const duration=kind=>kind==='take'?3.7:1.7
function smooth(t,a,b){
 const u=Math.max(0,Math.min(1,(t-a)/(b-a)))
 return u*u*(3-2*u)
}
export function doorAngle(kind,t,sign){
 if(kind==='exit')t=1-t
 const take=kind==='take'
 const open=smooth(t,take?.13:.05,take?.29:.28)
 const shut=smooth(t,take?.78:.76,take?.95:.98)
 // Soft overshoot on the check strap and a small spring at the latch.
 const check=smooth(t,.24,.29)*(1-smooth(t,.29,.355))
 return -sign*(1.13446*open*(1-shut)+.026*check)
}
export function handlePoint(kind,t,sign){
 const a=doorAngle(kind,t,sign),c=Math.cos(a),s=Math.sin(a)
 const dx=sign*(.935-.878),dz=-.52-.68
 return {x:sign*.878+c*dx+s*dz,y:.79,z:.68-s*dx+c*dz}
}
