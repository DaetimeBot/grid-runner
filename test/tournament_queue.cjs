/* Queueing for a tournament while riding the main arena (2.10): the queue button, the countdown, the move out of the main arena together,
   riders who are benched or never queued staying put, going to the menu while queued, and Back to the main arena afterwards.
   Uses a fake relay with several rooms (the main arena and the tournament lobby are separate connections, like the real thing).
   Run: node test/tournament_queue.cjs [path to grid-runner.html].  Needs Playwright (npm i playwright). */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const DELAY=30,S=new Map();/* room name -> Map(peer id -> {page, by, presence}) */
const members=n=>S.get(n)||new Map();
function push(n){const l=[...members(n)].map(([peer,p])=>({peer,by:p.by,presence:JSON.parse(JSON.stringify(p.presence))}));for(const p of members(n).values())setTimeout(()=>p.page.evaluate(([nm,list])=>window.__peersUpdate&&window.__peersUpdate(nm,list),[n,l]).catch(()=>{}),DELAY)}
function relay(n,from,t,d){for(const [pid,p] of members(n))setTimeout(()=>p.page.evaluate(([nm,tp,dt,f,me])=>window.__deliver&&window.__deliver(nm,tp,dt,f,me),[n,t,d,from,pid===from]).catch(()=>{}),DELAY)}
const INIT=`(()=>{const ME=window.__ME,rooms={},store={};
 function mkRoom(name){if(rooms[name])return rooms[name];const handlers={},fns=[],peers=[],my=name+'/'+ME.idx;
  const r={name,peers:()=>peers,onPeers(fn){fns.push(fn);return()=>{const i=fns.indexOf(fn);if(i>=0)fns.splice(i,1)}},
   presence(p){window.__bus(name,'presence',p);return Promise.resolve()},emit(t,d){window.__bus(name,'emit',[t,d]);return Promise.resolve()},
   on(t,f){(handlers[t]=handlers[t]||[]).push(f);return()=>{const a=handlers[t],i=a.indexOf(f);if(i>=0)a.splice(i,1)}},
   join(n){return Promise.resolve(mkRoom(n))},leave(){window.__bus(name,'leave',null);delete rooms[name];return Promise.resolve()},
   _upd(l){peers.length=0;for(const p of l)peers.push({peer:p.peer,by:p.by,isMe:p.peer===my,sameTab:p.peer===my,kind:'viewer',presence:p.presence});fns.slice().forEach(f=>f({peers}))},
   _deliver(t,d,from,me){(handlers[t]||[]).slice().forEach(h=>h({data:d,peer:from,isMe:me,sameTab:me}))}};
  rooms[name]=r;window.__bus(name,'join',null);return r}
 window.__peersUpdate=(n,l)=>{rooms[n]&&rooms[n]._upd(l)};window.__deliver=(n,t,d,f,me)=>{rooms[n]&&rooms[n]._deliver(t,d,f,me)};
 const doc=p=>({get:async()=>({exists:!!store[p],data:()=>store[p]}),set:async d=>{store[p]=d},update:async d=>{store[p]=Object.assign(store[p]||{},d)},onSnapshot:()=>()=>{}});
 const col=n=>({limit:()=>col(n),onSnapshot:cb=>{setTimeout(()=>cb({docs:[]}),0);return()=>{}},doc:k=>doc(n+'/'+k)});
 const user={id:async()=>ME.by,me:async()=>({name:ME.name}),profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:'Rider '+i}]))};
 window.claude={use:async n=>n==='room'?mkRoom('main-1'):n==='user'?user:n==='db'?{doc,collection:col}:null};
})();`;
async function mk(browser,idx,by,name){
 const ctx=await browser.newContext(process.env.PHONE?{viewport:{width:390,height:780},deviceScaleFactor:2,hasTouch:true,isMobile:true}:{viewport:{width:520,height:340}});const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+name+' '+e.message+' '+String(e.stack||'').split('\n').slice(1,4).join(' | ')));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.addInitScript('window.__ME='+JSON.stringify({idx,by,name})+';');
 await page.exposeFunction('__bus',(room,kind,payload)=>{const pid=room+'/'+idx;
  if(kind==='join'){if(!S.has(room))S.set(room,new Map());if(!S.get(room).has(pid))S.get(room).set(pid,{page,by,presence:{}});push(room)}
  else if(kind==='presence'){const m=members(room).get(pid);if(m){Object.assign(m.presence,payload);push(room)}}
  else if(kind==='emit')relay(room,pid,payload[0],payload[1]);
  else if(kind==='leave'){members(room).delete(pid);push(room)}});
 await page.addInitScript(INIT);
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(600);
 await page.evaluate(n=>{myName=n},name);return{page,ctx,errs}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const SH=process.env.SHOTS?process.env.SHOTS+'/':null,shot=(p,n)=>SH?p.screenshot({path:SH+n}):Promise.resolve();
const wf=async(page,fn,arg,ms=15000)=>{try{await page.waitForFunction(fn,arg,{timeout:ms});return true}catch(e){return false}};
const mainPres=(i)=>{const m=members('main-1').get('main-1/'+i);return m&&m.presence};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const NM=['Alice','Bob','Cara','Dan','Eve'],ID=['uA','uB','uC','uD','uE'];
 const R=[];for(let i=0;i<5;i++)R.push(await mk(browser,i,ID[i],NM[i]));
 const [A,B,C,D,E]=R,pg=R.map(r=>r.page);
 const all=(fn,arg)=>Promise.all(pg.map(p=>p.evaluate(fn,arg)));
 /* ---------- everybody rides the main arena ---------- */
 await all(()=>{$('go').onclick()});
 ok((await Promise.all(pg.map(p=>wf(p,()=>run&&remotes.size>=4)))).every(Boolean),'five riders are in the main arena and see each other',await all(()=>remotes.size));
 const T0=await all(()=>({show:getComputedStyle($('tqb')).display!=='none',txt:$('tqb').textContent,room:room===mainRoom}));
 ok(T0.every(x=>x.show&&x.txt==='Tournament'&&x.room),'a Tournament button is on the screen while riding the main arena',T0[0]);
 /* ---------- queue while riding ---------- */
 await A.page.evaluate(()=>$('tqb').click());
 ok(await A.page.evaluate(()=>$('lobby').style.display==='block'&&/Host a tournament/.test($('lobby').innerText)),'the button opens the tournament panel on top of the ride');
 await A.page.locator('#lobby button',{hasText:'Host a tournament'}).click();await sleep(300);
 const code=await A.page.evaluate(()=>lob.code);ok(/^[A-HJ-NP-Z2-9]{5}$/.test(code),'hosting makes a code',code);
 for(const x of [B,C,E]){await x.page.evaluate(()=>$('tqb').click());await x.page.fill('#lobby input[aria-label="Tournament code"]',code);await x.page.locator('#lobby button',{hasText:/^Join$/}).click()}
 ok(await wf(A.page,()=>lob.members.length===4),'four riders are in the queue',await A.page.evaluate(()=>lob.members.length));await sleep(700);

 await shot(A.page,'q_lobby.png');await all(()=>{$('lobby').style.display='none'});await sleep(300);await shot(C.page,'q_riding.png');
 const Q=await all(()=>({run,main:room===mainRoom,lob:!!lob.r,started:lob.started,alive:P.alive,tqb:$('tqb').textContent,tnm:$('tnm').textContent,on:$('tqb').classList.contains('on'),tr:TN?TN.r.length:-1,rem:remotes.size,tnOn:tnOn(),boxes:BX.filter(b=>b.g&&b.g.visible).length}));
 ok([0,1,2,4].every(i=>Q[i].run&&Q[i].main&&Q[i].lob&&!Q[i].started),'queued riders are still riding the main arena',Q);
 ok([0,1,2,4].every(i=>Q[i].tqb==='Tournament queue: 4'&&Q[i].on&&Q[i].tnm==='Tournament queue (4)'),'their button shows the queue size',Q.map(x=>x.tqb));
 ok(Q[3].tqb==='Tournament'&&!Q[3].lob&&Q[3].run,'a rider who did not queue sees the normal button');
 ok(Q.every(x=>x.rem===4),'everybody still sees all the other riders in the main arena',Q.map(x=>x.rem));
 ok(Q.every(x=>!x.tnOn&&x.boxes>0),'a queued rider still plays the normal game: item boxes are on and tournament rules are off',Q.map(x=>[x.tnOn,x.boxes]));
 /* bench Eve: she stays queued but will not be moved */
 await A.page.evaluate(()=>tqOpen());await sleep(200);
 await A.page.evaluate(()=>{[...document.querySelectorAll('#lobby .row')].find(r=>r.textContent.includes('Eve')).querySelectorAll('button').forEach(b=>/bench/i.test(b.textContent)&&b.click())});await sleep(600);
 const LA=await A.page.evaluate(()=>$('lobby').innerText);
 ok(/Bracket for 3 riders/.test(LA)&&/1\. 3 riders, smaller arena, first to 15\. Last place is out/.test(LA)&&/2\. 2 riders, smallest arena, first to 10\. Head to head/.test(LA)&&/Start tournament \(3 riders\)/.test(LA),'with Eve benched the host sees the bracket for 3 riders: two matches',LA.slice(0,500));
 ok(!/Ride the main arena while you wait/.test(LA),'no "ride the main arena" button while you already are');
 await A.page.evaluate(()=>{$('lobby').style.display='none'});
 /* Bob goes to the menu; he stays in the queue */
 await B.page.evaluate(()=>toMenu());await sleep(500);
 const BM=await B.page.evaluate(()=>({run,lob:!!lob.r,started:lob.started,tnm:$('tnm').textContent,tn:!!TN,main:room===mainRoom}));
 ok(!BM.run&&BM.lob&&!BM.started&&BM.tn&&BM.main&&BM.tnm==='Tournament queue (3)','leaving to the menu keeps Bob in the queue',BM);
 ok(await wf(D.page,()=>remotes.size===3),"Dan's arena no longer shows Bob's bike",await D.page.evaluate(()=>remotes.size));
 /* ---------- Start: countdown ---------- */
 await all(()=>{TCDV=4});
 await A.page.evaluate(()=>tqOpen());await sleep(200);
 await A.page.locator('#lobby button',{hasText:/Start tournament \(3 riders\)/}).click();
 ok(await wf(A.page,()=>$('tcd').classList.contains('on')&&/Tournament starts in/.test($('tcd').textContent)),'pressing Start shows the countdown to the host');
 for(const p of [pg[1],pg[2],pg[4]])await wf(p,()=>$('tcd').classList.contains('on'),null,6000);
 const CD=await all(()=>({on:$('tcd').classList.contains('on'),t:$('tcd').textContent,run,main:room===mainRoom,started:lob.started,n:+(($('tcd').querySelector('.et')||{}).textContent)}));
 ok([0,1,2].every(i=>CD[i].on&&/Tournament starts in/.test(CD[i].t)&&CD[i].n>0&&CD[i].n<=4&&!CD[i].started),'every queued rider in the tournament sees a countdown',CD.map(x=>[x.on,x.n]));
 ok(CD[0].run&&CD[0].main&&CD[2].run&&CD[2].main&&!CD[1].run,'and for now Alice and Cara are still in the main arena, Bob on the menu');
 ok(/moved out of the main arena/.test(CD[0].t)&&/moved out of the main arena/.test(CD[2].t)&&/Get ready to ride/.test(CD[1].t),'riders in the arena are told they will be moved',[CD[0].t,CD[1].t]);
 ok(!CD[3].on,'a rider who never queued sees nothing');
 ok(CD[4].on&&/not in this tournament/.test(CD[4].t),'the benched rider is told she is not in it and stays',CD[4].t);
 ok(/Starting in \d+ seconds?/.test(await A.page.evaluate(()=>$('lobby').innerText))&&!/Start tournament \(/.test(await A.page.evaluate(()=>$('lobby').innerText)),"the host's panel shows the countdown instead of the Start button");
 await shot(C.page,'q_countdown.png');await shot(A.page,'q_countdown_panel.png');await A.page.evaluate(()=>{$('lobby').style.display='none'});
 /* Eve leaves the queue during the countdown: her banner goes away and she stays in the arena */
 await E.page.evaluate(()=>leaveLobby());await sleep(300);
 ok(await E.page.evaluate(()=>!$('tcd').classList.contains('on')&&!lob.r&&run&&room===mainRoom&&$('tqb').textContent==='Tournament'),'leaving the queue during the countdown cancels it for that rider');
 /* ---------- the move ---------- */
 ok((await Promise.all([0,1,2].map(i=>wf(pg[i],()=>run&&lob.started&&room===lob.r&&TN&&TN.st===1&&!$('tcd').classList.contains('on'),null,12000)))).every(Boolean),'when the countdown ends Alice, Bob and Cara are all in the tournament');
 await sleep(900);
 const M=await all(()=>({run,inLb:room===lob.r,hud:document.querySelector('#kills small').firstChild.textContent,win:WIN,half:HALF,rows:rows().length,rem:remotes.size,alive:P.alive,ais:AIs.every(a=>a.off),tcd:$('tcd').classList.contains('on'),lbp:$('lb').querySelector('p').textContent,rd:$('rd')?$('rd').textContent:''}));
 ok([0,1,2].every(i=>M[i].run&&M[i].inLb&&M[i].win===15&&M[i].half===320&&/Match 1 of 2, first to 15/.test(M[i].hud)),'match 1 of 2: smaller arena, first to 15 (3 riders)',M.slice(0,3).map(x=>[x.win,x.half,x.hud]));
 ok([0,1,2].every(i=>M[i].rem===2&&M[i].rows===3&&M[i].ais&&!M[i].tcd),'they only see each other, no bots, no countdown left',M.slice(0,3).map(x=>[x.rem,x.rows]));
 ok([0,1,2].every(i=>/last place at the end is out/.test(M[i].lbp)),'the leaderboard text says last place is out',M[0].lbp);
 ok(M[3].run,"Dan is still riding the main arena");
 ok(await wf(D.page,()=>remotes.size===1,null,5000),"Dan's arena no longer shows Alice, Bob or Cara (they were moved out), only Eve",await D.page.evaluate(()=>remotes.size));
 const mp=[0,1,2].map(i=>mainPres(i));
 ok(mp.every(p=>p&&p.me===0),'their main arena presence is cleared, so nobody there sees them',mp.map(p=>p&&p.me));
 ok(await E.page.evaluate(()=>run&&room===mainRoom&&!lob.r),'Eve is still in the main arena');
 await sleep(800);
 ok(await D.page.evaluate(()=>!tnOn()&&!tnSpec()&&P.t<1e8&&BX.some(b=>b.g&&b.g.visible)),'Dan keeps playing normally: item boxes on, not held as a spectator');
 ok(await E.page.evaluate(()=>!tnOn()&&!tnSpec()&&P.t<1e8),'and Eve, who was benched, is not turned into a spectator either');
 ok(await D.page.evaluate(()=>run&&room===mainRoom&&P.alive!==undefined),'and Dan');
 /* ---------- match 1 and the rider who is out ---------- */
 await A.page.evaluate(()=>{TS.grace=0});
 for(let i=0;i<3;i++)await pg[i].evaluate(v=>{P.score=v},[5,9,2][i]);await sleep(800);
 await B.page.evaluate(()=>{P.score=15});
 ok((await Promise.all([0,1,2].map(i=>wf(pg[i],()=>tnHold&&TN.st===2,null,12000)))).every(Boolean),'Bob reaching 15 ends match 1');await sleep(500);
 const RS=await Promise.all([0,1,2].map(i=>pg[i].evaluate(()=>({e:TN.e.slice(),p:$('tnp').innerText,btn:[...$('tnp').querySelectorAll('button')].map(b=>b.textContent)}))));
 ok(RS.every(x=>JSON.stringify(x.e)==='["uC"]')&&RS.every(x=>/Match 1 of 2 is over/.test(x.p)&&/Cara is out\. 2 riders are left/.test(x.p)&&/Next: match 2 of 2, smallest arena, first to 10\. Winner takes all/.test(x.p)),'Cara is out and the next match is the head to head final',RS[0].p.slice(0,300));
 ok(RS[2].btn.includes('Back to the main arena')&&!RS[0].btn.includes('Back to the main arena')&&!RS[1].btn.includes('Back to the main arena'),'only the rider who is out gets Back to the main arena',RS.map(x=>x.btn));
 await shot(C.page,'q_out.png');
 /* Cara goes back to the main arena, where the others see her again */
 await C.page.evaluate(()=>{[...$('tnp').querySelectorAll('button')].find(b=>b.textContent==='Back to the main arena').click()});await sleep(500);
 const CB=await C.page.evaluate(()=>({run,main:room===mainRoom,lob:!!lob.r,tn:TN,half:HALF,win:WIN,alive:P.alive,tqb:$('tqb').textContent,panel:$('tnp').style.display}));
 ok(CB.run&&CB.main&&!CB.lob&&CB.tn===null&&CB.half===450&&CB.win===30&&CB.panel==='none'&&CB.tqb==='Tournament','Back to the main arena puts Cara back in the normal game',CB);
 ok(await wf(D.page,()=>remotes.size===2,null,8000),'and Dan sees her ride again',await D.page.evaluate(()=>remotes.size));
 ok(await wf(E.page,()=>remotes.size===2,null,8000),'and so does Eve (Dan and Cara)',await E.page.evaluate(()=>remotes.size));
 /* ---------- final ---------- */
 await A.page.evaluate(()=>tnNext());
 ok((await Promise.all([0,1].map(i=>wf(pg[i],()=>run&&TN.st===1&&TN.m===2&&!tnHold,null,12000)))).every(Boolean),'match 2 (the final) starts for Alice and Bob');await sleep(700);
 const F2=await Promise.all([0,1].map(i=>pg[i].evaluate(()=>({win:WIN,half:HALF,rows:rows().length,hud:document.querySelector('#kills small').firstChild.textContent}))));
 ok(F2.every(x=>x.win===10&&x.half===225&&x.rows===2&&/Match 2 of 2, first to 10/.test(x.hud)),'the final: smallest arena, first to 10, two riders',F2);
 await A.page.evaluate(()=>{TS.grace=0;P.score=4});await sleep(400);await B.page.evaluate(()=>{P.score=10});
 ok((await Promise.all([0,1].map(i=>wf(pg[i],()=>tnHold&&TN.st===3,null,12000)))).every(Boolean),'Bob wins the tournament');await sleep(400);
 const FB=await Promise.all([0,1].map(i=>pg[i].evaluate(()=>({p:$('tnp').innerText,btn:[...$('tnp').querySelectorAll('button')].map(b=>b.textContent)}))));
 ok(/You win the tournament/.test(FB[1].p)&&/Bob wins the tournament/.test(FB[0].p)&&FB.every(x=>x.btn.includes('Back to the main arena')&&x.btn.includes('Back to menu')),'the champion screen offers Back to the main arena',FB.map(x=>x.btn));
 await B.page.evaluate(()=>{[...$('tnp').querySelectorAll('button')].find(b=>b.textContent==='Back to the main arena').click()});await sleep(500);
 ok(await B.page.evaluate(()=>run&&room===mainRoom&&!lob.r&&TN===null&&HALF===450),'Bob is back in the main arena');
 ok(await wf(D.page,()=>remotes.size===3,null,8000),'Dan sees Bob too',await D.page.evaluate(()=>remotes.size));
 /* ---------- a rider who is not running when the tournament starts is not pulled into a menu loop ---------- */
 const errs=R.map(r=>r.errs).flat();
 ok(errs.length===0,'no page errors',errs.slice(0,5));
 await browser.close();
 console.log(fails?('\n'+fails+' FAILED'):'\nALL PASSED');process.exit(fails?1:0)})();
