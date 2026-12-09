/* New riders get an easier public arena (2.66.4): below level 3 the bots do not hunt them or boost at them, and they have 3 seconds of
   spawn protection instead of 1.1. The game that runs the bots reads every rider's level from their presence, so another new rider in
   the arena is left alone too. Duels and private matches are unchanged. Runs on the game file in the solo arena, no server.
   Run: node test/new-riders.cjs [path to grid-runner.html].  Needs Playwright. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const ARGS=['--mute-audio','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
(async()=>{const browser=await chromium.launch({args:ARGS});
 const ctx=await browser.newContext({viewport:{width:1000,height:600}});const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await p.route('**/fonts.*/**',r=>r.abort());
 await p.goto('file://'+FILE);await p.waitForTimeout(600);
 await p.evaluate(()=>{myName='Newbie'});
 ok(await p.evaluate(()=>PROG.lv===1&&RKLV===3),'a fresh rider is level 1, and riders are new below level 3');
 await p.click('#go');await p.waitForTimeout(400);
 /* nobody steers: keep the rider alive for the checks */
 await p.evaluate(()=>{kill=(c,by)=>{if(c!==P)return}});
 const s0=await p.evaluate(()=>({rk:rkOf(P),tg:AIs.map(a=>target(a)===P),tgAlive:AIs.map(a=>target(a).alive)}));
 ok(s0.rk&&s0.tg.every(x=>!x)&&s0.tgAlive.every(x=>!x),'a new rider: no bot picks them as prey',s0);
 const sp=await p.evaluate(()=>{invT=0;spawn(P,false);return +(invT-now).toFixed(2)});
 ok(sp>2.9&&sp<3.1,'a new rider gets 3 seconds of spawn protection',sp);
 const r1=await p.evaluate(()=>({me5:(PROG.lv=5,rkOf(P)),tg:AIs.map(a=>target(a)===P),sp:(invT=0,spawn(P,false),+(invT-now).toFixed(2))}));
 ok(!r1.me5&&r1.tg.every(Boolean)&&r1.sp>1&&r1.sp<1.2,'at level 5: the bots hunt as before and the protection is 1.1 seconds',r1);
 const r2=await p.evaluate(()=>({l3:(PROG.lv=3,rkOf(P)),l2:(PROG.lv=2,rkOf(P)),remNew:rkOf({kind:'remote',lv:1}),remOld:rkOf({kind:'remote',lv:12}),remNone:rkOf({kind:'remote'})}));
 ok(!r2.l3&&r2.l2,'level 3 is no longer new, level 2 still is',r2);
 ok(r2.remNew&&!r2.remOld&&r2.remNone,'another rider is new by the level in their presence (none sent counts as level 1)',r2);
 const r3=await p.evaluate(()=>{PROG.lv=1;duel=true;const a=rkOf(P);duel=false;return a});
 ok(!r3,'in a duel a new rider is not treated differently');
 const r4=await p.evaluate(()=>{const was=[lob.started,lob.r,room];lob.started=true;lob.r={};room=lob.r;const a=rkOf(P);[lob.started,lob.r,room]=was;return a});
 ok(!r4,'nor in a private match or tournament');
 await p.waitForTimeout(8200);
 const m=await p.evaluate(()=>document.getElementById('msg').textContent);
 ok(/New rider: the bots go easy on you until level 3/.test(m),'the first ride says the bots go easy until level 3',m);
 ok(!errs.length,'no page errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
