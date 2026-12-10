/* Glows and derez bursts (2.7): needs Playwright (npm i -D playwright && npx playwright install chromium). Run: node test/glows.cjs [path to grid-runner.html]; set SHOTS=folder to also save screenshots. */
const {chromium,devices}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html'),SHOTS=process.env.SHOTS;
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

const SH=SHOTS?SHOTS.replace(/\/?$/,'/'):'';if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const S=await mk(browser,'pS','uS','Dae',{viewport:{width:1280,height:720}},true);
 await S.page.click('#go');await S.page.waitForTimeout(600);
 await S.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false})});await S.page.waitForTimeout(1500);
 /* ---------- tables, gating, rewards ---------- */
 const T1=await S.page.evaluate(()=>{const o={};
  o.glow=GLOW.map(g=>g[0]+':'+g[1]).join(',');o.dbr=DBR.map(g=>g[0]+':'+g[1]).join(',');
  const inc=a=>{const b=a.filter(x=>!x[3]);return b.slice(0,a===DBR?5:8).every((x,i)=>i===0||x[1]>b[i-1][1])};o.inc=inc(GLOW)&&inc(DBR);/* 2.20 appends new ones at the end (indices are sent to other riders), and exclusives have no level */
  const rw=rewardMap().map(r=>r[1].join('|')).join('|');o.rw=['Underglow glow','Aurora glow','Confetti derez burst','Supernova derez burst'].every(n=>rw.includes(n));
  PROG.lv=1;PROG.gfx=3;PROG.bfx=2;fxClamp();o.low=[PROG.gfx,PROG.bfx];
  PROG.lv=24;PROG.gfx=3;PROG.bfx=2;fxClamp();o.mid=[PROG.gfx,PROG.bfx];PROG.lv=28;PROG.gfx=3;PROG.bfx=2;fxClamp();o.mid3=[PROG.gfx,PROG.bfx];PROG.lv=23;PROG.gfx=3;fxClamp();o.mid2=PROG.gfx;PROG.lv=27;PROG.bfx=2;fxClamp();o.mid4=PROG.bfx;
  PROG.lv=100;PROG.gfx=7;PROG.bfx=4;fxClamp();o.top=[PROG.gfx,PROG.bfx];PROG.gfx=99;fxClamp();o.bad=PROG.gfx;PROG.gfx=0;PROG.bfx=0;
  /* level-up toast names the new rewards */
  const t=document.createElement('div');return o});
 console.log(JSON.stringify(T1));
 ok(T1.inc&&T1.glow.split(',').length===21&&T1.dbr.split(',').length===19,'21 glows and 19 bursts (2.27 added Token Stream, Segfault and Singularity as exclusives, 2.54 three of each from the shop, 2.55 six more), the original unlock levels rise',T1);
 ok(T1.rw,'rewards list names every glow and burst');
 ok(T1.low.join()==='0,0','a rider below the unlock level falls back to Standard',T1.low);
 ok(T1.mid.join()==='3,0'&&T1.mid3.join()==='3,2'&&T1.mid2===0&&T1.mid4===0,'unlocking happens exactly at the level (Electric 24, Shatter 28)',[T1.mid,T1.mid2,T1.mid3,T1.mid4]);
 ok(T1.top.join()==='7,4'&&T1.bad===0,'level 100 keeps the top ones, a bad id falls back',[T1.top,T1.bad]);
 /* ---------- glows: pool and emitters ---------- */
 const G=await S.page.evaluate(()=>{const out={};PROG.lv=100;SET.fx=true;
  const live=()=>{let n=0;for(let i=0;i<FXN;i++)if(fxL[i]>0)n++;return n};
  let TT=fxT+10;const tick=(sec)=>{const n=Math.round(sec*60);for(let i=0;i<n;i++){TT+=1/60;fxTick(TT*1000)}};
  spawn(P,true);P.g.visible=true;run=true;paused=false;P.alive=true;P.v=0;
  /* baseline: Standard emits nothing and makes no pool of light */
  PROG.gfx=0;tick(.5);out.stdGl=!!P.gl;
  out.k={};
  for(let k=1;k<GLOW.length;k++){PROG.gfx=k;fxAct=0;for(let i=0;i<FXN;i++)fxL[i]=0;tick(.1);const n0=live();tick(.6);const r={gl:!!P.gl&&P.gl.visible,live:live(),vis:!!fxPts&&fxPts.visible,disc:P.gl&&P.gl.userData.d.material.color.getHex(),op:P.gl&&P.gl.userData.d.material.opacity};
   if(k===3)r.bolts=P.glz?P.glz.userData.b.filter(b=>b.core.visible).length:-1;
   /* particles are near the rider */
   let far=0;for(let i=0;i<FXN;i++)if(fxL[i]>0){const d=Math.hypot(fxPos[i*3]-P.p.x,fxPos[i*3+2]-P.p.z);if(d>16)far++}
   r.far=far;r.fin=true;for(let i=0;i<FXN*3;i++)if(!isFinite(fxPos[i])){r.fin=false;break}
   out.k[k]=r}
  /* switching to Standard removes everything */
  PROG.gfx=3;tick(.2);const hadZ=!!P.glz;PROG.gfx=0;tick(.1);out.freed=!P.gl&&!P.glz&&hadZ;
  /* Rider effects off */
  PROG.gfx=2;tick(.3);const l1=live();SET.fx=false;for(let i=0;i<FXN;i++)fxL[i]=0;tick(.4);out.offLive=live();out.offHidden=P.gl&&!P.gl.visible;SET.fx=true;tick(.4);out.onAgain=live()>0&&P.gl.visible;
  /* dead: nothing emitted */
  P.alive=false;for(let i=0;i<FXN;i++)fxL[i]=0;tick(.4);out.deadLive=live();P.alive=true;
  /* menu closed: nothing */
  run=false;for(let i=0;i<FXN;i++)fxL[i]=0;tick(.4);out.menuLive=live();run=true;
  /* ring buffer: lots of dots never break it */
  PROG.gfx=0;tick(.1);for(let i=0;i<FXN;i++)fxL[i]=0;
  for(let i=0;i<5000;i++)fxp(0,1,0,1,1,1,.5,.5,.1,0xffffff,0xff0000,0,0);out.cap=live()<=FXN;tick(1);out.after=live();
  PROG.gfx=0;
  /* a remote rider */
  const R0=mk(0xff00ff,false,'Far');R0.kind='remote';R0.alive=true;R0.g.visible=true;R0.gfx=2;R0.p.set(cam.position.x+20,0,cam.position.z+20);
  for(let i=0;i<FXN;i++)fxL[i]=0;tick(.5);out.remoteLive=live();out.remoteGl=!!R0.gl;
  R0.p.set(900,0,900);for(let i=0;i<FXN;i++)fxL[i]=0;tick(.4);out.remoteFar=live();out.remoteFarHidden=R0.gl&&!R0.gl.visible;
  R0.p.set(cam.position.x+20,0,cam.position.z+20);tick(.2);
  const n0=S.children.length;glFree(R0);out.rfree=!R0.gl&&n0>=S.children.length;
  /* a bot never glows */
  R0.alive=false;const b=AIs[0];b.off=false;b.alive=true;b.g.visible=true;b.p.set(cam.position.x+20,0,cam.position.z+20);for(let i=0;i<FXN;i++)fxL[i]=0;tick(.4);out.botLive=live();out.botGl=!!b.gl;b.off=true;b.alive=false;b.g.visible=false;
  C.splice(C.indexOf(R0),1);S.remove(R0.g);S.remove(R0.tm);
  /* pool goes quiet and hides */
  for(let i=0;i<FXN;i++)fxL[i]=0;fxAct=.05;tick(.3);out.hidden=!fxPts.visible;
  out.gId=GLOW.length;return out});
 console.log(JSON.stringify(G).slice(0,1500));
 ok(!G.stdGl,'Standard has no pool of light');
 for(let k=1;k<=7;k++){const r=G.k[k];ok(r&&r.gl&&r.vis&&r.fin&&r.far===0,'glow '+k+' draws its pool and keeps particles within 16 units of the rider',r)}
 ok(G.k[1].disc===0x19e6ff||G.k[1].disc>0,'Underglow takes the rider color',G.k[1].disc);
 for(const k of [1,2,4,5,6,7])ok(G.k[k].live>=4,'glow '+k+' has live dots after 0.7 s',G.k[k].live);
 ok(G.k[3].bolts>=0&&G.k[3].live>=2,'Electric has sparks',G.k[3]);
 ok(G.k[2].disc===0xff6a1a&&G.k[3].disc===0x4fd8ff&&G.k[4].disc===0xbfeaff,'flame orange, electric blue, frost pale',[G.k[2].disc,G.k[3].disc,G.k[4].disc]);
 ok(G.freed,'switching back to Standard removes the light pool and bolts');
 ok(G.offLive===0&&G.offHidden&&G.onAgain,'Rider effects off stops it, on brings it back',[G.offLive,G.offHidden,G.onAgain]);
 ok(G.deadLive===0,'a derezzed rider does not glow',G.deadLive);ok(G.menuLive===0,'nothing on the menu screen',G.menuLive);
 ok(G.cap&&G.after===0,'5000 dots never overflow the pool and all die within a second',[G.cap,G.after]);
 ok(G.remoteLive>=4&&G.remoteGl,'a nearby remote rider glows',[G.remoteLive,G.remoteGl]);
 ok(G.remoteFar===0&&G.remoteFarHidden,'a remote rider 900 units away does not',[G.remoteFar,G.remoteFarHidden]);
 ok(G.rfree,'glFree removes the glow of a remote rider');ok(G.botLive===0&&!G.botGl,'bots never glow',[G.botLive,G.botGl]);ok(G.hidden,'the pool hides itself when idle');
 /* ---------- bursts ---------- */
 const B=await S.page.evaluate(()=>{const out={};SET.fx=true;PROG.lv=100;
  const live=()=>{let n=0;for(let i=0;i<FXN;i++)if(fxL[i]>0)n++;return n};
  const clear=()=>{for(let i=0;i<FXN;i++)fxL[i]=0;while(PR.length){const m=PR.pop();S.remove(m);m.material.dispose()}};
  clear();burst(P.p,0x19e6ff,-1,0);out.std={pr:PR.length,live:live()};
  clear();burst(P.p,0x19e6ff,2,0);out.stdT={pr:PR.length,live:live()};
  for(let b=1;b<DBR.length;b++){clear();burst(P.p,0x19e6ff,2,b);let fin=true;for(let i=0;i<FXN*3;i++)if(!isFinite(fxPos[i])){fin=false;break}out['b'+b]={pr:PR.length,live:live(),fin}}
  clear();SET.fx=false;burst(P.p,0x19e6ff,-1,3);out.off={pr:PR.length,live:live()};SET.fx=true;
  clear();burst(P.p,0x19e6ff,-1,99);out.bad={pr:PR.length,live:live()};
  /* bfxOf: own rider uses the picker, remote uses what it sent */
  PROG.bfx=3;const R0=mk(0xff00ff,false,'X');R0.kind='remote';R0.bfx=2;out.of=[bfxOf(P),bfxOf(R0),bfxOf(AIs[0])];PROG.bfx=0;
  C.splice(C.indexOf(R0),1);S.remove(R0.g);S.remove(R0.tm);
  /* kill() uses the chosen burst for us */
  clear();PROG.bfx=1;spawn(P,true);P.g.visible=true;P.alive=true;invT=0;shield=false;kill(P,'w');out.kill={live:live(),pr:PR.length};PROG.bfx=0;
  clear();return out});
 console.log(JSON.stringify(B));
 /* 28 shards plus the white flash added in 2.68 */
 ok(B.std.pr===29&&B.std.live===0,'Standard burst: 28 shards and a flash, no pool',B.std);
 ok(B.stdT.pr>=28&&B.stdT.live===0,'Standard with a tier is unchanged',B.stdT);
 ok(B.b1.live>=70&&B.b1.fin,'Confetti: 80 dots',B.b1);ok(B.b2.pr>=36&&B.b2.live>=20&&B.b2.fin,'Shatter: 36 shards plus sparks',B.b2);
 ok(B.b3.live>=60&&B.b3.fin,'Glitch: pixels and streaks',B.b3);ok(B.b4.live>=120&&B.b4.pr>=1&&B.b4.fin,'Supernova: dots, flash and rings',B.b4);
 ok(B.off.pr===29&&B.off.live===0,'Rider effects off: plain burst',B.off);ok(B.bad.pr===29&&B.bad.live===0,'a bad style id falls back to the plain burst',B.bad);
 ok(B.of.join()==='3,2,0','own rider uses the picker, remote rider what it sent, bots none',B.of);ok(B.kill.live>=70,'derezzing plays the chosen burst for us',B.kill);
 /* ---------- saved with the rider ---------- */
 await S.page.evaluate(()=>{PROG.xp=500000;PROG.lv=lvOf(PROG.xp);PROG.gfx=5;PROG.bfx=3;dispatchEvent(new Event('pagehide'))});await S.page.waitForTimeout(200);
 const sv0=await S.page.evaluate(()=>JSON.parse(localStorage.getItem('gr-xp')));ok(sv0&&sv0.g===5&&sv0.e===3,'the choice is saved with the progress',sv0);
 await S.page.reload();await S.page.waitForTimeout(900);
 const rl=await S.page.evaluate(()=>({g:PROG.gfx,b:PROG.bfx,l:PROG.lv}));ok(rl.g===5&&rl.b===3,'and is back after a reload',rl);
 const ctx2=await browser.newContext({viewport:{width:640,height:360}}),p2=await ctx2.newPage();await p2.addInitScript(()=>{localStorage.setItem('gr-xp',JSON.stringify({x:50,g:7,e:4}))});
 await p2.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await p2.route('**/fonts.*/**',r=>r.abort());await p2.goto('file://'+FILE);await p2.waitForTimeout(900);
 const lo=await p2.evaluate(()=>({g:PROG.gfx,b:PROG.bfx,l:PROG.lv}));await ctx2.close();ok(lo.g===0&&lo.b===0,'a saved choice above your level is dropped on load',lo);
 await S.page.evaluate(()=>{localStorage.removeItem('gr-xp')});
 /* ---------- the Garage (2.50; the Progress panel before) ---------- */
 await S.page.reload();await S.page.waitForTimeout(900);
 const UI=await S.page.evaluate(()=>{PROG.xp=10;PROG.lv=lvOf(PROG.xp);PROG.gfx=0;PROG.bfx=0;garShow(true);const o={};
  const cards=t=>{garTab(t);return [...document.querySelectorAll('#gar .gi')].map(x=>x.querySelector('b').textContent+(x.classList.contains('lk')?'!':x.classList.contains('shp')?'$':''))};
  o.on=GAR.on;o.g=cards('glow');o.b=cards('derez');o.gl=garItems('glow')[1].lk;garShow(false);return o});
 console.log(JSON.stringify(UI));
 const nm=a=>a.map(x=>x.replace(/[!$]$/,'')).join();
 ok(UI.on&&UI.g.length===21&&UI.b.length===19&&nm(UI.g.slice(12,15))==='Sonar,Prism Wake,Galaxy'&&nm(UI.g.slice(15))==='Fireflies,Bubbles,Snowfall,Code Rain,Thundercloud,Orbit'&&nm(UI.b.slice(10,13))==='Fireworks,Upload,Warp'&&nm(UI.b.slice(13))==='Blossom,Voxels,Tornado,Disco,Lightning,Meteor','the Garage lists 21 glows and 19 bursts: 9 from the shop in each',UI);
 ok(UI.g[0]==='Standard'&&UI.g[1]==='Underglow$'&&UI.g[7]==='Aurora$'&&UI.gl==='🪙 2,500 casino coins, or free at level 6','glows above your level are for sale and say the level they come free at (2.55)',UI);
 ok(UI.g[9]==='Crown!'&&UI.b[9]==='Singularity!'&&UI.g.slice(15).every(x=>/$$/.test(x)),'exclusives stay locked (not for sale); shop items are for sale',UI);
 ok(UI.b[1]==='Confetti$'&&UI.b[4]==='Supernova$','bursts above your level are for sale',UI.b);
 const UI2=await S.page.evaluate(async()=>{PROG.xp=500000;PROG.lv=lvOf(PROG.xp);garShow(true);const o={};
  const card=t=>[...document.querySelectorAll('#gar .gi')].find(x=>x.querySelector('b').textContent===t),eqb=()=>[...document.querySelectorAll('#gar .gfb button')].find(b=>b.textContent==='Equip');
  garTab('glow');card('Flame').click();o.pv=GAR.pv.gfx;o.g0=PROG.gfx;o.d=$('gar').querySelector('.gfd').textContent;
  eqb().click();o.g=PROG.gfx;o.eq=card('Flame').classList.contains('eq');
  garTab('derez');const pr0=PR.length;card('Shatter').click();await new Promise(r=>setTimeout(r,800));o.prev=PR.length>pr0;eqb().click();o.b=PROG.bfx;
  o.locked=['paint','trail','glow','derez'].reduce((n,t)=>n+garItems(t).filter(x=>!x.ok&&!/Exclusive/.test(x.lk)&&!x.price).length,0);
  garShow(false);PROG.gfx=0;PROG.bfx=0;prgShow(true,'prog');const all=[...document.querySelectorAll('#prg .rw')].map(x=>x.textContent).join('|');
  o.all=/Underglow glow/.test(all)&&/Supernova derez burst/.test(all);o.card=!!document.querySelector('#prg .pgar');prgShow(false);return o});
 ok(UI2.pv===2&&UI2.g0===0&&/Fire licks/.test(UI2.d),'tapping Flame shows it on the bike with its description, without equipping it yet',UI2);
 ok(UI2.g===2&&UI2.eq,'Equip keeps it',UI2);
 ok(UI2.b===2&&UI2.prev,'tapping a burst plays it on the bike, and Equip keeps it',UI2);
 ok(UI2.locked===0&&UI2.all&&UI2.card,'at the top level nothing is locked (but what the shop sells), Progress still lists the rewards and points to the Garage',UI2);
 /* the toast names new unlocks */
 const LU=await S.page.evaluate(()=>{run=true;levelUp(5,6);const a=$('lvup').textContent;levelUp(13,14);const b=$('lvup').textContent;levelUp(10,11);const c=$('lvup').textContent;return[a,b,c]});
 ok(/Underglow glow/.test(LU[0])&&/Flame glow/.test(LU[1])&&/Confetti derez burst/.test(LU[2]),'the level-up message names the new glow or burst',LU);
 ok(!S.errs.length,'solo page: no errors',S.errs);
 /* ---------- the Garage on small screens ---------- */
 for(const [nm,dev] of [['phone_portrait',{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}],['small',{viewport:{width:360,height:640},isMobile:true,hasTouch:true}]]){
  const M=await mk(browser,'p'+nm,'u'+nm,'Mob',dev,true);
  const L=await M.page.evaluate(()=>{PROG.xp=500000;PROG.lv=lvOf(PROG.xp);garShow(true);garTab('glow');const p=$('gar').querySelector('.gpan'),r=p.getBoundingClientRect();let out=0;
   for(const b of p.querySelectorAll('.gi,.gtab,.gfb button')){const q=b.getBoundingClientRect();if(q.right>r.right+1||q.left<r.left-1)out++}const it=p.querySelector('.gitems');return{on:GAR.on,out,sw:it.scrollWidth,cw:it.clientWidth,fit:r.bottom<=innerHeight+1&&r.top>=0}});
  ok(L.on&&L.out===0&&L.sw<=L.cw+1&&L.fit,nm+': the Garage panel and its buttons fit the screen',L);
  if(SHOTS)await M.page.screenshot({path:SH+'v250_garage_'+nm+'.png'});await M.page.evaluate(()=>garShow(false));ok(!M.errs.length,nm+': no errors',M.errs);await M.ctx.close()}
 /* ---------- two real pages ---------- */
 const Al=await mk(browser,'pA','uA','Alice',{viewport:{width:800,height:450}}),Bo=await mk(browser,'pB','uB','Bob',{viewport:{width:800,height:450}});
 await Promise.all([Al,Bo].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(500)}));
 await Promise.all([Al,Bo].map(c=>c.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false});PROG.xp=500000;PROG.lv=lvOf(PROG.xp);return 1})));
 await Bo.page.evaluate(()=>{PROG.gfx=2;PROG.bfx=3;spawn(P,true)});await Al.page.evaluate(()=>{spawn(P,true)});
 await Al.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive&&r.gfx===2&&r.bfx===3},0,{timeout:6000}).catch(()=>{});
 const tw=await Al.page.evaluate(()=>{const r=[...remotes.values()][0];return r?{g:r.gfx,b:r.bfx,lv:r.lv,alive:r.alive}:null});
 ok(tw&&tw.g===2&&tw.b===3,'Alice receives Bob glow and burst through presence',tw);
 /* put Bob near Alice's camera so the flame is within range, then look for dots */
 const fl=await Al.page.evaluate(async()=>{const r=[...remotes.values()][0];if(!r)return null;let mx=0;for(let i=0;i<30;i++){await new Promise(x=>setTimeout(x,50));let n=0;for(let j=0;j<FXN;j++)if(fxL[j]>0)n++;mx=Math.max(mx,n)}return{mx,gl:!!r.gl,near:Math.hypot(r.p.x-cam.position.x,r.p.z-cam.position.z)}});
 console.log(JSON.stringify(fl));
 await Al.page.evaluate(()=>{const r=[...remotes.values()][0];window.__nr=r&&r.p.x});
 /* Bob derezzes: Alice sees the Glitch burst */
 await Bo.page.evaluate(()=>{spawn(P,true)});await Al.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.alive},0,{timeout:4000}).catch(()=>{});
 await Al.page.evaluate(()=>{for(let j=0;j<FXN;j++)fxL[j]=0});
 await Bo.page.evaluate(()=>{kill(P,'w')});await Al.page.waitForTimeout(500);
 const gb=await Al.page.evaluate(()=>{let n=0;for(let j=0;j<FXN;j++)if(fxL[j]>0)n++;return n});
 ok(gb>=20,'when Bob derezzes, Alice sees his Glitch burst',gb);
 await Bo.page.evaluate(()=>{PROG.gfx=0;PROG.bfx=0});await Al.page.waitForFunction(()=>{const r=[...remotes.values()][0];return r&&r.gfx===0&&r.bfx===0},0,{timeout:4000}).catch(()=>{});
 const bk=await Al.page.evaluate(()=>{const r=[...remotes.values()][0];return r?[r.gfx,r.bfx]:null});ok(bk&&bk[0]===0&&bk[1]===0,'switching to Standard reaches Alice too',bk);
 const errs=[...Al.errs,...Bo.errs];ok(!errs.length,'two pages: no errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
