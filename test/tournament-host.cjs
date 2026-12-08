/* A tournament whose host drops (2.42): after GR_TN_TAKE ms the first rider of the roster still there takes over from the state every screen
   holds, the match goes on, the old host coming back steps down to a normal rider, and the prize is still owed by the rider who set it.
   Three riders on a stand-in relay, no server. Run: node test/tournament-host.cjs. Needs Playwright. */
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
const wf=async(page,fn,arg,ms=15000)=>{try{await page.waitForFunction(fn,arg,{timeout:ms});return true}catch(e){return false}};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const NM=['Alice','Bob','Cara'],ID=['uA','uB','uC'],PE=['pA','pB','pC'];
 const R=[];for(let i=0;i<3;i++)R.push(await mk(browser,PE[i],ID[i],NM[i],{viewport:{width:520,height:340}}));
 const [A,B,C]=R;
 for(const x of R)await x.page.evaluate(()=>{window.GR_TN_TAKE=2000;window.GR_TN_GONE=60000;WNG.l=[]});
 await A.page.click('#tnm');await A.page.locator('#lobby button',{hasText:'Host a tournament'}).click();await sleep(300);
 const code=await A.page.evaluate(()=>lob.code);
 for(const x of [B,C])await x.page.evaluate(c=>{$('lobby').style.display='block';enterLobby(c,false)},code);
 ok(await wf(A.page,()=>lob.members.length===3),'three riders are in the lobby');await sleep(400);
 await A.page.evaluate(()=>{TS.p='Pizza';tnPush()});await sleep(400);
 await A.page.evaluate(()=>{TCDV=1;tnStart()});
 ok((await Promise.all(R.map(x=>wf(x.page,()=>run&&TN&&TN.st===1&&TN.m===1)))).every(Boolean),'match 1 starts');
 ok(await C.page.evaluate(()=>TN.oh&&TN.oh[0]==='uA'&&TN.ep===0),'every screen knows Alice set it up (generation 0)');
 await sleep(1500);
 /* Alice's connection drops: the others stop seeing her, and she stops hearing them */
 const pa=peers.get('pA');peers.delete('pA');pushList();
 ok(await wf(B.page,()=>!!TS&&TS.ep===1,null,12000),'after GR_TN_TAKE Bob, first of the roster still there, takes over (generation 1)');
 ok(await wf(C.page,()=>TN&&TN.st===1&&TN.ep===1&&lobHost()==='pB',null,8000),'Cara follows Bob, and her match goes on');
 ok(await C.page.evaluate(()=>run&&TN.oh[0]==='uA'),'Alice is still the one who set the prize');
 ok(await C.page.evaluate(()=>!TS),'Cara does not take over as well');
 /* Alice comes back, still holding her old state */
 peers.set('pA',pa);pushList();
 ok(await wf(A.page,()=>!TS&&TN&&TN.ep===1,null,8000),'Alice sees a newer host and steps down to a normal rider');
 ok(await A.page.evaluate(()=>lobHost()==='pB'&&run&&TN.st===1),'and keeps riding the same match under Bob');
 await sleep(1000);
 /* match 1: three riders, last place out. Bob 15, Alice 5, Cara 2 */
 await A.page.evaluate(()=>{P.score=5});await C.page.evaluate(()=>{P.score=2});await sleep(1200);
 await B.page.evaluate(()=>{P.score=15});
 ok(await wf(C.page,()=>TN&&TN.st===2&&TN.m===1,null,10000),'Bob ends match 1 as the new host');
 const r1=await A.page.evaluate(()=>({e:TN.e,z:TN.z.map(x=>x[0]),btn:/Start match 2/.test($('tnp').innerText)}));
 ok(r1.e.join()==='uC'&&r1.z.join()==='uB,uA,uC'&&!r1.btn,'Cara is out; Alice sees the results without the host button',r1);
 ok(await B.page.evaluate(()=>/Start match 2/.test($('tnp').innerText)),'Bob has the Start match 2 button');
 await B.page.evaluate(()=>{tnNext()});
 ok(await wf(A.page,()=>run&&TN&&TN.st===1&&TN.m===2,null,10000),'the final starts');
 await sleep(5500);
 await B.page.evaluate(()=>{P.score=10});
 ok(await wf(A.page,()=>TN&&TN.st===3,null,10000),'Bob wins the final');
 await sleep(800);
 const wb=await B.page.evaluate(()=>WNG.l.map(x=>[x.k,x.p,x.n||x.f||x.who||''])),wa=await A.page.evaluate(()=>WNG.l.map(x=>[x.k,x.p]));
 ok(wb.some(x=>x[0]==='w'&&x[1]==='Pizza')&&!wb.some(x=>x[0]==='o'),'Bob gets the Pizza in his winnings, and no "I owe" for hosting the end',wb);
 ok(wa.some(x=>x[0]==='o'&&x[1]==='Pizza'),'Alice, who set the prize, owes it',wa);
 const errs=R.flatMap(x=>x.errs);ok(!errs.length,'no page errors',errs.slice(0,5));
 await browser.close();console.log(fails?'\n'+fails+' FAILED':'\nALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
