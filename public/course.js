export const lane=s=>s<26||s>226?0:12*Math.sin((s-26)*Math.PI/100)**3
export const wave=(x,s,t)=>.19*Math.sin(x*.48+s*.38+t*2.6)+.12*Math.sin(s*.68-x*.23-t*2)+.06*Math.cos(x*1.7+t*3)
export const gates=[[270,9],[315,-10],[360,11],[405,0]]
