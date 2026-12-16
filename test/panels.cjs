/* Closing panels (2.19.1): Leaderboard, Global leaderboard, Settings, Friends and Progress close by clicking or tapping outside them, by the
   corner x (Settings has Done in its header) and by Esc, and the click that closes one does nothing else. 2.56.1: the Discord box, the
   Rewards earned box and the tournament screen too, and pressing another menu button with a panel open never leaves two panels open.
   2.66.7: except Rewards earned, which opens by itself when a ride ends: a tap on Play closes it and starts the ride. Needs Playwright with Chromium.
   Start the site first (npm run dev, or a dev server with --var ACCT_OFF:1), then:   SITE=http://localhost:8787 node test/panels.cjs */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'];
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const errs=[];
async function until(f,ms=4000,step=60){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
async function open(b,mobile){const ctx=await b.newContext(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}:{viewport:{width:1100,height:700}});
 await ctx.addInitScript(()=>{try{window.GR_NOEV=1;localStorage.setItem('gr-name','Panel');localStorage.setItem('gr-voice','{"on":0}')}catch(e){}});
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});await p.goto(BASE+'/');await sleep(600);return{ctx,p}}
const shown=(p,id)=>p.evaluate(id=>getComputedStyle(document.getElementById(id)).display!=='none',id);
const box=(p,id)=>p.evaluate(id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}},id);
async function press(p,mobile,x,y){if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y)}

(async()=>{const b=await chromium.launch({args:ARGS});
 for(const mobile of [false,true]){
  const tag=mobile?'phone':'desktop';
  console.log('== '+tag+': the menu');
  const {ctx,p}=await open(b,mobile);
  const panels=[['glb','glm','Global leaderboard'],['stg','stgm','Settings'],['frd','frm','Friends'],['prg','prgm','Progress'],['dci',"=frShow(true);document.getElementById('dcm').click()",'Discord box'],
   ['rwd','=rwdShow({xp:120,lv0:1,lv:1,k:3,nw:[],ch:[],claim:[],hint:false})','Rewards earned box'],['lobby','=tqOpen()','Tournament screen']];
  for(const [id,opener,name] of panels){
   /* an opener is a menu button's id, or (=...) what the game runs to show the panel */
   const op=()=>p.evaluate(o=>o[0]==='='?(0,eval)(o.slice(1)):document.getElementById(o).click(),opener);
   await op();
   ok(await until(()=>shown(p,id)),tag+': '+name+' opens');
   await sleep(250);
   ok(await shown(p,id),tag+': '+name+' stays open after the click that opened it');
   const bx=await box(p,id);
   /* inside the panel: nothing happens */
   await press(p,mobile,bx.x+bx.w/2,bx.y+24);await sleep(150);
   ok(await shown(p,id),tag+': '+name+' stays open when you tap inside it');
   /* outside the panel: closes, and the click does nothing else (the Start riding tile under it must not start a ride) */
   /* scroll Play into view and tap it only if it is really what is under that spot: with event and reward cards on the menu it can sit
      below the screen or under the phone's bottom bar, and a tap there would land on nothing or on another button (2.50.1) */
   const t=await p.evaluate(()=>{const g=document.getElementById('go');g.scrollIntoView({block:'center',behavior:'instant'});const r=g.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,e=document.elementFromPoint(x,y);return{x,y,ok:r.width>0&&!!e&&!!e.closest('#go')}});
   const outside=!(bx.x<t.x&&t.x<bx.x+bx.w&&bx.y<t.y&&t.y<bx.y+bx.h);
   if(t.ok&&outside&&id==='rwd'){
    /* 2.66.7: Rewards earned opens by itself when a ride ends, so a tap on Play closes it and also starts the next ride (one tap, not two) */
    await press(p,mobile,t.x,t.y);ok(await until(async()=>!(await shown(p,id))&&await p.evaluate(()=>run)),tag+': '+name+': one tap on Play closes it and starts the ride',await p.evaluate(()=>run));
    await sleep(300);await p.evaluate(()=>{toMenu();rwdShow(null)});await until(async()=>!(await p.evaluate(()=>run)));await sleep(300)}
   else if(t.ok&&outside){await press(p,mobile,t.x,t.y);ok(await until(async()=>!(await shown(p,id))),tag+': '+name+' closes when you tap outside it (on the Start riding tile)');await sleep(300);ok(!(await p.evaluate(()=>run)),tag+': and that tap did not also start a ride')}
   else{await press(p,mobile,Math.max(4,bx.x-20),Math.max(4,bx.y-20));ok(await until(async()=>!(await shown(p,id))),tag+': '+name+' closes when you tap outside it')}
   /* the x in the corner (Settings has Done) */
   await op();await until(()=>shown(p,id));await sleep(150);
   const sel=id==='stg'?'#stg .stgxt':'#'+id+' .pnx';
   const xb=await p.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,vis:getComputedStyle(e).display!=='none'}},sel);
   ok(xb&&xb.vis&&xb.w>=(mobile?40:30),tag+': '+name+' has a '+(id==='stg'?'Done':'corner x')+' button of a good size',xb);
   await press(p,mobile,xb.x+xb.w/2,xb.y+xb.h/2);
   ok(await until(async()=>!(await shown(p,id))),tag+': '+name+' closes with it');
   /* Esc */
   if(!mobile){await op();await until(()=>shown(p,id));await sleep(150);await p.keyboard.press('Escape');ok(await until(async()=>!(await shown(p,id))),tag+': Esc closes '+name)}
   if(id==='dci')await p.evaluate(()=>frShow(false));
  }
  if(!mobile){
   /* 2.56.1: with one panel open, pressing another menu button closes it (that press does nothing else), so two are never open at once */
   const NAV=[['glm','glb'],['prgm','prg'],['frm','frd'],['stgm','stg']],ids=['dci','glb','prg','frd','stg','wn','rwd','lobby'];
   const opn=()=>p.evaluate(ids=>ids.filter(i=>{const e=document.getElementById(i);return e&&getComputedStyle(e).display!=='none'}),ids);
   const two=[];
   for(const [a,pa] of NAV)for(const [bb,pb] of NAV){if(a===bb)continue;
    await p.click('#'+a);await until(async()=>(await opn()).includes(pa));await sleep(150);
    await p.click('#'+bb);await sleep(250);const o=await opn();if(o.length)two.push([a,bb,o]);
    if(o.length){await p.keyboard.press('Escape');await sleep(150)}
   }
   ok(!two.length,'desktop: a panel open and another menu button pressed: the panel closes and nothing is left open',two);
   await p.click('#frm'); await p.click('#dcm');await until(async()=>(await opn()).includes('dci'));await p.keyboard.press('Escape');await until(async()=>(await opn()).includes('frd'));await p.keyboard.press('Escape');await p.click('#stgm');
   ok(await until(async()=>(await opn()).join()==='stg'),'desktop: from the Discord box, Back returns through Friends before Settings opens',await opn());
   await p.keyboard.press('Escape');await sleep(200);
   /* the corner x stays in view when a panel scrolls */
   await p.evaluate(()=>document.getElementById('stgm').click());await sleep(200);
  }
  await ctx.close();
 }

 console.log('== desktop: the Leaderboard while riding');
 const {ctx,p}=await open(b,false);
 await p.click('#go');await until(()=>p.evaluate(()=>run),6000);await sleep(800);
 await p.click('#lbb');
 ok(await until(()=>shown(p,'lb')),'riding: the Leaderboard button opens it');
 await sleep(250);ok(await shown(p,'lb'),'it stays open after the click that opened it');
 let bx=await box(p,'lb');
 await p.mouse.click(bx.x+bx.w+40,bx.y+bx.h/2);
 ok(await until(async()=>!(await shown(p,'lb'))),'a click outside closes it');
 await p.click('#lbb');await until(()=>shown(p,'lb'));await sleep(200);
 await p.click('#lbb');
 ok(await until(async()=>!(await shown(p,'lb'))),'the Leaderboard button closes it again (it does not close and reopen)');await sleep(250);ok(!(await shown(p,'lb')),'and it stays closed');
 await p.click('#lbb');await until(()=>shown(p,'lb'));await sleep(200);
 const xl=await p.evaluate(()=>{const r=document.querySelector('#lb .pnx').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});
 await p.mouse.click(xl.x,xl.y);
 ok(await until(async()=>!(await shown(p,'lb'))),'the corner x closes it');
 await p.click('#lbb');await until(()=>shown(p,'lb'));await sleep(200);await p.keyboard.press('Escape');
 ok(await until(async()=>!(await shown(p,'lb'))),'Esc closes it (and does not also open the pause menu)');await sleep(200);
 ok(await p.evaluate(()=>run&&getComputedStyle(document.getElementById('pz')).display==='none'),'the ride carries on, no pause menu');
 /* Settings from the pause menu: clicking the dimmed area closes Settings first */
 await p.click('#stgb');await until(()=>shown(p,'stg'));await sleep(200);
 bx=await box(p,'stg');await p.mouse.click(8,8);
 ok(await until(async()=>!(await shown(p,'stg'))),'riding: Settings closes with a click outside it');
 await ctx.close();

 /* 2.66.7: the real thing: ride, back to the menu, where Rewards earned opens by itself; one click or tap on Play starts the next ride */
 for(const mobile of [false,true]){
  const tag=mobile?'phone':'desktop',{ctx,p}=await open(b,mobile);
  if(mobile)await p.tap('#go');else await p.click('#go');
  await until(()=>p.evaluate(()=>run),6000);
  await p.evaluate(()=>{kill=()=>{};PROG.xp+=40});await sleep(1500);
  await p.evaluate(()=>toMenu());
  ok(await until(()=>shown(p,'rwd'),4000),tag+': after a ride, Rewards earned opens by itself on the menu');
  const g=await p.evaluate(()=>{const e=document.getElementById('go');e.scrollIntoView({block:'nearest',behavior:'instant'}); /* as far as needed: centred, it would sit under the box */const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return{x,y,top:!!(t&&t.closest('#go'))}});
  ok(g.top,tag+': Play can be seen and pressed with it open',g);
  await press(p,mobile,g.x,g.y);
  ok(await until(()=>p.evaluate(()=>run),3000),tag+': one '+(mobile?'tap':'click')+' on Play closes it and starts the next ride',await p.evaluate(()=>run));
  ok(!(await shown(p,'rwd')),tag+': and the box is gone');
  await ctx.close();
 }

 ok(!errs.length,'no page errors',errs.slice(0,5));
 await b.close();
 console.log(fails?'\n'+fails+' FAILED':'\nall passed');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
