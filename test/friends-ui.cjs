/* The slim Friends list (2.20): one tight line per friend, a Join pill only for a friend who is in a game, requests on top with a tick and a cross,
   Remove friend behind the three dots, Add friend and your code in a small footer, a back arrow in the message view. Needs Playwright with Chromium.
   Start the site first (a dev server with --var ACCT_OFF:1), then:   SITE=http://localhost:8799 node test/friends-ui.cjs
   The friends service is replaced by a fixed list, so nothing here needs a second rider. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mobile/15E148 Safari/604.1)';
const errs=[];
async function until(f,ms=4000,step=60){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
const H=n=>('a'+n).padEnd(16,'0');
async function open(b,mobile){const ctx=await b.newContext(mobile?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}:{viewport:{width:1100,height:700}});
 await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Fria');localStorage.setItem('gr-voice','{"on":0}')}catch(e){}});
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|favicon|net::ERR|Failed to load resource/i.test(m.text()))errs.push('console: '+m.text())});
 await p.goto(BASE+'/');await sleep(1200);
 await p.evaluate(()=>{window.frSync=()=>{};FR.on=true;FR.code='EDV8FK';window.GR_FR=Object.assign({},window.GR_FR||{},{call:async a=>{window.__calls=(window.__calls||[]).concat([a]);return{}}})});
 return{ctx,p}}
const SNAP=`(()=>{const h=n=>('a'+n).padEnd(16,'0');return{friends:[{id:h(1),nm:'Bobby',lv:12,c:0x19e6ff,on:1,room:'main-2',un:0},{id:h(2),nm:'Alice',lv:7,c:0xff7a2f,on:1,room:'lb-abcd',un:2,lm:'join us tonight? we need one more'},{id:h(3),nm:'Cleo',lv:3,c:0xb26bff,on:0,room:'',un:0},{id:h(4),nm:'Zed Zeppelin',lv:41,c:0x57ff7a,on:1,room:'',un:0}],reqs:[{id:h(5),nm:'Dana',lv:9,c:0xff4f9a}],out:[{id:h(6),nm:'Eli'},{id:h(7),nm:'Fay'}],unread:2}})()`;
const rows=p=>p.evaluate(()=>[...document.querySelectorAll('#frl .row')].map(r=>{const b=r.getBoundingClientRect();const l=r.querySelector('.frl1').getBoundingClientRect();return{t:r.textContent.replace(/\s+/g,' ').trim(),h:Math.round(l.height),cls:r.className,btns:[...r.querySelectorAll('button')].map(x=>x.textContent.trim()||x.getAttribute('aria-label'))}}));
const box=(p,id)=>p.evaluate(id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight,sw:document.getElementById(id).scrollWidth,cw:document.getElementById(id).clientWidth}},id);

(async()=>{const b=await chromium.launch({args:ARGS});
 for(const mobile of [false,true]){
  const tag=mobile?'phone':'desktop';
  console.log('== '+tag);
  const {ctx,p}=await open(b,mobile);
  await p.evaluate(s=>{const j=eval(s);frShow(true);frApply({friends:j.friends,reqs:j.reqs,out:j.out,unread:j.unread})},SNAP);
  await sleep(250);
  const rs=await rows(p);
  ok(rs.length===5,tag+': a request and four friends are five rows',rs.map(r=>r.t));
  ok(/Dana/.test(rs[0].t)&&/rq/.test(rs[0].cls),tag+': the request is on top',rs[0]);
  ok(rs[0].btns.length===2&&rs[0].btns.every(x=>/Accept Dana|Decline Dana/.test(x)),tag+': with an Accept and a Decline button',rs[0].btns);
  ok(rs.slice(1).every(r=>r.h<=(mobile?46:36)),tag+': every friend is one slim line ('+(mobile?'up to 46':'up to 36')+' px)',rs.map(r=>r.h));
  const join=rs.filter(r=>r.btns.includes('Join')).map(r=>(r.t.match(/^[A-Za-z]+/)||[''])[0]);
  ok(join.length===2&&join.includes('Alice')&&join.includes('Bobby'),tag+': a Join pill only for the friends who are in a game',join);
  ok(/arena 2/.test(rs.find(r=>/Bobby/.test(r.t)).t)&&/private/.test(rs.find(r=>/Alice/.test(r.t)).t)&&/offline/.test(rs.find(r=>/Cleo/.test(r.t)).t)&&/online/.test(rs.find(r=>/Zed/.test(r.t)).t),tag+': each line says where they are: arena 2, private, offline, online');
  ok(/Alice/.test(rs[1].t),tag+': the friend with unread messages comes first, with the latest message under the name',rs[1].t);
  ok(await p.evaluate(()=>document.getElementById('frn').textContent.includes('3 online')),tag+': the header counts who is online');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#frl .frwt .frchip')].length===2),tag+': the two requests you sent are small chips with an x');
  ok(!(await p.evaluate(()=>/Remove|Message/.test(document.getElementById('frl').textContent))),tag+': Remove and Message are not cluttering every row');
  /* the three dots */
  await p.evaluate(()=>{const f=FR.snap.friends.find(x=>x.nm==='Cleo');document.querySelector('#frl .frmo[aria-label="More for Cleo"]').click()});
  ok(await until(()=>p.evaluate(()=>[...document.querySelectorAll('#frl .frst button')].some(x=>/Remove friend/.test(x.textContent)))),tag+': the three dots open Remove friend');
  await p.evaluate(()=>frApply({friends:FR.snap.friends,reqs:FR.snap.reqs,out:FR.snap.out,unread:FR.snap.unread}));
  ok(await p.evaluate(()=>!!document.querySelector('#frl .frst')),tag+': it stays open when the list refreshes');
  await p.evaluate(()=>[...document.querySelectorAll('#frl .frst button')][0].click());await sleep(150);
  ok(await p.evaluate(()=>(window.__calls||[]).some(c=>c.a==='rm'&&c.id==='a3'.padEnd(16,'0'))),tag+': and pressing it removes that friend');
  /* the footer */
  ok(await p.evaluate(()=>!document.getElementById('fradw').classList.contains('on')),tag+': Add friend is a small button, the code box is tucked away while you have friends');
  ok(await p.evaluate(()=>document.getElementById('frcode').textContent==='EDV8FK'),tag+': your code is in the footer');
  await p.click('#fradd');
  ok(await until(()=>p.evaluate(()=>document.getElementById('fradw').classList.contains('on')&&getComputedStyle(document.querySelector('#fradw input')).display!=='none')),tag+': Add friend opens the code box');
  const fb=await box(p,'frd');
  ok(fb.x>=0&&fb.y>=0&&fb.x+fb.w<=fb.vw&&fb.y+fb.h<=fb.vh+1,tag+': the panel fits on the screen',fb);
  ok(fb.sw<=fb.cw+1,tag+': and does not scroll sideways',fb);
  await p.screenshot({path:require('os').tmpdir()+'/gr-friends-ui_'+tag+'.png'});
  /* the thread */
  await p.evaluate(()=>{frThread(FR.snap.friends.find(x=>x.nm==='Alice'))});
  ok(await until(()=>p.evaluate(()=>FR.view==='th'&&!!document.querySelector('#frd .frbk'))),tag+': tapping the message view shows a back arrow at the top');
  ok(!(await p.evaluate(()=>[...document.querySelectorAll('#frd button')].some(x=>x.textContent.trim()==='Back'))),tag+': and no Back button at the bottom');
  await p.click('#frd .frbk');
  ok(await until(()=>p.evaluate(()=>FR.view==='list'&&!!document.getElementById('frl'))),tag+': the arrow goes back to the list');
  /* a friend row opens the conversation */
  await p.evaluate(()=>{window.GR_FR.call=async a=>({})});
  if(mobile)await p.tap('#frl .frmain');else await p.click('#frl .frmain');
  ok(await until(()=>p.evaluate(()=>FR.view==='th')),tag+': tapping a friend\'s line opens the conversation');
  await p.click('#frd .frbk');await sleep(200);
  /* the visibility switch */
  await p.evaluate(()=>{PROG.hide=0});await p.evaluate(()=>frBuild());
  await p.click('#frd .frvis');
  ok(await p.evaluate(()=>PROG.hide===1&&/Hidden/.test(document.querySelector('#frd .frvis').textContent)),tag+': one switch for showing yourself as online to friends');
  await p.click('#frd .frvis');ok(await p.evaluate(()=>PROG.hide===0),tag+': and back');
  /* nobody yet: the code box is open by itself */
  await p.evaluate(()=>{frApply({friends:[],reqs:[],out:[],unread:0});frBuild()});await sleep(150);
  ok(await p.evaluate(()=>document.getElementById('fradw').classList.contains('on')),tag+': with no friends yet the code box is already open');
  ok(await p.evaluate(()=>/No friends yet/.test(document.getElementById('frl').textContent)),tag+': with one line saying so');
  /* closing */
  await p.keyboard.press('Escape').catch(()=>{});
  if(!mobile)ok(await until(()=>p.evaluate(()=>getComputedStyle(document.getElementById('frd')).display==='none')),tag+': Esc closes it');
  await ctx.close();
 }
 ok(!errs.length,'no page errors',errs.slice(0,5));
 await b.close();
 console.log(fails?'\n'+fails+' FAILED':'\nall passed');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
