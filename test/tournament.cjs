/* Tournaments (2.9, brackets for 2 to 12 riders 2.10, any number 2.38): five riders through the lobby, bench, three matches, eliminations, spectating, results, champion, and the tie rule. Run: node test/tournament.cjs [path to grid-runner.html].  Needs Playwright (npm i -D playwright && npx playwright install chromium). Set SHOTS=folder to also save screenshots. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const DELAY=30,peers=new Map();
function pushList(){const list=[...peers].map(([peer,p])=>({peer,by:p.by,presence:JSON.parse(JSON.stringify(p.presence))}));for(const p of peers.values())setTimeout(()=>p.page.evaluate(l=>window.__peersUpdate&&window.__peersUpdate(l),list).catch(()=>{}),DELAY)}
function relayEmit(from,topic,data){for(const [pid,p] of peers)setTimeout(()=>p.page.evaluate(([t,d,f,me])=>window.__deliver&&window.__deliver(t,d,f,me),[topic,data,from,pid===from]).catch(()=>{}),DELAY)}
const INIT=`(()=>{const ME=window.__ME,handlers={},fns=[],peers=[],store={};
 const mk=()=>({peers:()=>peers,onPeers(fn){fns.push(fn);return()=>{}},presence(p){window.__bus('presence',p);return Promise.resolve()},emit(t,d){window.__bus('emit',[t,d]);return Promise.resolve()},on(t,f){(handlers[t]=handlers[t]||[]).push(f);return()=>{}},join(){return Promise.resolve(mk())}});
 const room=mk();
 window.__peersUpdate=l=>{peers.length=0;for(const p of l)peers.push({peer:p.peer,by:p.by,isMe:p.peer===ME.peer,sameTab:p.peer===ME.peer,kind:'viewer',presence:p.presence});fns.forEach(f=>f({peers}))};
 window.__deliver=(t,d,from,me)=>(handlers[t]||[]).forEach(h=>h({data:d,peer:from,isMe:me,sameTab:me}));
 const doc=p=>({get:async()=>({exists:!!store[p],data:()=>store[p]}),set:async d=>{store[p]=d},update:async d=>{store[p]=Object.assign(store[p]||{},d)},onSnapshot:()=>()=>{}});
 const col=n=>({limit:()=>col(n),onSnapshot:cb=>{setTimeout(()=>cb({docs:[]}),0);return()=>{}},doc:k=>doc(n+'/'+k)});
 const user={id:async()=>ME.by,me:async()=>({name:ME.name}),profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:'Rider '+i}]))};
 window.claude={use:async n=>n==='room'?room:n==='user'?user:n==='db'?{doc,collection:col}:null};
})();`;
async function mk(browser,peer,by,name,opts,solo){
 const ctx=await browser.newContext(opts);const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 if(!solo){await page.addInitScript('window.__ME='+JSON.stringify({peer,by,name})+';');
  await page.exposeFunction('__bus',(kind,payload)=>{const me=peers.get(peer);if(!me)return;if(kind==='presence'){Object.assign(me.presence,payload);pushList()}else relayEmit(peer,payload[0],payload[1])});
  await page.addInitScript(INIT)}
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(500);if(!solo)peers.set(peer,{page,by,presence:{}});
 await page.evaluate(n=>{myName=n},name);return{page,ctx,errs}}
const SH=process.env.SHOTS?process.env.SHOTS+'/':null,shot=(p,n)=>SH?p.screenshot({path:SH+n}):Promise.resolve();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wf=async(page,fn,arg,ms=15000)=>{try{await page.waitForFunction(fn,arg,{timeout:ms});return true}catch(e){return false}};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const NM=['Alice','Bob','Cara','Dan','Eve'],ID=['uA','uB','uC','uD','uE'],PE=['pA','pB','pC','pD','pE'];
 const R=[];for(let i=0;i<5;i++)R.push(await mk(browser,PE[i],ID[i],NM[i],{viewport:{width:520,height:340}}));
 const [A,B,C,D,E]=R,pg=R.map(r=>r.page);
 const all=(fn,arg)=>Promise.all(pg.map(p=>p.evaluate(fn,arg)));
 /* ---------- menu button and the way in ---------- */
 ok(await A.page.evaluate(()=>getComputedStyle($('tnm')).display!=='none'&&$('tnm').textContent==='Host or sign up'),'the menu has a Tournament button once rooms work');
 await A.page.click('#tnm');
 const intro=await A.page.evaluate(()=>$('lobby').innerText);
 ok(/Tournament/.test(intro)&&/Host a tournament/.test(intro)&&/Join with a code/.test(intro)&&!/Create private match/.test(intro),'it opens a tournament panel with Host and Join',intro.slice(0,200));
 await A.page.locator('#lobby button',{hasText:'Host a tournament'}).click();await sleep(300);
 const code=await A.page.evaluate(()=>lob.code);ok(/^[A-HJ-NP-Z2-9]{5}$/.test(code),'hosting makes a match code',code);
 ok(await A.page.evaluate(()=>!!TS&&TS.st===0&&!!TN&&TN.st===0&&lobHost()===myPeer),'the host holds the tournament state');
 /* Bob joins through the panel with the code */
 await B.page.click('#tnm');await B.page.fill('#lobby input[aria-label="Tournament code"]',code);await B.page.locator('#lobby button',{hasText:/^Join$/}).click();
 for(const x of [C,D,E])await x.page.evaluate(c=>{$('lobby').style.display='block';enterLobby(c,false)},code);
 ok(await wf(A.page,()=>lob.members.length===5),'five riders are in the lobby');await sleep(500);
 const LB=await A.page.evaluate(()=>$('lobby').innerText),LBb=await B.page.evaluate(()=>$('lobby').innerText);
 ok(/Tournament/.test(LB)&&/Prize/.test(LB)&&/Bracket for 5 riders/.test(LB)&&/1\. 5 riders, full arena, first to 30\. Last place is out/.test(LB)&&/2\. 4 riders, smaller arena, first to 15\. The bottom 2 are out/.test(LB)&&/3\. 2 riders, smallest arena, first to 10\. Head to head/.test(LB),'the host sees the bracket for 5 riders',LB.slice(0,500));
 ok(/Start tournament \(5 riders\)/.test(LB)&&!/AI riders/.test(LB)&&!/\bReady\b/.test(LB)&&/Item boxes and bots are off/.test(LB),'Start button counts 5, no AI box and no Ready button, note that items and bots are off');
 ok(/Waiting for the host to start the tournament/.test(LBb)&&/Riders in the queue/.test(LBb)&&!/Start tournament/.test(LBb),'a guest sees the same list and has to wait for the host',LBb.slice(0,300));
 ok((LBb.match(/queued/g)||[]).length===5,'all five show as queued on the guest screen');
 /* prize and final target */
 await A.page.fill('#lobby input[aria-label="Prize"]','1G Cart');await A.page.evaluate(()=>document.activeElement&&document.activeElement.blur());await sleep(700);
 ok(await B.page.evaluate(()=>TN&&TN.p==='1G Cart'),'the prize reaches the guests');
 ok(/1G Cart/.test(await B.page.evaluate(()=>$('lobby').innerText)),'and shows in their lobby');
 await A.page.locator('#lobby .tabs button',{hasText:'15'}).click();await sleep(400);
 ok(await B.page.evaluate(()=>TN.k3===15)&&/first to 15\./.test(await B.page.evaluate(()=>$('lobby').innerText.split('3. ')[1]||'')),'the host can change the last match target (15)');
 await A.page.locator('#lobby .tabs button',{hasText:'10'}).click();await sleep(300);
 ok(await B.page.evaluate(()=>TN.k3===10),'and set it back to 10');
 /* bench and the 2 rider minimum */
 await A.page.evaluate(()=>{[...document.querySelectorAll('#lobby .row')].find(r=>r.textContent.includes('Eve')).querySelectorAll('button').forEach(b=>/bench/i.test(b.textContent)&&b.click())});await sleep(500);
 const LB2=await A.page.evaluate(()=>$('lobby').innerText);
 ok(/Start tournament \(4 riders\)/.test(LB2)&&await E.page.evaluate(()=>/benched/.test($('lobby').innerText)),'benching Eve makes it 4 riders, and her own screen shows benched');
 for(const x of [D,C])await x.page.evaluate(()=>{leaveLobby()});peers.delete('pC');peers.delete('pD');pushList();await sleep(600);
 const two=await A.page.evaluate(()=>{const b=[...document.querySelectorAll('#lobby button')].find(x=>/Start tournament/.test(x.textContent));return b?[b.textContent,b.disabled,$('lobby').innerText]:null});
 ok(two&&!two[1]&&/\(2 riders\)/.test(two[0])&&/Bracket for 2 riders/.test(two[2])&&/1\. 2 riders, smallest arena, first to 10\. Head to head, winner takes all/.test(two[2])&&!/\n2\. /.test(two[2]),'two riders are enough: Start is on, and the bracket is one head to head match',[two&&two[0],two&&two[1]]);
 await A.page.evaluate(()=>{[...document.querySelectorAll('#lobby .row')].find(r=>r.textContent.includes('Bob')).querySelectorAll('button').forEach(b=>/bench/i.test(b.textContent)&&b.click())});await sleep(500);
 const few=await A.page.evaluate(()=>{const b=[...document.querySelectorAll('#lobby button')].find(x=>/Start tournament/.test(x.textContent));return b?[b.textContent,b.disabled]:null});
 ok(few&&few[1]&&/\(1 rider\)/.test(few[0]),'with one rider the Start button is disabled',few);
 await A.page.evaluate(()=>{tnStart()});await sleep(300);
 ok(await A.page.evaluate(()=>TS.st===0&&!lob.started)&&/at least 2/.test(await A.page.evaluate(()=>$('lobby').innerText)),'and pressing Start anyway is refused with a message');
 await A.page.evaluate(()=>{[...document.querySelectorAll('#lobby .row')].find(r=>r.textContent.includes('Bob')).querySelectorAll('button').forEach(b=>/bench/i.test(b.textContent)&&b.click())});await sleep(400);
 /* the two who left come back */
 peers.set('pC',{page:C.page,by:'uC',presence:{}});peers.set('pD',{page:D.page,by:'uD',presence:{}});
 for(const x of [C,D])await x.page.evaluate(c=>{$('lobby').style.display='block';enterLobby(c,false)},code);
 ok(await wf(A.page,()=>lob.members.length===5),'they rejoin');await sleep(500);
 await A.page.evaluate(()=>{[...document.querySelectorAll('#lobby .row')].find(r=>r.textContent.includes('Eve')).querySelectorAll('button').forEach(b=>/bench/i.test(b.textContent)&&b.click())});await sleep(500);
 ok(await A.page.evaluate(()=>TS.r.length===5&&TS.bench.size===0),'Eve and Bob are back in the queue (5 riders)');
 /* ---------- the prize pool (2.14): the host and riders put credits in, the prize is worth credits ---------- */
 await all(()=>{CR.x=null;CR.p=[];TK.b=0;TK.p=[]});
 for(const [i,v] of [[0,200],[1,100],[2,50],[3,40],[4,60]])await pg[i].evaluate(x=>{CR.b=x},v);
 await A.page.evaluate(()=>{TS.v=100;TS.tk=tkOk(55);tnPush()});
 ok(await A.page.evaluate(()=>[tkOk(5),tkOk(10),tkOk(280),tkOk(999),tkOk('x')].join())==='0,10,280,280,0','a token prize is 1.0 to 28.0 (0 = none)');
 const bad=await pg[4].evaluate(()=>[crPledge(61),crPledge(0),crPledge('x'),crPledge(-3),CR.b,CR.x]);
 ok(bad[0]===false&&bad[1]===false&&bad[2]===false&&bad[3]===false&&bad[4]===60&&bad[5]===null,'a pledge of more than you have, zero, text or a negative number is refused',bad);
 for(const [i,v] of [[0,100],[1,50],[2,30],[3,20]])await pg[i].evaluate(x=>crPledge(x),v);
 await sleep(900);
 const PL=await all(()=>({b:CR.b,m:crMine(),pool:crList().reduce((s,x)=>s+x[1],0),t:$('lobby').style.display==='block'?$('lobby').innerText:''}));
 ok(PL.map(x=>x.b).join()==='100,50,20,20,60'&&PL.map(x=>x.m).join()==='100,50,30,20,0','the pledges leave each balance: Alice 100, Bob 50, Cara 30, Dan 20, Eve nothing',PL.map(x=>[x.b,x.m]));
 ok(PL.every(x=>x.pool===200),'every screen counts 200 credits in the pool',PL.map(x=>x.pool));
 ok(/200 credits in the pool/.test(PL[0].t)&&/200 credits in the pool/.test(PL[4].t)&&/The winner can cash the prize in for 100 credits/.test(PL[4].t),'the lobby shows the pool and what the prize is worth, on the host and a rider',[PL[0].t.slice(0,60),PL[4].t.length]);
 ok(/The winner also gets 5.5 tokens/.test(PL[4].t),'a rider\'s lobby shows the 5.5 token prize the host added',PL[4].t.slice(0,400));
 await pg[3].evaluate(()=>crTake());await sleep(700);
 const TK=await all(()=>({b:CR.b,pool:crList().reduce((s,x)=>s+x[1],0)}));
 ok(TK[3].b===40&&TK.every(x=>x.pool===180),'Dan takes his 20 back before the start: the pool drops to 180 everywhere',TK);
 await pg[3].evaluate(()=>crPledge(20));await sleep(700);
 ok((await all(()=>crList().reduce((s,x)=>s+x[1],0))).every(x=>x===200),'and puts it in again: 200');
 /* ---------- match 1 ---------- */
 await A.page.evaluate(()=>{TCDV=1;tnStart()});
 ok(await wf(pg[4],()=>run&&TN&&TN.st===1&&WIN===30,null,15000)&&(await Promise.all(pg.map(p=>wf(p,()=>run&&TN&&TN.st===1&&WIN===30)))).every(Boolean),'everyone is riding in match 1');
 await sleep(600);
 const M1=await all(()=>({run,m:TN.m,win:WIN,half:HALF,hud:document.querySelector('#kills small').firstChild.textContent,alive:P.alive,ais:AIs.every(a=>a.off),rows:rows().length,itm,boxes:BX.filter(b=>b.g&&b.g.visible).length,lbp:$('lb').querySelector('p').textContent,rd:$('rd').textContent}));
 ok(M1.every(x=>x.run&&x.m===1&&x.win===30&&x.half===450),'match 1: full arena, first to 30',M1[0]);
 ok(M1.every(x=>/Match 1 of 3, first to 30/.test(x.hud)),'the kill counter reads Match 1 of 3, first to 30',M1[0].hud);
 ok(M1.every(x=>x.alive&&x.ais&&x.rows===5),'all five riding, no bots, the leaderboard lists only the five',M1.map(x=>[x.alive,x.ais,x.rows]));
 ok(M1.every(x=>x.itm===0&&x.boxes===0),'item boxes are not drawn and nobody holds an item');
 {const S=await all(()=>({q:TN.q,j:JSON.stringify(TN.j.slice().sort()),b:CR.b,x:CR.x&&[CR.x.a,CR.x.s]}));
  ok(S.every(x=>x.q===200&&x.j==='[["uA",100],["uB",50],["uC",30],["uD",20]]'),'at the start the host fixes the pool at 200 and the list of who put in what',S[0]);
  ok(S.map(x=>x.b).join()==='100,50,20,20,60'&&S.map(x=>JSON.stringify(x.x)).join()==='[100,1],[50,1],[30,1],[20,1],null','pledges are locked in after the start, and balances stay put',S.map(x=>[x.b,x.x]));
  const late=await pg[4].evaluate(()=>[crPledge(10),CR.b]);ok(late[0]===false&&late[1]===60,'nobody can add to the pool once the tournament has started',late)}
 ok(/Tournament/.test(M1[1].rd)&&/match 1\/3/.test(M1[1].rd),'the top line names the tournament and match',M1[1].rd);
 const itemTry=await A.page.evaluate(()=>{itm=2;itemUse();const k=itm;itm=0;const b=BX[0];P.p.set(b.x+3,0,b.z);bxPx=b.x-3;bxPz=b.z;itemStep(.016);return[k,b.gone,itm,itmPend]});
 ok(itemTry[0]===2&&itemTry[1]===false&&itemTry[2]===0&&itemTry[3]===0,'driving over a box gives nothing, and the item key does nothing',itemTry);
 /* kills during the grace period do not count */
 await A.page.evaluate(()=>{TS.grace=now+1e6});
 await B.page.evaluate(()=>{P.score=30});await sleep(500);
 ok(await A.page.evaluate(()=>TS.st===1),'kills in the first seconds (grace) do not end the match');
 await B.page.evaluate(()=>{P.score=0});await sleep(300);
 await A.page.evaluate(()=>{TS.grace=0});
 /* scores: Bob 12, Cara 5, Dan 2 (last), Eve 9, Alice 7 */
 for(let i=0;i<5;i++)await pg[i].evaluate(v=>{P.score=v},[7,12,5,2,9][i]);
 await sleep(900);
 ok(await A.page.evaluate(()=>TS.st===1),'nobody at 30 yet: the match goes on');
 /* the live leaderboard */
 /* the other four scores reach Alice through the (delayed) relay: wait for them rather than reading once (was flaky on a busy machine) */
 ok(await wf(A.page,()=>{const r=rows();return r.length===5&&r[0].k===12&&r[4].k===2},null,8000),'the leaderboard ranks the five by derezzes',await A.page.evaluate(()=>rows().map(r=>r.k)));
 const xpA=await all(()=>PROG.xp);
 await B.page.evaluate(()=>{P.score=30});
 ok((await Promise.all(pg.map(p=>wf(p,()=>tnHold&&TN.st===2,null,12000)))).every(Boolean),'Bob reaching 30 ends match 1 on every screen');
 await sleep(500);
 const R1=await all(()=>({me:myUid(),e:TN.e.slice(),z:TN.z.map(x=>x[0]+':'+x[1]),m:TN.m,panel:$('tnp').style.display==='block'?$('tnp').innerText:'',alive:P.alive,hold:tnHold,spb:getComputedStyle($('spb')).display,t:P.t}));
 console.log(JSON.stringify(R1[0]).slice(0,400));
 ok(R1.every(x=>JSON.stringify(x.e)==='["uD"]'),'Dan (fewest derezzes) is the one out',R1.map(x=>x.e));
 {const xpB=await all(()=>PROG.xp),g=xpB.map((v,i)=>v-xpA[i]);
  ok([0,1,2,4].every(i=>g[i]>=900)&&g[3]<900,'everyone who moves on to match 2 gets the advance bonus (3x a round win with 5 riders, doubled in Double XP week: 900); Dan, who is out, does not',g)}
 ok(R1.every(x=>x.z.join()==='uB:30,uE:9,uA:7,uC:5,uD:2'),'results are ranked and the same everywhere',R1[0].z);
 ok(R1.every(x=>/Match 1 of 3 is over/.test(x.panel)&&/Dan( \(you\))? - out/.test(x.panel)&&/Dan is out\. 4 riders are left/.test(x.panel)),'every screen shows the results panel with Dan marked out',R1[2].panel.slice(0,300));
 ok(R1.every(x=>/Next: match 2 of 3, smaller arena, first to 15\. The bottom 2 are out/.test(x.panel)),'and a preview of match 2: with 4 left the bottom two go');
 ok(R1.every(x=>!x.alive&&x.hold&&x.spb==='none'),'between matches everybody is frozen and the Watch bar is hidden',R1.map(x=>[x.alive,x.hold,x.spb]));
 ok(/You are out/.test(R1[3].panel)&&!/You are out/.test(R1[0].panel),"Dan's panel says he is out; the others do not");
 const mainBtn=await all(()=>/Back to the main arena/.test($('tnp').innerText));
 ok(mainBtn[3]&&!mainBtn[0]&&!mainBtn[1],'only the rider who is out gets Back to the main arena');
 ok(/Start match 2/.test(R1[0].panel)&&/Waiting for the host to start match 2/.test(R1[1].panel)&&!/Start match 2/.test(R1[1].panel),'only the host has the Start match 2 button');
 ok(/Remove a rider/.test(R1[0].panel)&&!/Remove a rider/.test(R1[2].panel),'only the host can remove a rider');
 await shot(A.page,'tn_results.png');
 /* the host removes Eve (as if she left), leaving 3 */
 await A.page.evaluate(()=>{[...document.querySelectorAll('#tnp .lrow:last-child button')].find(b=>b.textContent==='Eve').click()});await sleep(500);
 const dq=await all(()=>({e:TN.e.slice(),p:$('tnp').innerText}));
 ok(dq.every(x=>JSON.stringify(x.e)==='["uD","uE"]'),'removing Eve makes her out on every screen',dq.map(x=>x.e));
 ok(dq.every(x=>/3 riders are left/.test(x.p))&&!/Remove a rider/.test(dq[0].p),'with 3 left the host cannot remove anyone else (match 2 needs 3)');
 /* ---------- match 2 ---------- */
 await A.page.evaluate(()=>tnNext());
 ok((await Promise.all(pg.map(p=>wf(p,()=>run&&TN.st===1&&TN.m===2&&!tnHold,null,12000)))).every(Boolean),'Start match 2 starts it on every screen');
 await sleep(900);
 const M2=await all(()=>({win:WIN,half:HALF,alive:P.alive,spec:tnSpec(),specOn,t:P.t,hud:document.querySelector('#kills small').firstChild.textContent,rows:rows().length,panel:$('tnp').style.display,spb:getComputedStyle($('spb')).display,resp:!![...$('spb').querySelectorAll('button')].find(b=>b.textContent==='Respawn'),vis:P.g.visible,boxes:BX.filter(b=>b.g&&b.g.visible).length}));
 ok(M2.every(x=>x.win===15&&x.half===320),'match 2: a smaller arena (half-size 320), first to 15',M2.map(x=>[x.win,x.half]));
 ok(M2.every(x=>/Match 2 of 3, first to 15/.test(x.hud)&&x.panel==='none'),'the counter and panel update');
 ok([0,1,2].every(i=>M2[i].alive&&!M2[i].spec)&&[3,4].every(i=>!M2[i].alive&&M2[i].spec&&!M2[i].vis),'Alice, Bob and Cara ride; Dan and Eve are spectators',M2.map(x=>[x.alive,x.spec]));
 ok(M2.every(x=>x.rows===3),'the leaderboard only lists the three still in',M2.map(x=>x.rows));
 ok([3,4].every(i=>M2[i].specOn&&M2[i].spb!=='none'&&!M2[i].resp),'spectators automatically watch a rider, and there is no Respawn button',[M2[3].specOn,M2[3].spb,M2[3].resp]);
 const rs=await D.page.evaluate(()=>{specStop();return new Promise(r=>setTimeout(()=>r([P.alive,P.g.visible,P.t>1e8]),700))});
 ok(rs[0]===false&&rs[1]===false&&rs[2],'a spectator cannot respawn, even by calling the respawn code',rs);
 ok(await D.page.evaluate(()=>new Promise(r=>setTimeout(()=>r(specOn),800))),'and goes back to watching');
 ok(M2.every(x=>x.boxes===0),'still no item boxes in the smaller arena');
 await shot(A.page,'tn_m2_host.png');await shot(D.page,'tn_m2_spec.png');
 /* Alice 4, Bob 15, Cara 1: Cara out */
 await A.page.evaluate(()=>{TS.grace=0});
 for(const [i,v] of [[0,4],[2,1]])await pg[i].evaluate(x=>{P.score=x},v);
 await sleep(500);await B.page.evaluate(()=>{P.score=15});
 ok((await Promise.all(pg.map(p=>wf(p,()=>tnHold&&TN.st===2&&TN.m===2,null,12000)))).every(Boolean),'Bob reaching 15 ends match 2 everywhere');await sleep(400);
 const R2=await all(()=>({e:TN.e.slice(),p:$('tnp').innerText,z:TN.z.map(x=>x[0]+':'+x[1]).join()}));
 ok(R2.every(x=>JSON.stringify(x.e)==='["uD","uE","uC"]'&&x.z==='uB:15,uA:4,uC:1'),'Cara (fewest) is out; Alice and Bob go to the final',R2[0]);
 ok(R2.every(x=>/Match 2 of 3 is over/.test(x.p)&&/Next: match 3 of 3, smallest arena, first to 10\. Winner takes all/.test(x.p)),'the panel previews the final');
 ok(!/Remove a rider/.test(R2[0].p),'no removing riders with 2 left');
 /* ---------- match 3 ---------- */
 await A.page.evaluate(()=>tnNext());
 ok((await Promise.all(pg.map(p=>wf(p,()=>run&&TN.st===1&&TN.m===3&&!tnHold,null,12000)))).every(Boolean),'match 3 starts');await sleep(800);
 const M3=await all(()=>({win:WIN,half:HALF,alive:P.alive,rows:rows().length,hud:document.querySelector('#kills small').firstChild.textContent,lbp:$('lb').querySelector('p').textContent}));
 ok(M3.every(x=>x.win===10&&x.half===225),'match 3: the smallest arena (225), first to 10',M3.map(x=>[x.win,x.half]));
 ok(M3[0].alive&&M3[1].alive&&!M3[2].alive&&M3.every(x=>x.rows===2),'only Alice and Bob ride',M3.map(x=>[x.alive,x.rows]));
 ok(/Winner takes all/.test(M3[0].lbp),'the leaderboard text says winner takes all');
 await A.page.evaluate(()=>{TS.grace=0});await A.page.evaluate(()=>{P.score=6});await sleep(400);
 const xp0=await B.page.evaluate(()=>PROG.xp);
 await B.page.evaluate(()=>{P.score=10});
 ok((await Promise.all(pg.map(p=>wf(p,()=>tnHold&&TN.st===3,null,12000)))).every(Boolean),'Bob reaching 10 ends the tournament everywhere');await sleep(500);
 const F=await all(()=>({p:$('tnp').innerText,w:TN.w,fl:$('flash').className,xp:PROG.xp,btn:[...$('tnp').querySelectorAll('button')].map(b=>b.textContent)}));
 ok(F.every(x=>x.w==='uB'),'the champion is Bob',F.map(x=>x.w));
 ok(F[0].p.includes('Bob wins the tournament')&&F[1].p.includes('You win the tournament')&&F.every(x=>/Prize: 1G Cart/.test(x.p)),'champion screen: winner and the prize on every screen',F[0].p.slice(0,200));
 ok(F.every(x=>/Final match standings/.test(x.p)&&/Back to menu/.test(x.btn.join())&&/Back to the main arena/.test(x.btn.join())&&!/Start match/.test(x.p)),'final standings with Back to menu and Back to the main arena, no more matches');
 {const WL=await all(()=>WNG.l.map(e=>[e.k,e.p,e.n,e.c])),AD=await all(()=>/Added to your Winnings/.test($('tnp').innerText));
  ok(JSON.stringify(WL[1])==='[["w","1G Cart","Alice",0]]'&&JSON.stringify(WL[0])==='[["o","1G Cart","Bob",0]]'&&[2,3,4].every(i=>WL[i].length===0),'the prize lands in Bob\'s winnings, Alice (who typed it) is reminded that she owes it, nobody else gets an entry',WL);
  ok(AD[0]&&AD[1]&&!AD[2],'the champion screen says it was added to the winner and to the host',AD)}
 {const C2=await all(()=>({b:CR.b,x:CR.x,p:$('tnp').innerText.replace(/\s+/g,' '),v:WNG.l.map(e=>[e.k,e.v])}));
  ok(C2.map(x=>x.b).join()==='100,250,20,20,60'&&C2.every(x=>x.x===null),'Bob, the champion, takes the 200 pool (50 + 200 = 250); everyone else has spent their pledge',C2.map(x=>[x.b,x.x]));
  ok(/Prize pool: 200 credits\. It is yours/.test(C2[1].p)&&/Prize pool: 200 credits, won by Bob/.test(C2[0].p)&&/Prize: 1G Cart \(worth 100 credits\)/.test(C2[2].p),'the champion screen says who took the pool and what the prize is worth',[C2[1].p.slice(0,160)]);
  ok(JSON.stringify(C2[1].v)==='[["w",100]]'&&JSON.stringify(C2[0].v)==='[["o",100]]','Bob\'s winnings entry and Alice\'s owe entry both carry the 100 credit value',C2.map(x=>x.v));
  const cash=await B.page.evaluate(()=>{const e=WNG.l[0],r=[crCash(e),CR.b,e.cv,e.c,crCash(e),CR.b];return r});
  ok(JSON.stringify(cash)==='[true,350,1,1,false,350]','Bob cashes the prize in for 100 credits once: 350, and a second try does nothing',cash);
  const TKS=await all(()=>TK.b);
  ok(TKS.join()==='0,55,0,0,0'&&/Token prize: 5.5 tokens. Added/.test(C2[1].p)&&/Token prize: 5.5 tokens, won by Bob/.test(C2[0].p),'only Bob, the champion, gets the 5.5 tokens, and the champion screen says so',TKS);
  const pay=await B.page.evaluate(()=>{const t=TN;const b=CR.b,k=TK.b;crFinal(t);return[b,CR.b,k,TK.b]});
  ok(pay[2]===pay[3],'the token prize is never paid twice either',pay);
  ok(pay[0]===pay[1],'the pool is never paid out twice for the same tournament',pay)}
 ok(/god/.test(F[1].fl)&&F[1].xp>xp0,'the champion gets the gold flash and bonus XP',[F[1].fl,xp0,F[1].xp]);
 ok(F[1].xp-xp0>=1500,'the champion of a 5 rider tournament gets 5x a round win, doubled in Double XP week (1500)',F[1].xp-xp0);
 await shot(B.page,'tn_champ.png');
 /* the host leaving after the end does not throw the others out of the champion screen */
 await A.page.evaluate(()=>toMenu());peers.delete('pA');pushList();await sleep(7500);
 ok(await B.page.evaluate(()=>run&&tnHold&&TN&&TN.st===3),'the host leaving after the end leaves the champion screen up');
 await B.page.evaluate(()=>toMenu());
 const back=await B.page.evaluate(()=>({tn:TN,ts:TS,win:WIN,half:HALF,hud:document.querySelector('#kills small').firstChild.textContent,panel:$('tnp').style.display,run}));
 ok(back.tn===null&&back.ts===null&&back.win===30&&back.half===450&&!back.run&&back.panel==='none'&&/first to 30/.test(back.hud),'Back to menu resets everything for normal play',back);
 /* ---------- brackets for 2 to 12 riders ---------- */
 const BR=await C.page.evaluate(()=>{const o={};for(const n of [2,3,4,5,6,7,8,9,10,11,12,16,20,40,64]){let left=n,mi=1;const path=[];for(;;){const f=tnInfo(n,mi,10),out=tnOut(f.b,left);path.push([left,f.half,f.k,out]);if(f.fin)break;left-=out;mi++}o[n]=path}return o});
 const J=x=>JSON.stringify(x);
 ok(J(BR[2])===J([[2,225,10,0]]),'2 riders: one match, the smallest arena',BR[2]);
 ok(J(BR[3])===J([[3,320,15,1],[2,225,10,0]]),'3 riders: a smaller arena match, then a head to head final',BR[3]);
 ok(J(BR[4])===J([[4,450,30,1],[3,320,15,1],[2,225,10,0]]),'4 riders: three matches, last place out each time',BR[4]);
 ok(J(BR[5])===J([[5,450,30,1],[4,320,15,2],[2,225,10,0]]),'5 riders: the bottom two go after match 2, so the final is head to head',BR[5]);
 ok(J(BR[6])===J([[6,450,30,1],[5,320,15,1],[4,225,10,0]])&&J(BR[8])===J([[8,450,30,1],[7,320,15,1],[6,225,10,0]]),'6 to 8: the usual three matches, last place out after matches 1 and 2',[BR[6],BR[8]]);
 ok(J(BR[9])===J([[9,450,30,1],[8,320,15,2],[6,225,10,0]])&&J(BR[12])===J([[12,450,30,4],[8,320,15,2],[6,225,10,0]])&&J(BR[40])===J([[40,450,30,20],[20,320,15,14],[6,225,10,0]]),'9 or more (no limit, 2.38): match 1 halves the field (at least 8 go on), match 2 leaves 6 for the final',[BR[9],BR[12],BR[40]]);
 ok([16,20,40,64].every(n=>BR[n].length===3&&BR[n][2][0]===6),'even 64 riders is three matches with a final of 6',[BR[16],BR[64]]);
 ok([2,3,4,5,6,7,8,9,10,11,12,16,20,40,64].every(n=>BR[n][BR[n].length-1][0]>=2&&BR[n].every(x=>x[0]>=2)),'every bracket always ends with at least two riders in the final');
 /* 2.41.2: Start used to keep only the first 12 riders in the lobby, so a 13th only got to watch. Start a 20-rider lobby on a copy of the state, with the move stubbed */
 const R20=await C.page.evaluate(()=>{const keep={TS,TN,lob:{r:lob.r,members:lob.members,started:lob.started},sm:window.startMatch};let n=-1;
  try{TS=null;tnNew();TS.bench=new Set();lob.r={presence:()=>Promise.resolve()};lob.started=false;lob.members=Array.from({length:20},(_,i)=>({peer:'p'+i,by:'big'+i}));window.startMatch=()=>{};tnStart();n=TS.r.length}catch(e){n='err '+e.message}
  TS=keep.TS;TN=keep.TN;lob.r=keep.lob.r;lob.members=keep.lob.members;lob.started=keep.lob.started;window.startMatch=keep.sm;return n});
 ok(R20===20,'a lobby of 20 riders starts with all 20 in the bracket (it was cut to 12)',R20);
 const LN=await C.page.evaluate(()=>[2,3,5,6].map(n=>tnLines(n,10)));
 ok(J(LN[0])===J(['1. 2 riders, smallest arena, first to 10. Head to head, winner takes all.'])&&J(LN[1])===J(['1. 3 riders, smaller arena, first to 15. Last place is out.','2. 2 riders, smallest arena, first to 10. Head to head, winner takes all.']),'the lobby lists the right matches for 2 and 3 riders',LN.slice(0,2));
 ok(J(LN[2])===J(['1. 5 riders, full arena, first to 30. Last place is out.','2. 4 riders, smaller arena, first to 15. The bottom 2 are out.','3. 2 riders, smallest arena, first to 10. Head to head, winner takes all.'])&&LN[3][2]==='3. 4 riders, smallest arena, first to 10. Winner takes all.','and for 5 and 6 riders',[LN[2],LN[3][2]]);
 /* running a bracket: who goes out when a match ends */
 const FL=await C.page.evaluate(()=>{const run1=(n,m,already)=>{const r=[...Array(n)].map((_,i)=>'r'+i);TS={st:1,m,seq:1,k3:10,r,e:already||[],z:[],w:'',p:'',bench:new Set(),kills:{},reach:{},names:{},grace:0};lob.r={presence:()=>Promise.resolve()};
   const T=r.filter(x=>!TS.e.includes(x)).map((u,i,a)=>({u,k:a.length-i,n:u}));tnFinish(T);const o={st:TS.st,e:TS.e.join(),w:TS.w};TS=null;TN=null;lob.r=null;return o};
  return{two:run1(2,1),three1:run1(3,1),three2:run1(3,2,['r2']),five2:run1(5,2,['r4']),six2:run1(6,2,['r5'])}});
 ok(FL.two.st===3&&FL.two.w==='r0'&&FL.two.e==='','2 riders: the first match is the final and ends the tournament',FL.two);
 ok(FL.three1.st===2&&FL.three1.e==='r2'&&FL.three2.st===3&&FL.three2.w==='r0','3 riders: last place is out after match 1, then match 2 ends it',[FL.three1,FL.three2]);
 ok(FL.five2.st===2&&FL.five2.e==='r4,r2,r3','5 riders: after match 2 the bottom two go out (three out in all)',FL.five2);
 ok(FL.six2.st===2&&FL.six2.e.split(',').length===2,'6 riders: one more goes out after match 2',FL.six2);
 /* ---------- ties go to whoever got there first; a host who leaves ends it ---------- */
 const T=await C.page.evaluate(()=>{TS={st:1,m:1,seq:1,k3:10,r:['a','b','c','d'],e:[],z:[],w:'',p:'',bench:new Set(),kills:{},reach:{a:5,b:3,c:9,d:1},names:{},grace:0};lob.r={presence:()=>Promise.resolve()};tnFinish([{u:'a',k:4,n:'A'},{u:'b',k:4,n:'B'},{u:'c',k:4,n:'C'},{u:'d',k:4,n:'D'}]);const o=[TS.z.map(x=>x[0]).join(''),TS.e.join()];TS=null;TN=null;lob.r=null;return o});
 ok(T[0]==='dbac'&&T[1]==='c','equal kills: the rider who got there first ranks higher, so the latest to reach it is last',T);
 await browser.close();
 console.log(fails?('\n'+fails+' FAILED'):'\nALL PASSED');process.exit(fails?1:0)})();
