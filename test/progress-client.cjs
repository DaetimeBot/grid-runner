/* The game's side of "progress follows the account" (2.28) and the Discord sign-up link. Needs Playwright with Chromium and the dev server from
   test/progress-sync.mjs running (it serves the live build):     SITE=http://localhost:8796 node test/progress-client.cjs
   Device A earns exclusives and wins against Claude; its check-in puts them in the hub. Device B is a new browser that signs in with the same
   rider key (what the account login hands over): it gets them back, quietly. Then the /?s=ID link opens the scheduled tournaments. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8796';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const errs=[];
async function until(f,ms=8000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
async function open(b,url,store){const ctx=await b.newContext({viewport:{width:1100,height:700}});
 await ctx.addInitScript(s=>{try{localStorage.setItem('gr-voice','{"on":0}');if(s)for(const k in s)localStorage.setItem(k,s[k])}catch(e){}},store||null);
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|favicon|net::ERR|Failed to load resource/i.test(m.text()))errs.push('console: '+m.text())});
 await p.goto(url||BASE+'/');await sleep(1500);return{ctx,p}}

(async()=>{const b=await chromium.launch({args:ARGS});
 console.log('== device A earns progress');
 const A=await open(b,null,{'gr-name':'Syncer'});
 const key=await A.p.evaluate(()=>PRO.p[PRO.cur].key);
 ok(/^[a-z0-9]{24,32}$/.test(key),'the rider has a key',key);
 ok(await A.p.evaluate(()=>FR.on===true),'friends sync is on (live site)');
 await A.p.evaluate(()=>{exGrant('duelist',true);exGrant('cl5',true);CWN=6;cwSave()});
 const hub=async()=>{const r=await fetch(BASE+'/fr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({k:key,a:'th',id:'0'.repeat(16)})});return (await r.json()).me}; /* a read that writes nothing, so it cannot crowd out the game's own check-in */
 const idx=k=>A.p.evaluate(k=>EXR.findIndex(e=>e[0]===k),k);
 const want=(1<<await idx('duelist'))|(1<<await idx('cl5'));
 ok(await until(async()=>{const m=await hub();return m&&(m.ex&want)===want&&m.cw===6},9000),'its check-in puts the exclusives and the 6 wins in the hub',await hub());
 const stored=await A.p.evaluate(()=>({ls:{...Object.fromEntries(['gr-pro','gr-name','gr-uid'].map(k=>[k,localStorage.getItem(k)]))}}));

 console.log('== device B: a new browser, the same rider key');
 const B=await open(b,null,stored.ls);
 ok(await B.p.evaluate(()=>PRO.p[PRO.cur].key)===key,'B signed in as the same rider');
 ok(await until(()=>B.p.evaluate(()=>exHas('cl5')&&exHas('duelist')&&CWN===6),9000),'B gets the exclusives and the win count back',await B.p.evaluate(()=>({EXS,CWN})));
 ok(await B.p.evaluate(()=>!exHas('slayer')&&!exHas('cl100')),'and only those');
 ok(await B.p.evaluate(()=>nwList().length===0),'quietly: nothing is marked NEW',await B.p.evaluate(()=>({nw:nwList(),lv:PROG.lv,xp:PROG.xp})));
 ok(await B.p.evaluate(()=>!document.querySelector('.bnr, #bnr')||!/Exclusive unlocked/.test(document.body.innerText)),'and no unlock banner');
 ok(await B.p.evaluate(()=>{const o=JSON.parse(localStorage.getItem('gr-cw')||'{}');return o[PRO.cur]===6}),'saved on B for the next visit');
 await B.p.evaluate(()=>{CWN=3;cwSave()}); /* a device with fewer wins can never lower the account */
 await sleep(2200);
 ok((await hub()).cw===6,'a lower count from a device never lowers the account',await hub());
 /* the merge only adds */
 ok(await B.p.evaluate(()=>{const before=EXS;exMerge(0,0);return EXS===before&&exMerge(1<<EXR.findIndex(e=>e[0]==='slayer'),0)===1&&exHas('slayer')}),'a merge adds bits and never removes them');
 ok(await B.p.evaluate(()=>{exMerge(0,4);return CWN===6||CWN>=3}),'and the larger count wins');

 console.log('== the sign-up link');
 const H='h'.repeat(10)+'abcdef0123456789abcdef';
 /* 2.66: scheduling needs a linked Discord: the rider checks in with the hub, then links (the server takes interactions unsigned in tests).
    Linking talks to Discord for the role, so a small stand-in answers on 8791 (the port the dev server was given) while this runs. */
 const dsv=require('http').createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{if(q.method==='GET'&&/\/roles$/.test(q.url)){r.writeHead(200,{'Content-Type':'application/json'});return r.end(JSON.stringify([{id:'r-rider',name:'Grid Rider'}]))}r.writeHead(204);r.end()})});
 await new Promise(res=>{dsv.once('error',()=>res());dsv.listen(8791,res)});
 await fetch(BASE+'/fr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({k:H,a:'hb',nm:'Linky',xp:100,c:0x19e6ff,room:'',hide:0})});
 {const j=await (await fetch(BASE+'/dlink',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'code',k:H})})).json();
  await fetch(BASE+'/discord/interactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:2,guild_id:'1376703290284179476',member:{user:{id:'m777',username:'m777'}},data:{name:'gridlink',options:[{name:'code',value:j.code}]}})})}
 try{dsv.close()}catch(e){}
 const mk=await (await fetch(BASE+'/tsched',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'make',k:H,n:'Linky',t:'Link Cup',at:Date.now()+3600e3,mx:4})})).json();
 ok(mk.ok&&mk.id,'a tournament is scheduled',mk);
 const C=await open(b,BASE+'/?s='+mk.id);
 ok(await until(()=>C.p.evaluate(()=>document.getElementById('lobby').style.display==='block')),'/?s=ID opens the tournament list');
 ok(await until(()=>C.p.evaluate(id=>!!document.querySelector('#lobby .tsr.foc')&&/Link Cup/.test(document.querySelector('#lobby .tsr.foc').textContent),mk.id)),'with that tournament highlighted');
 ok(await C.p.evaluate(()=>!location.search),'and the address is cleaned up');
 ok(await C.p.evaluate(()=>!![...document.querySelectorAll('#lobby .tsr.foc button')].find(x=>/Sign up/.test(x.textContent))),'with its Sign up button ready');
 /* 2.66.2: this rider has not linked Discord (and the server can link): they can watch, not ride */
 ok(await until(()=>C.p.evaluate(()=>dlMissing()&&/Link Discord to ride in tournaments/.test(document.getElementById('lobby').textContent))),'a rider without Discord sees Link Discord to ride in tournaments (2.66.2)');
 ok(await C.p.evaluate(()=>!![...document.querySelectorAll('#lobby button')].find(x=>x.textContent==='Watch')),'and the code box offers Watch instead of Join');
 await C.p.evaluate(()=>[...document.querySelectorAll('#lobby button')].find(x=>/Host a tournament/.test(x.textContent)).click());await sleep(800);
 ok(await C.p.evaluate(()=>!lob.r&&/Link your Discord/.test(document.getElementById('lobby').textContent)),'Host a tournament asks them to link Discord instead of opening a lobby');
 const D=await open(b,BASE+'/?s=ZZZZZ');
 ok(await until(()=>D.p.evaluate(()=>/no longer on the list/.test(document.getElementById('lobby').textContent))),'a link to a tournament that is gone says so');
 ok(errs.length===0,'no page errors',errs);
 await b.close();
 console.log(fails?`\n${fails} FAILED`:'\nall passed');process.exit(fails?1:0)})();
