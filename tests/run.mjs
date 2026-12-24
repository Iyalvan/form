// usage: node tests/run.mjs [suite...]   needs node 22+ and google chrome (or CHROME=path)
// screenshots go to a temp folder, printed at the end.
import http from 'http';import fs from 'fs';import os from 'os';import path from 'path';import {spawn} from 'child_process';
const here=import.meta.dirname,root=path.dirname(here),out=fs.mkdtempSync(path.join(os.tmpdir(),'form-tests-'));
const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types={html:'text/html',js:'text/javascript',png:'image/png',webmanifest:'application/manifest+json'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// each suite gets its own copy of the site and its own browser, so they can run together
async function open(name,[width,height]){
 const site=path.join(out,name);fs.mkdirSync(site);
 for(const f of ['index.html','sw.js','manifest.webmanifest','icons'])fs.cpSync(path.join(root,f),path.join(site,f),{recursive:true});
 const server={up:true};
 const web=http.createServer((q,r)=>{
  if(!server.up){q.socket.destroy();return}
  const file=path.join(site,new URL(q.url,'http://x').pathname.replace(/^\/form\//,'')||'index.html');
  if(!q.url.startsWith('/form/')||!fs.existsSync(file)){r.writeHead(404).end();return}
  r.writeHead(200,{'content-type':types[file.split('.').pop()]||'text/plain','cache-control':'max-age=600'}).end(fs.readFileSync(file))
 });
 await new Promise(r=>web.listen(0,'127.0.0.1',r));
 const browser=spawn(chrome,['--headless=new','--user-data-dir='+path.join(out,name+'-profile'),'--remote-debugging-port=0','about:blank']);
 const url=await new Promise(r=>browser.stderr.on('data',d=>{const m=String(d).match(/ws:\/\/\S+/);if(m)r(m[0])}));
 const tab=(await(await fetch(`http://127.0.0.1:${new URL(url).port}/json`)).json()).find(x=>x.type=='page');
 const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let n=0;const wait={},errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)wait[m.id](m.result||m.error);if(m.method=='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description)};
 const send=(method,params={})=>new Promise(r=>{wait[++n]=r;ws.send(JSON.stringify({id:n,method,params}))});
 const js=async code=>{const r=await send('Runtime.evaluate',{expression:code,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(code.slice(0,80)+' -> '+r.exceptionDetails.exception?.description);return r.result.value};
 const load=async()=>{await send('Page.navigate',{url:`http://127.0.0.1:${web.address().port}/form/`});await sleep(1500)};
 const snap=async shot=>fs.writeFileSync(path.join(out,`${name}-${shot}.png`),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:width<700});
 await load();await js("window.confirm=()=>true;window.alert=m=>window.lastAlert=m;run.voice=false");
 return {js,send,load,snap,site,server,errors,close(){ws.close();browser.kill();web.close()}}
}

const phone=[393,852],desktop=[1280,900],suites={};
suites.data=[phone,async({js,ok})=>{
 // small limb-length mismatches and one bodyweight move in a dumbbell day are known and accepted
 const known=/^(sideplank ua|squad [uf]a|EQUIP Chest\/Dumbbells only: Push-up|unused in sessions|exercises )/;
 const lines=await js(fs.readFileSync(path.join(here,'data.js'),'utf8'));
 ok('exercise and session data',lines.filter(x=>!known.test(x)),[]);console.log('     ',lines.at(-1))
}];
const flow=async({js,ok,snap})=>{
 ok('no side scroll',await js('document.documentElement.scrollWidth<=innerWidth'));
 await js("selectPlan('Shoulders',5);startWorkout()");let last,steps=0;
 for(;steps<200;steps++){
  last=await js('[run.on,run.phase,ex[current.id].name]');if(!last[0])break;
  await js(last[1]=='ready'?'beginSet()':last[1]=='set'?"$('logKg')&&($('logKg').value=20);finishSet()":last[1]=='rest'?'skipRest()':'run.end=Date.now()-1;tickRun()')
 }
 ok('guided workout reaches the end',last[0],false);await snap('finish');
 ok('all lifts saved',await js('Object.keys(liftLog).length'),5);
 await js("$('modal').close();setWeek(5)");ok('week changes',await js('week'),5);
 await js("selectPlan('Conditioning',0);startCircuit()");await sleep(300);await snap('circuit');
 await js('interval.start=Date.now()-480500;advance()');ok('circuit hands over to stretches',await js('ex[current.id].group'),'Stretch');
 ok('every exercise draws',await js("(()=>{const bad=[];for(const id in ex)try{explore(id);for(const t of [100,500,900])scrub(t);for(const m of ['check','muscle','grip','rep'])panelMode(m)}catch(e){bad.push(id+': '+e.message)}return bad})()"),[]);
};
suites.phone=[phone,flow];suites.desktop=[desktop,flow];
suites.app=[phone,async({js,ok,send,load,site,server})=>{
 await js('navigator.serviceWorker.ready.then(()=>1)');await sleep(500);
 ok('manifest is valid',(await send('Page.getAppManifest')).errors,[]);
 ok('installable',(await send('Page.getInstallabilityErrors')).installabilityErrors,[]);
 server.up=false;await load();ok('opens offline',await js("!!$('model')"));
 server.up=true;const page=path.join(site,'index.html');fs.writeFileSync(page,fs.readFileSync(page,'utf8').replace('<title>','<title>NEW '));
 await load();await load();ok('update shows by second launch',(await js('document.title')).startsWith('NEW'));
}];
suites.tracker=[phone,async({js,ok,load,snap})=>{
 const set=(kg,reps)=>js(`beginSet();$('logKg')&&($('logKg').value='${kg}');$('logReps').value=${reps};finishSet()`);
 await js("selectPlan('Chest',2)");const id=await js('current.id');
 await set(40,10);await js('skipRest()');await set(425,8);
 ok('sets saved with workout name',await js('liftLog[current.id][0]'),{d:await js('today()'),workout:await js("chosen.name+' · '+chosen.label"),sets:[[40,10],[425,8]]});
 await js("$('trainer').scrollIntoView({block:'center'})");await snap('today');
 await js("document.querySelectorAll('#trainer .chip')[1].click()");await sleep(200);await snap('edit');
 await js("$('editKg').value=42.5;document.querySelector('.setedit .primary').click()");
 ok('wrong weight fixed',await js(`liftLog.${id}[0].sets`),[[40,10],[42.5,8]]);
 ok('timer shows the fix',await js("$('trainer').innerText.includes('42.5 kg × 8')"));
 ok('zero reps cannot be saved',await js(`liftDetail('${id}',today(),0);$('editReps').value=0;document.querySelector('.setedit .primary').click();liftLog.${id}[0].sets[0]`),[40,10]);
 const before=await js('run.set');await js("deleteSet(current.id,today(),1)");
 ok('deleted set must be done again',await js(`[run.set,liftLog.${id}[0].sets.length]`),[before-1,1]);
 await js('deleteSet(current.id,today(),0)');ok('last set removed leaves nothing behind',await js('[Object.keys(liftLog),run.set]'),[[],1]);
 ok('empty progress opens',await js("$('modal').innerText.includes('Nothing yet')"));
 await set('',0);ok('zero reps not logged',await js('Object.keys(liftLog)'),[]);await js('skipRest()');await set(-5,8);ok('negative kg becomes none',await js(`liftLog.${id}[0].sets`),[[0,8]]);
 // a log in the first release's format, with no workout names
 await js(`for(const k in liftLog)delete liftLog[k];Object.assign(liftLog,{
  ${id}:Array.from({length:50},(_,i)=>({d:new Date(Date.UTC(2026,0,1+i*3)).toISOString().slice(0,10),sets:[[30+i,10],[30+i,8]]})),
  pullup:[{d:'2026-01-02',sets:[[40,8]]},{d:'2026-01-09',sets:[[25,8],[30,10]]}],
  plank:[{d:'2026-01-02',sets:[[0,20],[0,45]]}],carry:[{d:'2026-01-02',sets:[[20,40]]},{d:'2026-01-05',sets:[[24,40]]}]});saveLog();resetRun()`);
 await load();await js('window.confirm=()=>true;window.alert=m=>window.lastAlert=m;run.voice=false');
 const best=x=>js(`showSet('${x}',bestSet('${x}',liftLog.${x}.flatMap(d=>d.sets)))`);
 ok('best lift',await best(id),'79 kg × 10');ok('best assisted pull-up is least help',await best('pullup'),'25 kg × 8');ok('best hold is longest',await best('plank'),'45 sec');
 await js("selectPlan('Chest',2)");await set(60,10);ok('old days are never dropped',await js(`liftLog.${id}.length`),51);
 ok('assistance not counted as lifted',await js("liftLog.pullup.push({d:today(),sets:[[30,10]]});todayTotals()"),{sets:2,volume:600});
 await js("progress('exercises')");await sleep(200);await snap('progress');
 ok('every lift opens',await js("(()=>{for(const k in liftLog){liftDetail(k);if(/NaN|undefined|Infinity/.test($('modal').innerHTML))return k}return 'ok'})()"),'ok');
 await js(`liftDetail('${id}')`);await sleep(200);await snap('trend');
 ok('chart tap shows the day',await js("(()=>{const s=document.querySelector('.trend svg'),r=s.getBoundingClientRect();s.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+2,bubbles:true}));return $('trendPoint').textContent})()"),'1 Jan · 40');
 ok('chart is full size',await js("document.querySelector('.trend svg').getBoundingClientRect().height>100"));await snap('point');
 ok('detail fits the phone',await js("$('modal').scrollWidth<=$('modal').clientWidth"));
 const saved=await js('JSON.stringify(liftLog)');
 const file=await js("(async()=>{let f;navigator.canShare=()=>true;navigator.share=async o=>{f=o.files[0]};await exportLog();return f.text()})()");
 const load2=text=>js(`importLog(new File([${JSON.stringify(text)}],'a.json'))`);
 await js('deleteHistory()');ok('history deleted',await js("localStorage.getItem('form.log')"),'{}');
 await load2(file);ok('backup restores everything',JSON.parse(await js('JSON.stringify(liftLog)')),JSON.parse(saved));
 await load2(file);ok('second import adds nothing',await js("$('backupNote').textContent"),'Nothing new in that file.');
 await load2(JSON.stringify({app:'form',log:{dip:[{d:'<img>',sets:[[1,1]]},{d:'2026-01-02',sets:[['<b>',1]]},{d:'2026-01-03',workout:{},sets:[[30,9]]}],nope:[{d:'2026-01-01',sets:[[1,1]]}]}}));
 ok('bad entries dropped',await js('[liftLog.dip,liftLog.nope]'),[[{d:'2026-01-03',sets:[[30,9]]}],null]);
 await load2('hello');ok('wrong file refused',await js('lastAlert'),'That file is not a FORM backup.');
 await js("Storage.prototype.setItem=()=>{throw Error('full')};saveLog()");ok('failed save is reported',(await js('lastAlert')).startsWith('This device could not save'));
}];

suites.resume=[phone,async({js,ok,load,snap})=>{
 const quiet="window.confirm=()=>true;window.alert=m=>window.lastAlert=m";
 const reopen=async()=>{await load();await js(quiet)},where='[chosen.name,chosen.label,ex[current.id].name,run.set,run.phase,run.on]';
 await js("selectPlan('Chest',2);startWorkout();pick(plan.items.findIndex(e=>e.s==1));swapIn(1,swapsFor(chosen.ids[1]).find(id=>!plan.ids.includes(id)));pick(plan.items.findIndex(e=>e.s==1));beginSet();$('logKg').value=40;$('logReps').value=10;finishSet()");
 const before=await js(where),end=await js('run.end'),ids=await js('plan.ids');await reopen();
 ok('reopens on the same exercise, set and rest',await js(where),before);ok('rest timer kept its end time',await js('run.end'),end);ok('swapped exercise kept',await js('plan.ids'),ids);
 ok('timer is counting',await js("/^0[01]:\\d\\d$/.test($('runLeft').textContent)&&run.left<=current.rest"));await snap('rest');
 await js("const p=store.read('place');p.restEnd=Date.now()-1;Storage.prototype.setItem.call(localStorage,'form.place',JSON.stringify(p))");await reopen();
 ok('rest that ran out is over',await js('[run.phase,run.set]'),['ready',2]);
 await js('beginSet()');await reopen();ok('closed mid-set: set is ready to redo',await js('[run.phase,run.set]'),['ready',2]);
 const broken=async(what,edit)=>{await js(`{const p=store.read('place');${edit};store.write('place',p)}`);await reopen();ok(what,await js('chosen.name'),'Upper A');await js("selectPlan('Chest',2)")};
 await broken('old place is ignored','p.at-=5*3600e3');await broken('renamed workout is ignored',"p.label='gone'");await broken('removed exercise is ignored',"p.changes={0:'gone'}");
 await js('finish()');await reopen();ok('finished workout does not reopen',await js('chosen.name'),'Upper A');
 await js(`for(const k in liftLog)delete liftLog[k];const W='Chest · Heavy & <b>',R=chosen.name+' · '+chosen.label,A=chosen.ids[0],B=chosen.ids[1];Object.assign(liftLog,{
  [B]:[{d:'2026-01-02',workout:R,sets:[[50,10]]},{d:'2026-01-09',workout:R,sets:[[45,10]]}],[A]:[{d:'2026-01-02',workout:R,sets:[[60,8]]},{d:'2026-01-09',workout:R,sets:[[60,8],[60,9]]}],
  pullup:[{d:'2026-01-02',sets:[[40,8]]},{d:'2026-01-09',workout:R,sets:[[30,8]]}],dip:[{d:'2026-01-05',workout:W,sets:[[0,8]]}]});saveLog();progress()`);
 ok('workouts listed newest first',await js("pastWorkouts().map(w=>[w.date,w.entries.length])"),[['2026-01-09',3],['2026-01-05',1],['2026-01-02',2],['2026-01-02',1]]);
 await sleep(200);await snap('workouts');await js('workoutDetail(0)');await sleep(200);await snap('workout');
 ok('compared with last time, in workout order',await js("[...document.querySelectorAll('#modal .change')].map(e=>e.textContent)"),['↑ Better','↓ Lower','↑ Better']);
 ok('imported names stay plain text',await js("workoutDetail(1);[$('modalTitle').textContent,$('modalTitle').children.length]"),['Chest · Heavy & <b>',0]);
}];

const names=process.argv.slice(2).length?process.argv.slice(2):Object.keys(suites);let failed=0;
await Promise.all(names.map(async name=>{
 const [size,test]=suites[name],page=await open(name,size);
 const ok=(what,got,want=true)=>{const pass=JSON.stringify(got??null)==JSON.stringify(want);if(!pass)failed++;console.log(pass?'PASS':'FAIL',name+':',what,pass?'':JSON.stringify(got)+' wanted '+JSON.stringify(want))};
 try{await test({...page,ok});ok('no page errors',page.errors,[])}catch(e){failed++;console.log('FAIL',name+':',e.message)}finally{page.close()}
}));
console.log(failed?failed+' FAILED':'ALL PASS','· screenshots in',out);process.exit(failed?1:0)
