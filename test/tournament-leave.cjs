/* Riders who leave a tournament (2.42): a rider missing from the room for GR_TN_GONE ms is marked as left, goes out at the end of the match
   whatever their score, the results say "left", and when only one rider is still there the tournament ends in a walkover.
   Three riders on a stand-in relay, no server. Run: node test/tournament-leave.cjs. Needs Playwright. */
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
 for(const x of R)await x.page.evaluate(()=>{window.GR_TN_GONE=2500});
 await A.page.click('#tnm');await A.page.locator('#lobby button',{hasText:'Host a tournament'}).click();await sleep(300);
 const code=await A.page.evaluate(()=>lob.code);
 for(const x of [B,C])await x.page.evaluate(c=>{$('lobby').style.display='block';enterLobby(c,false)},code);
 ok(await wf(A.page,()=>lob.members.length===3),'three riders are in the lobby');await sleep(500);
 await A.page.evaluate(()=>{TCDV=1;tnStart()});
 ok((await Promise.all(R.map(x=>wf(x.page,()=>run&&TN&&TN.st===1&&TN.m===1)))).every(Boolean),'match 1 starts for all three (first to 15, last place out)');
 await sleep(5000); /* past the 4 s grace at the start of a match */
 await B.page.evaluate(()=>{P.score=3});await C.page.evaluate(()=>{P.score=12});
 ok(await wf(A.page,()=>TS.kills.uC===12&&TS.kills.uB===3,null,8000),'the host counts Cara 12 and Bob 3');
 /* Cara leaves while she is ahead of Bob */
 peers.delete('pC');pushList();await C.page.close();
 ok(await wf(A.page,()=>TS.gl.includes('uC'),null,10000),'after GR_TN_GONE the host marks Cara as left');
 ok(await wf(B.page,()=>TN&&(TN.l||[]).includes('uC'),null,6000),'and the other screens get it');
 ok(await A.page.evaluate(()=>TS.st===1),'the match goes on (two riders are still there)');
 await A.page.evaluate(()=>{P.score=15});
 ok(await wf(B.page,()=>TN&&TN.st===2&&TN.m===1,null,8000),'Alice reaches 15 and match 1 ends');
 const r1=await B.page.evaluate(()=>({e:TN.e,z:TN.z.map(x=>x[0]),t:$('tnp').innerText}));
 ok(r1.e.join()==='uC'&&r1.z.join()==='uA,uB,uC','Cara goes out though she had more kills than Bob: riders who left rank last',r1);
 ok(/Cara - left/.test(r1.t)&&/Bob/.test(r1.t)&&!/Bob - out/.test(r1.t),'the results say Cara left',r1.t.slice(0,300));
 /* the final: Bob leaves too, so Alice wins by walkover */
 await A.page.evaluate(()=>{tnNext()});
 ok(await wf(B.page,()=>run&&TN&&TN.st===1&&TN.m===2,null,10000),'the final starts');
 await sleep(1000);
 peers.delete('pB');pushList();await B.page.close();
 ok(await wf(A.page,()=>TS.st===3,null,12000),'when Bob leaves the final, the tournament ends');
 const fin=await A.page.evaluate(()=>({w:TS.w,z:TS.z.map(x=>x[0]),t:$('tnp').innerText}));
 ok(fin.w==='uA'&&fin.z[0]==='uA','Alice, the only rider left, wins by walkover',fin);
 ok(/You win the tournament/.test(fin.t)&&/Bob - left/.test(fin.t),'her screen says she won and that Bob left',fin.t.slice(0,300));
 const errs=R.flatMap(x=>x.errs);ok(!errs.length,'no page errors',errs.slice(0,5));
 await browser.close();console.log(fails?'\n'+fails+' FAILED':'\nALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
