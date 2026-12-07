/* Unit checks for the lag-compensation rule (retro): everything runs inside one synchronous evaluate so the game loop can't interleave. */
/* Needs Playwright: npm i -D playwright && npx playwright install chromium. Run: node test/lagcomp.cjs [path to grid-runner.html] */
const {chromium}=require('playwright');const fs=require('fs');
const path=require('path');const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
(async()=>{const b=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await (await b.newContext({viewport:{width:640,height:360}})).newPage();const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push(m.text())});
 await p.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await p.route('**/fonts.*/**',r=>r.abort());
 await p.goto('file://'+FILE);await p.waitForTimeout(600);await p.click('#go');await p.waitForTimeout(500);
 const r=await p.evaluate(()=>{
  const out={};const kills=[];const _k=window.kill;window.kill=function(c,by){kills.push([c.name,by&&by.name]);return _k.apply(this,arguments)};
  const _pm=pingMs;
  /* a stand-in remote rider and a clean, frozen history for us */
  const R0=mk(0xff00ff,false,'Ghost');R0.kind='remote';R0.alive=true;R0.pg=100;clearPts(R0);
  AIs.forEach(a=>{a.off=true;a.alive=false});
  const save={now,run,paused,duel,invT,shield,pa:P.alive};
  function setup(){P.alive=true;run=true;paused=false;duel=false;invT=0;shield=false;now=100;PH.length=0;kills.length=0;clearPts(R0);R0.nid=0;LAGC=true;pingMs=()=>100;R0.pg=100;P.p.set(500,0,500)}
  /* we drive along z at x=10 from z=0 to z=6.4 over the last 0.087 s (74 u/s) */
  function drive(x,zFrom,t0,steps,dt,v){for(let i=0;i<=steps;i++)phPush(t0+i*dt,x,zFrom+v*i*dt)}
  /* 1: a wall point appears on our path just now; we were there 0.04 s ago -> hit */
  setup();drive(10,0,99.9,10,.01,74);/* t=99.9..100.0, z=0..7.4 */
  const a1=R0.pts.length;addPt(R0,10,5.0);/* we passed z=5 at t=99.9+5/74=99.9676 -> 0.032 s ago */
  out.recent=kills.length;
  /* 2: same point but we passed it 0.5 s ago -> no hit */
  setup();drive(10,0,99.4,10,.01,74);addPt(R0,10,5.0);out.old=kills.length;
  /* 3: a point 6 units off our path -> no hit */
  setup();drive(10,0,99.9,10,.01,74);addPt(R0,16,5.0);out.far=kills.length;
  /* 4: LAGC off */
  setup();LAGC=false;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.off=kills.length;LAGC=true;
  /* 5: no ping (offline / solo) */
  setup();pingMs=()=>0;R0.pg=0;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.noping=kills.length;
  /* 6: shield eats it and keeps us alive */
  setup();shield=true;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.shieldKills=kills.length;out.shieldGone=!shield;out.shieldInv=invT>now;
  /* 7: spawn protection */
  setup();invT=now+1;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.inv=kills.length;
  /* 8: dead, paused, duel */
  setup();P.alive=false;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.dead=kills.length;
  setup();paused=true;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.paused=kills.length;paused=false;
  setup();duel=true;drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.duel=kills.length;duel=false;
  /* 9: AI / our own points never trigger it */
  setup();{const A0=AIs[0];A0.kind='ai';clearPts(A0);drive(10,0,99.9,10,.01,74);addPt(A0,10,5.0);out.ai=kills.length;clearPts(A0)}
  setup();drive(10,0,99.9,10,.01,74);addPt(P,10,5.0);out.self=kills.length;clearPts(P);
  /* 10: window scales with ping: bigger ping reaches further back; 0.2 s ago is out at 100 ms, in at 400 ms */
  setup();drive(10,0,99.7,10,.01,74);/* z=5 at t=99.7676 -> 0.232 s ago */
  addPt(R0,10,5.0);out.w100=kills.length;
  setup();pingMs=()=>400;R0.pg=400;drive(10,0,99.7,10,.01,74);addPt(R0,10,5.0);out.w400=kills.length;
  pingMs=()=>100;R0.pg=100;out.lag100=lagOf(R0);R0.pg=0;pingMs=()=>0;out.lag0=lagOf(R0);R0.pg=2000;pingMs=()=>2000;out.lagMax=lagOf(R0);
  /* 11: history is trimmed to 0.8 s */
  setup();for(let i=0;i<200;i++)phPush(99+i*.01,0,i);out.phLen=PH.length;out.phSpan=PH[PH.length-1].t-PH[0].t;
  /* 12: kill is credited to the rider whose wall it was */
  setup();drive(10,0,99.9,10,.01,74);addPt(R0,10,5.0);out.by=kills[0]&&kills[0][1];
  /* 13: a wall point on the far side of a corner we cut through between two history samples (segment test, not point test) */
  setup();PH.push({t:99.9,x:10,z:0},{t:100,x:10,z:20});addPt(R0,10,9.5);out.seg=kills.length;
  /* 14: a point 1.0 away (inside the 1.14 radius) hits, 1.3 away misses */
  setup();PH.push({t:99.9,x:10,z:0},{t:100,x:10,z:20});addPt(R0,11,9.5);out.r10=kills.length;
  setup();PH.push({t:99.9,x:10,z:0},{t:100,x:10,z:20});addPt(R0,11.3,9.5);out.r13=kills.length;
  pingMs=_pm;window.kill=_k;C.splice(C.indexOf(R0),1);S.remove(R0.g);now=save.now;
  return out});
 console.log(JSON.stringify(r));
 ok(r.recent===1,'wall point where we were 0.03 s ago kills us');
 ok(r.old===0,'wall point where we were 0.5 s ago does not');
 ok(r.far===0,'wall point 6 units off our path does not');
 ok(r.off===0,'switch off = old behaviour');
 ok(r.noping===0,'no ping (solo, offline) does nothing');
 ok(r.shieldKills===0&&r.shieldGone&&r.shieldInv,'a shield blocks it and gives the usual 0.8 s protection');
 ok(r.inv===0,'spawn protection holds');
 ok(r.dead===0&&r.paused===0&&r.duel===0,'dead, paused, duel: nothing');
 ok(r.ai===0,'bot walls are not checked this way (host simulates them)');
 ok(r.self===0,'our own wall never triggers it');
 ok(r.w100===0&&r.w400===1,'window grows with ping (0.23 s ago: safe at 100 ms, hit at 400 ms)');
 ok(Math.abs(r.lag100-.13)<.001&&r.lag0===0&&r.lagMax===.4,'delay estimate: 100+100 ms -> 0.13 s, no ping -> off, cap 0.4',[r.lag100,r.lag0,r.lagMax]);
 ok(r.phLen<=82&&r.phSpan<=.81,'history keeps only the last 0.8 s',[r.phLen,r.phSpan]);
 ok(r.by==='Ghost','the kill goes to the wall owner');
 ok(r.seg===1,'a segment between two samples is tested, not just the samples');
 ok(r.r10===1&&r.r13===0,'hit radius matches the normal wall test (1.14)');
 ok(!errs.length,'no page errors',errs);
 await b.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
