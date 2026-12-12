import {catalog,priceFor,repairQuote,unavailable} from './garage.js'
const $=id=>document.getElementById(id)
const txt=(el,msg)=>{if(el.textContent!==msg)el.textContent=msg}
const cr=n=>n.toLocaleString('en-US')+' CR'
export const breakdown=p=>p.result?'Grade '+p.result.grade+'  /  '+p.result.items.map(i=>i.label+' '+(i.amount>0?'+':'')+i.amount.toLocaleString('en-US')).join('  ·  '):''
export function garagePanel(read,seat,send,reset){
 const ui=$('garage'),trigger=$('wallet'),items=$('services'),note=$('pitNote')
 let pending=false,focus=0
 const rows=catalog.map(({id,name,description},i)=>{
  const row=document.createElement('button')
  row.dataset.id=id
  const title=document.createElement('b'),desc=document.createElement('span'),action=document.createElement('strong')
  title.textContent=name;row.append(title,desc,action);items.append(row)
  row.onfocus=()=>{focus=i}
  row.onclick=()=>{
   const r=read()
   if(!ui.open||!r||pending||unavailable(r,seat(),id))return
   pending=true;note.textContent='Updating…'
   send({garage:id,run:r.run})
  }
  return {row,id,description,desc,action}
 })
 function update(){
  const r=read(),p=r?.players[seat()]
  if(!p||r.paused||['lobby','won','lost'].includes(r.stage)){close();return}
  const quote=repairQuote(r.ride)
  const key=document.body.classList.contains('controller')?'L3':'G'
  txt($('balance'),cr(p.bank))
  txt($('pitLabel'),(p.temporary?'Guest · ':'')+key+' / Garage'+(quote&&r.stage==='drive'&&r.driver===seat()?' · '+cr(quote):''))
  if(!ui.open)return
  txt($('pitBalance'),cr(p.bank))
  txt($('pitSave'),p.temporary?'Guest · balance lasts for this room':r.localOnly?'Room balance':'Earned through play · saved for this browser')
  txt($('pitResult'),breakdown(p)||'Last Light pays up to 1,200 CR. Finish both arches and stop at Pier Cinema.')
  for(const {row,id,description,desc,action} of rows){
   const why=unavailable(r,seat(),id),cost=priceFor(p,r.ride,id)
   row.setAttribute('aria-disabled',String(!!why||pending))
   txt(desc,why||description)
   txt(action,why==='Equipped'?'On':cost?cr(cost):id==='repair'?'Clear':'Equip')
  }
 }
 function close(){if(ui.open)ui.close();pending=false}
 function cycle(step){focus=(focus+step+rows.length)%rows.length;rows[focus].row.focus()}
 trigger.onclick=()=>{
  if(ui.open)return close()
  if(!read()||!$('veil').hidden||document.querySelector('dialog[open]'))return
  reset();note.textContent='';ui.showModal();update();cycle(0)
 }
 $('pitClose').onclick=close
 ui.onclose=()=>{pending=false;trigger.blur();reset()}
 ui.onkeydown=e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();cycle(e.key==='ArrowUp'?-1:1)}
 }
 ui.addEventListener('pitpad',e=>{if(e.detail)cycle(e.detail);else rows[focus].row.click()})
 return {update,close,reply(result){pending=false;note.textContent=result.message}}
}
