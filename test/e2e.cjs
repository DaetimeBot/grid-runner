/* Browser tests for the live site (needs: npm i -D playwright && npx playwright install chromium; start the site first with npm run dev).
   Run: SITE=http://localhost:8799 node test/e2e.cjs */
const {chromium,devices}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8799',WS=BASE.replace(/^http/,'ws');
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const errs=[];
async function rider(b,name,url,opts){const ctx=await b.newContext(Object.assign({viewport:{width:960,height:600}},opts||{}));
 await ctx.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n)}catch(e){}},name);
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push(name+': '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text())});
 await page.goto(url||BASE+'/');return{name,ctx,page,ev:(f,a)=>page.evaluate(f,a)}}
const net=r=>r.ev(()=>window.GR_NET.state);
async function until(f,ms=8000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}

(async()=>{const b=await chromium.launch({args:ARGS});
 console.log('== three riders in the public arena');
 const ctl={n:0,hole:0,cli:null};
 const A=await (async()=>{const ctx=await b.newContext({viewport:{width:960,height:600}});await ctx.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n)}catch(e){}},'Alice');
  const page=await ctx.newPage();page.on('pageerror',e=>errs.push('Alice: '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push('Alice console: '+m.text())});
  await page.routeWebSocket(/\/ws/,ws=>{const my=++ctl.n;const server=ws.connectToServer();ctl.cli=ws;ctl.srv=server;
   ws.onMessage(m=>{if(ctl.hole!==my)server.send(m)});server.onMessage(m=>{if(ctl.hole!==my)ws.send(m)})});
  await page.goto(BASE+'/');return{name:'Alice',ctx,page,ev:(f,a)=>page.evaluate(f,a)}})();
 const B=await rider(b,'Bobby'),C=await rider(b,'Cleo');
 const R=[A,B,C];
 ok(await until(async()=>(await Promise.all(R.map(net))).every(s=>s==='online')),'all three show Online');
 for(const r of R){await r.page.click('#go')}
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>remotes.size)))).every(n=>n===2),10000),'each rider sees the other two on the grid',await Promise.all(R.map(r=>r.ev(()=>remotes.size))));
 const uids={};for(const r of R)uids[r.name]=await r.ev(()=>localStorage.getItem('gr-uid'));
 const seen=await A.ev(()=>[...remotes.values()].map(c=>({nm:c.nm,by:c.by,peer:c.peer,kind:c.kind})));
 ok(seen.length===2&&seen.every(s=>s.by===uids[s.nm==='Bobby'?'Bobby':'Cleo']&&s.kind==='remote'),'names and ids carried across',seen);
 const st1=await A.ev(()=>document.body.className);

 console.log('== derez credit, killfeed, chat');
 const bPeer=seen.find(s=>s.nm==='Bobby').peer;const b0=await B.ev(()=>P.score);
 await A.ev(p=>emitDerez(p,'Alice'),bPeer);
 ok(await until(async()=>(await B.ev(()=>P.score))===b0+1,3000),'Bobby is credited a derez from Alice');
 const kfN=async r=>r.ev(()=>document.querySelectorAll('#kf .kfr:not(.cl)').length);
 const k0=await Promise.all(R.map(kfN));
 await A.ev(()=>room.emit('kf',{t:'k',v:'Alice',vc:0x19e6ff,vp:myPeer,k:'Bobby',kc:0xff4d4d,kp:null,vd:'d'}));
 await sleep(700);const k1=await Promise.all(R.map(kfN));
 ok(k1.every((n,i)=>n>k0[i]),'a killfeed line shows on all three screens (sender included)',[k0,k1]);
 await A.ev(()=>{run&&sendChat('hello grid')});
 ok(await until(async()=>(await Promise.all([B,C].map(r=>r.ev(()=>[...document.querySelectorAll('#chl .chm')].some(e=>/hello grid/.test(e.textContent)))))).every(Boolean),3000),'chat reaches the others');
 await sleep(1400);
 await A.ev(()=>sendChat('well this is shit lol'));await sleep(500);
 const cm=await B.ev(()=>[...document.querySelectorAll('#chl .chm')].map(e=>e.textContent));
 ok(cm.some(t=>/lol/.test(t))&&!cm.some(t=>/shit/i.test(t)),'bad words are masked in chat',cm);
 console.log('== mute');
 await C.ev(u=>{muted.add(u)},uids.Alice);await sleep(1400);
 await A.ev(()=>sendChat('can you hear me'));await sleep(600);
 const heard=await Promise.all([B,C].map(r=>r.ev(()=>[...document.querySelectorAll('#chl .chm')].some(e=>/can you hear me/.test(e.textContent)))));
 ok(heard[0]===true&&heard[1]===false,'a muted rider is hidden only for the one who muted',heard);

 console.log('== connection drops and comes back');
 const aPeer0=await A.ev(()=>myPeer);
 ctl.cli.close({code:1011,reason:'test drop'});
 ok(await until(async()=>['offline','reconnecting'].includes(await net(A)),4000,50),'a dropped connection shows Reconnecting (or Offline)',await net(A));
 ok((await A.ev(()=>remotes.size))===0,'A stops showing riders it can no longer hear');
 const sentWhileOff=await A.ev(()=>room.emit('chat',{t:'x'}).then(()=>'sent',()=>'rejected'));
 ok(sentWhileOff==='rejected','chat while disconnected is refused, not silently lost',sentWhileOff);
 ok(await until(async()=>(await net(A))==='online',15000),'A is back Online by itself',await net(A));
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>remotes.size)))).every(n=>n===2),10000),'everyone sees everyone again',await Promise.all(R.map(r=>r.ev(()=>remotes.size))));
 const aPeer1=await A.ev(()=>myPeer);ok(aPeer1&&aPeer1!==aPeer0,'A got a fresh seat id and the game picked it up',[aPeer0,aPeer1]);
 const b1=await B.ev(()=>P.score);await C.ev(p=>emitDerez(p,'Cleo'),await C.ev(()=>[...remotes.values()].find(c=>c.nm==='Bobby').peer));
 ok(await until(async()=>(await B.ev(()=>P.score))===b1+1,3000),'derez credit still works after the reconnect');
 /* phone loses signal and the line goes silent without closing */
 console.log('   (silent line test, about 40 s)');
 ctl.hole=ctl.n;const t0=Date.now();
 ok(await until(async()=>(await net(A))!=='online',45000,250),'a silent line is noticed and Reconnecting shows',await net(A));
 console.log('   noticed after',Math.round((Date.now()-t0)/1000),'s');
 ok(await until(async()=>(await net(A))==='online',15000),'and A recovers on its own',await net(A));
 ok(await until(async()=>(await Promise.all(R.map(r=>r.ev(()=>remotes.size)))).every(n=>n===2),70000,500),'after the old seat times out everyone sees exactly two others',await Promise.all(R.map(r=>r.ev(()=>remotes.size))));
 /* browser goes offline and comes back */
 await B.ctx.setOffline(true);
 ok(await until(async()=>(await net(B))==='offline',3000),'going offline shows Offline');
 await B.ctx.setOffline(false);
 ok(await until(async()=>(await net(B))==='online',15000),'coming back online shows Online again',await net(B));
 ok(await until(async()=>(await B.ev(()=>remotes.size))===2,10000),'and B sees the others',await B.ev(()=>remotes.size));

 console.log('== full arena moves newcomers to the next one');
 const raws=[];for(let i=0;i<7;i++){const w=new WebSocket(WS+'/ws?r=main-1',{headers:{'CF-Connecting-IP':'10.7.7.'+(i+1)}});await new Promise(r=>w.onopen=r);w.send(JSON.stringify({t:'h',u:'raw'+i,p:{nm:'Raw'+i,col:1,me:0}}));raws.push(w);await sleep(40)}
 await sleep(400);
 const D=await rider(b,'Dave');
 ok(await until(async()=>(await net(D))==='online',8000),'a newcomer is let in');
 const sh=await D.ev(()=>GR_NET.shard);ok(sh===2,'and lands in arena 2 because arena 1 is full',sh);
 await D.page.click('#go');await sleep(1500);ok((await D.ev(()=>remotes.size))===0,'arena 2 is separate from arena 1');
 raws.forEach(w=>w.close());

 console.log('== private match by link');
 const E1=await rider(b,'Hosty');await until(async()=>(await net(E1))==='online');
 await E1.ev(()=>{$('lobby').style.display='block';enterLobby('K7M2Q',true)});
 const F1=await rider(b,'Guesty',BASE+'/?m=K7M2Q');
 ok(await until(async()=>(await F1.ev(()=>$('lobby').style.display))==='block',6000),'opening a shared link opens the lobby');
 ok(await F1.ev(()=>location.search)==='','and cleans the code out of the address bar',await F1.ev(()=>location.href));
 ok(await until(async()=>(await Promise.all([E1,F1].map(r=>r.ev(()=>lob.members&&lob.members.length)))).every(n=>n===2),8000),'both riders appear in the lobby',await Promise.all([E1,F1].map(r=>r.ev(()=>lob.members&&lob.members.length))));
 const txt=await F1.ev(()=>$('lobby').textContent);ok(/Hosty/.test(txt)&&/Guesty/.test(txt),'lobby lists both names',txt.slice(0,160));
 await E1.ev(()=>startMatch());
 ok(await until(async()=>(await Promise.all([E1,F1].map(r=>r.ev(()=>run&&lob.started)))).every(Boolean),8000),'the host starts the match and both riders are in it');
 ok(await until(async()=>(await Promise.all([E1,F1].map(r=>r.ev(()=>remotes.size)))).every(n=>n===1),8000),'they see each other in the private arena, not the public one',await Promise.all([E1,F1].map(r=>r.ev(()=>remotes.size))));
 console.log('== page errors');ok(errs.length===0,'no page errors in any client',errs.slice(0,5));
 await b.close();console.log(fails?'FAILED '+fails:'ALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(2)});
