/* The bots' items (2.70): on the screen that hosts the bots (taking boxes, when each item is used, mines, fields, the Laser, new riders
   left alone, the steering toward boxes) and on another rider's screen through a pretend relay (boxes, bubbles, Laser, Mine, Pulse and
   its field, Trail Wipe, a new host). Needs Playwright. Run: node test/bot-items.cjs [path to grid-runner.html] */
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
 /* ================= one page: the bots' items on the screen that hosts them ================= */
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:800,height:450}},true);await S.page.click('#go');await S.page.waitForTimeout(800);
 await S.page.evaluate(()=>{PROG.lv=10;AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)})});await S.page.waitForTimeout(300);
 /* put bot i at x,z facing a, alive and out of reach of walls; P (a level 10 rider, so the bots treat it as fair game) far away */
 const SETUP=`window.__put=(i,x,z,a)=>{const c=AIs[i];c.off=false;c.alive=true;c.g.visible=true;c.p.set(x,0,z);c.a=a||0;c.v=0;c.sh=false;c.shT=0;c.inv=now+999;c.stun=0;clearTrail(c);c.itD=0;return c};
  window.__reset=()=>{run=true;paused=false;duel=false;isHost=true;spawn(P,true);P.alive=true;P.g.visible=true;itemReset();istReset();shield=false;shieldT=0;invT=0;P.p.set(-400,0,-400);P.a=0;P.v=0;clearTrail(P);PROG.lv=10;AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a);aiItemClear(a);a.axh=0})};`;
 await S.page.evaluate(SETUP);
 const A=await S.page.evaluate(()=>{const o={};__reset();
  /* a bot riding through a box takes it and rolls an item of its type */
  const b=BX.find(x=>x.ty===0),c=__put(0,b.x-6,b.z,Math.PI/2);aiItems();c.p.set(b.x+3,0,b.z);const s0=c.axs|0;aiItems();
  o.take=[b.gone,ITL[0].includes(c.itm),c.ix&&c.ix[1]===-(b.id+1),c.axs===(s0+1)%1000,c.itmT>now+1];
  /* it waits out the roll */
  const it=c.itm;aiItems();o.wait=c.itm===it;
  /* Shield: at once, for 8 seconds, shown to others */
  __reset();const s=__put(0,0,0,0);s.itm=2;s.itmH=now;s.itmT=0;aiItems();o.shield=[s.sh,Math.round(s.shT-now),s.sd,s.itm,IST.bu[2]];
  const t0=now;now=t0+8.2;aiItems();o.shieldOut=[s.sh,s.sd];now=t0;
  /* Turbo: after a moment */
  __reset();const tb=__put(0,0,0,0);tb.itm=1;tb.itmH=now;tb.itmT=0;aiItems();o.turboWait=tb.itm===1;tb.itmH=now-10;tb.itD=0;aiItems();o.turbo=[tb.itm,tb.tb>now+2.4,tb.e];
  /* Phase: not in open space; with a wall close ahead after holding it a while, yes */
  __reset();const ph=__put(0,0,0,0);ph.itm=3;ph.itmH=now;ph.itmT=0;aiItems();o.phaseOpen=ph.itm===3;
  ph.p.set(HALF-20,0,0);ph.a=Math.PI/2;ph.itmH=now-16;ph.itD=0;aiItems();o.phase=[ph.itm,ph.inv>now+2.9,ph.ph];
  return o});
 console.log(JSON.stringify(A));
 ok(A.take.every(Boolean),'a bot riding through a red box takes it, rolls an Attack item and sends the event',A.take);
 ok(A.wait,'it waits out the roll before using it');
 ok(A.shield[0]&&A.shield[1]===8&&A.shield[2]===1&&A.shield[3]===0&&A.shield[4]===1,'Shield: used at once, lasts 8 seconds, shown to others, counted',A.shield);
 ok(A.shieldOut[0]===false&&A.shieldOut[1]===0,'and runs out',A.shieldOut);
 ok(A.turboWait&&A.turbo[0]===0&&A.turbo[1]&&A.turbo[2]===1,'Turbo: after a moment, 2.5 s of boost with a full bar',A);
 ok(A.phaseOpen&&A.phase[0]===0&&A.phase[1]&&A.phase[2]===1,'Phase: kept in open space, used with a wall close ahead',A);
 /* Turbo in the ride: the bot really goes faster */
 await S.page.evaluate(()=>{__reset();const c=__put(0,0,-200,0);c.v=74;c.tb=now+3;c.e=1;P.p.set(400,0,400)});await S.page.waitForTimeout(700);
 const tv=await S.page.evaluate(()=>Math.round(AIs[0].v));ok(tv>100,'a bot on Turbo rides at boost speed',tv);
 const B=await S.page.evaluate(()=>{const o={};
  /* Mine: with a rider near; lands 26 ahead; at most two */
  __reset();const m=__put(0,0,0,0);P.p.set(60,0,0);m.itm=4;m.itmH=now;m.itmT=0;aiItems();o.mine=[m.itm,m.mines.length,Math.round(m.mines[0]&&m.mines[0][1])];
  for(let i=0;i<2;i++){m.p.set(i*40,0,100);m.itm=4;m.itD=0;aiItems()}o.mineMax=m.mines.length;
  /* far from riders it keeps the Mine for a while */
  __reset();const k=__put(0,0,0,0);k.itm=4;k.itmH=now;k.itmT=0;aiItems();o.mineKeep=k.itm===4;
  /* another bot riding over it is derezzed, the owner is not */
  __reset();const o0=__put(0,0,0,0);o0.mines.push([0,0,now]);const o1=__put(1,0,0,0);o1.inv=0;aiItems();o.mineBot=[o1.alive,o0.alive,o0.mines.length,IST.y[4]];
  /* our own rider riding over a bot's mine is derezzed and the mine goes */
  __reset();const o2=__put(0,300,300,0);o2.mines.push([-100,-100,now]);P.p.set(-100,0,-110);bxPx=-100;bxPz=-110;P.p.set(-100,0,-98);itemStep(.016);o.mineMe=[P.alive,o2.mines.length,IST.y[4],$('msg').textContent];
  /* old bot mines run out */
  __reset();const o3=__put(0,300,300,0);o3.mines.push([0,0,now-31]);aiItems();o.mineOld=o3.mines.length;
  /* Pulse: with a rider close; derezzes within 30 and leaves a field */
  __reset();const pu=__put(0,0,0,0);P.p.set(20,0,0);invT=0;pu.itm=5;pu.itmH=now;pu.itmT=0;aiItems();o.pulse=[pu.itm,P.alive,!!zoneOf(pu),IST.y[5],IST.bu[5]];
  __reset();const pf=__put(0,0,0,0);P.p.set(200,0,200);pf.itm=5;pf.itmH=now;pf.itmT=0;aiItems();o.pulseKeep=pf.itm===5;pf.itmH=now-15;pf.itD=0;aiItems();o.pulseLate=pf.itm;
  spawn(P,true);P.alive=true;P.g.visible=true;invT=0;P.stun=0;P.p.set(5,0,5);bxPx=5;bxPz=5;itemStep(.016);o.field=P.stun>now;
  /* Laser: with a rider in line ahead */
  __reset();const lz=__put(0,0,0,0);P.p.set(30,0,60);lz.itm=6;lz.itmH=now;lz.itmT=0;aiItems();o.laserOff=lz.itm===6;
  P.p.set(0,0,60);lz.itD=0;aiItems();o.laser=[lz.itm,P.alive,IST.y[6]];
  /* new riders are safe: no attack items while one is close */
  __reset();PROG.lv=1;const nw=__put(0,0,0,0);P.p.set(15,0,0);nw.itm=5;nw.itmH=now-30;nw.itmT=0;aiItems();o.newbie=[nw.itm,P.alive];PROG.lv=10;
  /* Trail Wipe: clears its wall */
  __reset();const tw=__put(0,0,0,0);tw.pts.push({x:0,z:0},{x:0,z:50});tw.itm=7;tw.itmH=now;tw.itmT=0;tw.p.set(HALF-20,0,0);tw.a=Math.PI/2;tw.itmH=now-16;aiItems();o.wipe=[tw.itm,tw.pts.length<2];
  /* a new round clears the bots' items */
  const r=__put(1,0,0,0);r.itm=3;r.mines.push([1,1,now]);r.zT=now+5;r.zone=[0,0];itemReset();o.reset=[r.itm,r.mines.length,!!zoneOf(r)];
  return o});
 console.log(JSON.stringify(B));
 ok(B.mine[0]===0&&B.mine[1]===1&&B.mine[2]===26,'Mine: dropped with a rider near, 26 units ahead',B.mine);ok(B.mineMax===2,'at most two per bot',B.mineMax);ok(B.mineKeep,'with nobody near it keeps the Mine for now');
 ok(B.mineBot[0]===false&&B.mineBot[1]&&B.mineBot[2]===0&&B.mineBot[3]===1,'a bot mine derezzes another bot, not its owner, and counts as a bot derez',B.mineBot);
 ok(B.mineMe[0]===false&&B.mineMe[1]===0&&B.mineMe[2]===1&&/Ember/.test(B.mineMe[3]),'riding over a bot mine derezzes you and the mine goes',B.mineMe);ok(B.mineOld===0,'bot mines run out after 30 seconds',B.mineOld);
 ok(B.pulse[0]===0&&B.pulse[1]===false&&B.pulse[2]&&B.pulse[3]===1&&B.pulse[4]===1,'Pulse: used with a rider close, derezzes within 30, leaves a field, counted',B.pulse);
 ok(B.pulseKeep&&B.pulseLate===0,'far from riders it waits, and uses it after a while',B);ok(B.field,'a bot Pulse field slows you',B.field);
 ok(B.laserOff&&B.laser[0]===0&&B.laser[1]===false&&B.laser[2]===1,'Laser: held while nobody is in line, fired at a rider straight ahead',B);
 ok(B.newbie[0]===5&&B.newbie[1],'no attack items while a new rider is close',B.newbie);
 ok(B.wipe[0]===0&&B.wipe[1],'Trail Wipe clears its wall',B.wipe);ok(B.reset.join()==='0,0,false','a new round clears the bots\' items',B.reset);
 /* the steering: a bot with no item turns toward a box once level with it */
 const G=await S.page.evaluate(()=>{const o={};__reset();P.p.set(-400,0,-400);
  const b=BX[10];const c=__put(0,b.x-40,b.z-1,0);c.dT=-9;c.wn=now+9;c.av=now+9;c.pt=now+9;o.turn=aiTurn(c);
  c.itm=4;c.dT=-9;o.held=aiTurn(c);c.itm=0;
  const c2=__put(1,b.x+40,b.z-1,0);c2.dT=-9;c2.wn=now+9;c2.av=now+9;c2.pt=now+9;o.turnR=aiTurn(c2);
  duel=true;c.dT=-9;o.duel=aiTurn(c);duel=false;return o});
 ok(G.turn===1&&G.turnR===-1,'a bot level with a box turns toward it, left or right',G);ok(G.held===0&&G.duel===0,'not while it holds an item, nor in a duel',G);
 ok(!S.errs.length,'one page: no errors',S.errs);await S.ctx.close();

 /* ================= two pages: Alice hosts the bots, Bob sees their items ================= */
 const Al=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),Bo=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([Al,Bo].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Al.page.evaluate(()=>{applyAI(1)});await Al.page.waitForTimeout(2500);
 const hs=await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>({isHost,off:AIs.map(a=>!!a.off).join()}))));
 ok(hs[0].isHost&&!hs[1].isHost&&hs[1].off==='false,true,true,true','Alice hosts, both run only Ember',hs);
 const prep=async(pg,x,z,a)=>pg.evaluate(([x,z,a])=>{run=true;paused=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;P.e=1;P.p.set(x,0,z);P.a=a;P.v=0;P.score=0;P.stun=0;clearTrail(P);PROG.lv=10;if(!window.__sy){window.__sy=1;const s0=say;window.say=function(t){return /^New rider/.test(t)?0:s0.apply(this,arguments)}}return 1},[x,z,a]);
 /* Ember at x,z facing a on Alice's screen, safe from walls; then fire item id */
 const bot=(x,z,a,id)=>Al.page.evaluate(([x,z,a,id])=>{const c=AIs[0];c.alive=true;c.g.visible=true;c.inv=now+999;c.p.set(x,0,z);c.a=a;c.v=0;clearTrail(c);if(id)aiFire(c,id);return 1},[x,z,a,id]);
 const bst=()=>Bo.page.evaluate(()=>{const c=AIs[0];return{alive:P.alive,msg:$('msg').textContent,sd:c.sd,ph:c.ph,shb:!!c.shb&&c.shb.visible,phb:!!c.phb&&c.phb.visible,mines:(c.mines||[]).map(m=>[Math.round(m[0]),Math.round(m[1])]),zone:!!zoneOf(c),zg:!!c.zg&&c.zg.visible,pts:c.pts.length}});
 await prep(Al.page,-450,-450,0);await prep(Bo.page,-300,300,0);
 /* a box the bot takes disappears for Bob too */
 await Al.page.evaluate(()=>{const b=BX[16];const c=AIs[0];c.alive=true;c.g.visible=true;c.inv=now+999;c.itm=0;c.itmT=0;c.p.set(b.x-6,0,b.z);c.a=Math.PI/2;aiItems();c.p.set(b.x+3,0,b.z);aiItems()});await Bo.page.waitForTimeout(600);
 const g1=await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>BX[16].gone)));ok(g1[0]&&g1[1],'a box Ember takes is gone on both screens',g1);
 /* Shield and Phase bubbles */
 await bot(-260,300,0,2);await Al.page.evaluate(()=>{const c=AIs[0];c.phT=now+3;c.inv=now+999});await Bo.page.waitForTimeout(600);
 let s1=await bst();ok(s1.sd===1&&s1.shb,'Bob sees the Shield bubble on Ember',s1);ok(s1.ph===1&&s1.phb,'and its Phase bubble',s1);
 await Al.page.evaluate(()=>{const c=AIs[0];c.sh=false;c.shT=0;c.phT=0});await Bo.page.waitForTimeout(600);s1=await bst();ok(s1.sd===0&&!s1.shb&&s1.ph===0&&!s1.phb,'both go when they end',s1);
 /* Laser at Bob */
 await prep(Bo.page,100,160,0);await Bo.page.waitForTimeout(400);await bot(100,100,0,6);await Bo.page.waitForTimeout(700);
 s1=await bst();ok(!s1.alive&&/Ember/.test(s1.msg),'Ember\'s Laser derezzes Bob on his own screen',s1);
 /* Mine: Bob sees it and rides into it */
 await prep(Bo.page,-300,300,0);await bot(200,-100,0,4);
 /* Ember is derezzed at once (its mine stays), so no wall of its own lies across the mine */
 await Al.page.evaluate(()=>kill(AIs[0],'w'));await Bo.page.waitForTimeout(600);
 s1=await bst();const mn=await Al.page.evaluate(()=>AIs[0].mines.map(m=>[Math.round(m[0]),Math.round(m[1])]));
 ok(s1.mines.length===1&&JSON.stringify(s1.mines)===JSON.stringify(mn),'Bob sees Ember\'s mine where it is',[s1.mines,mn]);
 await prep(Bo.page,mn[0][0]-30,mn[0][1],Math.PI/2);await Bo.page.evaluate(()=>{P.v=74});await Bo.page.waitForTimeout(1500);
 s1=await bst();const mn2=await Al.page.evaluate(()=>AIs[0].mines.length);ok(!s1.alive&&/Ember/.test(s1.msg),'riding into it derezzes Bob',s1);ok(mn2===0&&s1.mines.length===0,'and the mine is gone on both screens',[mn2,s1.mines]);
 /* Pulse: Bob close is derezzed and sees the field */
 await prep(Bo.page,300,-300,0);await Bo.page.waitForTimeout(400);await bot(300,-280,0,5);await Bo.page.waitForTimeout(700);
 s1=await bst();ok(!s1.alive&&/Ember/.test(s1.msg),'Ember\'s Pulse derezzes Bob 20 units away',s1);ok(s1.zone&&s1.zg,'Bob sees its field',s1);
 /* Trail Wipe */
 await Al.page.evaluate(()=>{const c=AIs[0];c.alive=true;c.g.visible=true;c.inv=now+999;c.p.set(-100,0,-300);c.a=0;c.v=74});await Bo.page.waitForTimeout(1500);
 const w0=await bst();await Al.page.evaluate(()=>aiFire(AIs[0],7));await Bo.page.waitForTimeout(500);const w1=await bst();
 ok(w0.pts>=2&&w1.pts<w0.pts,'Ember\'s Trail Wipe clears its wall on Bob\'s screen',[w0.pts,w1.pts]);
 /* a new host starts its own counters: nothing replays */
 const nh=await Bo.page.evaluate(()=>{const c=AIs[0];const a=c.axs;aiItemNet({ax:[7,5,0,0,0,0,0,0,0,0,0,0]},'someoneElse');const first=c.axs;aiItemNet({ax:[7,5,0,0,0,0]},'someoneElse');return{a,first,still:c.axs,alive:P.alive}});
 ok(nh.first===7&&nh.still===7,'a new host\'s counters are taken as they are (no replay)',nh);
 const errs=[...Al.errs,...Bo.errs];ok(!errs.length,'two pages: no errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
