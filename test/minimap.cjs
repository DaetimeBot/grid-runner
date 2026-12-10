/* Minimap options (2.9, PC; Auto size and bigger markers on small maps in 2.71): size, corner and range settings, how the layout makes room for the map, the heading-up drawing, and the hidden-by-default far towers. Run: node test/minimap.cjs [path to grid-runner.html].  Needs Playwright (npm i -D playwright && npx playwright install chromium). Set SHOTS=folder to also save screenshots. */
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
const SH=process.env.SHOTS?process.env.SHOTS+'/':null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const rect=(page,sel)=>page.evaluate(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return cs.display==='none'||!r.width?null:{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}},sel);
 const hit=(a,b)=>a&&b&&a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
 const ride=async(vw,vh,dpr,name)=>{const S=await mk(browser,'p'+name,'u'+name,'Dae',{viewport:{width:vw,height:vh},deviceScaleFactor:dpr},true);
  await S.page.click('#go');await S.page.waitForTimeout(900);
  await S.page.evaluate(()=>{AIs.forEach(a=>{a.off=true;a.alive=false;a.g.visible=false})});return S};
 /* ---------- default ---------- */
 const S=await ride(1280,720,1,'a');
 const d0=await S.page.evaluate(()=>({cls:document.body.className,w:$('mm').clientWidth,cw:$('mm').width,k:mmK,rng:RNG,set:[SET.mms,SET.mmz,SET.mmp]}));
 ok(d0.w===150&&/mmsz/.test(d0.cls)&&!/mmr/.test(d0.cls)&&d0.cw===300&&d0.rng===170&&d0.set.join()==='4,1,0','default (2.71): Auto, 150 px on a 1280x720 window, 300 px canvas, range 170, left corner',d0);
 /* ---------- Auto: a fifth of the window's height, 150 to 300 px, at most 36% of the width; it follows the window ---------- */
 for(const [vw,vh,want] of [[1920,1080,216],[2560,1440,288],[3840,2160,300],[1024,600,150],[600,900,180],[500,900,180],[400,900,144]]){
  await S.page.setViewportSize({width:vw,height:vh});await S.page.waitForTimeout(150);
  const a=await S.page.evaluate(()=>({w:$('mm').clientWidth,h:$('mm').clientHeight,cw:$('mm').width,k:mmK,m:mmM,mmo:getComputedStyle(document.body).getPropertyValue('--mmo').trim()}));
  ok(Math.abs(a.w-want)<=1&&a.w===a.h&&a.cw===Math.max(300,a.w)&&Math.abs(a.k-a.cw/300)<1e-6,'Auto on '+vw+'x'+vh+': '+want+' px, canvas refitted',a);
 }
 await S.page.setViewportSize({width:1280,height:720});await S.page.waitForTimeout(150);
 /* ---------- markers grow on a small map ---------- */
 const MK=await S.page.evaluate(()=>{const o={};run=true;paused=false;spawn(P,true);P.alive=true;P.g.visible=true;P.v=0;P.p.set(0,0,0);P.a=0;P.va=0;
  const a=AIs[0];a.off=false;a.alive=true;a.g.visible=true;a.p.set(0,0,30);const b=BX[0];P.p.set(b.x,0,b.z-30);a.p.set(b.x+10,0,b.z-10);
  const spy=()=>{const r={arc:[],box:[]},a0=mc.arc,f0=mc.strokeRect;mc.arc=function(x,y,rad){r.arc.push(Math.round(rad*100)/100);return a0.apply(this,arguments)};mc.strokeRect=function(x,y,w,h){if(w===h&&w<20)r.box.push(Math.round(w*100)/100);return f0.apply(this,arguments)};drawMM();mc.arc=a0;mc.strokeRect=f0;return r};/* boxes are hollow squares since 2.71 */
  for(const [k,sz] of [['small',0],['auto',4],['medium',1],['large',2]]){SET.mms=sz;applyMm();o[k]={m:mmM,...spy()}}
  a.off=true;a.alive=false;a.g.visible=false;return o});
 ok(MK.small.m===1.2&&MK.small.arc.includes(8.4)&&MK.small.box.includes(9.6),'on a 150 px map the rider dots and boxes are drawn 1.2 times bigger',MK.small);
 ok(MK.medium.m===1&&MK.medium.arc.includes(7)&&MK.medium.box.includes(8)&&MK.large.m===1,'from 180 px up they keep their size',[MK.medium,MK.large]);
 /* ---------- sizes ---------- */
 for(const [i,want] of [[1,210],[2,280],[3,288]]){
  await S.page.evaluate(n=>{SET.mms=n;applyMm();drawMM()},i);await S.page.waitForTimeout(150);
  const o=await S.page.evaluate(()=>{const r=$('mm');return{w:r.clientWidth,h:r.clientHeight,cw:$('mm').width,mmo:getComputedStyle(document.body).getPropertyValue('--mmo').trim()}});
  ok(Math.abs(o.w-want)<=1&&o.w===o.h,'size '+i+': '+want+' px on a 1280x720 window'+(i===3?' (360 is kept to 40% of the height)':''),o);
 }
 /* ---------- the canvas stays sharp on a high-density screen ---------- */
 const H=await ride(1280,720,2,'b');
 await H.page.evaluate(()=>{SET.mms=2;applyMm();drawMM()});await H.page.waitForTimeout(150);
 const hd=await H.page.evaluate(()=>({cw:$('mm').width,k:mmK,css:$('mm').clientWidth}));
 ok(hd.cw===560&&Math.abs(hd.k-560/300)<1e-6,'on a 2x screen a 280 px map has a 560 px canvas',hd);
 await H.ctx.close();
 /* ---------- range: how far it sees ---------- */
 const R=await S.page.evaluate(()=>{const o={};SET.mms=2;SET.mm=1;applyMm();run=true;paused=false;spawn(P,true);P.alive=true;P.g.visible=true;P.v=0;
  const tw0=tw;tw=()=>null;const orange=()=>{const d=mc.getImageData(0,0,$('mm').width,$('mm').height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]>90&&d[i+1]<150&&d[i+2]<60&&d[i+3]>200)n++;return n};
  const at=(x)=>{for(const c of C)clearTrail(c);P.p.set(x,0,0);P.a=0;P.va=0;AIs.forEach(a=>{a.alive=false});return};
  o.rng=[];for(let z=0;z<4;z++){SET.mmz=z;applyMm();o.rng.push(RNG)}
  const test=(z,x)=>{SET.mmz=z;applyMm();at(x);drawMM();return orange()};
  /* the player stands 100 from the east wall: every range sees it; 200 from it: Normal and wider; 350: only Far */
  o.n100=[0,1,2,3].map(z=>test(z,HALF-100));o.n150=[0,1,2,3].map(z=>test(z,HALF-150));o.n200=[0,1,2,3].map(z=>test(z,HALF-200));o.n350=[0,1,2,3].map(z=>test(z,HALF-350));
  o.drawn=(()=>{SET.mmz=1;applyMm();at(0);drawMM();const d=mc.getImageData(0,0,$('mm').width,$('mm').height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n>1000})();
  SET.mmz=1;applyMm();tw=tw0;return o});
 console.log(JSON.stringify(R));
 ok(R.rng.join()==='110,170,260,400','four ranges: 110, 170, 260 and 400 units',R.rng);
 ok(R.n100.every(n=>n>0),'a wall 100 away shows at every range',R.n100);
 ok(R.n150[0]===0&&R.n150[1]>0&&R.n150[2]>0&&R.n150[3]>0,'a wall 150 away shows from Normal up, not at Close',R.n150);
 ok(R.n200[0]===0&&R.n200[1]===0&&R.n200[2]>0&&R.n200[3]>0,'a wall 200 away shows from Wide up',R.n200);
 ok(R.n350[0]===0&&R.n350[1]===0&&R.n350[2]===0&&R.n350[3]>0,'a wall 350 away shows only at Far',R.n350);
 ok(R.drawn,'the map draws (solid background and towers)');
 /* ---------- layout at several window sizes ---------- */
 for(const [vw,vh] of [[1280,720],[1366,650],[1024,600],[1920,1080]]){
  const L=await ride(vw,vh,1,'L'+vw);
  await L.page.evaluate(()=>{for(let i=0;i<6;i++)addFeed({t:'k',v:'Victim'+i,vc:0xff0000,vp:'x',k:'Killer'+i,kc:0x00ff00,kp:'y'});document.getElementById('fps').style.display='block'});
  await L.page.evaluate(()=>{for(let i=0;i<3;i++)recvChat({data:{t:'hello '+i},peer:'q'+i,by:'u'+i,isMe:false})});
  for(const corner of [0,1])for(const sz of [4,0,1,2,3]){
   await L.page.evaluate(([sz,corner])=>{SET.mm=1;SET.mms=sz;SET.mmp=corner;applyMm();drawMM()},[sz,corner]);await L.page.waitForTimeout(120);
   await L.page.evaluate(()=>{perksPanel()});const r={mm:await rect(L.page,'#mm'),lcol:await rect(L.page,'#lcol'),bar:await rect(L.page,'#bar'),spd:await rect(L.page,'#spd'),kills:await rect(L.page,'#kills'),fps:await rect(L.page,'#fps'),perks:await rect(L.page,'#perks'),spb:await rect(L.page,'#spb'),itm:await rect(L.page,'#itm')};
   const bad=[];if(!r.mm)bad.push('no map');for(const k of ['lcol','bar','spd','kills','fps','perks','spb','itm'])if(hit(r.mm,r[k]))bad.push(k);
   const inside=r.mm&&r.mm.l>=0&&r.mm.r<=vw&&r.mm.b<=vh&&r.mm.t>=0;
   const sideOk=r.mm&&(corner?Math.abs(r.mm.r-(vw-14))<1.5:Math.abs(r.mm.l-14)<1.5);
   const share=r.mm&&r.mm.h<=vh*.4+5&&r.mm.w<=vw*.36+5;
   ok(bad.length===0&&inside&&sideOk&&share,vw+'x'+vh+' size '+sz+(corner?' right':' left')+': in the right corner, within 40% of the height, and nothing sits on it',{bad,mm:r.mm&&[Math.round(r.mm.l),Math.round(r.mm.t),Math.round(r.mm.w)],lcol:r.lcol&&[Math.round(r.lcol.t),Math.round(r.lcol.b)]});
  }
  if(vw===1280){for(const [sz,corner,name] of [[3,0,'mm_huge_left'],[3,1,'mm_huge_right'],[0,0,'mm_small']]){
    await L.page.evaluate(([sz,corner])=>{SET.mms=sz;SET.mmp=corner;SET.mmz=1;applyMm();for(let i=0;i<40;i++){P.a=0}},[sz,corner]);await L.page.waitForTimeout(600);if(SH)await L.page.screenshot({path:SH+name+'.png'})}
   await L.page.evaluate(()=>{SET.mms=2;SET.mmz=3;SET.mmp=1;applyMm()});await L.page.waitForTimeout(500);if(SH)await L.page.screenshot({path:SH+'mm_far_right.png'})}
  ok(L.errs.length===0,'no page errors',L.errs);await L.ctx.close()}
 /* ---------- settings screen ---------- */
 const T=await ride(1280,720,1,'t');
 await T.page.evaluate(()=>{showSet(true)});await T.page.waitForTimeout(200);
 const st=await T.page.evaluate(()=>$('stg').innerText);
 ok(/Minimap size/.test(st)&&/Minimap range/.test(st)&&/Minimap corner/.test(st),'PC settings list Minimap size, range and corner');
 await T.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/Minimap size/.test(r.textContent)).querySelectorAll('button').forEach(b=>b.textContent==='Large'&&b.click())});await T.page.waitForTimeout(200);
 await T.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/Minimap corner/.test(r.textContent)).querySelectorAll('button').forEach(b=>b.textContent==='Right'&&b.click())});await T.page.waitForTimeout(200);
 await T.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/Minimap range/.test(r.textContent)).querySelectorAll('button').forEach(b=>b.textContent==='Wide'&&b.click())});await T.page.waitForTimeout(200);
 const ch=await T.page.evaluate(()=>({set:[SET.mms,SET.mmz,SET.mmp],w:$('mm').clientWidth,r:innerWidth-$('mm').getBoundingClientRect().right,rng:RNG,saved:JSON.parse(localStorage.getItem('gr-set'))}));
 ok(ch.set.join()==='2,2,1'&&Math.abs(ch.w-280)<=1&&Math.abs(ch.r-14)<1.5&&ch.rng===260&&ch.saved.mms===2&&ch.saved.mmz===2&&ch.saved.mmp===1,'choosing Large, Wide and Right changes the map at once and is saved',ch);
 await T.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/^Minimap\b(?! )/.test(r.textContent.trim())||r.textContent.startsWith('Minimap')&&!/size|range|corner/.test(r.textContent)).querySelectorAll('button').forEach(b=>b.textContent==='Off'&&b.click())});await T.page.waitForTimeout(200);
 const off=await T.page.evaluate(()=>({d:getComputedStyle($('mm')).display,rows:/Minimap size/.test($('stg').innerText),cls:document.body.className}));
 ok(off.d==='none'&&!off.rows&&/mmoff/.test(off.cls)&&!/mmr|mmsz/.test(off.cls),'with the minimap Off, its size rows are hidden and the layout frees the corner',off);
 /* a reload keeps them */
 await T.page.evaluate(()=>{showSet(false);SET.mm=1;sv('gr-set',JSON.stringify(SET))});await T.page.reload();await T.page.waitForTimeout(600);
 const rl=await T.page.evaluate(()=>[SET.mms,SET.mmz,SET.mmp].join());ok(rl==='2,2,1','the choices survive a reload',rl);
 /* ---------- the size row: Auto first and lit by default; Small picked after 2.71 stays Small ---------- */
 {const A=await ride(1280,720,1,'au');await A.page.evaluate(()=>{showSet(true)});await A.page.waitForTimeout(200);
  const lit=await A.page.evaluate(()=>[...[...document.querySelectorAll('#stg .sr')].find(r=>/Minimap size/.test(r.textContent)).querySelectorAll('button')].map(b=>b.textContent+(b.classList.contains('on')?'*':'')).join(' '));
  ok(lit==='Auto* Small Medium Large Huge','the size row is Auto, Small, Medium, Large, Huge, with Auto lit',lit);
  await A.page.evaluate(()=>{[...document.querySelectorAll('#stg .sr')].find(r=>/Minimap size/.test(r.textContent)).querySelectorAll('button').forEach(b=>b.textContent==='Small'&&b.click())});await A.page.waitForTimeout(200);
  const sm=await A.page.evaluate(()=>({mms:SET.mms,w:$('mm').clientWidth,cls:document.body.className,saved:JSON.parse(localStorage.getItem('gr-set'))}));
  ok(sm.mms===0&&sm.w===150&&!/mmsz/.test(sm.cls)&&sm.saved.mms===0&&sm.saved.mmv===1,'choosing Small saves it, marked as chosen after 2.71',sm);
  await A.page.reload();await A.page.waitForTimeout(600);ok(await A.page.evaluate(()=>SET.mms)===0,'and it stays Small after a reload');
  /* settings saved before 2.71: Small moves to Auto once, other sizes stay */
  const load=async o=>{await A.page.evaluate(o=>{localStorage.setItem('gr-set',JSON.stringify(o))},o);await A.page.reload();await A.page.waitForTimeout(500);return A.page.evaluate(()=>SET.mms)};
  const mg=[await load({mm:1,mms:0,mmz:1}),await load({mm:1,mms:2}),await load({mm:1,mms:3,mmv:1}),await load({mm:1}),await load({mm:1,mms:9})];
  ok(mg.join()==='4,2,3,4,4','saved before 2.71: Small becomes Auto, Large stays; nothing or nonsense saved means Auto',mg);
  ok(A.errs.length===0,'no page errors',A.errs);await A.ctx.close()}
 /* ---------- phones are left alone ---------- */
 const mctx=await browser.newContext({...devices['iPhone 13']});const mp=await mctx.newPage();
 await mp.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await mp.route('**/fonts.*/**',r=>r.abort());
 await mp.addInitScript(()=>{try{localStorage.setItem('gr-set',JSON.stringify({mm:1,mms:3,mmz:3,mmp:1}))}catch(e){}});
 await mp.goto('file://'+FILE);await mp.waitForTimeout(600);await mp.evaluate(()=>{$('go').onclick()});await mp.waitForTimeout(700);
 const ph=await mp.evaluate(()=>({mob:IS_MOBILE,cls:document.body.className,w:$('mm').clientWidth,rng:RNG,left:Math.round($('mm').getBoundingClientRect().left)}));
 ok(ph.mob&&!/mmsz|mmr/.test(ph.cls)&&ph.w<=150&&ph.rng===170&&ph.left<30,'on a phone the saved PC options are ignored (size, range and corner unchanged)',ph);
 ok(await mp.evaluate(()=>mmM)===1.4,'the phone map is small, so its markers are drawn 1.4 times bigger');
 await mp.evaluate(()=>{showSet(true)});await mp.waitForTimeout(200);
 ok(await mp.evaluate(()=>/Minimap/.test($('stg').innerText)&&!/Minimap size|Minimap range|Minimap corner/.test($('stg').innerText)),'and the phone settings only have the plain Minimap row');
 await mctx.close();
 /* a phone held sideways: Auto is not used, the map sits in its corner, clear of the notch and the boost button, with big markers */
 {const lctx=await browser.newContext({...devices['iPhone 13 landscape']});const lp=await lctx.newPage();const le=[];lp.on('pageerror',e=>le.push(e.message));
  await lp.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await lp.route('**/fonts.*/**',r=>r.abort());
  await lp.goto('file://'+FILE);await lp.waitForTimeout(600);await lp.evaluate(()=>{$('go').onclick()});await lp.waitForTimeout(700);
  const L=await lp.evaluate(()=>{const r=$('mm').getBoundingClientRect(),b=$('bst').getBoundingClientRect();return{mob:IS_MOBILE,cls:document.body.className,w:$('mm').clientWidth,m:mmM,in:r.left>=0&&r.bottom<=innerHeight&&r.top>=0,clear:r.right<=b.left||r.top>=b.bottom||r.bottom<=b.top}});
  ok(L.mob&&!/mmsz/.test(L.cls)&&L.w<=150&&L.m===1.4&&L.in&&L.clear,'landscape phone: small map in its corner, big markers, clear of the boost button',L);
  ok(le.length===0,'no page errors (landscape phone)',le);await lctx.close()}
 await browser.close();
 console.log(fails?('\n'+fails+' FAILED'):'\nALL PASSED');process.exit(fails?1:0)})();
