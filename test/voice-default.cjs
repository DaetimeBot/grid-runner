/* Voice chat is on by default (2.19). Needs Playwright with Chromium (fake microphone). Start the site first (npm run dev), then:
     SITE=http://localhost:8787 node test/voice-default.cjs
   Checks: a new rider has voice on and an open mic without touching Settings, the first-ride hint, the Mic open / Mic muted button and the V key,
   a rider who turned voice off stays off, the round mic button that is always on screen on a phone, and a rider whose microphone is blocked
   (or missing) still connects and hears everybody. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns'];
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const errs=[];
async function until(f,ms=8000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
async function rider(b,name,o){o=o||{};const ctx=await b.newContext(Object.assign({viewport:{width:1100,height:640},permissions:['microphone']},o.ctx||{}));
 await ctx.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n)}catch(e){}},name);
 if(o.init)await ctx.addInitScript(o.init);
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push(name+': '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text())});
 await page.goto(BASE+'/');return{name,ctx,page,ev:(f,a)=>page.evaluate(f,a)}}
const PATCH=()=>{window.__pos={me:{x:0,z:0,va:0},o:{x:60,z:0}};const t0=GR_VOICE.tick;GR_VOICE.tick=function(o){const q=window.__pos,m=new Map();o.remotes.forEach((c,k)=>m.set(k,Object.assign(Object.create(c),{p:{x:q.o.x,z:q.o.z}})));return t0.call(this,Object.assign({},o,{x:q.me.x,z:q.me.z,va:q.me.va,remotes:m}))}};
const dbg=r=>r.ev(()=>GR_VOICE.debug());
const txt=r=>r.ev(()=>$('micb').textContent);

(async()=>{const b=await chromium.launch({args:ARGS});

 console.log('== a new rider: voice is on, the mic is open');
 const A=await rider(b,'Alice');
 ok(await A.ev(()=>!!window.GR_VOICE&&GR_VOICE.supported),'voice is supported here');
 ok(await A.ev(()=>GR_VOICE.cfg.on===1&&GR_VOICE.cfg.live===1),'a rider who never opened Settings has voice on and the mic open',await A.ev(()=>GR_VOICE.cfg));
 ok(await A.ev(()=>$('micb').style.display==='none'),'the Mic button is not on the menu screen, only while riding');
 await A.page.click('#go');
 ok(await until(()=>A.ev(()=>$('micb').style.display==='block')),'riding: the Mic button is on screen',await A.ev(()=>$('micb').style.display));
 ok(/Mic open/.test(await txt(A)),'it says "Mic open"',await txt(A));
 ok(await until(()=>A.ev(()=>GR_VOICE.debug().tracks[0]==='live'),4000),'the microphone was asked for and is live without any setup',await dbg(A));
 ok(await until(()=>A.ev(()=>/Voice chat is on/.test($('pk').textContent)&&/open/.test($('pk').textContent)&&$('pk').style.opacity==='1'),2000),'the first ride shows a hint that voice is on and the mic is open',await A.ev(()=>$('pk').textContent));
 ok(await A.ev(()=>localStorage.getItem('gr-vhint')==='1'),'and it is only shown once');
 await A.page.click('#micb');
 ok(await until(()=>A.ev(()=>GR_VOICE.cfg.live===0&&/Mic muted/.test($('micb').textContent))),'clicking the button mutes the mic: "Mic muted"',await txt(A));
 ok(await A.ev(()=>JSON.parse(localStorage.getItem('gr-voice')).live===0),'and the choice is kept for next time');
 ok(await until(()=>A.ev(()=>GR_VOICE.debug().peers.every(p=>!p.sending))),'a muted mic sends nothing');
 await A.page.keyboard.press('v');
 ok(await until(()=>A.ev(()=>GR_VOICE.cfg.live===1&&/Mic open/.test($('micb').textContent))),'V opens it again',await txt(A));
 await A.page.screenshot({path:require('os').tmpdir()+'/gr-voice-default_desktop.png'});
 await A.page.keyboard.press('Escape').catch(()=>{});

 console.log('== a rider who turned voice off stays off');
 const O=await rider(b,'Olive',{init:()=>{try{if(!localStorage.getItem('gr-voice'))localStorage.setItem('gr-voice','{"on":0,"live":1}')}catch(e){}}});
 ok(await O.ev(()=>GR_VOICE.cfg.on===0),'saved "off" is respected');
 await O.page.click('#go');
 await sleep(1500);
 ok(await O.ev(()=>$('micb').style.display==='none'&&GR_VOICE.debug().tracks.length===0&&!GR_VOICE.active()),'no Mic button, no microphone, nothing connects',await dbg(O));
 await O.ctx.close();

 console.log('== phone: the mic button is always on screen');
 const M=await rider(b,'Mia',{ctx:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}});
 ok(await M.ev(()=>GR_VOICE.cfg.on===1),'voice is on by default on a phone too');
 await M.page.tap('#go');
 ok(await until(()=>M.ev(()=>$('micb').style.display==='block')),'riding: the Mic button shows without opening the Menu drawer');
 const box=await M.ev(()=>{const r=e=>{const q=$(e).getBoundingClientRect();return{x:q.x,y:q.y,w:q.width,h:q.height}};return{mic:r('micb'),mut:r('mutb'),vw:innerWidth,vh:innerHeight,drawer:$('hb').classList.contains('open'),txtW:getComputedStyle($('micb').firstChild).width}});
 ok(!box.drawer&&box.mic.w>=40&&box.mic.w<=48&&Math.abs(box.mic.w-box.mic.h)<1,'it is a round button of a good finger size',box);
 ok(box.mic.x>=0&&box.mic.y>=0&&box.mic.x+box.mic.w<=box.vw&&box.mic.y+box.mic.h<=box.vh,'fully on screen',box);
 ok(box.mic.y>=box.mut.y+box.mut.h||box.mic.x+box.mic.w<=box.mut.x||box.mic.x>=box.mut.x+box.mut.w,'and does not cover the sound mute button',box);
 ok(await M.ev(()=>{const q=$('micb').getBoundingClientRect();return[...document.querySelectorAll('#pzb,#mutb,#hbt,#mm')].every(e=>{const r=e.getBoundingClientRect();return q.right<=r.left||q.left>=r.right||q.bottom<=r.top||q.top>=r.bottom})}),'or the pause, Menu or minimap buttons');
 const tgt=await M.ev(()=>{const q=$('micb').getBoundingClientRect();const e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return e&&(e.id==='micb'||$('micb').contains(e))});
 ok(tgt,'nothing is on top of it');
 await M.page.tap('#micb');
 ok(await until(()=>M.ev(()=>GR_VOICE.cfg.live===0&&$('micb').className.includes('mic-muted'))),'tapping it mutes the mic',await M.ev(()=>$('micb').className));
 await M.page.screenshot({path:require('os').tmpdir()+'/gr-voice-default_phone_muted.png'});
 await M.page.tap('#micb');
 ok(await until(()=>M.ev(()=>GR_VOICE.cfg.live===1&&$('micb').className.includes('mic-live'))),'tapping again opens it',await M.ev(()=>$('micb').className));
 await M.page.screenshot({path:require('os').tmpdir()+'/gr-voice-default_phone_open.png'});
 await M.ctx.close();
 /* landscape phone */
 const L=await rider(b,'Lou',{ctx:{viewport:{width:740,height:360},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}});
 await L.page.tap('#go');
 ok(await until(()=>L.ev(()=>$('micb').style.display==='block')),'landscape phone: the Mic button shows');
 const lb=await L.ev(()=>{const q=$('micb').getBoundingClientRect(),m=$('mutb').getBoundingClientRect();return{mic:[q.x,q.y,q.width,q.height],mut:[m.x,m.y,m.width,m.height],vw:innerWidth,vh:innerHeight}});
 ok(lb.mic[0]>=0&&lb.mic[1]>=0&&lb.mic[0]+lb.mic[2]<=lb.vw&&lb.mic[1]+lb.mic[3]<=lb.vh&&lb.mic[1]>=lb.mut[1]+lb.mut[3],'on screen, under the mute button',lb);
 await L.page.screenshot({path:require('os').tmpdir()+'/gr-voice-default_landscape.png'});
 await L.ctx.close();

 await A.ctx.close(); /* Alice would be in the same arena */
 console.log('== a blocked microphone: still hears everybody');
 const D=await rider(b,'Dana',{init:()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(Object.assign(new Error('Permission denied'),{name:'NotAllowedError'}))}});
 const E=await rider(b,'Eli');
 for(const r of [D,E])await r.ev(PATCH);
 for(const r of [D,E])await r.page.click('#go');
 ok(await until(()=>D.ev(()=>GR_VOICE.micState()==='none'&&$('micb').style.display==='block'&&/No mic/.test($('micb').textContent)),6000),'Dana: the button says "No mic"',await txt(D));
 ok(await D.ev(()=>GR_VOICE.cfg.on===1),'but voice stays on for her');
 ok(await until(async()=>(await Promise.all([D,E].map(r=>r.ev(()=>remotes.size)))).every(n=>n===1),10000),'both riders see each other');
 ok(await until(async()=>(await Promise.all([D,E].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===1),15000),'they still connect',[await dbg(D),await dbg(E)]);
 ok(await until(()=>D.ev(()=>GR_VOICE.speakers.includes('Eli')),8000),'Dana hears Eli even with no microphone',await D.ev(()=>GR_VOICE.speakers));
 ok(!(await E.ev(()=>GR_VOICE.speakers.includes('Dana'))),'Eli hears nothing from Dana (she has no mic)');

 ok(!errs.length,'no page errors',errs.slice(0,6));
 await b.close();
 console.log(fails?'\n'+fails+' FAILED':'\nall passed');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
