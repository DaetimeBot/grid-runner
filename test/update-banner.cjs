/* Update banner (2.9) and the tournament screens on a phone. Needs the site running (npm run dev; or SITE=http://localhost:8799). Run: node test/update-banner.cjs.  Needs Playwright (npm i -D playwright && npx playwright install chromium). Set SHOTS=folder to also save screenshots. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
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
const SH=process.env.SHOTS?process.env.SHOTS+'/':null,shot=(p,n)=>SH?p.screenshot({path:SH+n}):Promise.resolve();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 /* ---------- the "new update is live" banner, on the real built site ---------- */
 const BASE=(process.env.SITE||'http://localhost:8787').replace(/\/?$/,'/');
 const ctx=await browser.newContext({viewport:{width:1100,height:700}});const pg=await ctx.newPage();const errs=[];
 pg.on('pageerror',e=>errs.push(e.message));
 let served='same';
 await pg.route('**/build.json*',async r=>{if(served==='same'){const x=await r.fetch();return r.fulfill({response:x})}r.fulfill({contentType:'application/json',body:JSON.stringify(served)})});
 await pg.goto(BASE);await pg.waitForTimeout(1500);
 const real=await pg.evaluate(async()=>({own:window.GR_BUILD,file:await (await fetch('/build.json?x='+Date.now(),{cache:'no-store'})).json()}));
 ok(real.file&&real.file.b===real.own&&/^[0-9a-f]{10}$/.test(real.own),'the deployed build.json carries the same build id as the page',real);
 ok(/^\d+\.\d+\.\d+$/.test(real.file.v)&&real.file.t,'and the version and title of the release',real.file);
 await pg.evaluate(()=>updCheck());await pg.waitForTimeout(500);
 ok(await pg.evaluate(()=>!$('upd').classList.contains('on')&&!updOn),'same build: no banner');
 served={b:'aaaaaaaaaa',v:'9.9.9',t:'Test update'};
 await pg.evaluate(()=>updCheck());await pg.waitForTimeout(500);
 const U=await pg.evaluate(()=>{const e=$('upd'),r=e.getBoundingClientRect(),b=e.querySelector('b'),go=e.querySelector('button.go');return{on:e.classList.contains('on'),text:e.innerText,fs:parseFloat(getComputedStyle(b).fontSize),w:r.width,h:r.height,top:r.top,z:getComputedStyle(e).zIndex,top2:document.elementFromPoint(550,20).closest('#upd')===e,go:go&&go.textContent,later:!![...e.querySelectorAll('button')].find(x=>x.textContent==='Later'),role:e.getAttribute('role')}});
 console.log(JSON.stringify(U));
 ok(U.on&&/New update is live/.test(U.text)&&/Refresh the page to play the latest version \(v9\.9\.9, Test update\)\./.test(U.text),'a different build id shows the banner with the new version',U.text);
 ok(U.fs>=26&&U.w>=1090&&U.top===0&&U.top2,'it is large, full width, at the top and above the menu',[U.fs,U.w,U.top,U.top2]);
 ok(U.go==='Refresh now'&&U.later&&U.role==='alert','it has a big Refresh now button, a Later button and the alert role');
 await shot(pg,'upd_menu.png');
 /* in a ride */
 await pg.evaluate(()=>{$('upd').classList.remove('on');updOn=false;updB=''});
 await pg.click('#go');await pg.waitForTimeout(800);
 await pg.evaluate(()=>updCheck());await pg.waitForTimeout(400);
 ok(await pg.evaluate(()=>$('upd').classList.contains('on')&&/finish this ride first/.test($('upd').innerText)),'during a ride it says you can finish first');
 await shot(pg,'upd_ride.png');
 await pg.evaluate(()=>[...$('upd').querySelectorAll('button')].find(b=>b.textContent==='Later').click());await pg.waitForTimeout(200);
 ok(await pg.evaluate(()=>!$('upd').classList.contains('on')&&updOn),'Later hides it for a while (it comes back after two minutes)');
 served={b:'bbbbbbbbbb',v:'9.9.10',t:'+10 levels for linking'};await pg.evaluate(()=>updCheck());await pg.waitForTimeout(400);
 ok(await pg.evaluate(()=>$('upd').classList.contains('on')&&/v9\.9\.10, \+10 levels for linking/.test($('upd').innerText)),'an even newer build after Later brings the banner back with the newer version, and keeps the + in the title (2.45.1)',await pg.evaluate(()=>$('upd').innerText));
 await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 ok(await pg.evaluate(()=>updB==='bbbbbbbbbb'),'the same newer build does not rebuild it again');
 served={b:'aaaaaaaaaa',v:'9.9.9',t:'Test update'};
 /* the host of a tournament, and a rider in one */
 await pg.evaluate(()=>{updOn=false;updB='';TS={st:1}});await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 ok(await pg.evaluate(()=>/hosting a tournament/.test($('upd').innerText)&&/ends it for everyone/.test($('upd').innerText)),'a tournament host is warned that refreshing ends it');
 await pg.evaluate(()=>{updOn=false;updB='';TS=null;lob.started=true;TN={st:1,m:2,seq:1,k3:10,r:[],e:[],z:[],w:'',p:''}});await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 ok(await pg.evaluate(()=>/Finish your match first/.test($('upd').innerText)&&/Rejoin/.test($('upd').innerText)),'a tournament rider is told to finish the match and use Rejoin');
 /* refreshing: remembers the private match so you land back in its lobby */
 await pg.evaluate(()=>{updOn=false;updB='';TN=null;lob.started=false;lob.code='ABCDE';lob.r={};addEventListener('beforeunload',()=>{sessionStorage.setItem('seenJoin',localStorage.getItem('gr-join')||'')})});
 await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 const nav=pg.waitForNavigation({timeout:8000}).then(()=>true).catch(()=>false);
 await pg.evaluate(()=>[...$('upd').querySelectorAll('button')].find(b=>b.textContent==='Refresh now').click());
 ok(await nav,'Refresh now reloads the page');
 served='same';await pg.waitForTimeout(1200);
 ok(await pg.evaluate(()=>sessionStorage.getItem('seenJoin')==='ABCDE'),'and remembers the private match code so you come back to its lobby');
 ok(await pg.evaluate(()=>!$('upd').classList.contains('on')),'the fresh page has no banner');
 ok(errs.length===0,'no page errors',errs);
 /* a failing or garbage build.json is ignored */
 await pg.evaluate(()=>{updOn=false;updB=''});served='nope';await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 ok(await pg.evaluate(()=>!updOn),'a garbage build.json does not trigger the banner');
 served={b:'<img src=x>',v:'<b>',t:'x'};await pg.evaluate(()=>updCheck());await pg.waitForTimeout(300);
 ok(await pg.evaluate(()=>!updOn),'a build id that is not hex is ignored');
 /* ---------- the update countdown, from /eta.json ---------- */
 let eta=null,etaDate=null;
 await pg.route('**/eta.json*',r=>{if(eta===null)return r.fulfill({status:404,body:''});r.fulfill({contentType:'application/json',headers:etaDate?{date:etaDate}:{},body:JSON.stringify(eta)})});
 await pg.evaluate(()=>{updOn=false;updB='';TS=null;TN=null;$('upd').classList.remove('on');etaHide()});served='same';
 const ETA=()=>pg.evaluate(()=>{const e=$('eta'),r=e.getBoundingClientRect(),t=e.querySelector('.et');return{on:e.classList.contains('on'),soon:e.classList.contains('soon'),text:e.innerText,fs:t?parseFloat(getComputedStyle(t).fontSize):0,w:r.width,top:r.top,z:+getComputedStyle(e).zIndex,pe:getComputedStyle(e).pointerEvents,imgs:e.querySelectorAll('img').length}});
 const poll=async()=>{etaDate=null;await pg.evaluate(()=>etaPoll());await pg.waitForTimeout(400)};
 ok(!(await ETA()).on,'no countdown while there is no ETA (a missing file is fine)');
 eta={at:0};await poll();ok(!(await ETA()).on,'an ETA of 0 shows nothing');
 eta={at:Date.now()+272000,note:'Tournament fixes',v:'9.9.9'};await poll();
 const E1=await ETA();console.log(JSON.stringify(E1));
 ok(E1.on&&/New update in/i.test(E1.text)&&/4:(2|3)\d/.test(E1.text)&&/Tournament fixes/.test(E1.text),'a future ETA shows "New update in 4:32" with the note',E1.text);
 ok(E1.fs>=26&&E1.w>=1090&&E1.top===0&&E1.pe==='none'&&E1.z<60,'it is large, full width, at the top, lets taps through and sits under the refresh banner',E1);
 ok(!E1.soon,'it is blue until the last minute');
 await shot(pg,'eta_menu.png');
 await pg.waitForTimeout(1300);
 const s1=(m=>m?+m[1]*60+ +m[2]:0)(/(\d):(\d\d)/.exec(E1.text));
 ok(await pg.evaluate(s=>{const m=/(\d):(\d\d)/.exec($('eta').innerText);return m&&(+m[1]*60+ +m[2])<=s-1},s1),'the countdown ticks down');
 const sk=Date.now()-3600000;etaDate=new Date(sk).toUTCString();eta={at:sk+120000};await pg.evaluate(()=>etaPoll());await pg.waitForTimeout(400);
 ok(/(1:5\d|2:0\d)/.test((await ETA()).text),'it follows the server clock, not the device clock (device an hour ahead, still about 2:00)',(await ETA()).text);
 eta={at:Date.now()+30000};await poll();
 const E2=await ETA();ok(E2.on&&E2.soon&&/0:[23]\d/.test(E2.text),'in the last minute it turns orange',E2.text);
 await shot(pg,'eta_soon.png');
 eta={at:Date.now()-5000};await poll();
 const E3=await ETA();ok(E3.on&&/going live/i.test(E3.text)&&/Now/.test(E3.text),'at zero it says the update is going live',E3.text);
 eta={at:Date.now()-200000};await poll();ok(!(await ETA()).on,'two minutes after the time with no new build it goes away by itself');
 eta={at:Date.now()+300000,v:'0.0.1'};await poll();ok(!(await ETA()).on,'it stays hidden when the page already runs the version it announces (older version)');
 eta={at:Date.now()+300000};await pg.evaluate(()=>etaPoll());await pg.waitForTimeout(300);eta={at:Date.now()+300000,v:await pg.evaluate(()=>VER)};await poll();ok(!(await ETA()).on,'and the same version');
 eta={at:Date.now()+90000000};await poll();ok(!(await ETA()).on,'an ETA more than a day away is ignored');
 eta={at:'soon'};await poll();ok(!(await ETA()).on,'a garbage time is ignored');
 eta={at:Date.now()+300000,note:'<img src=x onerror=1>Hi'};await poll();
 const E4=await ETA();ok(E4.on&&E4.imgs===0&&!/[<>=]/.test(E4.text),'the note is plain text only',E4.text);
 await pg.evaluate(()=>{TS={st:1}});await pg.waitForTimeout(500);
 ok(/hosting a tournament/.test((await ETA()).text),'a tournament host is told refreshing ends the tournament');
 await pg.evaluate(()=>{TS=null;lob.started=true;TN={st:1,m:2,seq:1,k3:10,r:[],e:[],z:[],w:'',p:''}});await pg.waitForTimeout(500);
 ok(/Finish your match first/.test((await ETA()).text),'a tournament rider is told to finish the match first');
 await pg.evaluate(()=>{TN=null;lob.started=false});
 /* when the new build is live, the refresh banner takes over */
 served={b:'cccccccccc',v:'9.9.9',t:'Test update'};await pg.evaluate(()=>updCheck());await pg.waitForTimeout(500);
 ok(await pg.evaluate(()=>$('upd').classList.contains('on')&&!$('eta').classList.contains('on')),'when the new build is live the refresh banner replaces the countdown');
 await pg.evaluate(()=>etaPoll());await pg.waitForTimeout(300);ok(!(await ETA()).on,'and the countdown does not come back');
 await pg.evaluate(()=>{updOn=false;updB='';$('upd').classList.remove('on')});served='same';eta=null;
 /* phone */
 served={b:'bbbbbbbbbb',v:'9.9.9',t:'Test update, with a rather long name'};
 const mctx=await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true,deviceScaleFactor:2});const mp=await mctx.newPage();
 await mp.route('**/build.json*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(served)}));
 await mp.goto(BASE);await mp.waitForTimeout(1500);await mp.evaluate(()=>updCheck());await mp.waitForTimeout(500);
 const M=await mp.evaluate(()=>{const e=$('upd'),r=e.getBoundingClientRect();const bs=[...e.querySelectorAll('button')].map(b=>{const q=b.getBoundingClientRect();return[Math.round(q.left),Math.round(q.right),Math.round(q.height)]});return{w:r.width,h:r.height,sw:document.documentElement.scrollWidth,iw:innerWidth,bs,fs:parseFloat(getComputedStyle(e.querySelector('b')).fontSize)}});
 console.log(JSON.stringify(M));
 ok(M.sw<=M.iw&&M.bs.every(b=>b[0]>=0&&b[1]<=375&&b[2]>=36),'on a phone the banner fits the width and the buttons are easy to tap',M);
 ok(M.h<=260,'and does not cover more than about a third of the screen',M.h);
 await shot(mp,'upd_phone.png');
 await mp.route('**/eta.json*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({at:Date.now()+3725000,note:'Tournament fixes and a longer note to see how it wraps on a small screen'})}));
 await mp.evaluate(()=>{updOn=false;updB='';$('upd').classList.remove('on')});served='same';
 await mp.evaluate(()=>etaPoll());await mp.waitForTimeout(600);
 const ME=await mp.evaluate(()=>{const e=$('eta'),r=e.getBoundingClientRect();return{on:e.classList.contains('on'),h:r.height,w:r.width,text:e.innerText.replace(/\s+/g,' '),sw:document.documentElement.scrollWidth,iw:innerWidth,over:e.scrollWidth>e.clientWidth+1}});
 console.log(JSON.stringify(ME));
 ok(ME.on&&/1:02:\d\d/.test(ME.text)&&ME.sw<=ME.iw&&!ME.over&&ME.w<=375,'phone: an hour-long countdown shows as 1:02:05 and fits the width',ME);
 ok(ME.h<=170,'and takes little of the phone screen',ME.h);
 await shot(mp,'eta_phone.png');
 await mctx.close();await ctx.close();
 /* ---------- tournament screens on a phone ---------- */
 const S=await mk(browser,'pS','uS','Alice',{viewport:{width:375,height:667},isMobile:true,hasTouch:true,deviceScaleFactor:2},true);
 await S.page.evaluate(()=>{
  const mem=(n,peer,by,me)=>({peer,by,isMe:me,sameTab:me,kind:'viewer',presence:{nm:n,col:0x19e6ff,hs:peer==='pS'?1:0}});
  lob.r={presence:()=>Promise.resolve()};lob.code='K7M2Q';lob.members=[mem('Alice','pS','uS',true),mem('Bob','pB','uB'),mem('Cara','pC','uC'),mem('Dan','pD','uD'),mem('Eve','pE','uE'),mem('Fay','pF','uF'),mem('Gus','pG','uG'),mem('Hal','pH','uH')];
  TS={st:0,m:0,seq:0,k3:10,r:['uS','uB','uC','uD','uE','uF','uG'],e:[],z:[],w:'',p:'1G Cart',bench:new Set(['uH']),kills:{},reach:{},names:{},grace:0};TN=tnRead();
  $('ov').style.display='none';$('lobby').style.display='block';renderLobby()});
 await S.page.waitForTimeout(300);
 const lay=async(sel)=>S.page.evaluate(s=>{const e=$(s),r=e.getBoundingClientRect();const over=[...e.querySelectorAll('button,input')].filter(x=>{const q=x.getBoundingClientRect();return q.width>0&&(q.left<-1||q.right>innerWidth+1)}).length;return{l:Math.round(r.left),r:Math.round(r.right),t:Math.round(r.top),b:Math.round(r.bottom),sw:e.scrollWidth,cw:e.clientWidth,over,ih:innerHeight,pw:document.documentElement.scrollWidth,iw:innerWidth}},sel);
 const l1=await lay('lobby');console.log(JSON.stringify(l1));
 ok(l1.l>=0&&l1.r<=375&&l1.sw<=l1.cw+1&&l1.over===0&&l1.pw<=l1.iw,'phone: the tournament lobby fits the width with 8 riders and a prize',l1);
 await shot(S.page,'tn_lobby_phone.png');
 await S.page.evaluate(()=>{$('lobby').scrollTop=9999});await S.page.waitForTimeout(150);await shot(S.page,'tn_lobby_phone2.png');
 await S.page.evaluate(()=>{
  run=true;lob.started=true;$('lobby').style.display='none';
  TS=null;TN={st:2,m:1,seq:1,k3:10,r:['uS','uB','uC','uD','uE','uF','uG','uH'],e:['uH'],z:[['uB',30,'Bob'],['uE',9,'Eve'],['uS',7,'Alice'],['uC',5,'Cara'],['uD',4,'Dan'],['uF',3,'Fay'],['uG',2,'Gus'],['uH',1,'Hal']],w:'',p:'1G Cart'};
  tnHold=true;tnPanel(true)});
 await S.page.waitForTimeout(300);
 const l2=await lay('tnp');console.log(JSON.stringify(l2));
 ok(l2.l>=0&&l2.r<=375&&l2.sw<=l2.cw+1&&l2.over===0&&l2.t>=0&&l2.b<=l2.ih,'phone: the results panel for 8 riders fits the screen',l2);
 await shot(S.page,'tn_results_phone.png');
 await S.page.evaluate(()=>{TN={...TN,st:3,m:3,w:'uB',e:['uH','uG','uF','uE','uD','uC']};tnPanel(true)});await S.page.waitForTimeout(300);
 const l3=await lay('tnp');
 ok(l3.l>=0&&l3.r<=375&&l3.over===0&&l3.pw<=l3.iw,'phone: the champion screen fits',l3);
 await shot(S.page,'tn_champ_phone.png');
 await S.page.evaluate(()=>{tnHold=false;run=false;$('tnp').style.display='none';TS=null;TN=null;lob=lobNew();$('lobby').style.display='none';$('ov').style.display=''});await S.page.waitForTimeout(300);
 const mb=await S.page.evaluate(()=>{tnmShow(true);const b=$('tnm'),r=b.getBoundingClientRect();return{vis:getComputedStyle(b).display!=='none',l:Math.round(r.left),r:Math.round(r.right),pw:document.documentElement.scrollWidth,iw:innerWidth}});
 ok(mb.vis&&mb.l>=0&&mb.r<=375&&mb.pw<=mb.iw,'phone: the Tournament menu button fits',mb);
 await shot(S.page,'tn_menu_phone.png');
 ok(S.errs.length===0,'no page errors',S.errs);
 await browser.close();
 console.log(fails?('\n'+fails+' FAILED'):'\nALL PASSED');process.exit(fails?1:0)})();
