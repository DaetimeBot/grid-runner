/* New items (2.12): Pulse derezzes riders very close, Laser, Trail Wipe, Slow Zone and Decoy, on two riders and on bots. Needs Playwright. Run: node test/items2.cjs [path to grid-runner.html] */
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

(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const Al=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),Bo=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([Al,Bo].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)});return 1})));await Al.page.waitForTimeout(1500);
 const prep=async(pg,x,z,a)=>pg.evaluate(([x,z,a])=>{run=true;paused=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;P.e=1;P.p.set(x,0,z);P.a=a;P.v=0;P.score=0;P.stun=0;clearTrail(P);for(const d of[...DCY.keys()])decoyDrop(d);return 1},[x,z,a]);
 const settle=async()=>{for(const c of[Al,Bo])await c.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive},0,{timeout:4000}).catch(()=>{});await Al.page.waitForTimeout(250)};
 const st=pg=>pg.evaluate(()=>({alive:P.alive,sh:shield,score:P.score,stun:P.stun>now,invT:invT>now}));
 const use=(pg,id)=>pg.evaluate(id=>{itm=id;itmPend=0;itmRoll=0;itemUse();return 1},id);
 /* every case rides in its own lane, both riders heading the same way, so no rider ever meets a wall left by an earlier case */
 let lane=0;const nz=()=>-400+60*(lane++);
 /* ---------- Pulse: very close riders are derezzed and the kill is Alice's ---------- */
 const pulse=async(dz,extra)=>{const z0=nz();await prep(Al.page,-300,z0,Math.PI/2);await prep(Bo.page,-300,z0+dz,Math.PI/2);await settle();if(extra)await Bo.page.evaluate(extra);
  await Al.page.evaluate(dz=>{const q=[...remotes.values()][0];P.p.set(q.p.x,0,q.p.z-dz)},dz);await use(Al.page,5);await Bo.page.waitForTimeout(800);return Promise.all([st(Al.page),st(Bo.page)])};
 let r=await pulse(14);ok(!r[1].alive,'Pulse: Bob 14 units away is derezzed on his own screen',r[1]);ok(r[0].score===1&&r[0].alive,'Alice gets the kill and her own Pulse does not hurt her',r[0]);
 r=await pulse(14,()=>{shield=true});ok(r[1].alive&&r[1].sh===false,'Pulse: a Shield soaks it and Bob lives',r[1]);
 r=await pulse(14,()=>{phaseT=now+3;invT=phaseT+.05});ok(r[1].alive,'Pulse: Phase protects Bob from the derez',r[1]);
 r=await pulse(52);ok(r[1].alive&&r[1].stun,'Pulse: 50 units away is slowed, not derezzed',r[1]);
 /* ---------- Laser: Alice sits 80 units behind Bob on the same line and shoots ---------- */
 const laser=async(dz,extra,dist=80)=>{const z0=nz();await prep(Bo.page,-200,z0+dz,Math.PI/2);await prep(Al.page,-300,z0,Math.PI/2);await settle();if(extra)await Bo.page.evaluate(extra);
  await Al.page.evaluate(([z0,dist])=>{const q=[...remotes.values()][0];P.p.set(q.p.x-dist,0,z0);P.a=Math.PI/2},[z0,dist]);await use(Al.page,6);await Bo.page.waitForTimeout(800);return Promise.all([st(Al.page),st(Bo.page)])};
 r=await laser(0);ok(!r[1].alive&&r[0].score===1,'Laser: Bob straight ahead is derezzed and Alice gets the kill',r);
 r=await laser(0,()=>{shield=true});ok(r[1].alive&&r[1].sh===false,'Laser: a Shield blocks it',r[1]);
 r=await laser(0,()=>{phaseT=now+3;invT=phaseT+.05});ok(r[1].alive,'Laser: Phase protects Bob',r[1]);
 r=await laser(9);ok(r[1].alive,'Laser: a rider 9 units off the line is missed',r[1]);
 r=await laser(0,null,190);ok(r[1].alive,'Laser: a rider 190 units away is out of range',r[1]);
 const beam2=await Promise.all([Al.page,Bo.page].map(p=>p.evaluate(()=>LZB.length)));ok(beam2[0]===0&&beam2[1]===0,'beams are gone after half a second',beam2);
 /* ---------- Trail Wipe ---------- */
 await prep(Al.page,-300,-300,Math.PI/2);await prep(Bo.page,300,300,Math.PI);await settle();await Al.page.evaluate(()=>{P.v=74});await Al.page.waitForTimeout(1200);
 const w0=await Promise.all([Al.page.evaluate(()=>({n:P.pts.length,alive:P.alive})),Bo.page.evaluate(()=>{const q=[...remotes.values()][0];return{n:q.pts.length,alive:q.alive}})]);
 ok(w0[0].n>=2&&w0[1].n>=2,'Alice has a wall on both screens before the wipe',w0);
 await use(Al.page,7);await Bo.page.waitForTimeout(250);
 const w1=await Promise.all([Al.page.evaluate(()=>({n:P.pts.length,alive:P.alive,seq:wiSeq})),Bo.page.evaluate(()=>{const q=[...remotes.values()][0];return{n:q.pts.length,alive:q.alive}})]);
 ok(w1[0].alive&&w1[0].n<w0[0].n/2,'Trail Wipe erases her wall and she keeps riding',[w0[0],w1[0]]);ok(w1[1].alive&&w1[1].n<w0[1].n/2,'and Bob sees the wall disappear too',[w0[1],w1[1]]);
 /* ---------- Slow Zone ---------- */
 await prep(Al.page,-300,-300,Math.PI/2);await prep(Bo.page,-300,-290,Math.PI/2);await settle();await use(Al.page,8);await Bo.page.waitForTimeout(450);
 const z1=await Promise.all([st(Al.page),st(Bo.page),Bo.page.evaluate(()=>{const q=[...remotes.values()][0];return{zone:q.zone,vis:!!q.zg&&q.zg.visible}}),Al.page.evaluate(()=>({own:now<szT,vis:!!P.zg&&P.zg.visible}))]);
 ok(z1[1].stun&&!z1[0].stun,'Slow Zone: Bob inside it is slowed, Alice is not',[z1[0],z1[1]]);ok(z1[2].zone&&z1[2].vis&&z1[3].own&&z1[3].vis,'both screens draw the patch',[z1[2],z1[3]]);
 await prep(Bo.page,-300+120,-290,Math.PI/2);await Bo.page.waitForTimeout(500);const z2=await st(Bo.page);ok(!z2.stun,'a rider outside the patch is not slowed',z2);
 await Al.page.evaluate(()=>{szT=now-1});await Bo.page.waitForTimeout(500);const z3=await Bo.page.evaluate(()=>{const q=[...remotes.values()][0];return{zone:q.zone,vis:!!q.zg&&q.zg.visible}});ok(!z3.zone&&!z3.vis,'the patch goes away on Bob\'s screen when it runs out',z3);
 /* ---------- Decoy ---------- */
 await prep(Al.page,-300,-300,Math.PI/2);await prep(Bo.page,300,300,Math.PI);await settle();const c0=await Bo.page.evaluate(()=>C.length);
 await use(Al.page,9);await Bo.page.waitForTimeout(500);
 const d1=await Promise.all([Al.page,Bo.page].map(p=>p.evaluate(()=>{const e=[...DCY.entries()][0];return e?{k:e[0],x:e[1].g.position.x,z:e[1].g.position.z,n:DCY.size,rid:C.length}:null})));
 ok(d1[0]&&d1[1]&&d1[0].n===1&&d1[1].n===1,'the decoy shows on both screens',d1);ok(d1[1]&&d1[1].rid===c0,'and is not counted as a rider',[c0,d1[1]&&d1[1].rid]);
 await Bo.page.waitForTimeout(700);const d2=await Bo.page.evaluate(()=>{const e=[...DCY.values()][0];return e?{x:e.g.position.x,z:e.g.position.z}:null});
 ok(d1[1]&&d2&&Math.hypot(d2.x-d1[1].x,d2.z-d1[1].z)>30,'it rides off by itself',[d1[1],d2]);
 ok(d1[1]&&d1[0]&&Math.abs(d1[1].x-d1[0].x)+Math.abs(d1[1].z-d1[0].z)<40,'both screens agree where it is',[d1[0],d1[1]]);
 await Bo.page.evaluate(()=>{for(const e of DCY.values())e.t0=now-DCT-1});await Bo.page.waitForTimeout(300);const d3=await Bo.page.evaluate(()=>DCY.size);ok(d3===0,'it pops after its time and is cleaned up',d3);
 /* a rider sitting on the decoy's wall is not hurt by it */
 await prep(Al.page,-300,-300,Math.PI/2);await prep(Bo.page,-300,-260,Math.PI);await settle();await use(Al.page,9);await Bo.page.waitForTimeout(1500);const d4=await st(Bo.page);ok(d4.alive,'riding across the decoy and its wall does not hurt',d4);
 const errs=[...Al.errs,...Bo.errs];ok(!errs.length,'two pages: no errors',errs);await Al.ctx.close();await Bo.ctx.close();
 /* ---------- bots, in a game you host ---------- */
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:800,height:450}},true);await S.page.click('#go');await S.page.waitForTimeout(700);
 const bot=await S.page.evaluate(()=>{const o={};const put=(i,x,z)=>{const a=AIs[i];a.off=false;a.alive=true;a.g.visible=true;a.p.set(x,0,z);a.a=0;a.v=0;a.sh=false;a.inv=0;a.stun=0;return a};
  AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)});
  const reset=()=>{run=true;paused=false;spawn(P,true);P.alive=true;P.g.visible=true;itemReset();shield=false;invT=0;P.p.set(-300,0,-300);P.a=Math.PI/2;P.score=0;AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)})};
  reset();let a=put(0,-220,-300);itm=6;itmRoll=0;itemUse();o.laserKills=!a.alive&&P.score===1;
  reset();a=put(0,-220,-291);itm=6;itmRoll=0;itemUse();o.laserMiss=a.alive;
  reset();a=put(1,-300,-285);itm=5;itmRoll=0;itemUse();o.pulseKills=!a.alive&&P.score===1;
  reset();a=put(1,-300,-285);a.sh=true;itm=5;itmRoll=0;itemUse();o.pulseShield=a.alive&&a.sh===false;
  reset();a=put(2,-300,-240);itm=5;itmRoll=0;itemUse();o.pulseSlow=a.alive&&a.stun>now;
  reset();a=put(3,-300,-290);itm=8;itmRoll=0;itemUse();itemStep(.016);o.zoneSlow=a.alive&&a.stun>now;
  return o});
 ok(bot.laserKills,'Laser derezzes a bot in your game and you get the kill',bot);ok(bot.laserMiss,'Laser misses a bot off the line',bot);ok(bot.pulseKills,'Pulse derezzes a bot within 30 units',bot);
 ok(bot.pulseShield,'a bot\'s shield soaks the Pulse',bot);ok(bot.pulseSlow,'a bot 60 units away is only slowed',bot);ok(bot.zoneSlow,'a bot in a Slow Zone is slowed',bot);
 ok(!S.errs.length,'solo: no errors',S.errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
