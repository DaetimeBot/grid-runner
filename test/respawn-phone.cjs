/* Respawning on an iPhone, with real taps (the player report "It wouldn't let me respawn", iPhone, public arena with 2 riders; fixed in
   2.64.4, this test since 2.66.7). Every way back after a crash: waiting, thumb taps right after the crash, Watch a rider then Respawn,
   Watch a rider then BOOST, a thumb that keeps tapping where Watch a rider appears, a crash with the Menu open or the pause menu open, and leaving
   the app while dead; on an iPhone held upright and sideways. Needs Playwright with Chromium and a dev server (a fresh one: it rides in the public arena):
     npx wrangler dev --port 8799 --var ACCT_OFF:1 --persist-to <new folder>
     SITE=http://localhost:8799 node test/respawn-phone.cjs */
const {chromium,devices}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
const ARGS=['--mute-audio','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
(async()=>{const b=await chromium.launch({args:ARGS});
 const mk=async(n,dev)=>{const ctx=await b.newContext({...dev,permissions:['microphone']});
  await ctx.addInitScript(n=>{try{localStorage.setItem('gr-name',n)}catch(e){}},n);
  const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(n+': '+e.message));
  await p.goto(BASE+'/');await sleep(1500);return{p,ctx,errs,ev:(f,a)=>p.evaluate(f,a)}};
 for(const [dn,dev] of [['portrait',devices['iPhone 13']],['landscape',devices['iPhone 13 landscape']]]){console.log('--- iPhone, '+dn);
 const tag='R'+((Math.random()*900)|0);
 /* a second rider on a computer, who never crashes, so there is someone to watch */
 const O=await mk('Other'+tag,{viewport:{width:900,height:560}});await O.p.click('#go');
 const I=await mk('Phone'+tag,{...dev});await I.p.tap('#go');await sleep(2500);
 await O.ev(()=>{kill=()=>{}});
 ok(await I.ev(()=>remotes.size===1&&IS_MOBILE),dn+': the phone rides in the public arena with the other rider');
 const st=()=>I.ev(()=>({alive:P.alive,spec:specOn,t:+P.t.toFixed(2),bar:$('spb').style.display,txt:$('spb').textContent,menu:menuOpen,paused}));
 const die=async()=>{await sleep(3200);/* past the spawn protection */await I.ev(()=>{invT=0;if(P.alive)kill(P,'w')});await sleep(80)};
 const back=async ms=>{const t0=Date.now();while(Date.now()-t0<ms){if((await st()).alive)return true;await sleep(100)}return false};
 const mid=sel=>I.ev(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();if(!r.width)return null;const x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return{x,y,top:!!t&&(t===e||e.contains(t))}},sel);
 const tap=async q=>{await I.p.touchscreen.tap(q.x,q.y)};
 const watch=async()=>{await sleep(700);/* Watch a rider waits half a second after a crash */const w=await mid('#spb button');if(w)await tap(w);await sleep(300);return w};

 /* waiting */
 await die();
 ok(await back(3500),'a crash, no touch: back in on your own after 2 seconds',await st());
 /* thumb taps to turn, right after the crash */
 await die();
 for(let i=0;i<12;i++){await I.p.touchscreen.tap(i%2?(dev.viewport.width-90):90,dev.viewport.height*.6);await sleep(160)}
 ok(await back(3500),'a crash, thumb still tapping to turn: back in',await st());
 /* Watch a rider, a tap on the screen (switches rider), then Respawn */
 await die();
 ok(await watch()&&(await st()).spec,'Watch a rider works with a tap',await st());
 await I.p.touchscreen.tap(dev.viewport.width-60,dev.viewport.height*.5);await sleep(200);
 ok((await st()).spec,'a tap on the screen while watching keeps watching (it switches rider)');
 const rb=await mid('#spb button.go');
 ok(rb&&rb.top,'the Respawn button is on screen and nothing covers it',rb);
 if(rb)await tap(rb);
 ok(await back(2000),'a tap on Respawn rides again',await st());
 /* Watch a rider, then BOOST */
 await die();await watch();
 ok((await st()).spec,'watching again');
 const bb=await mid('#bst');
 ok(bb&&bb.top,'the BOOST button is on screen while watching',bb);
 if(bb)await tap(bb);
 ok(await back(2000),'a tap on BOOST while watching rides again',await st());
 /* the thumb keeps tapping where Watch a rider appears (Respawn takes that spot once you watch) */
 for(let round=0;round<3;round++){
  await die();
  const w=await mid('#spb button')||(await I.ev(()=>({x:innerWidth/2,y:innerHeight*.78})));
  for(let i=0;i<10;i++){await I.p.touchscreen.tap(w.x,w.y);await sleep(120)}
  for(let i=0;i<6;i++){await I.p.touchscreen.tap(i%2?(dev.viewport.width-70):70,dev.viewport.height*.45);await sleep(150)}
  let s=await st();
  if(!s.alive&&s.spec){const q=await mid('#bst');if(q)await tap(q)}
  ok(await back(2500),'a thumb tapping the Watch a rider spot, round '+(round+1)+': never stuck',await st());
 }
 /* a crash with the Menu open */
 await sleep(3200);await I.p.tap('#hbt');await sleep(200);
 await die();
 ok(await back(3500),'a crash with the Menu open: back in on your own',await st());
 await I.ev(()=>hbOpen(false));
 /* the menu while dead: with another rider in the arena the game keeps running (no pausing to dodge a crash), so you come back
    under the menu, and its first button says Back to game */
 await die();await I.p.tap('#pzb');await sleep(300);
 const pz=await st();
 ok(pz.menu&&!pz.paused,'the menu opens and the game keeps running',pz);
 ok(await back(3500),'a crash with that menu open: back in on your own',await st());
 const rz=await I.ev(()=>{const e=[...document.querySelectorAll('#pz button')].find(x=>/Back to game|Resume/.test(x.textContent));if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,t:e.textContent}});
 ok(rz&&rz.t==='Back to game','its first button says Back to game',rz);if(rz)await tap(rz);await sleep(300);
 ok(!(await st()).menu&&(await st()).alive,'and it closes the menu, riding',await st());
 /* leaving the app while dead (home screen or lock) and coming back: you sat out, so the pause menu says so; Resume rides again */
 await die();
 const vis=h=>I.ev(h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'});document.dispatchEvent(new Event('visibilitychange'))},h);
 await vis(true);await sleep(4000);await vis(false);await sleep(500);
 let s=await st();
 if(!s.alive&&s.menu){const r2=await I.ev(()=>{const e=[...document.querySelectorAll('#pz button')].find(x=>/Resume/i.test(x.textContent));if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});if(r2)await tap(r2)}
 ok(await back(4000),'leaving the app while dead and coming back: Resume rides again',await st());
 ok(!I.errs.length&&!O.errs.length,dn+': no page errors',[...I.errs,...O.errs].slice(0,3));
 await I.ctx.close();await O.ctx.close()}
 await b.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
