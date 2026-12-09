/* Lightning arcs and spectating (2.6): needs Playwright (npm i -D playwright && npx playwright install chromium). Run: node test/arcs-spectate.cjs [path to grid-runner.html]; set SHOTS=folder to also save screenshots. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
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

const SH=SHOTS?SHOTS.replace(/\/?$/,'/'):'';if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:1280,height:720}},true);
 await S.page.click('#go');await S.page.waitForTimeout(600);
 await S.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false})});await S.page.waitForTimeout(2500);
 /* ---------- arcs ---------- */
 const A=await S.page.evaluate(()=>{const out={};const vis=g=>g?g.userData.b.filter(b=>b.core.visible).length:0;
  let TT=fxT+10;const run1=(c,st,ticks=40)=>{c.streak=st;let mx=0;for(let i=0;i<ticks;i++){TT+=.1;arcTick(c,TT);mx=Math.max(mx,vis(c.arc))}return mx};
  spawn(P,true);clearPts(P);{const x0=P.p.x,z0=P.p.z;for(let i=0;i<40;i++)addPt(P,x0+i*1.5,z0)}P.g.visible=true;out.pts=P.pts.length;out.alive=P.alive;
  out.s0=run1(P,0);out.s4=run1(P,4);out.s5=run1(P,5);out.s8=run1(P,8);out.s12=run1(P,12);
  const g=P.arc;out.col12=g&&g.userData.b[0].halo.material.color.getHex();
  /* bolts stay close to the wall */
  P.streak=12;TT+=1;arcTick(P,TT);let far=0,fin=true,cnt=0;for(const b of g.userData.b){if(!b.core.visible)continue;const p=b.core.geometry.attributes.position.array;for(let k=0;k<(ARC_V-1)*4;k++){const x=p[k*3],y=p[k*3+1],z=p[k*3+2];if(!isFinite(x+y+z))fin=false;let nd=1e9;for(const q of P.pts){const d=Math.hypot(q.x-x,q.z-z);if(d<nd)nd=d}if(nd>14)far++;if(y<-.5||y>3.2)far++;cnt++}}
  out.far=far;out.fin=fin;out.vertsChecked=cnt;
  SET.fx=false;TT+=1;arcTick(P,TT);out.fxOff=!P.arc.visible;SET.fx=true;
  TT+=1;arcTick(P,TT);out.back=P.arc.visible;
  duel=true;TT+=1;arcTick(P,TT);out.duel=!P.arc.visible;duel=false;
  /* a rider far from the camera */
  const R0=mk(0xff00ff,false,'Far');R0.kind='remote';R0.alive=true;R0.g.visible=true;R0.streak=9;for(let i=0;i<12;i++){R0.p.set(900,0,900+i*2);addPt(R0)}TT+=1;arcTick(R0,TT);out.far900=!R0.arc||!R0.arc.visible;
  R0.p.set(cam.position.x+20,0,cam.position.z+20);TT+=1;arcTick(R0,TT);out.near=!!R0.arc&&R0.arc.visible;
  const n0=S.children.length;arcFree(R0);out.freed=n0-S.children.length;
  C.splice(C.indexOf(R0),1);S.remove(R0.g);S.remove(R0.tm);
  /* a bot with a streak */
  const b=AIs[0];b.off=false;b.alive=true;b.g.visible=true;b.streak=6;b.p.set(cam.position.x+20,0,cam.position.z+20);for(let i=0;i<12;i++){b.p.z+=2;addPt(b)}TT+=1;arcTick(b,TT);out.bot=!!b.arc&&b.arc.visible;b.off=true;b.alive=false;b.g.visible=false;if(b.arc)b.arc.visible=false;
  P.streak=0;TT+=1;arcTick(P,TT);out.end=!P.arc.visible;return out});
 console.log(JSON.stringify(A));
 ok(A.pts>=8&&A.alive,'test rider has a wall to crackle on',A);
 ok(A.s0===0&&A.s4===0,'no arcs below a streak of 5');
 ok(A.s5>=1&&A.s5<=2,'streak 5: up to 2 bolts',A.s5);ok(A.s8>=2&&A.s8<=3,'streak 8: up to 3 bolts',A.s8);ok(A.s12>=3&&A.s12<=5,'streak 12: up to 5 bolts',A.s12);
 ok(A.col12===0xb18cff,'streak 12 bolts are violet',A.col12&&A.col12.toString(16));
 ok(A.far===0&&A.fin&&A.vertsChecked>0,'every bolt stays within 14 units of the wall and 3 high',A);
 ok(A.fxOff&&A.back,'Rider effects off hides them and on brings them back');ok(A.duel,'no arcs in duels');
 ok(A.far900&&A.near,'riders far from the camera are skipped, near ones get arcs');ok(A.freed===1,'arcFree removes the bolts from the scene',A.freed);
 ok(A.bot,'bots with a streak get arcs');ok(A.end,'arcs stop when the streak ends');
 /* visual */
 await S.page.evaluate(()=>{spawn(P,true);P.streak=12;SET.fx=true});await S.page.waitForTimeout(1500);
 if(SHOTS)await S.page.screenshot({path:SH+'v26_arcs12.png'});
 await S.page.evaluate(()=>{spawn(P,true);P.streak=5});await S.page.waitForTimeout(1200);if(SHOTS)await S.page.screenshot({path:SH+'v26_arcs5.png'});
 await S.page.evaluate(()=>{P.streak=0});
 /* ---------- spectating ---------- */
 const SP=await S.page.evaluate(async()=>{const out={};
  const mkR=(peer,nm,fc,x,z)=>{const c=mk(0xff7a18,false,nm);c.kind='remote';c.peer=peer;c.nm=nm;c.fc=fc;c.alive=true;c.g.visible=true;c.p.set(x,0,z);c.a=0;c.g.position.copy(c.p);C.push;return c};
  window.__fake=[mkR('r1','Zed','',150,150),mkR('r2','Amy','BBBBBB',-150,150),mkR('r3','Bob','',150,-150)];
  FR.snap={me:{},friends:[{id:'x',code:'BBBBBB',nm:'Amy',lv:3,on:1}],reqs:[],out:[]};
  /* nobody alive to watch: no chip */
  const rem=window.__fake.map(c=>{c.alive=false;return c});kill(P,'w');P.t=2;specKey='';specUi(.016);out.chipNone=$('spb').style.display;
  specStart();out.noneOn=specOn;out.noneMsg=$('msg').textContent;
  rem.forEach(c=>c.alive=true);specKey='';specUi(.016);out.chip0=$('spb').style.display;P.t=1.4;specKey='';specUi(.016);out.chip=$('spb').textContent;out.chipCls=$('spb').className;
  out.order=specList().map(specNm);
  specStart();out.on=specOn;out.t=P.t;specUi(.016);out.bar=$('spb').textContent;out.target=specNm(specTarget());
  specStep(1);out.step1=specNm(specTarget());specStep(1);out.step2=specNm(specTarget());specStep(1);out.step3=specNm(specTarget());
  qTurn(1);out.left=specNm(specTarget());qTurn(-1);out.right=specNm(specTarget());
  return out});
 console.log(JSON.stringify(SP));
 ok(SP.chipNone==='none'&&!SP.noneOn&&/Nobody else/.test(SP.noneMsg),'nobody to watch: no button, and Watch says so',SP);
 ok(SP.chip0==='none','2.64.4: not in the first half second after the crash, when a thumb still taps to turn',SP.chip0);
 ok(/^Watch a rider \(E\)$/.test(SP.chip)&&SP.chipCls==='chip','the Watch button shows during the rest of the countdown',SP.chip);
 ok(/Respawn \(Space\)/.test(SP.bar),'the Respawn button names the boost key',SP.bar);
 ok(JSON.stringify(SP.order)==='["Amy","Bob","Zed"]','friends first, then by name',SP.order);
 ok(SP.on&&SP.t>1e6&&SP.target==='Amy'&&/Watching Amy/.test(SP.bar)&&/friend/.test(SP.bar),'Watch starts on the friend and holds the respawn',SP);
 ok(SP.step1==='Bob'&&SP.step2==='Zed'&&SP.step3==='Amy','next cycles through riders',[SP.step1,SP.step2,SP.step3]);
 ok(SP.left==='Zed'&&SP.right==='Amy','left/right (turn keys and taps) switch rider',[SP.left,SP.right]);
 /* camera follows the target */
 await S.page.evaluate(()=>{window.__fake[1].p.set(-150,0,150);window.__fake[1].g.position.copy(window.__fake[1].p);specId='r2'});await S.page.waitForTimeout(1800);
 const cam1=await S.page.evaluate(()=>({d:Math.hypot(cam.position.x+150,cam.position.z-(150-10)),y:cam.position.y}));
 ok(cam1.d<4&&Math.abs(cam1.y-4.4)<1,'camera sits behind the rider being watched',cam1);
 if(SHOTS)await S.page.screenshot({path:SH+'v26_spec_desk.png'});
 /* buttons */
 await S.page.click('#spb button:nth-child(3)');await S.page.waitForTimeout(150);
 ok(await S.page.evaluate(()=>specNm(specTarget()))==='Bob','the right button switches rider');
 await S.page.click('#spb button:nth-child(1)');await S.page.waitForTimeout(150);
 ok(await S.page.evaluate(()=>specNm(specTarget()))==='Amy','the left button switches back');
 /* the target dies: move on automatically */
 await S.page.evaluate(()=>{window.__fake[1].alive=false});await S.page.waitForTimeout(300);
 const sw=await S.page.evaluate(()=>({on:specOn,t:specNm(specTarget()),bar:$('spb').textContent}));
 ok(sw.on&&sw.t!=='Amy'&&new RegExp('Watching '+sw.t).test(sw.bar),'when the rider derezzes the view moves to the next one',sw);
 /* keyboard */
 await S.page.keyboard.press('KeyE');await S.page.waitForTimeout(100);
 ok(await S.page.evaluate(()=>specOn),'E while watching switches to the next rider (still watching)');
 await S.page.keyboard.press('Space');await S.page.waitForTimeout(700);
 const rsp=await S.page.evaluate(()=>({on:specOn,alive:P.alive,disp:$('spb').style.display}));
 ok(!rsp.on&&rsp.alive&&rsp.disp==='none','boost / Space respawns and hides the bar',rsp);
 /* E starts watching after dying, Respawn button leaves */
 await S.page.evaluate(()=>{window.__fake[1].alive=true;kill(P,'w')});await S.page.waitForTimeout(150);
 await S.page.keyboard.press('KeyE');await S.page.waitForTimeout(150);
 ok(await S.page.evaluate(()=>specOn),'E after a derez starts watching');
 await S.page.click('#spb button.go');await S.page.waitForTimeout(700);
 ok(await S.page.evaluate(()=>!specOn&&P.alive),'the Respawn button goes back in');
 /* 2.64.4: the on-screen BOOST button (phones) rides again too; it did nothing while watching */
 await S.page.evaluate(()=>{kill(P,'w');P.t=1.4;specStart();$('bst').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:7}))});
 const bq=await S.page.evaluate(()=>({on:specOn,t:P.t,boost:keys.Boost}));await S.page.waitForTimeout(700);
 ok(!bq.on&&bq.t===0&&!bq.boost&&await S.page.evaluate(()=>P.alive),'BOOST while watching rides again (and does not hold boost on)',bq);
 /* nobody left for 1.5 s: you respawn on your own */
 await S.page.evaluate(()=>{kill(P,'w');specStart();window.__fake.forEach(c=>c.alive=false)});await S.page.waitForTimeout(2600);
 ok(await S.page.evaluate(()=>!specOn&&P.alive),'if every rider you could watch is gone you respawn by yourself');
 /* round restart / spawn clears it; duel blocks it; bots are offered only when no human rides */
 const mis=await S.page.evaluate(()=>{const o={};window.__fake.forEach(c=>c.alive=true);kill(P,'w');specStart();o.a=specOn;spawn(P,false);o.b=specOn;
  kill(P,'w');duel=true;specStart();o.duel=specOn;duel=false;
  window.__fake.forEach(c=>c.alive=false);const ai=AIs[1];ai.off=false;ai.alive=true;ai.g.visible=true;o.bots=specList().map(specNm);window.__fake.forEach(c=>c.alive=true);o.humans=specList().map(specNm);ai.off=true;ai.alive=false;ai.g.visible=false;
  spawn(P,false);return o});
 ok(mis.a&&!mis.b,'a new spawn (round restart) ends spectating',mis);ok(!mis.duel,'no spectating in duels');
 ok(mis.bots.length===1&&/^(Ember|Pulse|Volt|Haze)$/.test(mis.bots[0]),'bots are offered when no human is alive',mis.bots);
 ok(!mis.humans.some(n=>n==='Pulse'),'but not while a real rider is alive',mis.humans);
 /* settings lists the key */
 await S.page.keyboard.press('Escape');await S.page.waitForTimeout(200);
 await S.page.evaluate(()=>{$('stgb').click()});await S.page.waitForTimeout(300);
 const kb=await S.page.evaluate(()=>[...document.querySelectorAll('#stg .kb .sl')].map(e=>e.textContent));
 ok(kb.includes('Watch a rider'),'Settings lists the Watch key so it can be changed',kb);
 ok(!S.errs.length,'solo page: no errors',S.errs);await S.ctx.close();
 /* ---------- layouts ---------- */
 for(const [nm,dev] of [['desk_650',{viewport:{width:1366,height:650}}],['phone_portrait',{...devices['iPhone 13']}],['phone_land',{...devices['iPhone 13 landscape']}],['se_land',{viewport:{width:667,height:375},hasTouch:true,isMobile:true,deviceScaleFactor:2}],['small',{viewport:{width:320,height:568},hasTouch:true,isMobile:true,deviceScaleFactor:2}]]){
  const M=await mk(browser,'pM'+nm,'uM','Dae',dev,true);if(dev.hasTouch||dev.isMobile)await M.page.tap('#go');else await M.page.click('#go');await M.page.waitForTimeout(900);
  await M.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});const c=mk(0xff7a18,false,'Averylongridername');c.kind='remote';c.peer='r9';c.nm='Averylongridername';c.fc='BBBBBB';c.alive=true;c.g.visible=true;c.p.set(100,0,100);c.streak=7;C.push;FR.snap={me:{},friends:[{id:'x',code:'BBBBBB',nm:'x',lv:1,on:1}],reqs:[],out:[]};kill(P,'w');P.t=2;specKey='';specUi(.016)});
  await M.page.waitForTimeout(100);
  const chip=await M.page.evaluate(()=>{const b=$('spb').getBoundingClientRect();return[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom),innerWidth,innerHeight,$('spb').textContent]});
  if(SHOTS)await M.page.screenshot({path:SH+'v26_chip_'+nm+'.png'});
  await M.page.evaluate(()=>{specStart();specKey='';specUi(.016)});await M.page.waitForTimeout(200);
  const bar=await M.page.evaluate(()=>{const R=e=>{const b=e.getBoundingClientRect();return[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]};const ov=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];const s=R($('spb'));
   const others=['mm','bst','bst2','spd','bar'].map(i=>$(i)).filter(e=>e&&e.offsetParent!==null||e&&getComputedStyle(e).display!=='none').map(e=>[e.id,R(e)]);
   return{box:s,w:innerWidth,h:innerHeight,txt:$('spb').textContent,over:others.filter(([id,r])=>(r[2]-r[0])>0&&ov(s,r)).map(([id])=>id)}});
  if(SHOTS)await M.page.screenshot({path:SH+'v26_bar_'+nm+'.png'});
  ok(bar.box[0]>=0&&bar.box[2]<=bar.w&&bar.box[3]<=bar.h,nm+': spectate bar fits the screen',bar);
  console.log('     '+nm+' bar overlaps:',JSON.stringify(bar.over));
  ok(!bar.over.some(i=>['mm','bst','bst2'].includes(i)),nm+': bar does not cover the minimap or boost buttons',bar);
  if(dev.hasTouch||dev.isMobile){await M.page.evaluate(()=>{window.__t0=specId});await M.page.touchscreen.tap(Math.round(bar.w*.25),Math.round(bar.h*.4));await M.page.waitForTimeout(150);
   ok(await M.page.evaluate(()=>specOn),nm+': a tap on the screen keeps watching (it switches rider, never respawns)')}
  ok(!M.errs.length,nm+': no errors',M.errs);await M.ctx.close()}
 /* ---------- two real pages ---------- */
 const Al=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),Bo=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([Al,Bo].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});return 1})));await Al.page.waitForTimeout(1500);
 await Bo.page.evaluate(()=>{spawn(P,true);P.streak=0;for(let i=0;i<5;i++)addKill('Bot',false)});
 await Al.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive&&(r.streak|0)>=5},0,{timeout:4000}).catch(()=>{});
 await Al.page.evaluate(()=>{kill(P,'w')});await Al.page.waitForTimeout(100);await Al.page.keyboard.press('KeyE');await Al.page.waitForTimeout(1100);
 const tp=await Al.page.evaluate(()=>{const r=[...remotes.values()][0],d=r?Math.hypot(cam.position.x-r.p.x,cam.position.z-r.p.z):-1;return{on:specOn,t:specTarget()&&specNm(specTarget()),d:Math.round(d*10)/10,bar:$('spb').textContent,streak:r.streak|0,arc:!!r.arc&&r.arc.visible,pts:r.pts.length}});
 ok(tp.on&&tp.t==='Bob'&&tp.d>=0&&tp.d<30,'Alice, after derezzing, watches the real rider Bob from behind',tp);
 ok(tp.streak>=5&&tp.arc,'and sees the lightning on Bob wall (his streak is 5)',tp);
 if(SHOTS)await Al.page.screenshot({path:SH+'v26_spec_two.png'});
 const errs=[...Al.errs,...Bo.errs];ok(!errs.length,'two pages: no errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
