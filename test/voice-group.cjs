/* Voice chat test, four riders. Needs Playwright with Chromium (fake microphones). Start the site first (npm run dev), then:
   SITE=http://localhost:8787 node test/voice-group.cjs
   Checks: nothing is switched on while voice is off, three riders in a mesh with left/right, a rider with a blocked microphone who can still
   listen, a rider whose line drops and comes back, the Mic button and V key with the pause menu and chat box. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
const OUT=require('os').tmpdir();
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns'];
const errs=[];
async function until(f,ms=8000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
const ctl={};
async function rider(b,name,init,url){const ctx=await b.newContext({viewport:{width:900,height:560},permissions:['microphone']});
 await ctx.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n);window.__gum=0;const g=navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);if(g)navigator.mediaDevices.getUserMedia=function(c){window.__gum++;return g(c)}}catch(e){}},name);
 if(init)await ctx.addInitScript(init);
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push(name+': '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text())});
 ctl[name]={n:0,hole:0};
 await page.routeWebSocket(/\/ws/,ws=>{const c=ctl[name],my=++c.n,server=ws.connectToServer();c.cli=ws;ws.onMessage(m=>{if(c.hole!==my)server.send(m)});server.onMessage(m=>{if(c.hole!==my)ws.send(m)})});
 await page.goto(url||BASE+'/');return{name,ctx,page,ev:(f,a)=>page.evaluate(f,a)}}
/* everyone's spot comes from one table keyed by rider name; each page's voice call is fed from it */
const PATCH=name=>{window.__me=name;window.__at={};const t0=GR_VOICE.tick;GR_VOICE.tick=function(o){const m=new Map(),a=window.__at,me=a[window.__me]||{x:0,z:0,va:0};o.remotes.forEach((c,k)=>{const q=a[c.nm]||{x:300,z:300};m.set(k,Object.assign(Object.create(c),{p:{x:q.x,z:q.z}}))});return t0.call(this,Object.assign({},o,{x:me.x,z:me.z,va:me.va||0,remotes:m}))}};
const dbg=r=>r.ev(()=>GR_VOICE.debug());
const setAt=async(R,at)=>{for(const r of R)await r.ev(a=>{window.__at=a},at)};
const OFF=()=>{try{if(!localStorage.getItem('gr-voice'))localStorage.setItem('gr-voice','{"on":0,"live":1,"lc":1}')}catch(e){}}; /* voice is on by default since 2.19; the first part of this test is a rider who had it off (and who opened their mic before: since 2.66.6 it starts muted, and a muted mic is not asked for) */
const turnOn=async r=>{await r.page.click('#stgm');await r.page.click('#stg [data-panel="audio"]');await r.page.click('#stg .sr:has(.sl:text-is("Voice chat")) button:text-is("On")');await sleep(400);await r.page.click('#stgx')};

(async()=>{const b=await chromium.launch({args:ARGS});
 console.log('== voice off means nothing is switched on');
 const O=await rider(b,'Olga',OFF),P2=await rider(b,'Pete',OFF);
 for(const r of [O,P2]){await r.ev(PATCH,r.name);await r.page.click('#go')}
 await setAt([O,P2],{Olga:{x:0,z:0},Pete:{x:30,z:0}});
 await sleep(4000);
 ok((await O.ev(()=>window.__gum))===0&&(await P2.ev(()=>window.__gum))===0,'the microphone is never asked for while voice is off',[await O.ev(()=>window.__gum),await P2.ev(()=>window.__gum)]);
 ok((await O.ev(()=>[...remotes.values()].every(c=>c.vc===0)))&&(await dbg(O)).peers.length===0&&!(await O.ev(()=>GR_VOICE.active())),'no voice flag, no connections');
 ok(await O.ev(()=>$('micb').style.display==='none'&&$('vox').children.length===0),'no mic button, no speaking list');
 await O.ctx.close();await P2.ctx.close();

 console.log('== three riders, a listen-only rider, and a rider whose microphone is blocked');
 /* these riders opened their mic before (since 2.66.6 it starts muted) */
 const OPEN=()=>{try{if(!localStorage.getItem('gr-voice'))localStorage.setItem('gr-voice','{"on":1,"live":1,"lc":1}')}catch(e){}};
 const A=await rider(b,'Alice',OPEN),B=await rider(b,'Bobby',OPEN),C=await rider(b,'Cleo',OPEN);
 const D=await rider(b,'Dana',()=>{try{if(!localStorage.getItem('gr-voice'))localStorage.setItem('gr-voice','{"on":1,"live":1,"lc":1}')}catch(e){}navigator.mediaDevices.getUserMedia=()=>Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}))});
 const R=[A,B,C,D];
 for(const r of R){await turnOn(r)}
 ok(await D.ev(()=>GR_VOICE.err==='denied'&&GR_VOICE.micState()==='none'),'Dana: a blocked microphone is noticed ("denied")',await D.ev(()=>GR_VOICE.err));
 for(const r of R){await r.ev(PATCH,r.name);await r.page.click('#go')}
 await setAt(R,{Alice:{x:0,z:0,va:0},Bobby:{x:50,z:0},Cleo:{x:-50,z:0},Dana:{x:0,z:60}});
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>remotes.size)))).every(n=>n===3),12000),'all four see each other');
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===3),30000),'everybody connects to everybody (a mesh of 6 links)',await Promise.all(R.map(r=>r.ev(()=>GR_VOICE.connected()))));
 ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')&&GR_VOICE.speakers.includes('Cleo')),8000),'Alice hears both Bobby and Cleo',await A.ev(()=>GR_VOICE.speakers));
 const pa=(await dbg(A)).peers;const pb=pa.find(p=>p.nm==='Bobby'),pc=pa.find(p=>p.nm==='Cleo');
 ok(pb&&pc&&pb.pan<-.4&&pc.pan>.4,'Bobby is on her left and Cleo on her right',[pb&&pb.pan,pc&&pc.pan]);
 ok(!(await A.ev(()=>GR_VOICE.speakers.includes('Dana'))),'Dana has no working microphone, so nobody hears her');
 ok(await until(()=>D.ev(()=>GR_VOICE.speakers.includes('Alice')),8000),'but Dana hears the others',await D.ev(()=>GR_VOICE.speakers));
 ok(await D.ev(()=>/No mic/.test($('micb').textContent)),'her HUD button says No mic',await D.ev(()=>$('micb').textContent));
 await D.page.click('#micb');
 ok(await D.ev(()=>$('stg').style.display==='block'&&/blocked/i.test($('stg').textContent)),'pressing it opens Settings, which explains what to do');
 await D.page.screenshot({path:OUT+'/gr-voice_blocked.png'});await D.page.click('#stgx');
 const rcv=(await dbg(D)).peers.filter(p=>p.sending);ok(rcv.length===0,'Dana sends nothing');

 console.log('== a rider drops off and comes back');
 const aId0=await A.ev(()=>myPeer);
 await B.ev(()=>{});ctl.Bobby.cli.close({code:1011,reason:'test drop'});
 ok(await until(async()=>(await A.ev(()=>GR_VOICE.connected()))===2,8000),'when Bobby\'s line drops the others close that link at once',await dbg(A));
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===3),30000),'and when he is back, the links come back',await Promise.all(R.map(r=>r.ev(()=>GR_VOICE.connected()))));
 ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')),8000),'Alice hears him again');

 console.log('== mic button, pause menu, and the chat box');
 await A.page.click('#pzb');
 ok(await A.ev(()=>$('micb').style.display==='block'&&getComputedStyle($('micb')).visibility==='visible'),'the mic button stays usable while the pause menu is open');
 await A.page.keyboard.press('KeyV');
 ok(await A.ev(()=>GR_VOICE.cfg.live===0),'V works with the menu open');
 await A.page.keyboard.press('KeyV');await A.page.click('.pzc .pzbt.go');
 await sleep(300);await A.page.keyboard.press('Enter');await A.page.keyboard.type('vvv');
 ok(await A.ev(()=>GR_VOICE.cfg.live===1&&document.activeElement.id==='chi'&&$('chi').value==='vvv'),'typing v in the chat box does not toggle the mic',await A.ev(()=>[GR_VOICE.cfg.live,$('chi').value]));
 await A.page.keyboard.press('Escape');
 console.log('== settings screenshot');
 await A.page.click('#stgb');await A.page.click('#stg [data-panel="audio"]');await A.page.evaluate(()=>{const h=[...document.querySelectorAll('#stg h2')].find(x=>x.textContent==='Voice chat');h.scrollIntoView()});await sleep(500);
 await A.page.screenshot({path:OUT+'/gr-voice_settings2.png'});
 const sb=await A.ev(()=>{const e=$('stg');return{sh:e.scrollHeight,ch:e.clientHeight,ow:e.scrollWidth>e.clientWidth}});ok(!sb.ow,'no sideways scrolling in Settings',sb);
 await A.page.click('#stgx');
 await b.close();
 console.log(errs.length?'ERRORS:\n'+errs.slice(0,8).join('\n'):'no page errors');
 console.log(fails?'\nFAILED '+fails:'\nALL PASSED');process.exit(fails?1:0)})();
