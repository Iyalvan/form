// runs inside the page: every exercise, pose, label and session must be complete.
(function(){const R=[];
try{
const len=(a,b)=>Math.hypot(...sub(a,b));let low={};
for(const id in poses){
 if(!ex[id])R.push('no ex '+id);
 for(const o of [false,true])for(let j=0;j<=10;j++){const m=model(id,j/10,o),J=m.joints;
  for(const i of side){const q=J[i],e={ua:len(q.shoulder,q.elbow)-32,fa:len(q.elbow,q.wrist)-33,th:len(q.hip,q.knee)-46,sh:len(q.knee,q.ankle)-46};
   for(const k in e)if(!(Math.abs(e[k])<1.7)){const key=id+' '+k+i;if(!low[key]||Math.abs(e[k])>Math.abs(low[key][0]))low[key]=[+e[k].toFixed(1),j]}
   for(const k of ['knee','elbow','wrist','ankle','hip'])if(q[k][1]<3){const key=id+' floor '+k+i;if(!low[key]||q[k][1]<low[key][0])low[key]=[+q[k][1].toFixed(1),j]}}}}
for(const k in low)R.push(k+' '+low[k]);
for(const id in ex){const c=coach[id];if(!c){R.push('no coach '+id);continue}
 for(const k of [...c.main,...c.help])if(!namesOf[k])R.push('zone '+id+' '+k);
 if(!pins[id])R.push('no pins '+id);if(!handKeys[c.grip])R.push('grip '+id);
 for(const p of ex[id].phases)if(!(p.time>0)||!p.breath)R.push('phase '+id+JSON.stringify(p));
 try{checkOf(id);makeStop(id);atlasModel(id);gripModel(id);const m=model(id,.5);for(const k of [...c.main,...c.help])if(!m.spots[k])R.push('spot '+id+' '+k)}catch(e){R.push('fail '+id+' '+e.message)}}
let used=new Set();
for(const c of allSessions){for(const id of c.ids){used.add(id);if(!ex[id]){R.push('missing '+id);continue}
  const f=focusParts[c.name];if(f&&!coach[id].main.some(k=>f.includes(k)))R.push('OFF-TARGET '+c.name+'/'+c.label+': '+ex[id].name+' '+coach[id].main)}
 if(new Set(c.ids).size!=c.ids.length)R.push('dupe '+c.label);
 const eq={'Barbell only':/barbell/i,'Dumbbells only':/dumbbell/i,'Machines only':/machine|leg press|cable|pulldown|pulley/i}[c.label=='Dumbbells only'?c.label:c.name];
 if(eq)for(const id of c.ids)if(!eq.test(ex[id].equip))R.push('EQUIP '+c.name+'/'+c.label+': '+ex[id].name+' ['+ex[id].equip+']');
 for(let w=0;w<12;w++){const p=buildSession(c,w);for(const e of p.items){used.add(e.id);if(!e.reps||!(e.rest>=0))R.push('item '+c.label+e.id)}if(w==0)(window.mins??=[]).push(c.name+'/'+c.label+' '+p.minutes)}}
R.push('unused in sessions: '+Object.keys(ex).filter(i=>!used.has(i)));
const eqc={};for(const e of Object.values(ex))for(const k in kit)if(kit[k].test(e.equip))eqc[k]=(eqc[k]||0)+1;
R.push('exercises '+Object.keys(ex).length+' sessions '+allSessions.length+' '+JSON.stringify(eqc));
R.push('minutes: '+mins.join(' | '));
}catch(e){R.push("FATAL "+e.stack)}
return R.filter(x=>!x.startsWith("minutes"));})();
