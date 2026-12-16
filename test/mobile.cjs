/* Phone pass (2.17): one Menu button over the game, big tap targets, notch-safe HUD, one-line perk chip, no menu ghosts, no stuck boost.
   Needs Playwright. Run: node test/mobile.cjs [path to grid-runner.html]; set SHOTS=folder to also save screenshots. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html'),SHOTS=process.env.SHOTS;
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const SH=SHOTS?SHOTS.replace(/\/?$/,'/'):'';if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
const rect=(page,sel)=>page.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return{l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height),disp:getComputedStyle(e).display,vis:getComputedStyle(e).visibility}},sel);
const pkBox=page=>page.evaluate(()=>{const g=document.createRange();g.selectNodeContents(document.getElementById('pk'));const rs=[...g.getClientRects()];if(!rs.length)return null;return{l:Math.round(Math.min(...rs.map(r=>r.left))),t:Math.round(Math.min(...rs.map(r=>r.top))),r:Math.round(Math.max(...rs.map(r=>r.right))),b:Math.round(Math.max(...rs.map(r=>r.bottom)))}});
const meet=(a,b)=>!!(a&&b&&a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t);
const VMSG='Voice chat is on, mic muted. Tap the mic button at top right to open it.';
async function open(browser,opts){const ctx=await browser.newContext(opts);const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(700);return{page,ctx,errs}}
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 /* ---- phone, portrait ---- */
 {const {page,ctx,errs}=await open(browser,{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA});
  const mob=await page.evaluate(()=>IS_MOBILE);ok(mob,'phone is treated as mobile');
  ok(await page.evaluate(()=>document.body.classList.contains('inmenu')),'main menu is flagged open');
  ok((await rect(page,'#bst')).vis==='hidden'&&(await rect(page,'#hud')).vis==='hidden','menu: BOOST buttons and HUD do not show through');
  await page.tap('#go');await page.waitForTimeout(1200);
  ok(!(await page.evaluate(()=>document.body.classList.contains('inmenu'))),'in game: menu flag cleared');
  ok((await rect(page,'#bst')).vis==='visible','in game: BOOST button is back');
  const hbt=await rect(page,'#hbt'),hb=await rect(page,'#hb'),lbb=await rect(page,'#lbb');
  ok(hbt&&hbt.disp!=='none'&&hbt.h>=44,'one Menu button, at least 44px tall',hbt);
  ok(lbb&&lbb.disp==='none','the six HUD buttons are hidden until Menu is tapped',lbb);
  ok(hb&&hb.w<=130,'closed menu is only as wide as its button, so it does not eat turn taps',hb);
  /* turn taps still work, and a tap on Menu does not turn. Turns are counted where they are queued, so the rider dying does not matter. */
  await page.evaluate(()=>{window.__tq=[];const o=window.qTurn;window.qTurn=function(t){window.__tq.push(t);return o.apply(this,arguments)}});
  const tq=()=>page.evaluate(()=>window.__tq.slice());
  await page.touchscreen.tap(60,500);await page.waitForTimeout(250);
  ok(JSON.stringify(await tq())==='[1]','tap on the left turns the rider left',await tq());
  await page.tap('#hbt');await page.waitForTimeout(300);
  ok(await page.evaluate(()=>document.getElementById('hb').classList.contains('open')),'tapping Menu opens it');
  ok((await rect(page,'#hbt')).h>=44&&await page.evaluate(()=>document.getElementById('hbt').textContent==='Close'),'Menu button turns into Close');
  const btn=await page.evaluate(()=>['lbb','glbb','stgb','chb','qcb'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return{i,w:Math.round(r.width),h:Math.round(r.height),inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}}));
  ok(btn.every(b=>b.h>=44&&b.w>=100&&b.inside),'open menu: every button is 44px or taller and on screen',btn);
  ok(JSON.stringify(await tq())==='[1]','tapping Menu and its buttons does not turn the rider',await tq());
  if(SHOTS)await page.screenshot({path:SH+'phone-menu-open.png'});
  await page.touchscreen.tap(330,520);await page.waitForTimeout(350);
  ok(!(await page.evaluate(()=>document.getElementById('hb').classList.contains('open'))),'tapping the game closes the menu');
  ok(JSON.stringify(await tq())==='[1,-1]','...and that tap still turns the rider',await tq());
  /* 2.66.5: a banner (the voice chat one on the first ride) sits clear under Menu, waits while Menu is open, and the ride tip does not show under it */
  await page.evaluate(m=>{kill=()=>{};banner(m,60000)},VMSG);await page.waitForTimeout(400);
  {const t=await pkBox(page),m=await rect(page,'#hbt');ok(t&&t.t>=m.b+8,'phone: a banner starts at least 8px under the Menu button',{t,m})}
  const pkOp=()=>page.evaluate(()=>getComputedStyle(document.getElementById('pk')).opacity);
  await page.evaluate(()=>hbOpen(true));await page.waitForTimeout(400);
  ok(await pkOp()==='0','phone: the banner waits while Menu is open, so the buttons can be read',await pkOp());
  await page.evaluate(()=>hbOpen(false));await page.waitForTimeout(400);
  ok(await pkOp()==='1','...and comes back when Menu closes',await pkOp());
  await page.evaluate(()=>showHint());await page.waitForTimeout(400);
  ok(await page.evaluate(()=>getComputedStyle(document.getElementById('hint')).opacity==='0'),'phone: the ride tip does not show under a banner');
  await page.evaluate(()=>{document.getElementById('pk').style.opacity=0});
  /* a menu button closes the sheet and opens its panel */
  await page.tap('#hbt');await page.waitForTimeout(250);await page.tap('#stgb');await page.waitForTimeout(500);
  ok(!(await page.evaluate(()=>document.getElementById('hb').classList.contains('open'))),'choosing Settings closes the menu');
  ok(await page.evaluate(()=>getComputedStyle(document.getElementById('stg')).display==='block'),'Settings opens');
  const sx=await rect(page,'.stgxt');ok(sx&&sx.disp!=='none'&&sx.h>=40,'Settings has a Done button',sx);
  await page.evaluate(()=>{document.getElementById('stg').scrollTop=9999});await page.waitForTimeout(250);
  const sx2=await rect(page,'.stgxt'),sp=await rect(page,'#stg');ok(sx2&&sp&&sx2.t>=sp.t-2&&sx2.b<=sp.t+110,'Done stays at the top while Settings is scrolled',[sx2,sp&&sp.t]);
  const seg=await page.evaluate(()=>[...document.querySelectorAll('#stg .stSection:not([hidden]) .sr .tabs button')].map(b=>b.getBoundingClientRect().height));
  ok(seg.length>5&&seg.every(h=>h>=39),'Settings On/Off buttons are at least 40px tall',seg.slice(0,4));
  if(SHOTS)await page.screenshot({path:SH+'phone-settings.png'});
  await page.tap('.stgxt');await page.waitForTimeout(300);
  ok(await page.evaluate(()=>getComputedStyle(document.getElementById('stg')).display==='none'),'Done closes Settings');
  /* perk chip */
  const pk=async s=>page.evaluate(n=>{P.streak=n;pkKey='';perksPanel();const e=document.getElementById('perks');return{n:e.children.length,h:Math.round(e.getBoundingClientRect().height),t:e.textContent}},s);
  const p0=await pk(0);ok(p0.n===1&&p0.h<60&&/Longer boost/.test(p0.t)&&/3 to go/.test(p0.t),'perks: one small chip with the next perk',p0);
  const p5=await pk(5);ok(p5.n===1&&/Cruise speed/.test(p5.t)&&/3 to go/.test(p5.t),'perks: chip moves on to the next perk after 5 kills',p5);
  const p12=await pk(12);ok(p12.n===1&&/Shield/.test(p12.t),'perks: all perks unlocked shows the shield',p12);
  /* boost does not stay stuck when the page goes to the background */
  const bs=await page.evaluate(()=>{const b=document.getElementById('bst');b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:77,bubbles:true}));const on=keys.Boost;window.dispatchEvent(new Event('blur'));return[on,keys.Boost,bps.size]});
  ok(bs[0]===1&&bs[1]===0&&bs[2]===0,'boost held, app goes to the background: boost resets',bs);
  const bs2=await page.evaluate(()=>{const b=document.getElementById('bst');b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:78,bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup',{pointerId:78,bubbles:true}));return[keys.Boost,bps.size]});
  ok(bs2[0]===0&&bs2[1]===0,'a normal press and release still switches boost off',bs2);
  /* vibration on a kill */
  await page.evaluate(()=>{window.__v=[];navigator.vibrate=n=>{window.__v.push(n);return true};SET.vib=true;P.streak=0;addKill('x',false)});
  ok((await page.evaluate(()=>window.__v)).length>=1,'a derez gives a short buzz');
  ok(!errs.length,'phone portrait: no errors',errs);await ctx.close()}
 /* ---- phone, landscape with a notch ---- */
 {const {page,ctx,errs}=await open(browser,{viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA});
  const notch=await page.addStyleTag({content:':root{--sal:47px!important;--sar:47px!important}'});await page.tap('#go');await page.waitForTimeout(1200);
  const W=844,N=47,R={};for(const s of ['#hbt','#mm','#bst','#bst2','#mutb','#pzb','#lcol','#perks','#kills'])R[s]=await rect(page,s);
  const sh=s=>R[s]&&R[s].disp!=='none';
  ok(R['#hbt'].l>=N,'notch: Menu button clears the left notch',R['#hbt']);
  ok(!sh('#mm')||R['#mm'].l>=N,'notch: minimap clears the left notch',R['#mm']);
  ok(!sh('#bst')||R['#bst'].r<=W-N,'notch: BOOST clears the right edge',R['#bst']);
  ok(R['#mutb'].r<=W-N&&R['#pzb'].r<=W-N,'notch: pause and sound buttons clear the right edge',[R['#mutb'],R['#pzb']]);
  ok(!sh('#lcol')||R['#lcol'].l>=N,'notch: kill feed clears the left notch',R['#lcol']);
  ok(R['#kills'].l>=N,'notch: level and XP line clear the left notch',R['#kills']);
  if(SHOTS)await page.screenshot({path:SH+'phone-landscape-notch.png'});
  /* 2.66.5: a long banner wraps between the score corner and the round buttons (it ran over "Derezzes, first to 30" on small landscape phones) */
  await page.evaluate(m=>{kill=()=>{};banner(m,60000)},VMSG);await page.waitForTimeout(400);
  {const t=await pkBox(page);ok(t&&!meet(t,R['#kills'])&&!meet(t,R['#hbt'])&&t.r<=R['#pzb'].l,'landscape: a long banner clears the score corner, Menu and the round buttons',{t,k:R['#kills']})}
  await notch.evaluate(e=>e.remove());await page.setViewportSize({width:667,height:375});await page.waitForTimeout(500);
  {const t=await pkBox(page),k=await rect(page,'#kills'),m=await rect(page,'#hbt'),z=await rect(page,'#pzb');ok(t&&t.l>=0&&!meet(t,k)&&!meet(t,m)&&t.r<=z.l,'small landscape phone (667x375): the banner clears them too',{t,k,m,z})}
  ok(!errs.length,'phone landscape: no errors',errs);await ctx.close()}
 /* ---- desktop is unchanged ---- */
 {const {page,ctx,errs}=await open(browser,{viewport:{width:1280,height:720}});
  ok(!(await page.evaluate(()=>IS_MOBILE)),'desktop is not mobile');
  await page.click('#go');await page.waitForTimeout(900);
  const t=await rect(page,'#hbt'),l=await rect(page,'#lbb');
  ok(t&&t.disp==='none','desktop: no Menu button',t);ok(l&&l.disp!=='none'&&l.h>0,'desktop: the HUD buttons stay where they were',l);
  /* 2.66.3: the perks you have and the next one, not all four */
  const pkd=async s=>page.evaluate(n=>{P.streak=n;pkKey='';perksPanel();const e=document.getElementById('perks');return{n:e.children.length,on:e.querySelectorAll('.pkc.on').length,t:e.textContent}},s);
  let pd=await pkd(0);ok(pd.n===1&&pd.on===0&&/Longer boost/.test(pd.t)&&/3 kills to go/.test(pd.t),'desktop: a fresh ride shows only the next perk, with the kills to go',pd);
  pd=await pkd(5);ok(pd.n===3&&pd.on===2&&/3 kills to go/.test(pd.t),'desktop: then the perks you have and the next one',pd);
  pd=await pkd(12);ok(pd.n===4&&pd.on===4,'desktop: all four once you have them all',pd);
  await page.evaluate(()=>{P.streak=0;pkKey='';perksPanel()});
  ok(/LV \d+ \u00b7 \d+ \/ \d+ XP/.test(await page.evaluate(()=>document.getElementById('lvl').textContent)),'desktop: the level line has a dot between the level and the XP',await page.evaluate(()=>document.getElementById('lvl').textContent));
  /* 2.66.3: the menu buttons fade while you ride, and come back with the mouse */
  const op=()=>page.evaluate(()=>({q:document.body.classList.contains('hbq'),o:+getComputedStyle(document.getElementById('lbb')).opacity,pe:getComputedStyle(document.getElementById('lbb')).pointerEvents,alive:P.alive,run}));
  await page.evaluate(()=>{kill=()=>{};P.alive=true});await page.waitForTimeout(3300);
  let o=await op();ok(o.q&&o.o<0.05&&o.pe==='none','desktop: riding with the mouse still, the menu buttons fade out of the view',o);
  await page.mouse.move(400,300);await page.mouse.move(420,320);await page.waitForTimeout(600);
  o=await op();ok(!o.q&&o.o>0.95,'desktop: moving the mouse brings them back',o);
  await page.click('#lbb');await page.waitForTimeout(300);
  ok(await page.evaluate(()=>getComputedStyle(document.getElementById('lb')).display!=='none'),'desktop: and they can be clicked');
  await page.keyboard.press('Escape');await page.waitForTimeout(200);
  await page.evaluate(()=>{P.alive=false});await page.waitForTimeout(3300);
  o=await op();ok(!o.q&&o.o>0.95,'desktop: derezzed, they stay in view',o);
  ok(!errs.length,'desktop: no errors',errs);await ctx.close()}
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
