/* Item boxes (2.8): needs Playwright (npm i -D playwright && npx playwright install chromium). Run: node test/items.cjs [path to grid-runner.html]; set SHOTS=folder to also save screenshots.
   2.65.2: switching the bots off also clears the walls they laid in their first half second; about one run in three a leftover wall
   crossed a test rider's path and derezzed it (Turbo, stun, box and Pulse checks failed at random). The Shield countdown check starts on a
   whole second, as (now + 8) - now can come out a hair over 8 and round up to "9s". The item odds use 60000 rolls instead of 6000. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html'),SHOTS=process.env.SHOTS;
const ITM_TY_OK=K=>K.tyOk;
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
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:1280,height:720}},true);
 await S.page.click('#go');await S.page.waitForTimeout(700);
 await S.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)})});await S.page.waitForTimeout(800);
 /* ---------- layout ---------- */
 const L=await S.page.evaluate(()=>{const o={};const pos=()=>BX.map(b=>[Math.round(b.x*100)/100,Math.round(b.z*100)/100]);
  o.n=BX.length;o.a=JSON.stringify(pos());o.inArena=BX.every(b=>Math.abs(b.x)<HALF-60&&Math.abs(b.z)<HALF-60);
  o.noTower=BX.every(b=>!bxTowerAt(b.x,b.z));let md=1e9;for(let i=0;i<BX.length;i++)for(let j=i+1;j<BX.length;j++)md=Math.min(md,Math.hypot(BX[i].x-BX[j].x,BX[i].z-BX[j].z));o.minD=Math.round(md*10)/10;
  o.centre=BX.every(b=>Math.hypot(b.x,b.z)>80);o.ids=BX.every((b,i)=>b.id===i);
  const h0=HALF;setArena&&setArena(300);o.small=[BX.length,BX.every(b=>Math.abs(b.x)<300-60&&Math.abs(b.z)<300-60)];bxTick(1);o.small2=[BX.length,BX.every(b=>Math.abs(b.x)<300-60&&Math.abs(b.z)<300-60)];setArena(h0);bxTick(1);o.back=JSON.stringify(pos())===o.a;
  o.itm=[ITM.length,ITM.slice(1).map(x=>x[0]).join()];o.ic=ITI.length;return o});
 console.log(JSON.stringify(L).slice(0,600));
 ok(L.n===24&&L.ids,'24 boxes, numbered 0 to 23',L.n);
 ok(L.inArena&&L.noTower&&L.centre,'every box is inside the arena, clear of towers and away from the start',L);
 ok(L.minD>=6,'boxes never overlap each other (closest pair '+L.minD+')',L.minD);
 ok(L.small2[0]===24&&L.small2[1],'a smaller arena lays the boxes out again inside it',L.small2);ok(L.back,'and going back gives the same spots (no randomness)');
 ok(L.itm[1]==='Turbo,Shield,Phase,Mine,Pulse,Laser,Trail Wipe'&&L.ic===8,'seven items, each with an icon (2.70: Slow Zone went into the Pulse, Decoy is gone)',L.itm);
 const S2=await mk(browser,'pS2','uS2','Dae2',{viewport:{width:640,height:360}},true);await S2.page.click('#go');await S2.page.waitForTimeout(700);
 const a2=await S2.page.evaluate(()=>JSON.stringify(BX.map(b=>[Math.round(b.x*100)/100,Math.round(b.z*100)/100])));ok(a2===L.a,'a second page lays them out in exactly the same spots');await S2.ctx.close();
 /* ---------- item roll weights ---------- */
 const W=await S.page.evaluate(()=>{const o={};const real=rows;
  const fake=n=>{rows=()=>Array.from({length:n},(_,i)=>({me:i===FAKE,nm:'r'+i}))};
  const run_=(n,pos)=>{FAKE=pos;fake(n);const c=Array(ITM.length).fill(0);for(let i=0;i<60000;i++)c[itemPick()]++;return c.map(x=>Math.round(x/60)/10)};/* percent with one decimal: 60000 rolls (2.65.2; 6000 rolls rounded to whole percents left the Phase check 2 points of room, and it failed now and then) */
  window.FAKE=0;o.lead=run_(8,0);o.last=run_(8,7);o.mid=run_(8,3);o.alone=run_(1,0);rows=real;return o});
 console.log(JSON.stringify(W));
 ok(W.lead.slice(1).every(x=>x>0)&&W.last.slice(1).every(x=>x>0),'every item can come up for everyone',W);
 ok(W.lead[5]<W.last[5]-8&&W.lead[2]>W.last[2]+4&&W.lead[4]>W.last[4]+8&&W.last[3]>W.lead[3]+3&&W.last[6]>W.lead[6]+4,'the leader gets more Shield and Mine, the last rider more Phase, Pulse and Laser',[W.lead,W.last]);
 ok(W.last[5]>=11&&W.lead[5]<=8,'last place: Pulse about one roll in seven; leader under 8 percent',[W.lead[5],W.last[5]]);
 ok(W.alone.slice(1).every(x=>x>0)&&Math.abs(W.mid[5]-W.alone[5])<=6,'alone or mid-table is somewhere in between',[W.mid,W.alone]);
 /* ---------- pickup ---------- */
 const K=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();
  const b=BX[3];const s0=bxSeq;
  /* a rider next to a box but not through it */
  P.p.set(b.x+9,0,b.z);bxPx=b.x+9;bxPz=b.z;itemStep(.016);o.near=[b.gone,itmPend];
  /* ride through in one big frame (swept) */
  P.p.set(b.x-9,0,b.z);itemStep(.016);o.hit=[b.gone,itmPend>0,bxSeq===(s0+1)%1000,bxId];o.rollWait=itm;
  const bx=b.x,bz=b.z;
  /* cannot take another box while rolling */
  const c=BX[4];P.p.set(c.x+3,0,c.z);bxPx=c.x+3;bxPz=c.z;itemStep(.016);o.noSecond=!c.gone;
  /* the roll ends */
  itmRoll=now-1;itemStep(.016);o.got=[itm>0,itmPend,itm===o.rollWait];o.item=itm;o.tyOk=ITM[itm][3]===b.ty;
  /* and holding one blocks the next box */
  const d=BX[5];P.p.set(d.x+3,0,d.z);bxPx=d.x-3;bxPz=d.z;itemStep(.016);o.holding=!d.gone;
  /* respawn */
  b.until=now-1;bxTick(2);o.resp=[b.gone,b.t0>=now-.01];
  /* a taken box is not drawn, a fresh one is */
  c.gone=false;P.p.set(c.x+30,0,c.z);cam.position.set(c.x+30,50,c.z);bxTick(3);o.drawn=!!c.g&&c.g.visible;b.gone=true;b.until=now+5;bxTick(3);o.goneHidden=!b.g||!b.g.visible;
  duel=true;bxTick(4);o.duelHidden=BX.every(x=>!x.g||!x.g.visible);duel=false;run=false;bxTick(5);o.menuHidden=BX.every(x=>!x.g||!x.g.visible);run=true;
  /* a long jump (respawn) uses a plain distance test and does not sweep across the map */
  itm=0;itmPend=0;itmRoll=0;const e=BX[7];e.gone=false;P.p.set(e.x+60,0,e.z);bxPx=e.x-60;bxPz=e.z;itemStep(.016);o.jump=!e.gone;P.p.set(e.x+1,0,e.z);bxPx=P.p.x;itemStep(.016);o.jump2=e.gone;
  /* dead riders do not pick up */
  itm=0;itmPend=0;itmRoll=0;const f=BX[8];f.gone=false;P.alive=false;P.p.set(f.x,0,f.z);bxPx=f.x-2;bxPz=f.z;itemStep(.016);o.dead=!f.gone;P.alive=true;
  return o});
 console.log(JSON.stringify(K));
 ok(K.near[0]===false&&K.near[1]===0,'a rider 9 units away does not take a box',K.near);
 ok(K.hit[0]&&K.hit[1]&&K.hit[2]&&K.hit[3]===3,'riding through a box in one frame takes it, counts it and says which one',K.hit);
 ok(K.rollWait===0,'the item is not there until the roll ends',K.rollWait);ok(K.noSecond,'no second box while rolling');
 ok(K.got[0]&&K.got[1]===0&&K.item>=1&&K.item<=7&&ITM_TY_OK(K),'after the roll you hold an item of the type of the box',K);ok(K.holding,'holding an item, boxes are ignored');
 ok(K.resp[0]===false&&K.resp[1],'a box comes back after its time, with a pop-in',K.resp);
 ok(K.drawn&&K.goneHidden,'a box is drawn near you and not drawn while taken',K);ok(K.duelHidden&&K.menuHidden,'no boxes in duels or on the menu',K);
 ok(K.jump===true&&K.jump2===true,'after a long jump only the spot you land on counts',K);ok(K.dead,'a derezzed rider takes nothing');
 /* ---------- using each item ---------- */
 const U=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;
  /* no item: nothing */
  itemUse();o.none=[turboT,phaseT,P.mines.length,puSeq];
  /* rolling: nothing */
  itm=1;itmRoll=now+1;itemUse();o.rolling=[itm,turboT];itmRoll=0;
  /* turbo */
  P.e=.2;itemUse();o.turbo=[turboT>now+2.4&&turboT<=now+2.55,P.e,itm];
  /* shield */
  itm=2;itemUse();o.shield=[shield,itm];shield=false;
  /* phase */
  itm=3;itemUse();o.phase=[phaseT>now+2.9,invT>=phaseT,itm];
  /* mine */
  invT=0;phaseT=0;P.p.set(0,0,0);P.a=0;itm=4;const m0=mnSeq;itemUse();const m=P.mines[0];o.mine=[P.mines.length,Math.abs(m[0])<.01,m[1]>20&&m[1]<30,mnSeq===(m0+1)%1000,itm];
  for(let i=0;i<5;i++){itm=4;P.p.set(i*3,0,0);itemUse()}o.max=P.mines.length;
  P.p.set(0,0,0);P.a=Math.PI/2;itm=4;P.mines.length=0;itemUse();o.dir=[Math.round(P.mines[0][0]),Math.abs(P.mines[0][1])<.1];
  P.p.set(HALF-5,0,0);P.a=Math.PI/2;itm=4;P.mines.length=0;itemUse();o.edge=P.mines[0][0]<=HALF-8+.01;
  /* pulse */
  P.mines.length=0;itm=5;P.p.set(0,0,0);const p0=puSeq;itemUse();o.pulse=[puSeq===(p0+1)%1000,pux,puz,itm];o.field=[szx,szz,Math.round((szT-now)*10)/10];szT=0;
  /* paused / dead / duel: no use */
  itm=1;paused=true;itemUse();o.paused=itm;paused=false;P.alive=false;itemUse();o.dead=itm;P.alive=true;duel=true;itemUse();o.duel=itm;duel=false;itm=0;
  return o});
 console.log(JSON.stringify(U));
 ok(U.none.join()==='0,0,0,0','using nothing does nothing',U.none);ok(U.rolling[0]===1&&U.rolling[1]===0,'cannot use it while it is still rolling',U.rolling);
 ok(U.turbo[0]&&U.turbo[1]===1&&U.turbo[2]===0,'Turbo: 2.5 s, energy refilled, item used up',U.turbo);ok(U.shield[0]&&U.shield[1]===0,'Shield: ready',U.shield);
 /* the Shield item runs out; the streak shield does not */
 const SD=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;shieldT=0;invT=0;P.streak=0;hudS='';now=Math.ceil(now);const t0=now;
  itm=2;itemUse();o.start=[shield,Math.round(shieldT-now),SHIELD_S];hudStreak();o.t0=$('stk').textContent;
  now=t0+5;hudStreak();o.mid=[shield,$('stk').textContent];
  now=t0+7;hudStreak();o.late=[shield,$('stk').textContent];
  now=t0+8.1;hudStreak();o.out=[shield,$('stk').textContent,$('msg').textContent];
  now=t0;shield=false;shieldT=0;P.streak=11;addKill('x',true);o.perk=[shield,shieldT,P.streak];now=t0+500;hudStreak();o.perkLater=[shield,$('stk').textContent];
  now=t0+500;itm=2;itemUse();o.perkKeep=[shield,shieldT];
  now=t0;shield=false;shieldT=0;P.streak=0;itm=2;itemUse();const had=shieldT;shield=false;now=t0+50;hudStreak();o.spent=[had>0,shield,$('stk').textContent];
  now=t0;itm=2;itemUse();const first=shieldT;now=t0+3;itm=2;itemUse();o.refresh=[first,shieldT];
  shield=false;shieldT=0;P.streak=0;hudS='';hudStreak();now=t0;return o});
 console.log(JSON.stringify(SD));
 ok(SD.start[0]&&SD.start[1]===8&&SD.start[2]===8&&SD.t0==='Shield 8s','Shield item: lasts 8 seconds and shows a countdown',SD);
 /* 2.66.6: at any clock time the first frame says 8s (the time left could come out a hair over 8 and show "Shield 9s" for a frame) */
 const S9=await S.page.evaluate(()=>{const bad=[],t0=now;for(let i=0;i<2000;i++){now=t0+i*0.137+Math.random()*1e-3;shield=false;shieldT=0;P.streak=0;hudS='';itm=2;itemUse();hudStreak();const t=$('stk').textContent;if(t!=='Shield 8s')bad.push([now,t])}shield=false;shieldT=0;hudS='';now=t0;hudStreak();return bad.slice(0,3)});
 ok(!S9.length,'Shield item: the first frame says 8s at any clock time (2000 tries)',S9);
 ok(SD.mid[0]&&SD.mid[1]==='Shield 3s'&&SD.late[0]&&SD.late[1]==='Shield 1s','the countdown ticks down while it is still up',[SD.mid,SD.late]);
 ok(SD.out[0]===false&&SD.out[1]===''&&/ran out/.test(SD.out[2]),'after 8 seconds it is gone, with a message',SD.out);
 ok(SD.perk[0]&&SD.perk[1]===0&&SD.perkLater[0]&&/shield ready/.test(SD.perkLater[1]),'the 12 kill streak shield has no time limit',[SD.perk,SD.perkLater]);
 ok(SD.perkKeep[0]&&SD.perkKeep[1]===0,'taking the Shield item while the streak shield is ready does not put a timer on it',SD.perkKeep);
 ok(SD.spent[0]&&SD.spent[1]===false&&SD.spent[2]==='','a shield used up on a hit leaves no countdown',SD.spent);
 ok(SD.refresh[1]>SD.refresh[0],'a second Shield item while one is up restarts the timer',SD.refresh);
 ok(U.phase.join()==='true,true,0','Phase: 3 s, and you cannot be touched by light walls',U.phase);
 ok(U.mine.join()==='1,true,true,true,0','Mine: lobbed about 26 units ahead',U.mine);ok(U.max===3,'at most three mines at once (the oldest goes)',U.max);
 ok(U.dir[0]>=20&&U.dir[0]<=30&&U.dir[1],'a mine goes where you are facing',U.dir);ok(U.edge,'and never outside the arena',U.edge);
 ok(U.pulse[0]&&U.pulse[1]===0&&U.pulse[2]===0&&U.pulse[3]===0,'Pulse: counted and centred on you',U.pulse);
 ok(U.field[0]===0&&U.field[1]===0&&U.field[2]===5,'Pulse: leaves a slowing field on the spot for 5 seconds (2.70)',U.field);
 ok(U.paused===1&&U.dead===1&&U.duel===1,'no use while paused, derezzed or in a duel',[U.paused,U.dead,U.duel]);
 /* ---------- effects in the ride ---------- */
 await S.page.evaluate(()=>{run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();invT=now+1});await S.page.waitForTimeout(1500);
 const R1=await S.page.evaluate(()=>{const o={};P.e=1;P.p.set(0,0,0);clearTrail(P);P.a=0;P.v=0;invT=0;itm=1;itemUse();return o});await S.page.waitForTimeout(1400);
 const R2=await S.page.evaluate(()=>({v:Math.round(P.v),e:Math.round(P.e*100)/100,alive:P.alive}));
 ok(R2.v>=100&&R2.e===1&&R2.alive,'Turbo: boost speed with no energy drain',R2);
 await S.page.evaluate(()=>{turboT=0;P.p.set(150,0,-300);clearTrail(P);P.a=Math.PI;P.v=74;P.stun=now+3});await S.page.waitForTimeout(1000);
 const R3=await S.page.evaluate(()=>({v:Math.round(P.v),alive:P.alive}));
 ok(R3.v<60&&R3.alive,'a stunned rider is slowed to about half speed',R3);
 await S.page.evaluate(()=>{P.stun=0});await S.page.waitForTimeout(1000);
 const R4=await S.page.evaluate(()=>({v:Math.round(P.v),alive:P.alive}));ok(R4.v>65&&R4.alive,'and speeds back up when it wears off',R4);
 /* ---------- remote pulse and mines (receiving) ---------- */
 const X=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;P.e=1;P.p.set(0,0,0);
  const from={nm:'Rex'};
  pulseHit(40,0,from);o.near=[P.stun>now,P.e<=.5];P.stun=0;P.e=1;
  pulseHit(100,0,from);o.far=[P.stun===0,P.e];
  shield=true;pulseHit(30,0,from);o.sh=[shield,P.stun===0,P.alive];
  P.alive=false;pulseHit(10,0,from);o.dead=P.stun===0;P.alive=true;
  duel=true;pulseHit(10,0,from);o.duel=P.stun===0;duel=false;
  pulseHit(10,0,P);o.self=P.stun===0;
  return o});
 ok(X.near[0]&&X.near[1],'a Pulse 40 units away slows you and takes half your energy',X.near);ok(X.far[0]&&X.far[1]===1,'a Pulse 100 units away does nothing',X.far);
 ok(X.sh[0]===false&&X.sh[1]&&X.sh[2],'a Shield soaks a Pulse',X.sh);ok(X.dead&&X.duel&&X.self,'not while derezzed, in a duel, or from your own Pulse',X);
 const N=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;P.p.set(100,0,100);bxPx=100;bxPz=100;
  const r=mk(0xff00ff,false,'Mx');r.kind='remote';r.peer='rm1';r.alive=true;r.g.visible=true;r.nm='Mx';remotes.set('rm1',r);
  r.mines=[[100,100]];invT=now+1;itemStep(.016);o.invuln=P.alive;invT=0;
  shield=true;itemStep(.016);o.shield=[P.alive,shield];invT=0;
  r.mines=[[100,140]];itemStep(.016);o.miss=P.alive;
  r.mines=[[103,100]];itemStep(.016);o.hit=!P.alive;
  spawn(P,true);P.alive=true;invT=0;P.p.set(100,0,100);r.mines=[[100,100]];phaseT=now+2;itemStep(.016);o.phase=!P.alive;
  remotes.delete('rm1');C.splice(C.indexOf(r),1);S.remove(r.g);S.remove(r.tm);return o});
 ok(N.invuln,'a mine does not touch you while you are protected after a spawn',N);ok(N.shield[0]&&N.shield[1]===false,'a Shield soaks a mine',N.shield);
 ok(N.miss,'a mine 40 units away misses',N);ok(N.hit,'riding over a mine derezzes you',N);
 const IN=await S.page.evaluate(()=>{const o={};const c={};
  itemNet(c,{ib:[5,3],mn:[2,10,20],pu:[1,5,6],ph:1});o.first=[c.ibs,BX[3].gone,c.mines.length,c.pus,c.ph];
  itemNet(c,{ib:[5,3]});o.same=[BX[3].gone];BX[3].gone=false;
  itemNet(c,{ib:[6,3],mn:[3,10,20,30,40],ph:0});o.take=[BX[3].gone,c.mines.length,c.ph];
  itemNet(c,{ib:[7,99]});o.bad=BX.every((b,i)=>i===3||!b.gone);
  itemNet(c,{mn:[1,'a',2],ib:'x',pu:[1]});o.junk=[c.mines.length];
  itemNet(c,{mn:[1,1,2,3]});o.even=c.mines.length;
  itemNet(c,{});o.none=[c.mines.length,c.ph];
  /* 2.70: a page from before still sends its Decoy (dc); it is ignored */
  try{itemNet(c,{dc:[3,1,2,0,74]});itemNet(c,{dc:[4,1,2,0,74]});o.oldDecoy=true}catch(e){o.oldDecoy=String(e)}
  /* a counter that wraps from 999 to 0 still counts as a new pick-up */
  BX[1].gone=false;itemNet(c,{ib:[999,1]});itemNet(c,{ib:[0,1]});o.wrap=BX[1].gone;
  return o});
 console.log(JSON.stringify(IN));
 ok(IN.first[0]===5&&IN.first[1]===false&&IN.first[2]===1&&IN.first[3]===1&&IN.first[4]===1,'the first presence from a rider only sets the counters (no old box vanishes, no old Pulse plays)',IN.first);
 ok(IN.same[0]===false,'an unchanged counter does nothing');ok(IN.take[0]&&IN.take[1]===2&&IN.take[2]===0,'a new counter hides that box, mines follow the latest list',IN.take);
 ok(IN.bad,'a box number out of range is ignored');ok(IN.oldDecoy===true,'a Decoy from a page before 2.70 is ignored',IN.oldDecoy);ok(IN.junk[0]===0&&IN.even===0&&IN.none[0]===0&&IN.none[1]===0,'junk, wrong-length lists and missing keys clear to nothing',IN);ok(IN.wrap,'the counter wraps round 999 to 0');
 /* ---------- HUD ---------- */
 await S.page.evaluate(()=>{run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();invT=now+3;P.p.set(0,0,0);P.a=0});await S.page.waitForTimeout(300);
 const H0=await S.page.evaluate(()=>getComputedStyle($('itm')).display);ok(H0==='none','no item: slot hidden',H0);
 await S.page.evaluate(()=>{itmPend=3;itmTy=2;itmRoll=now+.9;hudI=''});await S.page.waitForTimeout(250);
 const H1=await S.page.evaluate(()=>({d:getComputedStyle($('itm')).display,t:$('itmn').textContent,roll:$('itm').classList.contains('roll'),svg:!!$('itmi').querySelector('svg')}));
 ok(H1.d==='flex'&&H1.t==='...'&&H1.roll&&H1.svg,'while rolling the slot shows spinning icons',H1);
 await S.page.waitForTimeout(1100);
 const H2=await S.page.evaluate(()=>({d:getComputedStyle($('itm')).display,t:$('itmn').textContent,k:$('itmk').textContent,roll:$('itm').classList.contains('roll'),itm,col:getComputedStyle($('itm')).borderTopColor,al:$('itm').getAttribute('aria-label')}));
 console.log(JSON.stringify(H2));
 ok(H2.d==='flex'&&H2.t==='PHASE'&&H2.k==='F'&&!H2.roll,'then the item name and its key (F)',H2);ok(/Phase/.test(H2.al),'with an accessible name',H2.al);
 if(SHOTS)await S.page.screenshot({path:path.join(SHOTS,'v28_hud.png')});
 await S.page.keyboard.press('KeyF');await S.page.waitForTimeout(250);
 const H3=await S.page.evaluate(()=>({itm,ph:phaseT>now,d:getComputedStyle($('itm')).display}));ok(H3.itm===0&&H3.ph&&H3.d==='none','pressing F uses it and the slot empties',H3);
 await S.page.evaluate(()=>{itm=2;hudI=''});await S.page.waitForTimeout(150);
 await S.page.click('#itm');await S.page.waitForTimeout(250);
 const H4=await S.page.evaluate(()=>({itm,sh:shield}));ok(H4.itm===0&&H4.sh,'a click on the slot uses it',H4);
 await S.page.evaluate(()=>{shield=false;itm=3;hudI=''});await S.page.waitForTimeout(150);
 await S.page.evaluate(()=>{kill(P,'w')});await S.page.waitForTimeout(250);
 const H5=await S.page.evaluate(()=>({itm,pend:itmPend,t:turboT,ph:phaseT,d:getComputedStyle($('itm')).display}));ok(H5.itm===0&&H5.pend===0&&H5.d==='none','derezzing loses your item',H5);
 await S.page.evaluate(()=>{spawn(P,true);P.alive=true;P.g.visible=true;itm=1;hudI='';paused=true});await S.page.waitForTimeout(150);
 const H6=await S.page.evaluate(()=>getComputedStyle($('itm')).display);ok(H6==='none','hidden while paused',H6);await S.page.evaluate(()=>{paused=false;itm=0});
 /* settings row and key remap */
 await S.page.keyboard.press('Escape');await S.page.waitForTimeout(200);await S.page.evaluate(()=>{$('stgb').click()});await S.page.waitForTimeout(300);
 const kb=await S.page.evaluate(()=>[...document.querySelectorAll('#stg .kb .sl')].map(e=>e.textContent));ok(kb.includes('Use item'),'Settings lists the Use item key',kb);
 /* round reset and menu */
 const RS=await S.page.evaluate(()=>{const o={};itm=2;turboT=now+5;phaseT=now+5;P.mines.push([1,1,now]);P.stun=now+3;BX[2].gone=true;const m0=mnSeq;itemReset();o.r=[itm,turboT,phaseT,P.mines.length,P.stun,BX[2].gone,mnSeq!==m0];return o});
 ok(RS.r.join()==='0,0,0,0,0,false,true','a new round clears items, mines, effects and brings every box back',RS);
 /* mine vs bots (we are the host) */
 const MB=await S.page.evaluate(()=>{const o={};run=true;paused=false;duel=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();isHost=true;
  const b=AIs[0];b.off=false;b.alive=true;b.g.visible=true;b.sh=false;b.inv=0;b.p.set(200,0,200);P.mines.push([200,203,now]);const sc0=P.score;const m0=mnSeq;
  itemStep(.016);o.bot=[!b.alive,P.mines.length,P.score>sc0,mnSeq!==m0];
  /* the shield of a bot soaks it */
  b.alive=true;b.sh=true;b.inv=0;b.p.set(250,0,250);P.mines.push([250,250,now]);itemStep(.016);o.shield=[b.alive,b.sh,P.mines.length,b.inv>now];
  /* invulnerable bot: mine goes off, bot lives */
  b.sh=false;b.p.set(300,0,300);b.inv=now+2;P.mines.push([300,300,now]);itemStep(.016);o.inv=[b.alive,P.mines.length];
  /* not the host: bots are ignored */
  b.inv=0;isHost=false;b.p.set(-200,0,-200);P.mines.push([-200,-200,now]);itemStep(.016);o.guest=[b.alive,P.mines.length];isHost=true;P.mines.length=0;
  /* old mines go off by themselves */
  P.mines.push([-300,300,now-31]);P.mines.push([-300,330,now-5]);itemStep(.016);o.old=P.mines.length;P.mines.length=0;
  b.off=true;b.alive=false;b.g.visible=false;return o});
 console.log(JSON.stringify(MB));
 ok(MB.bot[0]&&MB.bot[1]===0&&MB.bot[2]&&MB.bot[3],'a mine derezzes a bot the host rides over, and the kill counts for you',MB.bot);
 ok(MB.shield[0]&&MB.shield[1]===false&&MB.shield[2]===0&&MB.shield[3],'a bot Shield soaks a mine',MB.shield);ok(MB.inv[0]&&MB.inv[1]===0,'a bot that is protected survives and the mine is spent',MB.inv);
 ok(MB.guest[0]&&MB.guest[1]===1,'a guest\'s mine ignores bots (only the host runs them)',MB.guest);ok(MB.old===1,'mines expire after 30 seconds',MB.old);
 /* mesh housekeeping */
 const HK=await S.page.evaluate(()=>{const o={};const n0=S.children.length;const r=mk(0xff00ff,false,'Hk');r.kind='remote';r.peer='rh';r.alive=true;r.g.visible=true;r.p.set(cam.position.x+20,0,cam.position.z+20);remotes.set('rh',r);
  r.mines=[[cam.position.x+30,cam.position.z+30],[cam.position.x+40,cam.position.z+30]];r.ph=1;run=true;
  let TT=fxT+10;for(let i=0;i<20;i++){TT+=1/60;fxTick(TT*1000)}o.mm=r.mm&&r.mm.length;o.vis=r.mm&&r.mm.every(m=>m.visible);o.phb=!!r.phb&&r.phb.visible;
  r.mines=[[cam.position.x+30,cam.position.z+30]];TT+=.1;fxTick(TT*1000);o.mm1=r.mm.length;r.mines=[];TT+=.1;fxTick(TT*1000);o.mm0=r.mm.length;
  r.ph=0;TT+=.1;fxTick(TT*1000);o.phbOff=!r.phb||!r.phb.visible;
  r.mines=[[1,1]];TT+=.1;fxTick(TT*1000);const had=r.mm.length;dropRemote('rh');o.drop=[had,!r.mm.length,!remotes.has('rh')];
  C.splice(C.indexOf(r),1);return o});
 ok(HK.mm===2&&HK.vis&&HK.phb,'a remote rider\'s mines and Phase bubble are drawn',HK);ok(HK.mm1===1&&HK.mm0===0&&HK.phbOff,'and removed again when they are gone',HK);ok(HK.drop[0]===1&&HK.drop[1]&&HK.drop[2],'leaving frees the mine meshes',HK.drop);
 ok(!S.errs.length,'solo page: no errors',S.errs);await S.ctx.close();
 /* ---------- layouts ---------- */
 for(const [nm,dev] of [['desk_650',{viewport:{width:1366,height:650}}],['desk_720',{viewport:{width:1280,height:720}}],['phone_portrait',{...devices['iPhone 13']}],['phone_land',{...devices['iPhone 13 landscape']}],['se_land',{viewport:{width:667,height:375},hasTouch:true,isMobile:true,deviceScaleFactor:2}],['small',{viewport:{width:320,height:568},hasTouch:true,isMobile:true,deviceScaleFactor:2}]]){
  const M=await mk(browser,'pM'+nm,'uM','Dae',dev,true);if(dev.hasTouch||dev.isMobile)await M.page.tap('#go');else await M.page.click('#go');await M.page.waitForTimeout(900);
  await M.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)});spawn(P,true);P.alive=true;P.g.visible=true;itemReset();itm=3;hudI='';P.streak=8;for(let i=0;i<4;i++)addKill('Robot'+i,false);P.e=.6});
  await M.page.waitForTimeout(600);
  const ov=await M.page.evaluate(()=>{const R=e=>{if(!e)return null;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return null;const b=e.getBoundingClientRect();return b.width>0&&b.height>0?b:null};
   const it=R($('itm'));if(!it)return{err:'item slot not visible'};const hit=[];
   for(const id of['mm','bst','bst2','perks','kf','lcol','spd','hb','kills','bar','hint','pk','stk','lvl','xpb','fps','tag','rd','mst','vox','spb']){const e=$(id);const b=R(e);if(!b)continue;
    if(!(it.right<=b.left+.5||it.left>=b.right-.5||it.bottom<=b.top+.5||it.top>=b.bottom-.5)){const inner=[...e.querySelectorAll('*')].some(x=>{const bb=R(x);return bb&&!(it.right<=bb.left+.5||it.left>=bb.right-.5||it.bottom<=bb.top+.5||it.top>=bb.bottom-.5)});hit.push(id+(inner?'':'(box only)'))}}
   const chf=$('chf');chf.classList.add('open');const cb=R(chf);if(cb&&!(it.right<=cb.left+.5||it.left>=cb.right-.5||it.bottom<=cb.top+.5||it.top>=cb.bottom-.5))hit.push('chf-open');chf.classList.remove('open');
   return{it:[Math.round(it.left),Math.round(it.top),Math.round(it.right),Math.round(it.bottom)],vw:innerWidth,vh:innerHeight,inView:it.left>=0&&it.right<=innerWidth&&it.top>=0&&it.bottom<=innerHeight,hit}});
  console.log(nm,JSON.stringify(ov));
  ok(!ov.err&&ov.inView,nm+': item slot is on screen',ov);ok(!ov.err&&ov.hit.filter(x=>!/box only/.test(x)).length===0,nm+': item slot overlaps nothing',ov.hit);
  if(SHOTS)await M.page.screenshot({path:path.join(SHOTS,'v28_lay_'+nm+'.png')});
  ok(!M.errs.length,nm+': no errors',M.errs);await M.ctx.close()}
 /* ---------- two real pages ---------- */
 const Al=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),Bo=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([Al,Bo].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)});return 1})));await Al.page.waitForTimeout(1500);
 const prep=async(pg,x,z,a)=>pg.evaluate(([x,z,a])=>{run=true;paused=false;spawn(P,true);P.g.visible=true;P.alive=true;itemReset();shield=false;invT=0;P.e=1;P.p.set(x,0,z);P.a=a;P.v=0;return 1},[x,z,a]);
 await prep(Al.page,-300,-300,Math.PI/2);await prep(Bo.page,300,300,Math.PI);
 await Al.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive},0,{timeout:4000}).catch(()=>{});await Bo.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive},0,{timeout:4000}).catch(()=>{});
 /* box pick-up shows on the other screen */
 await Al.page.evaluate(()=>{const b=BX[11];spawn(P,true);P.alive=true;P.g.visible=true;invT=0;P.e=1;P.p.set(b.x-28,0,b.z);P.a=Math.PI/2;P.v=74;bxPx=P.p.x;bxPz=P.p.z});await Al.page.waitForTimeout(700);
 const bx=await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>({gone:BX[11].gone,n:BX.filter(b=>b.gone).length,pend:itmPend,itm,alive:P.alive}))));console.log(JSON.stringify(bx));
 ok(bx[0].gone&&bx[1].gone&&bx[1].n===1,'Alice takes box 11 and it disappears on both screens (and only that one)',bx);
 ok(bx[0].alive&&(bx[0].itm>0||bx[0].pend>0),'Alice rolls an item; Bob gets none',bx);ok(bx[1].itm===0&&bx[1].pend===0,'Bob rolled nothing',bx[1]);
 await Bo.page.evaluate(()=>{BX[11].until=now-1});await Al.page.evaluate(()=>{BX[11].until=now-1});await Al.page.waitForTimeout(300);
 const bx2=await Bo.page.evaluate(()=>!BX[11].gone);ok(bx2,'it comes back on its own clock');
 /* Phase bubble on the other screen */
 await Al.page.evaluate(()=>{itm=3;itmRoll=0;itemUse()});await Al.page.waitForTimeout(500);if(0)console.log('PH',JSON.stringify(await Al.page.evaluate(()=>({alive:P.alive,phase:phaseT>now}))));
 const ph=await Bo.page.evaluate(()=>{const r=[...remotes.values()][0];return{ph:r.ph,b:!!r.phb&&r.phb.visible}});ok(ph.ph===1&&ph.b,'Bob sees the violet Phase bubble around Alice',ph);
 await Al.page.evaluate(()=>{phaseT=0;invT=0});await Al.page.waitForTimeout(400);const ph2=await Bo.page.evaluate(()=>{const r=[...remotes.values()][0];return{ph:r.ph,b:!!r.phb&&r.phb.visible}});ok(ph2.ph===0&&!ph2.b,'and it goes when Phase ends',ph2);
 /* Alice's mine reaches Bob's screen and kills Bob when he rides over it */
 await Al.page.evaluate(()=>{P.p.set(0,0,0);P.a=0;P.v=0;P.mines.length=0;P.mines.push([200,200,now]);mnSeq=(mnSeq+1)%1000});
 await Bo.page.evaluate(()=>{spawn(P,true);P.alive=true;P.g.visible=true;invT=0;P.e=1;P.p.set(200,0,230);P.a=Math.PI;P.v=74});
 await Al.page.evaluate(()=>{window.__k0=+$('k').textContent;window.__sc0=P.score||0});
 await Bo.page.waitForTimeout(150);
 const mseen=await Bo.page.evaluate(()=>{const r=[...remotes.values()][0];return r.mines.length});await Bo.page.waitForTimeout(1500);
 const bd=await Bo.page.evaluate(()=>({alive:P.alive,mines:[...remotes.values()][0].mines.length}));
 await Al.page.waitForTimeout(500);const ad=await Al.page.evaluate(()=>({k:+$('k').textContent,k0:window.__k0,sc:P.score,mines:P.mines.length}));
 console.log(JSON.stringify([mseen,bd,ad]));
 ok(mseen===1,'Bob sees Alice\'s mine (one of them)',mseen);ok(!bd.alive,'Bob rides into the mine and is derezzed on his own screen',bd);
 ok(ad.k===ad.k0+1,'Alice gets the kill',ad);ok(ad.mines===0&&bd.mines===0,'and the mine is gone on both screens',[ad.mines,bd.mines]);
 /* Shield soaks it */
 await prep(Bo.page,200,230,Math.PI);await Bo.page.evaluate(()=>{shield=true;invT=0;P.v=74});
 await Al.page.evaluate(()=>{P.mines.push([200,200,now]);mnSeq=(mnSeq+1)%1000});await Bo.page.waitForTimeout(1500);
 const bs=await Bo.page.evaluate(()=>({alive:P.alive,sh:shield}));ok(bs.alive&&bs.sh===false,'Bob\'s Shield soaks the mine and he rides on',bs);
 /* Pulse: near is stunned, far is not */
 await Al.page.evaluate(()=>{P.mines.length=0;mnSeq=(mnSeq+1)%1000;P.p.set(-300,0,-300);P.a=Math.PI/2;P.v=0});
 await prep(Bo.page,-300,-260,Math.PI);
 await Al.page.evaluate(()=>{P.p.set(-300,0,-300);itm=5;itmRoll=0;itemUse()});await Bo.page.waitForTimeout(600);
 const pn=await Bo.page.evaluate(()=>{const r=[...remotes.values()][0];return{stun:P.stun>now,e:P.e<=.7,alive:P.alive,pus:r.pus,p:[P.p.x|0,P.p.z|0],rp:[r.p.x|0,r.p.z|0],invT:invT>now,sh:shield}});if(0)console.log('PN',JSON.stringify(pn),JSON.stringify(await Al.page.evaluate(()=>({alive:P.alive,seq:puSeq,p:[P.p.x|0,P.p.z|0],run,paused}))));ok(pn.stun&&pn.e&&pn.alive,'Bob 40 units from Alice\'s Pulse is slowed and drained',pn);
 await prep(Bo.page,300,300,0);await Bo.page.waitForTimeout(400);await Al.page.evaluate(()=>{itm=5;itmRoll=0;itemUse()});await Bo.page.waitForTimeout(600);
 const pf=await Bo.page.evaluate(()=>({stun:P.stun>now,e:P.e}));ok(!pf.stun&&pf.e>.9,'Bob far away is not affected',pf);
 const errs=[...Al.errs,...Bo.errs];ok(!errs.length,'two pages: no errors',errs);
 if(SHOTS)await Al.page.screenshot({path:path.join(SHOTS,'v28_two_a.png')});
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
