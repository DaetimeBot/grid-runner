/* Credits (2.14): play money from tournament pools and cashed-in prizes. Needs Playwright. Run: node test/credits.cjs [path to grid-runner.html] */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1100,height:700}});const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(600);
 const e0=await page.evaluate(()=>{prgShow(true,'win');return{b:CR.b,x:CR.x,t:$('prg').innerText}});
 ok(e0.b===0&&e0.x===null&&/0 credits/.test(e0.t)&&/no cash value/.test(e0.t),'a new rider has 0 credits and the Winnings tab says they have no cash value',e0);
 /* a tournament lobby, stubbed: I am Bob (uB), the host is Alice */
 const S=`window.__presence=[];lob.r={presence:p=>{window.__presence.push(p);return Promise.resolve()}};lob.code='ABC123';lob.started=false;TS=null;TN={st:0,m:0,seq:0,k3:10,r:['uA','uB','uC'],e:[],z:[],w:'',p:'1G Cart',v:100,q:0,j:[]};window.myUid=()=>'uB';`;
 await page.evaluate(S);
 const p1=await page.evaluate(()=>{CR.b=100;const r=[crPledge(0),crPledge(-1),crPledge(101),crPledge('x'),crPledge(NaN),CR.b,CR.x];return r});
 ok(p1.slice(0,5).every(x=>x===false)&&p1[5]===100&&p1[6]===null,'0, negative, too much, text and NaN pledges are refused',p1);
 const p2=await page.evaluate(()=>[crPledge(40),CR.b,JSON.stringify(CR.x&&[CR.x.c,CR.x.a,CR.x.s]),crPledge(10),CR.b,CR.x.a,JSON.stringify(window.__presence.slice(-1)[0]),JSON.parse(localStorage.getItem('gr-crd')).b]);
 ok(p2[0]===true&&p2[1]===60&&p2[2]==='["ABC123",40,0]'&&p2[3]===true&&p2[4]===50&&p2[5]===50&&p2[6]==='{"cp":50}'&&p2[7]===50,'a pledge leaves the balance, adds up, is announced as cp and is saved',p2);
 const p3=await page.evaluate(()=>[crTake(),CR.b,CR.x,JSON.stringify(window.__presence.slice(-1)[0])]);
 ok(p3[0]===true&&p3[1]===100&&p3[2]===null&&p3[3]==='{"cp":0}','taking it back before the start returns everything',p3);
 const p4=await page.evaluate(()=>{TN.st=1;const r=[crPledge(5),CR.b];TN.st=0;lob.started=true;r.push(crPledge(5));lob.started=false;tcdAt=performance.now()+9999;r.push(crPledge(5));tcdAt=0;lob.r=null;r.push(crPledge(5));lob.r={presence:()=>Promise.resolve()};TN=null;r.push(crPledge(5));TN={st:0,m:0,seq:0,k3:10,r:['uA','uB','uC'],e:[],z:[],w:'',p:'',v:0,q:0,j:[]};return r});
 ok(p4.slice(0,1)[0]===false&&p4[1]===100&&p4.slice(2).every(x=>x===false),'no pledging after the start, during the countdown, outside a lobby or when it is not a tournament',p4);
 const p5=await page.evaluate(()=>{CR.b=2e6;const r=[crPledge(1e6),crPledge(1),CR.x.a];crTake();CR.b=100;return r});
 ok(p5[0]===true&&p5[1]===false&&p5[2]===1e6,'one rider cannot put in more than a million',p5);
 /* the host's snapshot at Start */
 const sn=await page.evaluate(()=>{window.myUid=()=>'uA';lob.members=[{peer:'pA',by:'uA',isMe:true,sameTab:true,presence:{}},{peer:'pB',by:'uB',presence:{cp:50}},{peer:'pC',by:'uC',presence:{cp:30}},{peer:'pD',by:'uD',presence:{cp:99}},{peer:'pE',by:'uE',presence:{cp:-4}}];
  CR.b=100;crPledge(100);const a=crSnap(['uA','uB','uC','uE']);return{a,x:CR.x&&[CR.x.a,CR.x.s]}});
 ok(JSON.stringify(sn.a)==='{"j":[["uA",100],["uB",50],["uC",30]],"q":180}'&&JSON.stringify(sn.x)==='[100,1]','the host counts its own pledge and the roster\'s, skips riders who are not in, ignores nonsense, and locks its own',sn);
 /* a rider sees the start: counted in full, counted less, left out */
 const sc=await page.evaluate(()=>{const out=[];window.myUid=()=>'uB';
  const go=(a,j)=>{CR.b=10;CR.x={c:'ABC123',a,s:0,t:Date.now()};crSeen({st:1,j});return[CR.b,CR.x&&[CR.x.a,CR.x.s]]};
  out.push(go(50,[['uB',50]]),go(50,[['uB',30]]),go(50,[]),go(50,[['uC',50]]),go(50,[['uB',90]]));
  CR.b=10;CR.x={c:'ABC123',a:50,s:1,t:Date.now()};crSeen({st:1,j:[]});out.push([CR.b,CR.x.a]);
  CR.b=10;CR.x={c:'OTHER',a:50,s:0,t:Date.now()};crSeen({st:1,j:[]});out.push([CR.b,CR.x.a]);return out});
 ok(JSON.stringify(sc)==='[[10,[50,1]],[30,[30,1]],[60,null],[60,null],[10,[50,1]],[10,50],[10,50]]','counted in full: locked; counted less: the rest returns; left out or not listed: everything returns; never more than the pledge; a second look or another lobby changes nothing',sc);
 /* the final result */
 const fn=await page.evaluate(()=>{const out=[];window.myUid=()=>'uB';const T=(w,q,seq)=>({st:3,seq:seq||5,w,q,z:[]});
  CR.p=[];CR.b=10;CR.x={c:'ABC123',a:50,s:1,t:Date.now()};crFinal(T('uB',200));out.push([CR.b,CR.x,CR.p.length]);
  crFinal(T('uB',200));out.push([CR.b]);
  CR.b=10;CR.x={c:'ABC123',a:50,s:1,t:Date.now()};crFinal(T('uC',200,6));out.push([CR.b,CR.x]);
  CR.b=10;CR.x=null;crFinal(T('uB',200,7));out.push([CR.b]);
  CR.b=10;crFinal({st:2,seq:8,w:'uB',q:200});crFinal(T('',200,9));crFinal(T('uB',0,10));out.push([CR.b]);
  CR.b=1e9-5;crFinal(T('uB',200,11));out.push([CR.b]);return out});
 ok(JSON.stringify(fn)==='[[210,null,1],[210],[10,null],[210],[10],[1000000000]]','the champion takes the pool once (even without a pledge), the others spend theirs, nothing before the final or with no pool, and the balance stops at a billion',fn);
 /* abort and leaving */
 const lv=await page.evaluate(()=>{const out=[];CR.b=10;CR.x={c:'ABC123',a:50,s:1,t:Date.now()};crRefund();out.push([CR.b,CR.x]);
  CR.b=10;CR.x={c:'ABC123',a:50,s:0,t:Date.now()};crLeft();out.push([CR.b,CR.x]);
  CR.b=10;CR.x={c:'ABC123',a:50,s:1,t:Date.now()};crLeft();out.push([CR.b,CR.x,$('msg').textContent]);
  CR.b=10;CR.x={c:'OTHER',a:50,s:0,t:Date.now()};crLeft();crRefund();out.push([CR.b,CR.x&&CR.x.a]);return out});
 ok(JSON.stringify(lv)==='[[60,null],[60,null],[10,null,"You left the tournament, so your 50 credits stay in the pool."],[10,50]]','the host leaving gives the pledge back; leaving before the start gives it back; leaving after the start leaves it in the pool and says so; another lobby\'s pledge is untouched',lv);
 /* prizes: the value travels with the entry, cashing in once */
 const pz=await page.evaluate(()=>{WNG.l=[];CR.b=0;CR.x=null;window.myUid=()=>'uB';
  wngAdd('a','w','1G Cart','Alice',100);wngAdd('b','w','Hat','Alice',0);wngAdd('c','w','Big','Alice',99999);wngAdd('d','o','Cap','Cara',50);
  const v=WNG.l.map(e=>[e.i,e.v]);const r=[crCash(WNG.l.find(e=>e.i==='b')),crCash(WNG.l.find(e=>e.i==='d')),CR.b];
  r.push(crCash(WNG.l.find(e=>e.i==='a')),CR.b,crCash(WNG.l.find(e=>e.i==='a')),CR.b);const a=WNG.l.find(e=>e.i==='a');return{v,r,a:[a.cv,a.c]}});
 ok(JSON.stringify(pz.v)==='[["d",50],["c",1000],["b",0],["a",100]]'&&JSON.stringify(pz.r)==='[false,false,0,true,100,false,100]'&&JSON.stringify(pz.a)==='[1,1]','prize values are capped at 1000; a prize with no value or one you owe cannot be cashed in; cashing in works once and ticks the entry',pz);
 const ui=await page.evaluate(()=>{CR.b=350;CR.x={c:'ABC123',a:40,s:0,t:Date.now()};WNG.l=[];wngAdd('x','w','1G Cart','Alice',100);wngAdd('y','o','1G Cart','Bob',100);prgShow(true,'win');
  return{t:$('prg').innerText.replace(/\s+/g,' '),btn:[...document.querySelectorAll('#prg .winr button')].map(b=>b.textContent)}});
 ok(/350 credits/.test(ui.t)&&/40 in the prize pool/.test(ui.t)&&/Won 1G Cart from Alice.*worth 100 credits/.test(ui.t)&&/Owe 1G Cart to Bob.*worth 100 credits/.test(ui.t)&&ui.btn.filter(x=>/Cash in/.test(x)).length===1&&ui.btn.includes('Cash in for 100 credits'),'the Winnings tab shows the balance, the pledge, the values, and a Cash in button only on the prize you won',ui);
 await page.evaluate(()=>{[...document.querySelectorAll('#prg .winr button')].find(b=>/Cash in/.test(b.textContent)).click()});
 const aft=await page.evaluate(()=>({b:CR.b,t:$('prg').innerText.replace(/\s+/g,' '),n:[...document.querySelectorAll('#prg .winr button')].filter(b=>/Cash in/.test(b.textContent)).length}));
 ok(aft.b===450&&/cashed in for 100 credits/.test(aft.t)&&aft.n===0,'pressing Cash in adds 100 and the button goes',aft);
 /* the saved state survives a reload and bad saved data is cleaned */
 await page.evaluate(()=>{CR.x={c:'ABC123',a:40,s:1,t:Date.now()};crSave()});await page.reload();await page.waitForTimeout(600);
 const rl=await page.evaluate(()=>[CR.b,CR.x&&[CR.x.c,CR.x.a,CR.x.s],WNG.l.map(e=>e.cv)]);
 ok(rl[0]===450&&JSON.stringify(rl[1])==='["ABC123",40,1]'&&JSON.stringify(rl[2])==='[0,1]','after a reload the balance, a locked pledge and the cashed-in flag are still there',rl);
 const st=await page.evaluate(()=>{const o=[];for(const v of ['{"b":-5,"x":null,"p":5}','{"b":"lots","x":{"c":9,"a":5},"p":"no"}','[1,2]','not json','{"b":99999999999,"x":{"c":"ABC123","a":5000000,"s":0},"p":["a",1,"b"]}',JSON.stringify({b:7,x:{c:'ABC123',a:30,s:0,t:Date.now()}}),JSON.stringify({b:7,x:{c:'ABC123',a:30,s:1,t:Date.now()-4*3600*1000}})]){localStorage.setItem('gr-crd',v);o.push(v)}return o.length});
 const res=[];for(const v of ['{"b":-5,"x":null,"p":5}','{"b":"lots","x":{"c":9,"a":5},"p":"no"}','[1,2]','not json','{"b":99999999999,"x":{"c":"ABC123","a":5000000,"s":0},"p":["a",1,"b"]}',JSON.stringify({b:7,x:{c:'ABC123',a:30,s:0,t:Date.now()}}),JSON.stringify({b:7,x:{c:'ABC123',a:30,s:1,t:Date.now()-4*3600*1000}}),JSON.stringify({b:7,x:{c:'ABC123',a:30,s:1,t:Date.now()-3600*1000}})]){
  await page.evaluate(x=>localStorage.setItem('gr-crd',x),v);await page.reload();await page.waitForTimeout(450);res.push(await page.evaluate(()=>[CR.b,CR.x&&[CR.x.a,CR.x.s],CR.p.length]))}
 ok(JSON.stringify(res)==='[[0,null,0],[0,null,0],[0,null,0],[0,null,0],[1000000000,null,2],[37,null,0],[7,null,0],[7,[30,1],0]]','damaged saved data is cleaned; a pledge never counted goes back to the balance when the page loads; a locked one stays for 3 hours, then it is gone',res);
 const ch=await page.evaluate(()=>{const c=CHANGES.find(x=>x[0]==='2.14.0');return c?c[0]+' '+c[1]:''});ok(/^2\.14\.0 Credits/.test(ch),'the what is new list has the credits entry',ch);
 ok(!errs.length,'no page errors',errs);await browser.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
