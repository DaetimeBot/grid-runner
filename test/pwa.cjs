/* Browser tests for the live site (needs: npm i -D playwright && npx playwright install chromium; start the site first with npm run dev).
   Run: SITE=http://localhost:8799 node test/pwa.cjs */
const {chromium,devices}=require('playwright');const BASE=process.env.SITE||'http://localhost:8799';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
(async()=>{const b=await chromium.launch({args:ARGS});const errs=[];
 console.log('== service worker, offline start');
 {const ctx=await b.newContext({viewport:{width:900,height:560},serviceWorkers:'allow'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'/');
  const sw=await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return{active:!!r.active,scope:r.scope}});ok(sw.active,'service worker is active',sw);
  await sleep(1500);
  const cc=await p.evaluate(async()=>{const ks=await caches.keys();const c=await caches.open(ks[0]);return{ks,n:(await c.keys()).map(r=>new URL(r.url).pathname)}});
  ok(cc.ks.length===1&&cc.n.includes('/')&&cc.n.includes('/vendor/three.min.js')&&cc.n.includes('/fonts/orbitron-800.woff2'),'game, three.js and fonts are cached',cc);
  const man=await p.evaluate(async()=>{const l=document.querySelector('link[rel=manifest]');const j=await (await fetch(l.href)).json();return j});
  ok(man.name==='Grid Runner'&&man.icons.length===3&&man.start_url==='/','manifest loads',man.name);
  const ic=await p.evaluate(async()=>{const r=[];for(const u of['/icons/icon-192.png','/icons/icon-512.png','/icons/maskable-512.png','/icons/apple-touch-icon.png','/icon.svg']){const x=await fetch(u);r.push([u,x.status,x.headers.get('content-type')])}return r});
  ok(ic.every(i=>i[1]===200&&/image/.test(i[2])),'all icons are served',ic);
  await ctx.setOffline(true);await p.reload();await sleep(2500);
  const off=await p.evaluate(()=>({title:document.title,net:GR_NET.state,fontOk:[...document.fonts].every(f=>f.status==='loaded'),three:typeof THREE}));
  ok(off.title==='Grid Runner'&&off.three==='object','the game opens with no connection',off);
  ok(off.net==='offline','and says Offline',off.net);
  await p.click('#go');await sleep(2500);
  const solo=await p.evaluate(()=>({run,alive:P.alive,bots:AIs.filter(a=>!a.off).length,t:now}));
  ok(solo.run&&solo.bots>0,'solo play with bots works offline',solo);
  await p.evaluate(()=>{room.emit('chat',{t:'x'}).catch(()=>window.__rej=1)});await sleep(100);
  ok(await p.evaluate(()=>window.__rej===1),'sending while offline is refused');
  await ctx.setOffline(false);
  ok(await (async()=>{for(let i=0;i<150;i++){if(await p.evaluate(()=>GR_NET.state)==='online')return true;await sleep(100)}return false})(),'and reconnects by itself when the network returns',await p.evaluate(()=>GR_NET.state));
  await ctx.close()}
 console.log('== install button');
 {// Android / desktop Chrome style prompt
  const ctx=await b.newContext({viewport:{width:900,height:560}});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(BASE+'/');await sleep(800);
  ok(!(await p.$('#inst')),'no install button until the browser says the app can be installed');
  await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{window.__prompted=(window.__prompted||0)+1;return Promise.resolve()};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e);window.__defPrevented=e.defaultPrevented});
  await sleep(200);ok(await p.evaluate(()=>window.__defPrevented===true),'the browser banner is held back so our button can use it');
  const t=await p.evaluate(()=>{const e=document.getElementById('inst');return e&&e.textContent});ok(t==='Install app','"Install app" button appears',t);
  await p.screenshot({path:'/tmp/live_inst_desktop.png'});
  await p.click('#inst');await sleep(300);
  ok(await p.evaluate(()=>window.__prompted===1),'tapping it opens the install prompt');
  ok(!(await p.$('#inst')),'and the button goes away');
  await ctx.close()}
 {// already installed (standalone): nothing shown
  const ctx=await b.newContext({viewport:{width:900,height:560}});await ctx.addInitScript(()=>{const mm=window.matchMedia.bind(window);window.matchMedia=q=>/display-mode/.test(q)?{matches:true,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}:mm(q)});
  const p=await ctx.newPage();await p.goto(BASE+'/');await sleep(500);
  await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>Promise.resolve();e.userChoice=Promise.resolve({});window.dispatchEvent(e)});await sleep(200);
  ok(!(await p.$('#inst')),'no button inside the installed app');await ctx.close()}
 for(const [nm,dev] of [['iphone',devices['iPhone 13']],['iphone_land',devices['iPhone 13 landscape']],['ipad',devices['iPad Pro 11']],['pixel',devices['Pixel 7']]]){
  const ctx=await b.newContext(dev);const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(BASE+'/');await sleep(900);
  const ios=/iPhone|iPad/.test(dev.userAgent);
  if(!ios){await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>Promise.resolve();e.userChoice=Promise.resolve({});window.dispatchEvent(e)});await sleep(200)}
  const info=await p.evaluate(()=>{const e=document.getElementById('inst');if(!e)return null;document.getElementById('ov').scrollTop=1e5;const r=e.getBoundingClientRect(),o=document.getElementById('ov'),mb=[...document.querySelectorAll('#ov button:not(#inst)')].map(x=>x.getBoundingClientRect());return{t:e.textContent,r:[r.left,r.top,r.right,r.bottom].map(Math.round),vw:innerWidth,vh:innerHeight,inView:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,ovScroll:o.scrollHeight>o.clientHeight+2,overlap:mb.some(x=>r.left<x.right&&x.left<r.right&&r.top<x.bottom&&x.top<r.bottom)}});
  ok(info&&info.t===(ios?'Add to Home Screen':'Install app'),nm+': button shown with the right label',info&&info.t);
  ok(info&&info.inView&&!info.overlap,nm+': button is reachable (on screen, or by scrolling the menu) and does not overlap the menu buttons',info);
  console.log('   ',nm,JSON.stringify(info));
  await p.screenshot({path:'/tmp/live_inst_'+nm+'.png'});
  if(ios){await p.click('#inst');await sleep(300);ok(await p.evaluate(()=>document.getElementById('insth').classList.contains('on')),nm+': the Add to Home Screen guide opens');await p.screenshot({path:'/tmp/live_insth_'+nm+'.png'});await p.click('#insth button');ok(!(await p.evaluate(()=>document.getElementById('insth').classList.contains('on'))),nm+': and closes')}
  await ctx.close()}
 ok(errs.length===0,'no page errors',errs.slice(0,4));
 await b.close();console.log(fails?'FAILED '+fails:'ALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(2)});
