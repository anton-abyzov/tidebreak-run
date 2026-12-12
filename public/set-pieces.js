import * as T from 'three'
import {marks,names,point,zone} from './relay.js'

// Lightweight film-set gantries. A transparent background keeps the road and
// architecture visible through the arch. Both clients use host station metres.
export function stageRoute(scene,patrol,shade){
 const unitShadow=shade(4.35,6.7)
 const wheels=['FL','FR','RL','RR'].map(s=>patrol.getObjectByName('Wheel'+s))
 const frame=new T.BoxGeometry()
 const gold=new T.MeshBasicMaterial({color:0xffce69,toneMapped:false})
 const dark=new T.MeshStandardMaterial({color:0x142b38,metalness:.47,roughness:.39})
 const rig=marks.map((s,i)=>{
  const group=new T.Group();group.name=names[i]+' • film unit'
  group.position.set(point(s).x,0,-s);scene.add(group)
  const bar=(x,y,z,w,h,d,m)=>{
   const element=new T.Mesh(frame,m);element.scale.set(w,h,d)
   element.position.set(x,y,z);group.add(element)
   return element
  }
  const c=document.createElement('canvas');c.width=1024;c.height=128
  const g=c.getContext('2d')
  g.fillStyle='#0c2330';g.fillRect(0,0,1024,128)
  g.fillStyle='#fbd283';g.fillRect(0,0,154,128)
  g.font='bold 76px Race, sans-serif';g.textBaseline='middle';g.textAlign='center'
  g.fillStyle='#091e2a';g.fillText('0'+(i+1),77,69)
  g.fillStyle='#fff6de';g.fillText(names[i].toUpperCase(),579,69,810)
  const print=new T.CanvasTexture(c);print.colorSpace=T.SRGBColorSpace;print.anisotropy=4
  const face=new T.Mesh(new T.PlaneGeometry(7.7,.96),new T.MeshBasicMaterial({map:print,toneMapped:false}))
  face.position.set(0,4.84,.16);group.add(face)
  for(const side of [-1,1]){
   bar(side*8.15,2.43,0,.16,4.86,.26,dark)
   bar(side*8.15,2.43,.141,.063,4.86,.026,gold)
   for(let t=0;t<4;t++)bar(side*(4.3+t*.97),4.88,.142,.59,.09,.036,gold)
   if(i===2)for(let t=0;t<7;t++)bar(side*6.63,.035,1.2-2*t,.21,.017,1.41,gold)
  }
  bar(0,4.84,0,16.44,.23,.27,dark)
  bar(0,4.32,0,7.78,.053,.29,gold)
  bar(0,.042,i===2?2:0,15.8,.015,.125,gold)
  if(i===2)bar(0,.042,-zone,15.8,.015,.13,gold)
  return group
 })
 return (r,dt)=>{
  const j=r.job,u=j?.patrol
  for(const [i,o] of rig.entries())o.visible=j?.status==='rolling'&&j.index===i
  const on=!!(r.roam&&u)
  if(on){
   const k=patrol.visible?1-Math.exp(-dt*17):1
   patrol.position.x+=(u.x-patrol.position.x)*k
   patrol.position.z+=(-u.s-patrol.position.z)*k
   patrol.rotation.y=Math.PI-u.a
   unitShadow.position.set(patrol.position.x,.026,patrol.position.z)
   unitShadow.rotation.z=-u.a
   for(const w of wheels)if(w)w.rotation.x+=u.v*dt/.395
  }
  patrol.visible=unitShadow.visible=on
  return on
 }
}
