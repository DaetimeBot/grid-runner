/* Streak calls (2.5): needs Playwright (npm i -D playwright && npx playwright install chromium). Run: node test/streaks.cjs [path to grid-runner.html]; set SHOTS=folder to also save screenshots. */
const {chromium,devices}=require('playwright');const fs=require('fs');
const path=require('path');const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html'),SHOTS=process.env.SHOTS;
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
const toasts=p=>p.evaluate(()=>[...document.querySelectorAll('#sc .scr')].map(e=>e.textContent));
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 /* ---- solo page: own streak and bots ---- */
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:1280,height:720}},true);
 await S.page.click('#go');await S.page.waitForTimeout(800);
 const seq=await S.page.evaluate(async()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});const out=[];P.streak=0;
  for(let i=1;i<=12;i++){document.getElementById('sc').textContent='';addKill('Bot',false);out.push([P.streak,[...document.querySelectorAll('#sc .scr')].map(e=>e.textContent)])}return out});
 const shown=seq.filter(r=>r[1].length).map(r=>r[0]);
 ok(JSON.stringify(shown)==='[3,5,7,8,9,10,11,12]','own streak call at 3,5,7,8,9,10,11,12',shown);
 ok(seq.find(r=>r[0]===5)[1][0]==='You are on a 5 kill streak','text reads "You are on a 5 kill streak"',seq.find(r=>r[0]===5)[1]);
 const r2=await S.page.evaluate(()=>{const el=document.getElementById('sc'),res={};const txt=()=>[...el.children].map(e=>e.textContent);
  el.textContent='';const bot=AIs[0];bot.off=false;
  streakCall(bot,2,3);res.bot3=txt().length;streakCall(bot,3,4);res.bot4=txt().length;streakCall(bot,4,5);res.bot5=txt();el.textContent='';
  streakCall(P,2,4);res.jump=txt();el.textContent='';streakCall(P,0,2);res.none=txt().length;
  streakCall(P,5,6);res.six=txt().length;
  el.textContent='';streakCall(P,2,3);streakCall(P,4,5);streakCall(P,6,7);res.cap=txt();
  el.textContent='';duel=true;streakCall(P,2,3);res.duel=txt().length;duel=false;menuOpen=true;streakCall(P,2,3);res.menu=txt().length;menuOpen=false;
  el.textContent='';streakCall(P,3,2);res.down=txt().length;
  /* a long name never overflows */
  el.textContent='';const q={kind:'remote',nm:'ABCDEFGHIJKLMNOP',col:0xff7a18};streakCall(q,6,7);res.long=txt();return res});
 ok(r2.bot3===0&&r2.bot4===0&&JSON.stringify(r2.bot5)==='["Ember is on a 5 kill streak"]','bots: nothing at 3 or 4, shown from 5',r2);
 ok(r2.jump.length===1&&/4 kill streak/.test(r2.jump[0]),'jumping over 3 still announces (2 to 4)',r2.jump);
 ok(r2.none===0&&r2.six===0&&r2.down===0,'no call for 1-2, 6, or a falling streak');
 ok(r2.cap.length===2&&/7 kill streak/.test(r2.cap[1])&&/5 kill streak/.test(r2.cap[0]),'at most 2 messages on screen, newest last',r2.cap);
 ok(r2.duel===0&&r2.menu===0,'no calls in duels or while the menu is open');
 ok(/ABCDEFGHIJKLMNOP is on a 7 kill streak/.test(r2.long[0]),'a remote rider is named in the text',r2.long);
 /* fade out */
 await S.page.evaluate(()=>{document.getElementById('sc').textContent='';streakCall(P,2,3)});await S.page.waitForTimeout(500);
 ok((await toasts(S.page)).length===1,'message is up');await S.page.waitForTimeout(4600);
 ok((await toasts(S.page)).length===0,'and gone after about 4 seconds');
 /* bot kill credit path (host) */
 const hostPath=await S.page.evaluate(()=>{const el=document.getElementById('sc');el.textContent='';const a=AIs[1];a.off=false;a.alive=true;a.streak=4;const v=AIs[2];v.off=false;v.alive=true;
  /* kill(c,by) credits by (an AI) with a streak step */
  kill(v,a);return[...el.children].map(e=>e.textContent)});
 ok(hostPath.length===1&&/Pulse is on a 5 kill streak/.test(hostPath[0]),'a bot kill from streak 4 to 5 calls it',hostPath);
 /* screenshots */
 await S.page.evaluate(()=>{document.getElementById('sc').textContent='';streakCall({kind:'remote',nm:'Alice',col:0xff7a18},4,5);streakCall(P,6,7);banner('Perk unlocked: Faster boost recharge')});await S.page.waitForTimeout(600);
 if(SHOTS)await S.page.screenshot({path:SHOTS+'/streak_desk.png'});
 ok(!S.errs.length,'solo page: no errors',S.errs);await S.ctx.close();
 for(const [nm,dev] of [['desk_720',{viewport:{width:1280,height:720}}],['desk_650',{viewport:{width:1366,height:650}}],['phone_portrait',{...devices['iPhone 13']}],['phone_land',{...devices['iPhone 13 landscape']}],['se_land',{viewport:{width:667,height:375},hasTouch:true,isMobile:true,deviceScaleFactor:2}],['small',{viewport:{width:320,height:568},hasTouch:true,isMobile:true,deviceScaleFactor:2}]]){
  const M=await mk(browser,'pM'+nm,'uM','Dae',dev,true);if(dev.hasTouch||dev.isMobile)await M.page.tap('#go');else await M.page.click('#go');await M.page.waitForTimeout(900);
  await M.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});streakCall({kind:'remote',nm:'Alice',col:0xff7a18},4,5);streakCall(P,6,7);banner('Perk unlocked: Faster boost recharge');say('Streak 7: Faster cruising speed')});await M.page.waitForTimeout(600);
  if(SHOTS)await M.page.screenshot({path:SHOTS+'/streak_'+nm+'.png'});
  const geo=await M.page.evaluate(()=>{const R=e=>{const b=e.getBoundingClientRect();return[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]},w=innerWidth;
   const rs=[...document.querySelectorAll('#sc .scr')].map(R),ov=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
   const hud=[...document.querySelectorAll('#hb button,#hb .btn')].filter(e=>e.offsetParent).map(R);const pk=R(document.getElementById('pk')),msg=R(document.getElementById('msg'));
   const msgTxt=document.getElementById('msg');const mr=document.createRange();mr.selectNodeContents(msgTxt);const mb=mr.getBoundingClientRect();const mt=[Math.round(mb.left),Math.round(mb.top),Math.round(mb.right),Math.round(mb.bottom)];
   return{w,rs,pk,mt,overHud:rs.some(r=>hud.some(b=>ov(r,b))),overPk:rs.some(r=>ov(r,[pk[0],pk[1],pk[2],pk[1]+22])),overMsg:rs.some(r=>ov(r,mt))}});
  ok(geo.rs.every(r=>r[0]>=0&&r[2]<=geo.w),nm+': messages fit the screen width',geo);
  ok(!geo.overHud&&!geo.overPk,nm+': messages do not sit on the HUD buttons or the perk banner',geo);
  ok(!geo.overMsg,nm+': messages do not cover the center text line',geo);
  ok(!M.errs.length,nm+': no errors',M.errs);await M.ctx.close()}
 /* ---- two real pages: a remote rider's streak ---- */
 const A=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),B=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([A,B].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Promise.all([A,B].map(c=>c.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});return 1})));await A.page.waitForTimeout(1500);
 const rec=p=>p.evaluate(()=>{window.__sc=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>window.__sc.push(n.textContent)))).observe(document.getElementById('sc'),{childList:true})});
 await Promise.all([rec(A.page),rec(B.page)]);
 let got=null;
 for(let attempt=0;attempt<4&&!got;attempt++){
  await A.page.evaluate(()=>{if(!P.alive)spawn(P,true);P.streak=0});
  await B.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive&&!r.streak},0,{timeout:6000}).catch(()=>{});await A.page.waitForTimeout(400);
  await Promise.all([A.page,B.page].map(p=>p.evaluate(()=>{window.__sc.length=0})));
  let alive=true;for(let i=1;i<=10&&alive;i++){await A.page.evaluate(()=>addKill('Bot',false));await A.page.waitForTimeout(160);alive=await A.page.evaluate(()=>P.alive&&P.streak)}
  await A.page.waitForTimeout(500);
  if(alive)got=await Promise.all([A.page.evaluate(()=>window.__sc),B.page.evaluate(()=>window.__sc)])}
 console.log(JSON.stringify(got));
 const want=[3,5,7,8,9,10].map(n=>'Alice is on a '+n+' kill streak');
 ok(got&&JSON.stringify(got[1])===JSON.stringify(want),'Bob sees Alice at 3, 5, 7, 8, 9 and 10, and only those',got&&got[1]);
 ok(got&&JSON.stringify(got[0])===JSON.stringify(want.map(t=>t.replace('Alice is','You are'))),'Alice sees her own as "You are on..."',got&&got[0]);
 /* a rider who joins late with a big streak is not announced */
 await B.page.evaluate(()=>document.getElementById('sc').textContent='');
 const Cc=await mk(browser,'pC','uC','Carol',{viewport:{width:800,height:450}});await Cc.page.evaluate(()=>{P.streak=8});await Cc.page.click('#go');await Cc.page.waitForTimeout(1800);
 const late=await toasts(B.page);ok(late.length===0,'a rider who joins already on a streak of 8 is not announced',late);
 await Cc.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});addKill('Bot',false)});await Cc.page.waitForTimeout(800);
 const t9=await toasts(B.page);ok(t9.some(t=>/Carol is on a 9 kill streak/.test(t)),'but her next kill (9) is',t9);
 errsAll=[...Cc.errs];
 const errs=[...A.errs,...B.errs,...(typeof errsAll!=='undefined'?errsAll:[])];ok(!errs.length,'two pages: no errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
