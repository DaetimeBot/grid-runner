/* Two real pages joined through a relay that delays every presence update by DELAY ms; pingMs() reports the matching ping.
   Riders cross each other's path with a chosen gap. Expectation: with the fix the LATER rider dies when the gap is shorter than the delay;
   without it nobody dies; riders who clearly passed first never die.
   Needs Playwright: npm i -D playwright && npx playwright install chromium. Run: node test/lagcomp-net.cjs [path to grid-runner.html] */
const {chromium}=require('playwright');const fs=require('fs');
const path=require('path');const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
const DELAY=+process.env.DELAY||100;
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(x!==undefined?'  '+JSON.stringify(x):''));if(!c)fails++};
const peers=new Map();
function pushList(){const list=[...peers].map(([peer,p])=>({peer,by:p.by,presence:JSON.parse(JSON.stringify(p.presence))}));
 for(const p of peers.values())setTimeout(()=>p.page.evaluate(l=>window.__peersUpdate&&window.__peersUpdate(l),list).catch(()=>{}),DELAY)}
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
async function mkClient(browser,peer,by,name){
 const ctx=await browser.newContext({viewport:{width:480,height:270}});const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.addInitScript('window.__ME='+JSON.stringify({peer,by,name})+';');
 await page.exposeFunction('__bus',(kind,payload)=>{const me=peers.get(peer);if(!me)return;if(kind==='presence'){Object.assign(me.presence,payload);pushList()}else relayEmit(peer,payload[0],payload[1])});
 await page.addInitScript(INIT);
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(500);
 peers.set(peer,{page,by,presence:{}});
 await page.evaluate(([n,d])=>{myName=n;pingMs=()=>d},[name,DELAY]);
 return {page,ctx,errs,peer,name}}
const ev=(c,f,a)=>c.page.evaluate(f,a);
const until=async(c,f,a,ms=6000)=>{try{await c.page.waitForFunction(f,a,{timeout:ms,polling:50});return true}catch(e){return false}};
const prep=c=>ev(c,()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false;clearTrail(a)});window.__deaths=[];window.__log=[];
 const _k=window.kill;window.kill=function(c,by){if(c.isP)window.__deaths.push([by==='w'?'w':(by&&(by.nm||by.name)||'?'),Date.now()]);return _k.apply(this,arguments)};
 (function f(){window.__log.push([Date.now(),P.p.x,P.p.z,P.alive?1:0]);requestAnimationFrame(f)})();window.__seen=[];const _a=window.addPt;window.addPt=function(c,x,z){if(c.kind==='remote')window.__seen.push([Date.now(),x===undefined?c.p.x:x,z===undefined?c.p.z:z]);return _a.apply(this,arguments)};return true});
const park=c=>ev(c,()=>{P.alive=false;P.g.visible=false;clearPts(P);P.geo.setDrawRange(0,0);P.t=1e9;return true});
const findClear=c=>ev(c,()=>{const rectFree=(x0,x1,z0,z1)=>{for(let cx=Math.floor(x0/CH)-1;cx<=Math.ceil(x1/CH)+1;cx++)for(let cz=Math.floor(z0/CH)-1;cz<=Math.ceil(z1/CH)+1;cz++){const t=tw(cx,cz);if(t&&t.x+t.s/2+10>x0&&t.x-t.s/2-10<x1&&t.z+t.s/2+10>z0&&t.z-t.s/2-10<z1)return false}return true};
 let box=null;for(const ox of [0,-70,70,-140,140,-210,210,-280])for(const oz of [0,-70,70,-140,140,-210,210,-280]){if(!box&&rectFree(ox-120,ox+30,oz-130,oz+40))box=[ox,oz]}return{box}});
/* schedule a ride start inside the page at an absolute wall-clock time */
const rideAt=(c,at,x,z,a,lagc)=>ev(c,([at,x,z,a,lagc])=>{LAGC=lagc;setTimeout(()=>{P.p.set(x,0,z);P.a=a;P.va=a;P.v=62;P.alive=true;P.t=0;$('msg').textContent='';P.g.visible=true;P.g.position.copy(P.p);P.g.rotation.y=a;clearPts(P);P.geo.setDrawRange(0,0);invT=0;turnQ.length=0;keys.Boost=0;PH.length=0},Math.max(0,at-Date.now()));return true},[at,x,z,a,lagc]);
/* time at which a logged path crossed a coordinate */
const cross=(log,axis,v)=>{for(let i=1;i<log.length;i++){const a=log[i-1],b=log[i];if(!a[3]||!b[3])continue;const p0=a[axis],p1=b[axis];if((p0-v)*(p1-v)<=0&&p0!==p1)return a[0]+(b[0]-a[0])*(v-p0)/(p1-p0)}return null};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const A=await mkClient(browser,'pA','uA','Alice'),B=await mkClient(browser,'pB','uB','Bob');
 await Promise.all([A,B].map(async c=>{await c.page.click('#go');await c.page.waitForTimeout(400)}));await Promise.all([prep(A),prep(B)]);await A.page.waitForTimeout(1500);
 const fps=await ev(A,()=>new Promise(r=>{let n=0;const t0=performance.now();(function f(){n++;if(performance.now()-t0>1000)r(n);else requestAnimationFrame(f)})()}));console.log('page A frames per second:',fps);
 const [ox,oz]=(await findClear(A)).box;const Zc=oz-20;
 const trials=process.env.DIAG?[[0,false],[+40,false],[-40,false],[+90,false],[-90,false]]:[[+70,true],[-70,true],[+100,true],[-100,true],[+140,true],[-140,true],[+70,false],[-70,false],[+100,false],[+300,true],[-300,true]];
 const res=[];
 for(let it=0;it<trials.length;it++){const [nom,lagc]=trials[it];
  await Promise.all([park(A),park(B)]);
  await until(A,()=>[...remotes.values()].every(r=>!r.alive||r.pts.length<3),0,4000);await A.page.waitForTimeout(500);
  await Promise.all([ev(A,()=>{__deaths.length=0;__log.length=0;__seen.length=0}),ev(B,()=>{__deaths.length=0;__log.length=0;__seen.length=0})]);
  const at=Date.now()+700;/* K=Alice drives +z along x=ox; V=Bob drives +x along z=Zc; Bob starts nom ms later */
  await Promise.all([rideAt(A,at,ox,Zc-80,0,lagc),rideAt(B,at+nom,ox-80,Zc,Math.PI/2,lagc)]);
  await A.page.waitForTimeout(2600);
  const [la,lb,da,db,sa,sb]=await Promise.all([ev(A,()=>__log),ev(B,()=>__log),ev(A,()=>__deaths),ev(B,()=>__deaths),ev(A,()=>__seen),ev(B,()=>__seen)]);
  const tA=cross(la,2,Zc),tB=cross(lb,1,ox);const gap=tA&&tB?Math.round(tB-tA):null;/* >0: Bob (V) crossed later than Alice */
  const near=(sn,x,z)=>{const q=sn.find(p=>Math.hypot(p[1]-x,p[2]-z)<1.6);return q?q[0]:null};const seenB=near(sb,ox,Zc),seenA=near(sa,ox,Zc);/* when each page first drew the other's wall at the crossing */
  const dvB=seenB&&tA?Math.round(seenB-tA):null,dvA=seenA&&tB?Math.round(seenA-tB):null;const r={nom,lagc,gap,dvis:[dvB,dvA],aliceDied:da.map(d=>d[0]),bobDied:db.map(d=>d[0])};res.push(r);console.log(JSON.stringify(r));
  await ev(A,()=>{window.__deaths.length=0});await ev(B,()=>{window.__deaths.length=0})}
 await Promise.all([park(A),park(B)]);
 /* judge by the MEASURED gap, since frame timing moves it around */
 const later=r=>r.gap>0?'bobDied':'aliceDied',earlier=r=>r.gap>0?'aliceDied':'bobDied';
 for(const r of res){if(r.gap===null){/* the later rider hit the visible wall before finishing the crossing, so there is no crossing time to measure */
   const L=r.nom>0?r.bobDied:r.aliceDied,E=r.nom>0?r.aliceDied:r.bobDied;ok(Math.abs(r.nom)>=60&&r.lagc&&L.length===1&&E.length===0,'nominal gap '+r.nom+' ms (clear pass): only the later rider dies, the normal way',r);continue}
  const g=Math.abs(r.gap),L=r[later(r)],E=r[earlier(r)],tag=`gap ${r.gap>0?'+':''}${r.gap} ms (later rider ${r.gap>0?'Bob':'Alice'}), fix ${r.lagc?'on':'off'}`;
  if(g>=DELAY+150){ok(E.length===0&&L.length===1,tag+': clear pass, only the later rider dies the normal way',r)}
  else if(g>=60&&g<=150){if(r.lagc)ok(L.length===1&&E.length===0,tag+': later rider dies, earlier one lives',r);else ok(L.length===0&&E.length===0,tag+': control, nobody dies without the fix (the bug)',r)}
  else console.log('  (skipped, gap in the grey zone):',tag)}

 /* 2.11.1: another rider's wall and bike reach your screen sooner (the glide is about 0.033 s, it was 0.07 s), so a wall is drawn about DELAY+25 ms after it was laid, not DELAY+70 ms */
 {const v=res.flatMap(r=>r.dvis).filter(x=>x>0).sort((x,y)=>x-y),m=v[Math.floor(v.length/2)];ok(v.length>=8&&m<=DELAY+50,'a rider\'s wall is drawn about '+m+' ms after it was laid (network delay '+DELAY+' ms)',v)}
 /* near misses must never kill: riders in neighbouring lanes (3.5 units apart), same way and head-on */
 for(const [label,bz,ba,dx] of [['side by side, same way',oz-110,0,3.5],['passing head-on in neighbouring lanes',oz+20,Math.PI,3.5]]){
  await Promise.all([park(A),park(B)]);await until(A,()=>[...remotes.values()].every(r=>!r.alive||r.pts.length<3),0,4000);await A.page.waitForTimeout(500);
  await Promise.all([ev(A,()=>{__deaths.length=0}),ev(B,()=>{__deaths.length=0})]);
  const at=Date.now()+700;await Promise.all([rideAt(A,at,ox,oz-110,0,true),rideAt(B,at,ox+dx,bz,ba,true)]);await A.page.waitForTimeout(2300);
  const [da,db]=await Promise.all([ev(A,()=>__deaths),ev(B,()=>__deaths)]);
  const alive=await Promise.all([ev(A,()=>P.alive),ev(B,()=>P.alive)]);
  ok(!da.length&&!db.length&&alive[0]&&alive[1],label+': nobody dies',{da,db,alive})}
 const errs=[...A.errs,...B.errs];ok(!errs.length,'no page errors',errs);
 await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
