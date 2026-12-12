import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {walkHeight} from './curbs.js'

// Sixteen strips of sun-bleached timber. Narrow earlywood bands bend around
// the knots. Individual boards pick a strip, tint and a grain direction.
function decking(low){
 const width=low?512:1024,height=width/2,rows=height/16
 const data=new Uint8Array(width*height*4)
 let state=25871
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 for(let j=0;j<16;j++){
  const knot=.17+.64*rand(),cy=.26+.48*rand(),tint=rand()*22
  for(let y=0;y<rows;y++){
   const age=rand()*17,edge=y===0||y===rows-1
   for(let x=0;x<width;x++){
    const u=x/width,v=y/rows,dx=(u-knot)*16,dy=v-cy
    const radius=Math.sqrt(dx*dx+dy*dy)
    const warp=dy*.27/(.085+radius*radius)+.11*Math.sin(11*u+j)
    const ring=Math.sin(57*v+warp*9+2*Math.sin(u*5+v*3))
    const knotShadow=Math.max(0,1-radius*4)*69
    const tone=tint+age+rand()*19+ring*12-knotShadow-(edge?26:0)
    const i=4*((rows*j+y)*width+x)
    data[i]=128+tone;data[i+1]=94+tone;data[i+2]=69+tone;data[i+3]=255
   }
  }
 }
 const wood=new T.DataTexture(data,width,height)
 wood.colorSpace=T.SRGBColorSpace;wood.generateMipmaps=true
 wood.minFilter=T.LinearMipmapLinearFilter;wood.magFilter=T.LinearFilter
 wood.anisotropy=low?2:6;wood.needsUpdate=true
 return new T.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.012,roughness:.81,vertexColors:true})
}

function pierSign(){
 const c=document.createElement('canvas');c.width=768;c.height=320
 const g=c.getContext('2d')
 g.fillStyle='#f5efd9';g.fillRect(0,0,768,320)
 g.fillStyle='#123745';g.fillRect(9,9,750,302)
 g.textAlign='center';g.fillStyle='#ffbf59';g.font='bold 65px sans-serif'
 g.fillText('M A R I N A',384,87)
 g.fillStyle='#fffbee';g.font='bold 101px sans-serif';g.fillText('PUBLIC PIER',384,202,712)
 g.font='bold 49px sans-serif';g.fillText('NO VEHICLES',384,279)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.23,roughness:.38})
}

export function addLanding({scene,low,curb,box}){
 const group=new T.Group();group.name='Marina • foot piers'
 const timber=[],bars=[],round=[],labels=[]
 const navy=0x1a3640,steel=0x89989b,cream=0xefe5c8,ochre=0xffad35,rubber=0x292831
 const wood=decking(low),alloy=new T.MeshStandardMaterial({metalness:.41,roughness:.39})
 const part=(list,x,y,s,w,h,d,color,rot=0)=>{
  const m=new T.Matrix4().makeRotationX(rot).scale(new T.Vector3(w,h,d))
  list.push([m.setPosition(x,y,-s),new T.Color(color)])
 }
 const bar=(...args)=>part(bars,...args)
 const post=(x,y,s,r,h,color)=>part(round,x,y,s,r,h,r,color)
 const rod=(x,y,s,r,length,color)=>part(round,x,y,s,r,length,r,color,Math.PI/2)
 const tint=new T.Color()
 for(const side of [-1,1]){
  const x=side*10.5
  for(let i=0;i<50;i++){
   const s=226+(i+.5)*.19
   const plank=new T.BoxGeometry(3.6,.092,.182)
   const {uv}=plank.attributes,colors=[]
   tint.setScalar(.78+.21*Math.sin(i*2.61+side))
   for(let n=0;n<uv.count;n++){
    uv.setXY(n,i%2?1-uv.getX(n):uv.getX(n),((i*7)%16+.045+.91*uv.getY(n))/16)
    colors.push(tint.r,tint.g,tint.b)
   }
   plank.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   plank.translate(x,walkHeight-.046,-s);timber.push(plank)
   if(!low)for(const dx of [-1.47,1.47])post(x+dx,walkHeight+.002,s,.014,.005,steel)
  }
  // Stringers bridge the entire deck. Pairs of piles carry transverse caps
  // beneath the joists, well below the wave trough at their lower ends.
  for(const dx of [-1.55,0,1.55])bar(x+dx,.203,230.75,.173,.22,9.5,0x56453a)
  for(const s of [226.23,229.24,232.26,235.26]){
   bar(x,.045,s,3.54,.18,.205,0x514334)
   for(const k of [-1,1]){
    post(x+k*1.53,-.79,s,.149,1.62,0x3c3732)
    post(x+k*1.53,-.27,s,.156,.12,steel)
    bar(x+k*1.751,-.184,s,.133,.98,.25,rubber)
    bar(x+k*1.751,.208,s,.14,.069,.26,ochre)
   }
  }
  for(const k of [-1,1]){
   const edge=x+k*1.72
   bar(edge,.458,230.2,.144,.114,10.39,navy)
   for(let j=0;j<=6;j++){
    const s=225+10.39*j/6
    post(edge,.94,s,.048,1.08,navy)
    post(edge,.54,s,.078,.11,steel)
    post(edge,1.358,s,.052,.098,ochre)
    post(edge,1.476,s,.055,.038,cream)
   }
   for(const y of [.752,1.076,1.469])rod(edge,y,230.195,y>1.4?.042:.022,10.39,y>1.4?cream:steel)
   for(const s of [228.49,233.08]){
    // Cast two-horn cleat seated on the steel edge channel.
    bar(edge,.53,s,.134,.04,.429,steel)
    for(const end of [-1,1])post(edge,.595,s+.085*end,.034,.117,navy)
    rod(edge,.655,s,.035,.407,steel)
   }
   // Return the guard to the existing concrete sidewalk rail.
   const outer=k===side,stop=side*(outer?13.025:8.31),mid=(edge+stop)/2
   post(stop,.93,225,.058,1.074,navy)
   for(const y of [.75,1.074,1.465])bar(mid,y,225,Math.abs(stop-edge),.061,.063,y>1.4?cream:steel)
   post(edge,.932,225,.09,1.056,navy)
   for(const y of [1.16,1.34])post(edge,y,225,.095,.084,ochre)
  }
  for(const dx of [-.86,0,.86])post(x+dx,.936,235.39,.044,1.08,navy)
  for(const y of [.47,.752,1.076,1.469])bar(x,y,235.39,3.44,y<.5?.134:.064,.075,y>1.4?cream:navy)
  bar(x,.195,235.443,3.58,.22,.11,navy)
  for(const dx of [-1.21,1.21]){
   post(x+dx,-.183,235.544,.112,.99,rubber)
   post(x+dx,.162,235.544,.117,.077,ochre)
  }
  const sx=side*12.22
  post(sx,2.072,225,.057,1.34,navy)
  bar(sx,2.635,225,1.863,.787,.109,navy)
  labels.push(new T.PlaneGeometry(1.81,.75).translate(sx,2.635,-224.939))
  // Front fascia shields the end of the fill. Leave the ramp channel
  // between x = −8.25 and +8.25 unobstructed in both directions.
  box(side*10.877,-.616,226.048,5.246,1.57,.095,curb)
  for(const d of [8.455,12.568,13.294]){
   bar(side*d,-.452,226.116,.193,1.278,.125,rubber)
   bar(side*d,.111,226.119,.203,.101,.131,ochre)
  }
 }
 function mesh(g,m,label){
  const o=new T.Mesh(g,m);o.name=label;o.receiveShadow=true;o.castShadow=!low;group.add(o)
 }
 function hardware(g,parts,label){
  const batch=new T.InstancedMesh(g,alloy,parts.length)
  parts.forEach(([m,color],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,color)})
  batch.castShadow=!low;batch.receiveShadow=true;batch.name=label;group.add(batch)
 }
 mesh(mergeGeometries(timber),wood,'Bleached deck boards')
 mesh(mergeGeometries(labels),pierSign(),'Marina signs')
 hardware(new T.BoxGeometry(),bars,'Joists and rub rails')
 hardware(new T.CylinderGeometry(1,1,1,low?7:12),round,'Piles, handrails and cleats')
 scene.add(group)
 return group
}
