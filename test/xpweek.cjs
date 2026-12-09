/* Double XP week and tournament XP (2.14.1). Needs Playwright. Run: node test/xpweek.cjs [path to grid-runner.html] */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const open=async(vp,init)=>{const ctx=await browser.newContext({viewport:vp});const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
  await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
  if(init)await page.addInitScript(init);await page.goto('file://'+FILE);await page.waitForTimeout(700);return{page,errs,ctx}};
 /* during the week */
 const A=await open({width:1100,height:700});
 const m=await A.page.evaluate(()=>{const e=document.getElementById('dxp'),r=e.getBoundingClientRect(),go=document.getElementById('go').getBoundingClientRect(),h1=document.getElementById('mhd').getBoundingClientRect();
  return{t:e.innerText.replace(/\s+/g,' '),vis:getComputedStyle(e).display!=='none',top:r.top,bottom:r.bottom,w:r.width,h1top:h1.top,gob:go.bottom,vh:innerHeight,sw:document.documentElement.scrollWidth,iw:innerWidth,end:DXP_END,on:dxpOn()}});
 ok(m.vis&&/DOUBLE XP WEEK/.test(m.t)&&/early beta testers earn 2x XP on everything/.test(m.t)&&/Ends in (\d+ days? )?(\d+ h )?\d+ min/.test(m.t),'the main menu has the big Double XP week banner with a countdown',m.t);
 ok(m.bottom<=m.h1top+1&&m.gob<=m.vh&&m.sw<=m.iw,'it sits above the Choose how to ride heading and the Start button is still on screen on a 1100x700 window',m);
 await A.page.screenshot({path:'/tmp/web/shots/dxp_desktop.png'});
 const x1=await A.page.evaluate(()=>{const a=PROG.xp;xpAdd(100,'test');const b=PROG.xp;return{gain:b-a,t:document.getElementById('lvl').textContent}});
 ok(x1.gain===200&&/\+200 XP \(2x\) test/.test(x1.t),'XP is doubled during the week and the pop-up says 2x',x1);
 const x2=await A.page.evaluate(()=>{const a=PROG.xp;xpTick(3);const b=PROG.xp;return b-a});ok(x2===2,'time alive XP is doubled too (1 per 3 seconds becomes 2)',x2);
 const edge=await A.page.evaluate(()=>{const real=Date.now,r=[];Date.now=()=>DXP_END-1;r.push(dxpOn());Date.now=()=>DXP_END;r.push(dxpOn());Date.now=real;return r});
 ok(JSON.stringify(edge)==='[true,false]','the week ends exactly at the end time',edge);
 const tb=await A.page.evaluate(()=>[2,3,4,5,8,12].map(n=>[tnWinXp(n),tnAdvXp(n)]));
 ok(JSON.stringify(tb)==='[[450,300],[600,300],[600,300],[750,450],[750,450],[750,450]]','a tournament win pays 3x/4x/5x a round win and advancing pays 2x/3x, by the size of the field',tb);
 const dd=await A.page.evaluate(()=>{localStorage.removeItem('gr-txp');lob.code='ABC123';const a=PROG.xp,t={seq:4};tnXp(t,'a',100,'x');const b=PROG.xp;tnXp(t,'a',100,'x');const c=PROG.xp;tnXp(t,'w',100,'x');tnXp({seq:5},'a',100,'x');return[b-a,c-b,PROG.xp-c]});
 ok(JSON.stringify(dd)==='[200,0,400]','a tournament result pays once, even if the screen sees it again after a reload; a new result pays again',dd);
 await A.page.evaluate(()=>{prgShow(true,'prog')});const hp=await A.page.evaluate(()=>document.getElementById('prg').innerText.replace(/\s+/g,' '));
 ok(/Win a tournament for 3x to 5x a match win/.test(hp)&&/moves on to the next match gets 2x to 3x/.test(hp)&&/Double XP week doubles all of it/.test(hp),'the Earn XP help explains it',hp.slice(hp.indexOf('Earn XP'),hp.indexOf('Earn XP')+420));
 const ch=await A.page.evaluate(()=>CHANGES.find(c=>c[0]==='2.14.1')&&CHANGES.find(c=>c[0]==='2.14.1')[1]);ok(ch==='Double XP week','the what is new list has this version',ch);
 /* phone screens */
 /* the Start button must stay on screen with the banner, at the common sizes (the menu scrolls when it cannot) */
 for(const vp of [[1100,700],[1366,768],[1280,720],[1440,900],[390,844],[360,640],[412,915],[844,390]]){const Q=await open({width:vp[0],height:vp[1]});
  const g=await Q.page.evaluate(()=>{const r=document.getElementById('go').getBoundingClientRect(),n=document.getElementById('mnav').getBoundingClientRect(),bar=getComputedStyle(document.getElementById('mnav')).position==='fixed';return[Math.round(r.top),Math.round(r.bottom),bar?Math.round(n.top):innerHeight]});
  ok(g[0]>=0&&g[1]<=g[2],vp.join('x')+': the Start riding button is fully on screen with the banner',g);await Q.ctx.close()}
 for(const [nm,vp] of [['phone portrait',{width:390,height:844}],['phone landscape',{width:844,height:390}],['small phone',{width:320,height:568}]]){
  const P=await open(vp);const r=await P.page.evaluate(()=>{const b=document.getElementById('dxp').getBoundingClientRect(),g=document.getElementById('go').getBoundingClientRect(),s=document.querySelector('#ov').scrollHeight>document.querySelector('#ov').clientHeight;return{l:b.left,r:b.right,iw:innerWidth,w:b.width,sw:document.documentElement.scrollWidth,go:g.top<innerHeight,scroll:s,bt:b.top}});
  ok(r.l>=0&&r.r<=r.iw&&r.sw<=r.iw&&r.w>100,nm+': the banner fits across the screen',r);await P.page.screenshot({path:'/tmp/web/shots/dxp_'+nm.replace(' ','_')+'.png'});await P.ctx.close()}
 await A.ctx.close();
 /* after the week: no banner, normal XP, normal help text */
 const B=await open({width:1100,height:700},()=>{const R=Date.now;Date.now=()=>R.call(Date)+30*86400000});
 const z=await B.page.evaluate(()=>{const f=document.getElementById('mmain').firstElementChild;const a=PROG.xp;xpAdd(100,'t');const g=PROG.xp-a;prgShow(true,'prog');return{has:!!document.getElementById('dxp'),on:dxpOn(),g,first:f.id!=='dxp'&&getComputedStyle(document.getElementById('mhd')).display!=='none',t:document.getElementById('lvl').textContent,h:document.getElementById('prg').innerText.replace(/\s+/g,' ')}});
 ok(!z.has&&!z.on&&z.g===100&&z.first&&!/\(2x\)/.test(z.t)&&!/Double XP week/.test(z.h),'after the week there is no banner, XP is normal, and the mode choices move up to the top of the menu',z);
 ok(!A.errs.length&&!B.errs.length,'no page errors',[...A.errs,...B.errs]);await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
