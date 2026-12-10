/* Main menu (2.18; the card's name fits and the phone Global leaderboard fits in 2.71.3; banners on the news dots, boxes clear of the title and tab bar and bigger small labels in 2.71.4): profile and links in a sidebar, three mode tiles, Missions removed; on phones a card stack with a bottom tab bar.
   Needs Playwright. Run: node test/menu.cjs [path to grid-runner.html]
   SHOTS=folder saves screenshots. ORBITRON_CSS=file serves that @font-face CSS in place of Google Fonts, so text is as wide as on a real device. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html'),SHOTS=process.env.SHOTS;
const ORB=process.env.ORBITRON_CSS?fs.readFileSync(process.env.ORBITRON_CSS,'utf8'):null;
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const SH=SHOTS?SHOTS.replace(/\/?$/,'/'):'';if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
async function open(browser,w,h,mobile,extra){const ctx=await browser.newContext(Object.assign({viewport:{width:w,height:h},deviceScaleFactor:mobile?2:1,isMobile:!!mobile,hasTouch:!!mobile,userAgent:mobile?UA:undefined},extra||{}));const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));
 if(ORB){await page.route('**/fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:ORB}));await page.route('**/fonts.gstatic.com/**',r=>r.abort())}else await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(700);
 /* the tournament tile and the friends link only exist once rooms and the friends server work: show them so their layout is tested too */
 await page.evaluate(()=>{tnmShow(true);document.getElementById('frm').style.display='';liveOthers={n:3,d:2,m:1};mstUpdate()});await page.waitForTimeout(150);
 return{page,ctx,errs}}
const R=(page,sel)=>page.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return{l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height),disp:c.display,vis:c.visibility}},sel);
const noScrollX=page=>page.evaluate(()=>{const o=document.getElementById('ov');return{ov:o.scrollWidth-o.clientWidth,doc:document.documentElement.scrollWidth-innerWidth}});
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 /* ---- desktop ---- */
 {const {page,ctx,errs}=await open(browser,1280,800);
  const has=await page.evaluate(()=>['go','duel','glm','prgm','stgm','mutm','ver','plv','mav','mpen','mcard','mnav','mst','mnow','mcar','dxp','how','tgo','tdu','tnt','tnm'].filter(i=>!document.getElementById(i)));
  ok(has.length===0,'desktop: every menu piece is there',has);
  const gone=await page.evaluate(()=>({msb:!!document.getElementById('msb'),mhud:!!document.getElementById('mhud'),fn:typeof misData,txt:/Missions/i.test(document.getElementById('ov').textContent)}));
  ok(!gone.msb&&!gone.mhud&&gone.fn==='undefined'&&!gone.txt,'Missions are gone from the menu, the HUD and the code',gone);
  const xv=await page.evaluate(()=>[XPV.human,XPV.bot]);ok(xv[0]===60&&xv[1]===25,'derezzes give 60 XP for a rider and 25 for a bot',xv);
  const side=await R(page,'#mside'),main=await R(page,'#mmain'),tg=await R(page,'#tgo'),td=await R(page,'#tdu'),tt=await R(page,'#tnt');
  ok(side.w>=236&&side.l===0&&main.l>=side.r-1,'sidebar on the left, tiles on the right',[side,main]);
  ok(tg.t===td.t&&td.t===tt.t&&tg.r<=td.l&&td.r<=tt.l,'three mode tiles side by side',[tg,td,tt]);
  const nav=await page.evaluate(()=>['glm','prgm','frm','stgm'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return{i,h:Math.round(r.height),l:Math.round(r.left),r:Math.round(r.right)}}));
  ok(nav.every(n=>n.h>=44&&n.r<=272),'sidebar links are 44px or taller and stay in the sidebar',nav);
  const mu=await R(page,'#mutm');ok(mu.w>=40&&mu.l>=side.l&&mu.r<=side.r&&mu.b<=800,'mute button sits in the sidebar',mu);
  const cut=await page.evaluate(()=>['glm','prgm','frm','stgm','plv'].map(i=>document.getElementById(i)).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id));ok(cut.length===0,'desktop: sidebar text is not cut off',cut);
  ok((await noScrollX(page)).ov<=0,'no sideways scroll');
  /* profile */
  const pr=await page.evaluate(()=>{const pen=document.getElementById('mpen'),c=document.getElementById('mcard').getBoundingClientRect();pen.click();const w=document.getElementById('ned'),i=document.getElementById('nedi'),r=w.getBoundingClientRect(),h=w.querySelector('.neh').getBoundingClientRect(),av=document.getElementById('mav').getBoundingClientRect(),pr=pen.getBoundingClientRect();
    const o={f:document.activeElement===i,sel:i.selectionEnd-i.selectionStart===i.value.length&&i.value===myName,open:!w.hidden&&r.height>0,inCard:r.left>=c.left-1&&r.right<=c.right+1,help:h.height>0&&h.height<90,clear:!(r.top<av.bottom-1&&r.left<av.right)&&!(r.top<pr.bottom-1&&r.right>pr.left),wide:r.width>=Math.min(190,c.width-40),exp:pen.getAttribute('aria-expanded'),lvl:document.getElementById('plv').textContent};
    i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));o.shut=w.hidden&&document.activeElement===pen&&pen.getAttribute('aria-expanded')==='false';return o});
  ok(pr.f&&pr.sel&&pr.open&&pr.exp==='true','the pencil opens the name editor with the name selected',pr);ok(pr.inCard&&pr.wide&&pr.clear&&pr.help,'the editor sits under the name, inside the card and clear of the color square and the pencil, with its note',pr);ok(pr.shut,'Esc closes it and goes back to the pencil',pr);
  /* 2.64.2: the name in the Leaderboard panel: "Your name" with Change, which opens the same editor; nothing is sent until Save */
  const lp=await page.evaluate(()=>{showLB(true);const L=document.getElementById('lb'),row=L.querySelector('.lnm'),b=L.querySelector('.lnp'),w=document.getElementById('lned'),n0=myName;
    const o={row:!!row&&row.querySelector('.lnn').textContent===(myName||'Rider'),old:!L.querySelector('.prof')};b.click();const i=document.getElementById('lnedi'),r=w.getBoundingClientRect(),lr=L.getBoundingClientRect();
    o.open=!w.hidden&&document.activeElement===i&&r.left>=lr.left&&r.right<=lr.right&&b.getAttribute('aria-expanded')==='true';
    i.value='Typed';i.dispatchEvent(new Event('input',{bubbles:true}));o.notYet=myName===n0;
    i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));o.esc=w.hidden&&myName===n0&&document.activeElement===b;
    b.click();i.value='';L.querySelector('#lned .lbtn.go').click();o.empty=!w.hidden&&/Type a name/.test(w.querySelector('.nee').textContent);
    i.value='Newname';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));o.saved=w.hidden&&myName==='Newname'&&row.querySelector('.lnn').textContent==='Newname';
    b.click();showLB(false);o.shutWithPanel=w.hidden;myName=n0;syncProf();return o});
  ok(lp.row&&lp.old,'the Leaderboard panel shows "Your name" with a Change button, not a bare text box',lp);ok(lp.open,'Change opens the editor inside the panel with the cursor in it',lp);
  ok(lp.notYet&&lp.esc,'typing sends nothing until Save, and Esc keeps the old name',lp);ok(lp.empty&&lp.saved,'an empty name is refused; Enter saves and the row shows the new name',lp);ok(lp.shutWithPanel,'closing the panel closes the editor',lp);
  ok(/LEVEL\s*\d+/i.test(pr.lvl),'the level card shows the level',pr.lvl);
  await page.evaluate(()=>{setCol(PAL[PAL.length>1?1:0]);syncProf()});const bg=await page.evaluate(()=>getComputedStyle(document.getElementById('mav')).backgroundColor);
  ok(bg==='rgb('+[(await page.evaluate(()=>(myCol>>16)&255)),(await page.evaluate(()=>(myCol>>8)&255)),(await page.evaluate(()=>myCol&255))].join(', ')+')','the avatar square shows your color',bg);
  await page.evaluate(()=>{gKills=30;gBest=40;mstUpdate()});ok(/30 derezzes/.test(await page.evaluate(()=>document.getElementById('mcar').textContent)),'the career line shows derezzes and longest ride');
  ok(/3 riders in the arena now/.test(await page.evaluate(()=>document.getElementById('mnow').textContent)),'the Start riding tile shows how many riders are in the arena');
  /* difficulty buttons live on the duel tile */
  await page.click('#tdu .diff button[data-k="hard"]');
  const df=await page.evaluate(()=>({d:dname,on:[...document.querySelectorAll('#tdu .diff button')].filter(b=>b.classList.contains('on')).map(b=>b.dataset.k)}));
  ok(df.d==='hard'&&df.on.join()==='hard','Hard picks the hard AI and lights up',df);
  await page.click('#tdu .diff button[data-k="normal"]');
  /* links open their panels */
  for(const [b,p,n] of [['#glm','#glb','Leaderboard'],['#prgm','#prg','Progress'],['#stgm','#stg','Settings']]){await page.click(b);await page.waitForTimeout(200);const o=await page.evaluate(s=>getComputedStyle(document.querySelector(s)).display,p);ok(o!=='none',n+' opens');await page.keyboard.press('Escape');await page.evaluate(s=>{document.querySelector(s).style.display='none'},p)}
  await page.click('#plv');await page.waitForTimeout(200);ok(await page.evaluate(()=>getComputedStyle(document.getElementById('prg')).display!=='none'),'tapping your level card opens Progress');await page.evaluate(()=>{document.getElementById('prg').style.display='none'});
  const tabs=await page.evaluate(()=>{prgShow(true,'prog');const t=document.getElementById('prg').textContent;prgShow(false);return t});ok(tabs.length>50&&!/mission/i.test(tabs),'Progress has no Missions tab',tabs.slice(0,120));
  if(SHOTS)await page.screenshot({path:SH+'desktop-1280x800.png'});
  /* tournament tile only with rooms */
  await page.evaluate(()=>tnmShow(false));ok((await R(page,'#tnt')).disp==='none'&&(await R(page,'#tnm')).disp==='none','Tournament tile is hidden until rooms work');
  await page.evaluate(()=>tnmShow(true));
  ok((await R(page,'#tnm')).disp!=='none'&&await page.evaluate(()=>document.getElementById('tnm').textContent==='Host or sign up'),'Tournament tile shows an Open lobby button');
  /* the duel and play buttons start the game */
  await page.click('#duel');await page.waitForTimeout(700);
  const dd=await page.evaluate(()=>({run,duel,ov:getComputedStyle(document.getElementById('ov')).display}));ok(dd.run&&dd.duel&&dd.ov==='none','Duel starts a duel and closes the menu',dd);
  ok(!errs.length,'desktop: no errors',errs);await ctx.close()}
 {const {page,ctx,errs}=await open(browser,1280,800);
  await page.click('#go');await page.waitForTimeout(700);
  const g=await page.evaluate(()=>({run,duel,ov:getComputedStyle(document.getElementById('ov')).display}));ok(g.run&&!g.duel&&g.ov==='none','Play starts the public arena and closes the menu',g);
  ok(!errs.length,'play: no errors',errs);await ctx.close()}
 /* ---- Play is on screen at many window sizes ---- */
 for(const [w,h] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1100,700],[1000,600],[900,640],[1024,768],[800,500],[1280,480]]){
  const {page,ctx,errs}=await open(browser,w,h,false);
  const m=await page.evaluate(()=>{const o=document.getElementById('ov'),g=document.getElementById('go').getBoundingClientRect(),d=document.getElementById('duel').getBoundingClientRect();return{go:[Math.round(g.top),Math.round(g.bottom)],duel:[Math.round(d.top),Math.round(d.bottom)],x:o.scrollWidth-o.clientWidth}});
  ok(m.go[0]>=0&&m.go[1]<=h&&m.duel[1]<=h&&m.x<=0,w+'x'+h+': Play and Duel are fully on screen, no sideways scroll',m);
  const ov=await page.evaluate(()=>{const o=[...document.querySelectorAll('#ov button,#ov input')].filter(e=>e.offsetParent!==null);const bad=[];for(const e of o){const r=e.getBoundingClientRect();if(r.right>innerWidth+1||r.left<-1)bad.push(e.id||e.className)}return bad});ok(ov.length===0,w+'x'+h+': no button is cut off at the sides',ov);
  ok(!errs.length,w+'x'+h+': no errors',errs);await ctx.close()}
 /* ---- phone, portrait ---- */
 for(const [w,h] of [[390,844],[412,915],[375,667],[360,640],[320,568]]){
  const {page,ctx,errs}=await open(browser,w,h,true);
  const nav=await R(page,'#mnav'),go=await R(page,'#go'),mu=await R(page,'#mutm');
  ok(nav&&nav.b===h&&nav.h>=60&&nav.disp==='flex','phone '+w+'x'+h+': tab bar sits at the bottom',nav);
  const tb=await page.evaluate(()=>['glm','prgm','frm','stgm'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return{i,w:Math.round(r.width),h:Math.round(r.height)}}));
  ok(tb.every(b=>b.h>=56&&b.w>=60),'phone '+w+'x'+h+': tab buttons are big enough for a thumb',tb);
  ok(go.t>=0&&go.b<=nav.t&&go.h>=44,'phone '+w+'x'+h+': Play is on screen above the tab bar without scrolling',[go,nav.t]);
  ok(mu&&mu.w>=40&&mu.h>=40&&mu.r<=w&&mu.t>=0,'phone '+w+'x'+h+': mute button is thumb sized and on screen',mu);
  const sx=await noScrollX(page);ok(sx.ov<=0&&sx.doc<=0,'phone '+w+'x'+h+': no sideways scroll',sx);
  const dd=await page.evaluate(()=>{const b=[...document.querySelectorAll('#tdu .diff button')].map(x=>{const r=x.getBoundingClientRect();return Math.round(r.height)});const t=document.getElementById('duel').getBoundingClientRect();return{b,duel:[Math.round(t.width),Math.round(t.height)]}});
  ok(dd.b.length===3&&dd.b.every(x=>x>=40)&&dd.duel[1]>=40,'phone '+w+'x'+h+': Easy, Normal, Hard and Duel are 40px or taller',dd);
  const tn=await R(page,'#tnm'),tt=await R(page,'#tnt');ok(tn&&tt&&tn.h>=40&&tn.r<=tt.r&&tn.l>=tt.l,'phone '+w+'x'+h+': Open lobby sits inside the tournament card',[tn,tt]);
  /* everything can be reached by scrolling: the last card ends above the tab bar once scrolled to the bottom */
  const last=await page.evaluate(()=>{const o=document.getElementById('ov');o.scrollTop=99999;const l=[...document.querySelectorAll('#ver,#how')].filter(e=>e.offsetParent!==null).pop(),r=l.getBoundingClientRect(),n=document.getElementById('mnav').getBoundingClientRect();o.scrollTop=0;return{b:Math.round(r.bottom),navT:Math.round(n.top)}});
  ok(last.b<=last.navT,'phone '+w+'x'+h+': scrolled to the bottom, nothing hides behind the tab bar',last);
  if(w===390&&SHOTS)await page.screenshot({path:SH+'phone-390x844.png'});
  if(w===320&&SHOTS)await page.screenshot({path:SH+'phone-320x568.png'});
  /* tabs open their panels, and tapping Play starts the game */
  if(w===390){for(const [b,p,n] of [['#glm','#glb','Leaderboard'],['#prgm','#prg','Progress'],['#stgm','#stg','Settings']]){await page.tap(b);await page.waitForTimeout(250);ok(await page.evaluate(s=>getComputedStyle(document.querySelector(s)).display!=='none',p),'phone: the '+n+' tab opens '+n);await page.evaluate(s=>{document.querySelector(s).style.display='none'},p)}
   await page.tap('#go');await page.waitForTimeout(900);const g=await page.evaluate(()=>({run,ov:getComputedStyle(document.getElementById('ov')).display,nav:document.getElementById('mnav').getClientRects().length}));ok(g.run&&g.ov==='none'&&g.nav===0,'phone: Play starts the game and the tab bar goes away',g)}
  ok(!errs.length,'phone '+w+'x'+h+': no errors',errs);await ctx.close()}
 /* ---- phone, landscape (with and without a notch) ---- */
 for(const [w,h] of [[844,390],[740,360],[667,375]]){
  const {page,ctx,errs}=await open(browser,w,h,true);
  await page.addStyleTag({content:':root{--sal:47px!important;--sar:47px!important}'});await page.waitForTimeout(150);
  const m=await page.evaluate(()=>{const q=i=>document.getElementById(i).getBoundingClientRect(),o=document.getElementById('ov'),b=document.getElementById('mbrand').getBoundingClientRect(),mm=document.getElementById('mmain'),go=q('go'),nv=['glm','prgm','frm','stgm'].map(i=>Math.round(q(i).height));
   const tiles=['tgo','tdu','tnt'].map(i=>{const r=q(i);return[Math.round(r.left),Math.round(r.right)]});const right=Math.max(...tiles.map(t=>t[1]));
   return{brandL:Math.round(b.left),go:[Math.round(go.top),Math.round(go.bottom)],nv,rightEdge:right,x:o.scrollWidth-o.clientWidth,tiles}});
  ok(m.brandL>=47,'landscape '+w+'x'+h+': the sidebar clears the left notch',m.brandL);
  ok(m.rightEdge<=w-47,'landscape '+w+'x'+h+': the tiles clear the right notch',m);
  ok(m.go[0]>=0&&m.go[1]<=h,'landscape '+w+'x'+h+': Play is on screen',m.go);
  ok(m.nv.every(x=>x>=40),'landscape '+w+'x'+h+': links are 40px or taller',m.nv);
  const dd=await page.evaluate(()=>[...document.querySelectorAll('#tdu .diff button')].map(b=>{const r=b.getBoundingClientRect(),c=b.scrollWidth>b.clientWidth+1;return{h:Math.round(r.height),cut:c}}));ok(dd.every(x=>x.h>=30&&!x.cut),'landscape '+w+'x'+h+': Easy, Normal and Hard are not cut off',dd);
  const tl=await page.evaluate(()=>['tgo','tdu','tnt'].map(i=>{const r=document.getElementById(i).getBoundingClientRect();return Math.round(r.bottom)}));ok(tl.every(b=>b<=h),'landscape '+w+'x'+h+': the tiles fit the screen',tl);
  const cut=await page.evaluate(()=>['glm','prgm','frm','stgm','mcar','plv'].map(i=>document.getElementById(i)).filter(e=>e&&e.offsetParent!==null&&e.scrollWidth>e.clientWidth+1).map(e=>e.id));ok(cut.length===0,'landscape '+w+'x'+h+': sidebar text is not cut off',cut);
  ok((await noScrollX(page)).ov<=0,'landscape '+w+'x'+h+': no sideways scroll');
  if(w===844&&SHOTS)await page.screenshot({path:SH+'phone-landscape-844x390.png'});
  ok(!errs.length,'landscape '+w+'x'+h+': no errors',errs);await ctx.close()}
 /* ---- short messages on the menu (2.65.2): the riding screen's message line is hidden there, so they show as a boxed banner ---- */
 {const {page,ctx,errs}=await open(browser,1280,800);
  const m=await page.evaluate(()=>{frShow(true);say('Friend request sent to Tester');const pk=document.getElementById('pk'),c=getComputedStyle(pk);return{t:pk.textContent,on:pk.style.opacity,bg:c.backgroundColor,z:+c.zIndex,fz:+getComputedStyle(document.getElementById('frd')).zIndex,msg:document.getElementById('msg').style.opacity}});
  ok(m.t==='Friend request sent to Tester'&&m.on==='1'&&m.bg==='rgb(4, 10, 18)'&&m.z>m.fz&&m.z>7&&m.msg!=='1','a message on the menu shows as a boxed banner, above an open panel and the Level Rush box',m);
  if(SHOTS)await page.screenshot({path:SH+'menu-message.png'});
  await page.evaluate(()=>{frShow(false);document.getElementById('go').click()});await page.waitForTimeout(600);
  const r=await page.evaluate(()=>{say('Derezzed by Tester');return{run,inm:document.body.classList.contains('inmenu'),msg:document.getElementById('msg').textContent,mo:document.getElementById('msg').style.opacity,pk:document.getElementById('pk').textContent}});
  ok(r.run&&!r.inm&&r.msg==='Derezzed by Tester'&&r.mo==='1'&&r.pk!=='Derezzed by Tester','while riding, messages stay on the riding screen as before',r);
  ok(!errs.length,'menu messages: no errors',errs);await ctx.close()}
 /* ---- double XP banner ends: the menu closes up ---- */
 {const {page,ctx,errs}=await open(browser,1280,800);
  const h=await page.evaluate(()=>{const had=!!document.getElementById('dxp'),real=Date.now;Date.now=()=>real()+60*864e5;dxpUi();return{had,gone:!document.getElementById('dxp'),cls:document.getElementById('ov').classList.contains('dx'),go:document.getElementById('go').getBoundingClientRect().bottom}});
  ok(h.had&&h.gone&&!h.cls&&h.go<=800,'when Double XP week ends the banner leaves and the menu still fits',h);
  ok(!errs.length,'dxp end: no errors',errs);await ctx.close()}
 /* ---- 2.71.3: the name on the menu card fits (smaller first, cut short only past 13 px); the Global leaderboard fits a phone ---- */
 {const {page,ctx,errs}=await open(browser,1280,800);
  const r=await page.evaluate(()=>{const i=document.querySelector('#mrow .prof input'),out={};for(const nm of ['Bo','Rider7897','Wwwwwwwwwwwwwwww']){myName=nm;syncProf();out[nm]={fs:parseFloat(i.style.fontSize),fit:i.scrollWidth<=i.clientWidth+1}}
   myName='Rider7897';syncProf();const a=parseFloat(i.style.fontSize);document.getElementById('go').click();return{out,a}});
  await page.setViewportSize({width:1600,height:900});await page.waitForTimeout(200);
  const r2=await page.evaluate(()=>{toMenu();return new Promise(res=>setTimeout(()=>res(parseFloat(document.querySelector('#mrow .prof input').style.fontSize)),300))});
  ok(r.out.Bo.fs===19&&r.out.Bo.fit,'a short name keeps the full size',r.out.Bo);
  ok(r.out.Rider7897.fit&&r.out.Rider7897.fs<19&&r.out.Rider7897.fs>=13,'a starting name like Rider7897 fits on the computer card, a little smaller (it showed "Rider7...")',r.out.Rider7897);
  ok(r.out.Wwwwwwwwwwwwwwww.fs===13,'a very long name gets no smaller than 13 px, then is cut short',r.out.Wwwwwwwwwwwwwwww);
  ok(r2>=r.a,'back on the menu after the window changed size, the name is fitted again',[r.a,r2]);
  ok(!errs.length,'menu name: no errors',errs);await ctx.close()}
 for(const [w,h] of [[390,844],[375,667],[360,740],[320,640]]){const {page,ctx,errs}=await open(browser,w,h,true);
  const tb=await page.evaluate(()=>{document.getElementById('dcm').hidden=false;/* six tabs, as on the live site */say('Exclusive unlocked: Founder - Holo trail');const k=document.getElementById('pk').getBoundingClientRect();const over=[...document.querySelectorAll('#mnav button')].filter(b=>b.checkVisibility()).map(b=>{const l=b.querySelector('.mnl').getBoundingClientRect(),r=b.getBoundingClientRect();return l.left>=r.left-0.5&&l.right<=r.right+0.5?'':b.textContent.trim()}).filter(Boolean);return{pk:[Math.round(k.left),Math.round(k.right)],W:innerWidth,over}});
  ok(tb.pk[0]>=0&&tb.pk[1]<=tb.W,w+' px phone: a long banner on the menu fits the screen (it was 6 px too wide at 320)',tb);
  ok(!tb.over.length,w+' px phone: every tab label fits its tab ("Leaderboard" ran into "Progress" at 360 and under)',tb.over);
  const g=await page.evaluate(()=>{document.getElementById('glm').click();return new Promise(res=>setTimeout(()=>{const r=document.getElementById('glb').getBoundingClientRect();const i=document.querySelector('#mrow .prof input'),fs=parseFloat(i.style.fontSize);i.style.fontSize='';const d=parseFloat(getComputedStyle(i).fontSize);if(typeof mnFit==='function')mnFit();res({l:Math.round(r.left),r:Math.round(r.right),W:innerWidth,fs,d})},400))});
  ok(g.l>=0&&g.r<=g.W,w+' px phone: the Global leaderboard fits the screen (it was 400 px wide on a 390 px phone)',g);
  ok(g.fs===g.d,w+' px phone: the name on the card keeps its full size (the card is wide there)',g);
  ok(!errs.length,w+' px phone: no errors',errs);await ctx.close()}
 /* ---- 2.71.4: a banner on the menu sits on the news card's dots, clear of the rider card and the news text; with the dots off screen,
   at the bottom (on phones above the tab bar); while riding, where it always was ---- */
 const BN=()=>{say('Exclusive unlocked: Founder - Holo trail');const k=document.getElementById('pk').getBoundingClientRect(),hit=s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return false;const r=e.getBoundingClientRect();return r.width>0&&r.left<k.right&&r.right>k.left&&r.top<k.bottom-2&&r.bottom>k.top+2};
  const n=document.getElementById('mnav').getBoundingClientRect(),nv=document.querySelector('#mfeed .fnav').getBoundingClientRect();return{hasDots:nv.height>0&&nv.top>=0&&nv.bottom<=innerHeight-90,pk:[k.left,k.top,k.right,k.bottom].map(Math.round),card:hit('#mcard'),dots:hit('#mfeed .fnav'),text:[...document.querySelectorAll('#mfeed [data-fon] *')].some(e=>e.children.length===0&&e.textContent.trim()&&(()=>{const r=e.getBoundingClientRect();return r.width&&r.left<k.right&&r.right>k.left&&r.top<k.bottom-2&&r.bottom>k.top+2})()),navTop:n.height&&getComputedStyle(document.getElementById('mnav')).position==='fixed'?Math.round(n.top):null,W:innerWidth,H:innerHeight}};
 for(const [w,h,ph] of [[1280,800],[1366,657],[390,844,1],[320,640,1],[750,342,1]]){const {page,ctx,errs}=await open(browser,w,h,ph);
  await page.waitForFunction(()=>FD.ids.length>1,null,{timeout:5000}).catch(()=>{});
  const b=await page.evaluate(c=>{document.getElementById('dcm').hidden=false;return eval('('+c+')')()},BN.toString());
  ok((b.hasDots?b.dots:b.navTop===null?b.pk[3]<=b.H:b.pk[3]<=b.navTop)&&(b.hasDots||w<1000)&&!b.card&&!b.text&&b.pk[0]>=0&&b.pk[2]<=b.W,w+'x'+h+': a banner on the menu sits on the news dots (with one news card, at the bottom), off the rider card and the news text',b);
  const b2=await page.evaluate(c=>{document.getElementById('mfeed').hidden=true;return eval('('+c+')')()},BN.toString());
  ok(!b2.card&&b2.pk[3]<=b2.H&&(b2.navTop===null||b2.pk[3]<=b2.navTop),w+'x'+h+': with no news dots, at the bottom, above the tab bar',b2);
  if(w===1280){await page.evaluate(()=>{document.getElementById('mfeed').hidden=false;document.getElementById('go').click()});await page.waitForTimeout(500);
   const rd=await page.evaluate(()=>{banner('Perk unlocked: Longer boost');const r=document.getElementById('pk').getBoundingClientRect();return{run,t:Math.round(r.top)}});
   ok(rd.run&&rd.t<120,'while riding, a banner is at the top as before',rd)}
  ok(!errs.length,w+'x'+h+' banner: no errors',errs);await ctx.close()}
 /* ---- 2.71.4: a phone or tablet held upright keeps the menu's boxes between the title and the tab bar (a tall one ran over "Grid Runner"
   and over the tab bar's icons) ---- */
 for(const [w,h] of [[390,664],[375,548],[412,915],[820,1180]]){const {page,ctx,errs}=await open(browser,w,h,true);
  const bad=await page.evaluate(()=>{const out=[],PN={lb:()=>showLB(true),glb:()=>showG(true),prg:()=>prgShow(true),frd:()=>frShow(true),stg:()=>showSet(true),dci:()=>dcShow(true),wn:()=>wnShow(true)};
   for(const id in PN){PN[id]();const e=document.getElementById(id),x=document.createElement('div');x.style.height='3000px';e.append(x);
    const r=e.getBoundingClientRect(),t=document.getElementById('tag').getBoundingClientRect(),n=document.getElementById('mnav').getBoundingClientRect();
    if(r.top<t.bottom+4||r.bottom>n.top||e.scrollHeight<=e.clientHeight)out.push(id+' '+Math.round(r.top)+'-'+Math.round(r.bottom)+' title '+Math.round(t.bottom)+' tabs '+Math.round(n.top));x.remove();PNL[id]()}
   return out});
  ok(!bad.length,w+'x'+h+': every menu box, at its tallest, stays between the title and the tab bar and scrolls',bad);
  ok(!errs.length,w+'x'+h+' boxes: no errors',errs);await ctx.close()}
 /* ---- 2.71.4: the smallest labels are a size bigger (the menu card, the ride cards, Progress, ping, version, phone duel buttons) ---- */
 {const {page,ctx,errs}=await open(browser,1280,800);
  const z=await page.evaluate(()=>{prgShow(true);const f=s=>{const e=document.querySelector(s);return e?parseFloat(getComputedStyle(e).fontSize):0};const r={tag:f('#ov #tag'),p1:f('#ov #plv .p1'),mk:f('.mk'),nxr:f('.nxr'),ver:f('#ver'),png:(()=>{const x=document.createElement('span');x.className='png';document.body.append(x);const v=parseFloat(getComputedStyle(x).fontSize);x.remove();return v})(),rst:f('#prg .rst span'),rsts:f('#prg .rst small'),lmb:f('.lmb')||11,pkc:(()=>{const x=document.createElement('div');x.className='pkc';x.innerHTML='<small>3 kills to go</small>';document.body.append(x);const v=parseFloat(getComputedStyle(x.firstChild).fontSize);x.remove();return v})()};PNL.prg();return r});
  ok(z.tag>=10&&Object.entries(z).every(([k,v])=>k==='tag'||v>=11),'computer: the small labels are a size bigger (subtitle 10 px, the rest 11 px; they were 9 and 10)',z);
  await ctx.close()}
 {const {page,ctx}=await open(browser,375,667,true);
  const d=await page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#ov .mdu .diff button')).fontSize));
  ok(d>=11,'phone: the Easy, Normal and Hard buttons are 11 px (they were 10)',d);await ctx.close()}
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
