/* Voice chat test, two riders. Needs Playwright with Chromium (it uses Chromium's fake microphones, so no real microphone is needed).
   Start the site first (npm run dev), then:   SITE=http://localhost:8787 node test/voice.cjs
   Checks: turning voice on in Settings, the mic picker and level meter, a direct connection, hearing each other, volume and muffling by
   distance, left and right against the real camera, V and the Mic button, muting a rider, leaving and returning, switching microphone. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
const OUT=require('os').tmpdir();
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns'];
const errs=[];
async function until(f,ms=8000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
async function rider(b,name,opts,init){const ctx=await b.newContext(Object.assign({viewport:{width:960,height:600},permissions:['microphone']},opts||{}));
 await ctx.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n)}catch(e){}},name);
 if(init)await ctx.addInitScript(init);
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push(name+': '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text())});
 await page.goto(BASE+'/');return{name,ctx,page,ev:(f,a)=>page.evaluate(f,a)}}
/* hold riders at chosen spots: the game's call into voice gets our listener position/heading and remote positions instead */
const PATCH=()=>{window.__pos={me:{x:0,z:0,va:0},o:{x:60,z:0}};const t0=GR_VOICE.tick;GR_VOICE.tick=function(o){const q=window.__pos,m=new Map();o.remotes.forEach((c,k)=>m.set(k,Object.assign(Object.create(c),{p:{x:q.o.x,z:q.o.z}})));return t0.call(this,Object.assign({},o,{x:q.me.x,z:q.me.z,va:q.me.va,remotes:m}))}};
const OFF=()=>{try{if(!localStorage.getItem('gr-voice'))localStorage.setItem('gr-voice','{"on":0,"live":1,"lc":1}')}catch(e){}}; /* voice is on by default since 2.19, so this test starts from a rider who had it off (and who opened their mic before: since 2.66.6 it starts muted, and a muted mic is not asked for) */
const dbg=r=>r.ev(()=>GR_VOICE.debug());
const peer=async r=>(await dbg(r)).peers[0]||null;

(async()=>{const b=await chromium.launch({args:ARGS});
 console.log('== settings: turn voice on');
 const A=await rider(b,'Alice',null,OFF),B=await rider(b,'Bobby',null,OFF);
 for(const r of [A,B]){
  ok(await r.ev(()=>!!window.GR_VOICE&&GR_VOICE.supported),r.name+': voice is supported here');
  ok(await r.ev(()=>$('micb').style.display==='none'),r.name+': no mic button while voice is off');
  await r.page.click('#stgm');
  await r.page.click('#stg [data-panel="audio"]');
  ok(await r.ev(()=>[...document.querySelectorAll('#stg h2')].some(h=>h.textContent==='Voice chat')&&!document.getElementById('vsel')),r.name+': Settings has a Voice chat section, device picker hidden while off');
  await r.page.click('#stg .sr:has(.sl:text-is("Voice chat")) button:text-is("On")');
  ok(await until(()=>r.ev(()=>GR_VOICE.cfg.on===1&&GR_VOICE.debug().tracks[0]==='live'),4000),r.name+': switching on asks for the mic and gets it',await dbg(r));
  ok(await until(()=>r.ev(()=>!!document.getElementById('vsel')&&document.getElementById('vsel').options.length>1),4000),r.name+': the mic picker lists the devices',await r.ev(()=>[...(document.getElementById('vsel')||{options:[]}).options].map(o=>o.textContent)));
  const lv=[];for(let i=0;i<40;i++){lv.push(await r.ev(()=>parseFloat(document.getElementById('vlev').style.width)||0));await sleep(100)}
  ok(Math.max(...lv)>3,r.name+': the level meter moves with the (fake) microphone',Math.max(...lv));
  await r.page.click('#stgx');
  ok(await until(()=>r.ev(()=>GR_VOICE.debug().tracks.length===0),3000),r.name+': closing Settings releases the mic again (voice is only live while riding)',await dbg(r));
 }
 console.log('== riding: connect');
 for(const r of [A,B])await r.ev(PATCH);
 for(const r of [A,B])await r.page.click('#go');
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>remotes.size)))).every(n=>n===1),10000),'both riders see each other');
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>[...remotes.values()].every(c=>c.vc===1))))).every(Boolean),4000),'each sees the other has voice on');
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===1),15000),'a direct audio connection is made both ways',[await dbg(A),await dbg(B)]);
 let da=await dbg(A),db=await dbg(B);
 ok(da.peers.length===1&&db.peers.length===1&&(da.peers[0].role==='o')!==(db.peers[0].role==='o'),'one side offers, the other answers',[da.peers[0].role,db.peers[0].role]);
 ok(await A.ev(()=>$('micb').style.display==='block'&&/Mic open|Talking/.test($('micb').textContent)),'the HUD shows "Mic open" (or "Talking" while the fake mic beeps)',await A.ev(()=>$('micb').textContent));
 ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')),8000),'Alice hears Bobby (the fake mic beeps reach her speaking detector)',await A.ev(()=>GR_VOICE.speakers));
 ok(await until(()=>A.ev(()=>[...document.querySelectorAll('#vox .vx')].some(e=>e.textContent==='Bobby')),3000),'and the speaking list shows Bobby',await A.ev(()=>$('vox').textContent));
 await A.page.screenshot({path:OUT+'/gr-voice_hud.png'});

 console.log('== distance: volume and muffling');
 const gains={};
 for(const d of [20,100,170,250]){await A.ev(d=>{__pos.o.x=d},d);await sleep(700);const p=await peer(A);gains[d]=p;}
 console.log('   ',Object.entries(gains).map(([d,p])=>d+'u: gain '+(+p.gain).toFixed(2)+' lowpass '+p.lp).join(' | '));
 ok(gains[20].gain>.97&&gains[100].gain>.28&&gains[100].gain<.42&&gains[170].gain<.02&&gains[250].gain===0,'volume: full when close, about 35% at 100 units, about silent at the edge, zero beyond',Object.fromEntries(Object.entries(gains).map(([d,p])=>[d,+p.gain.toFixed(3)])));
 ok(gains[20].lp>15000&&gains[100].lp<gains[20].lp&&gains[170].lp<gains[100].lp&&gains[250].lp<1000,'far voices are muffled',Object.fromEntries(Object.entries(gains).map(([d,p])=>[d,p.lp])));
 ok((await dbg(A)).peers[0].up,'a rider just outside hearing range stays connected (so walking up to them is instant)');
 ok(!(await A.ev(()=>GR_VOICE.speakers.includes('Bobby'))),'somebody too far away is not listed as speaking');

 console.log('== left and right');
 await A.ev(()=>{__pos.me={x:0,z:0,va:0};__pos.o={x:60,z:0}});await sleep(600);
 let pn=(await peer(A)).pan;
 await A.ev(()=>{__pos.o={x:-60,z:0}});await sleep(600);const pn2=(await peer(A)).pan;
 await A.ev(()=>{__pos.o={x:0,z:60}});await sleep(600);const pn3=(await peer(A)).pan;
 await A.ev(()=>{__pos.me.va=Math.PI/2;__pos.o={x:0,z:-60}});await sleep(600);const pn4=(await peer(A)).pan;
 await A.ev(()=>{__pos.me.va=Math.PI/2;__pos.o={x:0,z:60}});await sleep(600);const pn5=(await peer(A)).pan;
 console.log('   pan: +x@va0',pn.toFixed(2),'-x@va0',pn2.toFixed(2),'ahead',pn3.toFixed(2),'-z@va90',pn4.toFixed(2),'+z@va90',pn5.toFixed(2));
 ok(pn<-.5&&pn2>.5&&Math.abs(pn3)<.1&&pn4<-.5&&pn5>.5,'a rider on your left is heard in the left ear, right in the right, ahead in the middle, and turning moves it',[pn,pn2,pn3,pn4,pn5]);
 /* the same rule checked against the real camera: whatever side the screen shows a rider on, the sound is on that side */
 const cam=await A.ev(()=>{const out=[];const cd=new THREE.Vector3();cam.getWorldDirection(cd);const va=Math.atan2(cd.x,cd.z);
  for(const [dx,dz] of [[60,0],[-60,0],[0,60],[40,40],[-40,40]]){const v=new THREE.Vector3(P.p.x+dx,1,P.p.z+dz).project(cam);const lt=dx*Math.cos(va)-dz*Math.sin(va),d=Math.hypot(dx,dz);const pan=-lt/d*Math.min(1,d/30)*.85;out.push({dx,dz,screen:+v.x.toFixed(2),pan:+pan.toFixed(2),behind:v.z>1})}return{va:+va.toFixed(2),out}});
 console.log('   camera check',JSON.stringify(cam));
 ok(cam.out.length>0&&cam.out.filter(o=>!o.behind&&Math.abs(o.screen)>.05).every(o=>Math.sign(o.screen)===Math.sign(o.pan)),'the pan rule matches what the real camera shows on screen',cam);
 await A.ev(()=>{__pos.me={x:0,z:0,va:0};__pos.o={x:30,z:0}});await sleep(500);

 console.log('== mic mute (V key and button)');
 ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')),6000),'Alice hears Bobby again at 30 units');
 await B.page.keyboard.press('KeyV');
 ok(await until(()=>B.ev(()=>GR_VOICE.cfg.live===0&&/muted/i.test($('micb').textContent)),2000),'V mutes Bobby\'s mic; the HUD says Mic muted (V)',await B.ev(()=>$('micb').textContent));
 ok(await until(()=>A.ev(()=>!GR_VOICE.speakers.includes('Bobby')),4000),'Alice stops hearing Bobby');
 ok(!(await dbg(B)).peers[0].sending,'and nothing is being sent while muted');
 await B.page.click('#micb');
 ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')),6000),'the mic button unmutes; Alice hears him again (no new connection was needed)',await dbg(A));
 ok((await dbg(A)).peers[0].up,'still the same connection');

 console.log('== mute a rider from the leaderboard / pause menu list');
 const bBy=await A.ev(()=>[...remotes.values()][0].by);
 await A.ev(b=>{muted.add(b)},bBy);
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===0),5000),'muting Bobby ends the connection on both sides',[await dbg(A),await dbg(B)]);
 await sleep(11000);
 ok((await dbg(A)).peers.every(p=>!p.up)&&(await dbg(B)).peers.every(p=>!p.up),'and they do not reconnect while muted',[(await dbg(A)).peers,(await dbg(B)).peers]);
 await A.ev(b=>{muted.delete(b)},bBy);
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===1),25000),'unmuting lets them connect again',[await dbg(A),await dbg(B)]);

 console.log('== walking out of range and back');
 await A.ev(()=>{__pos.o={x:420,z:0}});
 ok(await until(async()=>(await A.ev(()=>GR_VOICE.connected()))===0,9000),'far beyond range the connection is dropped after a few seconds');
 await A.ev(()=>{__pos.o={x:80,z:0}});
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===1),25000),'coming back into range connects again',[await dbg(A),await dbg(B)]);

 console.log('== switching microphone');
 await A.page.click('#micb');await A.page.click('#micb');
 await B.page.click('#pzb');await B.page.click('.pzc .lbtn:text-is("Settings")');
 await B.page.click('#stg [data-panel="audio"]');
 const devs=await B.ev(()=>[...document.getElementById('vsel').options].map(o=>[o.value,o.textContent]));
 console.log('   devices:',JSON.stringify(devs));
 const before=(await dbg(B)).device;
 const other=devs.find(d=>d[0]&&d[0]!==before);
 if(other){await B.page.selectOption('#vsel',other[0]);
  ok(await until(()=>B.ev(o=>GR_VOICE.debug().device===o&&GR_VOICE.cfg.mic===o,other[0]),4000),'picking another microphone switches to it',[before,(await dbg(B)).device,other]);
  ok(await until(()=>A.ev(()=>GR_VOICE.speakers.includes('Bobby')),8000),'the other rider still hears him on the new mic');
  ok((await dbg(B)).peers[0].up,'without reconnecting');
 }else console.log('   (only one fake device, skipped)');
 await B.page.screenshot({path:OUT+'/gr-voice_settings.png'});
 await B.page.click('#stgx');

 console.log('== leaving releases everything');
 await B.ev(()=>toMenu());
 ok(await until(()=>B.ev(()=>!GR_VOICE.active()&&GR_VOICE.debug().tracks.length===0&&GR_VOICE.debug().peers.length===0),3000),'back at the menu the mic is released and all connections are closed',await dbg(B));
 ok(await until(()=>A.ev(()=>GR_VOICE.connected()===0),5000),'the other rider\'s connection ends too');
 ok(await B.ev(()=>$('micb').style.display==='none'),'no mic button on the menu');

 console.log('== a reconnect after a lost line');
 /* the "Rewards earned" box from the ride is up on the menu; one click on Play closes it and rides (2.66.7) */
 await B.page.click('#go');
 ok(await until(async()=>(await Promise.all([A,B].map(r=>r.ev(()=>GR_VOICE.connected())))).every(n=>n===1),20000),'riding again reconnects',[await dbg(A),await dbg(B)]);
 await b.close();
 console.log(errs.length?'ERRORS:\n'+errs.slice(0,8).join('\n'):'no page errors');
 console.log(fails?'\nFAILED '+fails:'\nALL PASSED');process.exit(fails?1:0)})();
