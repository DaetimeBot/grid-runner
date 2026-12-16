/* Latency (2.11): turns are placed where the bike was when the key was pressed, a turn is sent at once, the send rate depends on the arena size,
   the delay between two riders through the real relay, and the Low latency display setting.
   Needs the site running, as for the update banner test:  SITE=http://localhost:8799 node test/latency.cjs   (npm run dev, or wrangler dev --port 8799)
   Needs Playwright (npm i playwright). */
const {chromium}=require('playwright');
const SITE=process.env.SITE||'http://localhost:8799';
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wf=async(page,fn,arg,ms=20000)=>{try{await page.waitForFunction(fn,arg,{timeout:ms});return true}catch(e){return false}};
const median=a=>a.length?a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]:NaN;
async function mk(browser,store){
 const ctx=await browser.newContext({viewport:{width:260,height:160}});const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon|WebSocket|Failed to load resource/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 if(store)await page.addInitScript(s=>{for(const k in s)localStorage.setItem(k,s[k])},store);
 await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto(SITE+'/');await page.waitForTimeout(800);return{page,ctx,errs}}
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const A=await mk(browser),B=await mk(browser);
 for(const x of [A,B]){await x.page.evaluate(()=>{myName='R'+Math.floor(Math.random()*900+100)});}
 ok(await wf(A.page,()=>window.GR_NET&&GR_NET.state==='online'&&room)&&await wf(B.page,()=>window.GR_NET&&GR_NET.state==='online'&&room),'both riders are online on the live site build');
 await Promise.all([A,B].map(x=>x.page.evaluate(()=>{$('go').onclick();applyAI(0)})));
 ok((await Promise.all([A,B].map(x=>wf(x.page,()=>room.peers().filter(p=>p.kind==='viewer').length>=2&&remotes.size>=1)))).every(Boolean),'they see each other in the main arena');

 /* ---------- a turn is placed where the bike was when the key went down ---------- */
 const T=await A.page.evaluate(async()=>{
  const out=[],oc=cornerAdd;let tp=null;cornerAdd=function(c){if(c===P)tp={x:c.p.x,z:c.p.z};return oc.apply(this,arguments)};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
  for(let i=0;i<26;i++){
   if(!P.alive){spawn(P,true);invT=now+5}
   await new Promise(r=>setTimeout(r,230+Math.random()*140));
   if(!P.alive)continue;
   const p0={x:P.p.x,z:P.p.z},v=P.v,lt=last;tp=null;let tN=0;requestAnimationFrame(t=>{tN=t});
   const ev=new KeyboardEvent('keydown',{code:i%2?'KeyA':'KeyD',bubbles:true});window.dispatchEvent(ev);window.dispatchEvent(new KeyboardEvent('keyup',{code:i%2?'KeyA':'KeyD',bubbles:true}));
   for(let k=0;k<8&&!tp;k++)await frame();
   /* the turn can only happen inside the frame that handles it: a key stamped after that frame's own start time turns at the end of it */
   const age=Math.min(ev.timeStamp,tN)-lt;
   if(tp&&age>=0&&age<90)out.push({d:Math.hypot(tp.x-p0.x,tp.z-p0.z),exp:v*age/1000,age})
  }
  cornerAdd=oc;return out});
 const err=T.map(x=>Math.abs(x.d-x.exp));
 console.log('       turn placement: '+T.length+' trials, median travel before the corner '+median(T.map(x=>x.d)).toFixed(2)+' (expected '+median(T.map(x=>x.exp)).toFixed(2)+'), median error '+median(err).toFixed(2));
 ok(T.length>=12,'enough turns were measured',T.length);
 ok(T.filter(x=>x.exp>.4).length>=T.length*.6,'the trials have power: the key usually goes down well after the frame started (before this change the corner would sit at the frame start, 0 units in)',T.map(x=>x.exp.toFixed(1)));
 ok(err.filter(e=>e<.25).length>=T.length*.85&&median(err)<.15,'the corner sits where the bike was at the key press (within 0.25 units; at the frame start it would be off by the whole distance)',err.map(e=>+e.toFixed(2)));

 /* ---------- a turn is sent at once ---------- */
 const U=await A.page.evaluate(async()=>{
  const log=[],op=room.presence;room.presence=function(p,o){log.push({t:performance.now(),u:!!(o&&o.urgent),mc:p.mc?p.mc[0]:null,al:p.me?p.me[4]:null});return op.apply(this,arguments)};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>r())),turns=[];
  for(let i=0;i<10;i++){
   if(!P.alive){spawn(P,true);invT=now+5}
   await new Promise(r=>setTimeout(r,260+Math.random()*100));
   if(!P.alive)continue;
   const n0=log.length,c0=P.tc|0,t0=performance.now();
   window.dispatchEvent(new KeyboardEvent('keydown',{code:i%2?'KeyA':'KeyD',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:i%2?'KeyA':'KeyD',bubbles:true}));
   for(let k=0;k<8&&(P.tc|0)===c0;k++)await frame();
   const s=log.slice(n0).find(x=>x.mc!==null&&x.mc!==c0);
   if(s)turns.push({urgent:s.u,wait:s.t-t0})
  }
  /* send rate with nobody else but one rider, then with 6 others */
  const n1=log.length,t1=performance.now();await new Promise(r=>setTimeout(r,2000));const rate1=(log.length-n1)/((performance.now()-t1)/1000);
  const gaps={};const keep=[...remotes];remotes.clear();for(let n=0;n<=8;n++){remotes.clear();for(let i=0;i<n;i++)remotes.set('x'+i,{});gaps[n]=sendGap()}remotes.clear();for(const [k,v] of keep)remotes.set(k,v);
  /* a crash is sent at once too */
  if(!P.alive){spawn(P,true);invT=now+5}await new Promise(r=>setTimeout(r,200));/* alive, and the alive state has been sent */
  const n2=log.length;P.alive=false;await new Promise(r=>setTimeout(r,160));const crash=log.slice(n2).find(x=>x.al===0);
  room.presence=op;return{turns,rate1,gaps,crashUrgent:crash?crash.u:null,fps:fpsN}});
 ok(U.turns.length>=6&&U.turns.every(x=>x.urgent),'every turn is sent as an urgent update',U.turns);
 ok(median(U.turns.map(x=>x.wait))<60,'and goes out in the frame the turn happens (median '+Math.round(median(U.turns.map(x=>x.wait)))+' ms after the key, one slow test frame at most)',U.turns.map(x=>Math.round(x.wait)));
 ok(U.crashUrgent===true,'a crash is sent as an urgent update');
 ok(Math.abs(U.gaps[0]-.033)<1e-9&&Math.abs(U.gaps[5]-.033)<1e-9&&Math.abs(U.gaps[6]-.05)<1e-9&&Math.abs(U.gaps[8]-.05)<1e-9,'the position goes out every 33 ms with up to 6 riders, every 50 ms with more',U.gaps);
 console.log('       steady send rate in this test browser: '+U.rate1.toFixed(1)+' a second (slow software drawing can lower it)');
 ok(U.rate1>=12&&U.rate1<=40,'the steady send rate is sane',U.rate1);

 /* ---------- the delay between two riders, through the relay ---------- */
 await Promise.all([A,B].map(x=>x.page.evaluate(()=>{if(!P.alive){spawn(P,true)}}))); await sleep(300);
 await B.page.evaluate(()=>{window.__seen={};room.onPeers(ch=>{for(const p of ch.peers){if(p.isMe||!p.presence||!Array.isArray(p.presence.mc))continue;const k=p.peer+':'+p.presence.mc[0];if(!window.__seen[k])window.__seen[k]=performance.timeOrigin+performance.now()}})});
 const E=await A.page.evaluate(async()=>{
  const sent={},c00=P.tc|0,op=room.presence;room.presence=function(p,o){if(p.mc&&p.mc[0]!==undefined&&p.mc[0]!==c00&&!sent[p.mc[0]])sent[p.mc[0]]=performance.timeOrigin+performance.now();return op.apply(this,arguments)};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
  for(let i=0;i<12;i++){
   if(!P.alive){spawn(P,true);invT=now+5}
   await new Promise(r=>setTimeout(r,260+Math.random()*100));
   if(!P.alive)continue;const c0=P.tc|0;
   window.dispatchEvent(new KeyboardEvent('keydown',{code:i%2?'KeyA':'KeyD',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:i%2?'KeyA':'KeyD',bubbles:true}));
   for(let k=0;k<8&&(P.tc|0)===c0;k++)await frame()
  }
  await new Promise(r=>setTimeout(r,300));room.presence=op;return{sent,c00,me:myPeer,rtt:room.rtt,jit:room.jit}});
 const S=await B.page.evaluate(()=>window.__seen);
 const lat=[];for(const k in S){const seq=k.split(':')[1];if(+seq!==E.c00&&E.sent[seq]!==undefined)lat.push(S[k]-E.sent[seq])}
 console.log('       a turn takes '+Math.round(median(lat))+' ms from one browser to the other through the relay ('+lat.map(x=>Math.round(x)).join(', ')+'); ping '+Math.round(E.rtt)+' ms, varies '+Math.round(E.jit||0));
 ok(lat.length>=6,'the other rider received the corners',lat.length);
 ok(median(lat)<40,'a turn reaches the other rider in under 40 ms (relay and browser, same machine)',lat);

 /* ---------- the ping line and the setting ---------- */
 const FP=await A.page.evaluate(async()=>{GFX.fps=true;applyGfx();await new Promise(r=>setTimeout(r,1500));return fpsEl.textContent});
 ok(/FPS, worst frame \d+ ms, ping \d+ ms \(varies \d+\), \d+ updates\/s sent/.test(FP),'the FPS counter shows ping, how much it varies, and the send rate',FP);
 await A.page.evaluate(()=>{GFX.fps=false;applyGfx();toMenu();showSet(true,'display')});
 const set1=await A.page.evaluate(()=>({txt:$('stg').innerText,ll:GFX.ll,want:LLX.want,on:LLX.on}));
 ok(/Low latency display/.test(set1.txt)&&set1.ll===false&&set1.want===false,'Settings has Low latency display, off by default',set1);
 await A.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/Low latency display/.test(r.textContent)).querySelectorAll('button')[0].click()});
 const set2=await A.page.evaluate(()=>({txt:$('stg').innerText,ll:GFX.ll,saved:JSON.parse(localStorage.getItem('gr-gfx')).ll}));
 ok(set2.ll===true&&set2.saved===true&&/Takes effect the next time you open the page/.test(set2.txt),'turning it on is saved and says it applies on the next load',set2);
 await B.ctx.close();
 /* a fresh page with it off: ordinary context; a fresh page with it on: draws normally */
 const OFF=await mk(browser,{'gr-gfx':JSON.stringify({cap:0,q:2,fps:false,ll:false})});
 const off=await OFF.page.evaluate(()=>{const a=R.getContext().getContextAttributes();return{want:LLX.want,on:LLX.on,ds:!!a.desynchronized,glx:!!GLX}});
 ok(off.want===false&&!off.on&&!off.ds&&!off.glx,'with it off the game uses the ordinary canvas',off);
 const ON=await mk(browser,{'gr-gfx':JSON.stringify({cap:0,q:2,fps:false,ll:true})});
 await ON.page.evaluate(()=>{$('go').onclick()});await sleep(1500);
 const on=await ON.page.evaluate(()=>({want:LLX.want,glx:!!GLX,frames:R.info.render.frame,calls:R.info.render.calls,lost:R.getContext().isContextLost()}));
 await sleep(600);
 const on2=await ON.page.evaluate(()=>R.info.render.frame);
 console.log('       low latency context asked for: '+on.glx+', honoured by this browser: '+await ON.page.evaluate(()=>LLX.on));
 ok(on.want&&on.glx&&on2>on.frames&&on.calls>0&&!on.lost,'with it on the game still draws every frame',[on,on2]);
 const errs=[A,OFF,ON].map(x=>x.errs).flat();
 ok(errs.length===0,'no page errors',errs.slice(0,4));
 await browser.close();
 console.log(fails?('\n'+fails+' FAILED'):'\nALL PASSED');process.exit(fails?1:0)})();
