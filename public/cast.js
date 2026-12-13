import * as T from 'three'
import {castRunner} from './runner.js'
import {setupPose,stepHeight} from './pose.js'

const smooth=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp
const palette=[
 [0xeac898,0x384457,0xfff1bd],[0xd68232,0x28233e,0x512638],
 [0x35645c,0x43362b,0xcde6bc],[0x865091,0x202541,0xf3a684],
 [0x407fb0,0x3d3426,0x97d7eb],[0xa03840,0x31313d,0xf1cdae],
 [0x686745,0x38313d,0x2f3e3a],[0xcbbca7,0x344b68,0xfe8550],
 [0x183353,0x132238,0x638299],[0xf18d12,0x232041,0xedff44]
]
// Retain the fabric's albedo variation, stitched seams and roughness. Use
// coordinates before skinning so bands and seams travel with the cloth.
function wardrobe(body){
 const cloth=body.getObjectByName('char1').material
 const jacket=new T.Color(),trousers=new T.Color(),piping=new T.Color()
 const uniform={value:0}
 cloth.customProgramCacheKey=()=>'ocean-court-cloth-v1'
 cloth.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{jacket:{value:jacket},trousers:{value:trousers},piping:{value:piping},uniformed:uniform})
  shader.vertexShader='varying vec3 tailor;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntailor=position;')
  shader.fragmentShader='varying vec3 tailor; uniform vec3 jacket,trousers,piping; uniform float uniformed;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    #include <map_fragment>
    float thread=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
    float y=tailor.y,ax=abs(tailor.x);
    float tape=smoothstep(.26,.54,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));
    float seam=smoothstep(1.002,1.032,y);
    vec3 garment=mix(trousers*clamp(.48+thread*6.,.23,1.7),jacket*(.36+thread*1.56),seam);
    garment=mix(garment,piping*(.49+thread),tape*.81);
    float sleeve=smoothstep(.216,.26,ax)*(1.-smoothstep(.48,.51,ax));
    float band=(1.-smoothstep(.014,.019,abs(ax-.336)))*sleeve;
    garment=mix(garment,vec3(.97,.73,.16),uniformed*band);
    float coverage=smoothstep(.135,.207,y)*(1.-smoothstep(.54,.61,ax));
    diffuseColor.rgb=mix(diffuseColor.rgb,garment,coverage);
   `)
 }
 return id=>{
  const colors=palette[id%palette.length]
  jacket.set(colors[0]);trousers.set(colors[1]);piping.set(colors[2])
  uniform.value=id===8?1:0
  body.getObjectByName('Binding').material.color.copy(jacket)
  body.getObjectByName('Hair').material.color.set(id%3===0?0xb98862:id%3===1?0x473128:0xe3dbcc)
 }
}

const trim=new Map()
function fabric(color){
 if(!trim.has(color))trim.set(color,new T.MeshStandardMaterial({color,roughness:.74}))
 return trim.get(color)
}
function fittings(body,role){
 const officer=role==='officer',coach=role==='coach'
 if(!officer&&!coach)return
 const ink=0x10243d,gold=0xefbe52
 const mount=name=>{
  const joint=body.getObjectByName(name),g=new T.Group()
  // The GLB skeleton is in centimetres with individual joint roll.
  joint.getWorldQuaternion(g.quaternion).invert()
  g.scale.setScalar(100);joint.add(g);return g
 }
 const head=mount('Head'),chest=mount('Spine')
 function solid(group,geo,color,x,y,z){
  const part=new T.Mesh(geo,fabric(color))
  part.position.set(x,y,z);group.add(part);return part
 }
 if(officer){
  const crown=solid(head,new T.SphereGeometry(1,20,10,0,Math.PI*2,0,1.64),ink,0,.205,.022)
  crown.scale.set(.119,.098,.141)
  solid(head,new T.CylinderGeometry(.117,.114,.052,24),ink,0,.197,.024).scale.z=1.21
  solid(head,new T.CylinderGeometry(.117,.117,.009,24),gold,0,.187,.024).scale.z=1.22
  const brim=solid(head,new T.SphereGeometry(1,18,8),0x0c1824,0,.172,.137)
  brim.scale.set(.117,.011,.088);brim.rotation.x=.115
  solid(head,new T.CircleGeometry(.02,6),gold,0,.217,.167)
  solid(chest,new T.BoxGeometry(.048,.075,.036),0x20262c,-.109,.015,.158)
  solid(chest,new T.BoxGeometry(.012,.063,.012),0x20262c,-.124,.078,.148)
  solid(chest,new T.CircleGeometry(.034,7),gold,.098,.008,.176)
 }else{
  const band=solid(head,new T.CylinderGeometry(.108,.107,.036,24),0xeaff35,0,.181,.02)
  band.scale.z=1.28
  solid(chest,new T.TorusGeometry(.046,.006,6,28),0x23253d,0,-.061,.172).scale.y=1.68
  solid(chest,new T.BoxGeometry(.025,.039,.014),0xffe25b,0,-.132,.184)
 }
 // An embroidered identifier sits just above the shoulder seam on the back.
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=80
 const ctx=canvas.getContext('2d')
 ctx.fillStyle=officer?'#0b2038':'#241d38';ctx.fillRect(0,0,256,80)
 ctx.textAlign='center';ctx.font='bold 50px sans-serif';ctx.fillStyle=officer?'#f8dea2':'#e5ff42'
 ctx.fillText(officer?'PATROL':'COACH',128,59,238)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const patch=new T.Mesh(new T.PlaneGeometry(.238,.074),new T.MeshStandardMaterial({map,roughness:.84}))
 patch.rotation.y=Math.PI;patch.position.set(0,-.024,-.143);chest.add(patch)
}

const pulse=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
function express(actor,p,r,dt,index){
 if(p.board||p.jump||!actor.body.visible)return
 if(p.seat){
  const stopped=r.response?.driver===index&&['stop','arrest'].includes(r.response.phase)
  actor.pose.seatedSignal(dt,stopped)
  if(stopped)actor.emote(dt,.31,0,.63,.52,0)
  return
 }
 const t=r.t||0,ev=p.reaction,age=ev?t-ev.t:10
 const strength=clamp(ev?.strength??1,.2,1)
 const flinch=ev&&['shock','stagger','flinch','brace','fear'].includes(ev.kind)?strength:0
 const shock=flinch*pulse(age,0,.084,.17,.46)
 const stagger=(ev?.kind==='stagger'||p.action==='stagger')?strength*pulse(age,0,.17,.34,.91):0
 const fear=Math.max(flinch*pulse(age,0,.14,.39,1.23),p.action==='avoid'?.59:0,p.action==='brace'?.7:0)
 const relief=ev?.kind==='relief'?pulse(age,0,.27,.47,1.6):pulse(age,.38,.61,.84,1.29)*flinch
 const officer=p.role==='officer',coach=p.role==='coach'
 const arrest=index>=0&&r.response?.driver===index&&r.response.phase==='arrest'
 const detain=officer&&p.action==='detain'
 const n=p.notice,ageN=n?t-n.t:10
 const watching=n?pulse(ageN,0,.19,Math.max(.28,n.until-n.t-.38),n.until-n.t):0
 const greeting=n&&['pass','approach'].includes(n.kind)&&n.d<5?pulse(ageN,0,.25,.52,1.12):0
 const acknowledgement=officer&&n&&!['pass','approach'].includes(n.kind)?pulse(ageN,.08,.32,.71,1.21):0
 const interest=watching*(n?.high||0)
 const driver=r.players[r.response?.driver]
 const subject=officer?(driver?.seat?r.ride:driver):coach?r.players[0]:null
 const point=ev&&age<1.26?ev:n||subject
 let glance=0
 if(Number.isFinite(point?.x)&&Number.isFinite(point?.s)){
  const dx=point.x-p.x,ds=point.s-p.s
  const diff=p.a-Math.atan2(dx,ds)
  if(Math.hypot(dx,ds)<15)glance=clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-.81,.81)
 }
 const focus=p.aim||p.touch&&t-p.touch.t<.48
 if(focus)glance*=.15
 const cargo=p.touch?.kind==='push'&&r.objects?.find(o=>o.kind===p.touch.target&&['cooler','cart'].includes(o.kind))
 actor.pose.encounter(p,dt,t,{shock,stagger,fear,glance,relief,arrest,detain,coach,cargo,watching,greeting,acknowledgement,interest})
 actor.emote(dt,glance,relief+.47*shock-.72*interest,Math.max(fear,.62*watching,arrest?.74:0,officer?.39:0),
  Math.max(shock,stagger,focus?.66:0,detain?.59:0),shock*.85)
}

export function setupCast({scene,models,people,low,shade}){
 const pool=[]
 function spawn(role,variant){
  const actor=castRunner(models[variant],variant,pool.length+1)
  const {body}=actor
  actor.pose=setupPose(body,variant,true)
  const dye=wardrobe(body)
  fittings(body,role)
  body.traverse(m=>{if(m.isMesh)m.castShadow=!low&&['char1','Complexion','Hair'].includes(m.name)})
  const shadow=shade(1.21,1.08)
  scene.add(body)
  const slot={role,variant,actor,shadow,dye,fibers:body.getObjectByName('Fibers'),id:null,used:false,last:0}
  pool.push(slot)
  return slot
 }
 let run
 return (r,dt,me=0)=>{
  const changed=run!==r.run
  run=r.run
  for(const item of pool)item.used=false
  if(r.roam){
   for(const [i,p] of r.players.entries())if(p&&!p.ai&&people[i])express(people[i],p,r,dt,i)
   const self=r.players[me],focus=self?.seat?r.ride:self
   const nearby=[]
   for(const p of r.citizens||[]){
    if(!p||p.hidden||p.active===false||!focus)continue
    const d=Math.hypot(p.x-focus.x,p.s-focus.s)
    if(d<(low?22:36)||p.role==='officer'&&d<54)nearby.push({p,d})
   }
   nearby.sort((a,b)=>a.d-b.d)
   const visible=new Set(nearby.filter(({p})=>p.role==='walker').slice(0,low?2:4).map(({p})=>p.id))
   let walking=0
   for(const {p,d} of nearby){
    const role=p.role,variant=p.id%2
    if(role==='walker'&&++walking>(low?2:4))continue
    let slot=pool.find(o=>!o.used&&o.id===p.id)
    // Reserve each returning actor's existing skeleton even when ranks
    // change as two walkers pass one another.
    if(!slot)slot=pool.find(o=>!o.used&&o.role===role&&o.variant===variant&&!visible.has(o.id))
    if(!slot&&role==='walker'&&pool.filter(o=>o.role==='walker').length>=(low?2:4))
     slot=pool.find(o=>o.role==='walker'&&!o.used&&!visible.has(o.id))
    slot??=spawn(role,variant)
    const {actor,shadow}=slot,{body}=actor
    const fresh=slot.id!==p.id||!body.visible||changed
    slot.used=true;slot.id=p.id
    if(fresh){
     slot.dye(p.id);body.name='Ocean Court • '+p.role+' '+p.id
     body.position.set(p.x,.014,-p.s);body.rotation.y=Math.PI-p.a
     actor.run.time=(p.id*.061)%actor.run.getClip().duration
     actor.idle.time=(p.id*.47)%actor.idle.getClip().duration
    }
    body.visible=shadow.visible=true
    const blend=1-Math.exp(-dt*16)
    body.position.x+=(p.x-body.position.x)*blend
    body.position.z+=(-p.s-body.position.z)*blend
    const gap=Math.PI-p.a-body.rotation.y
    body.rotation.y+=Math.atan2(Math.sin(gap),Math.cos(gap))*blend
    body.position.y=.014
    const state={...p,mode:1,energy:100,aim:false,fresh}
    actor.mixer.update(dt);actor.update(dt,state)
    actor.pose(dt,state,r.t,'roam')
    body.position.y+=stepHeight(body.position.x,-body.position.z)
    express(actor,state,r,dt,-1)
    shadow.position.copy(body.position);shadow.position.y+=.009
    slot.fibers.visible=d<(low?4.5:9)&&role!=='officer'
   }
  }
  for(const o of pool)if(!o.used)o.actor.body.visible=o.shadow.visible=false
 }
}
