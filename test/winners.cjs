/* Tournament winners (2.16), in a browser: the Winners tab, the trophy badge on board rows, a prize gift landing in Winnings and being
   cashed in, and a win reported when a final ends. Needs Playwright and a FRESH dev server (a gift can only be collected once):
     npx wrangler dev --port 8797 --persist-to /tmp/wstate4 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var WIN_MIN_MS:1500 --var WIN_IP_DAY:5000 \
       --var ACCT_OFF:1 --var GIFT_EXTRA:a1a27ffea710dc79:Browny
   Run: SITE=http://localhost:8797 node test/winners.cjs */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const crypto=require('crypto');
const SITE=process.env.SITE||'http://localhost:8797';
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const idOf=k=>crypto.createHash('sha256').update('gr1:'+k).digest('hex').slice(0,16);
const BK='browsertestonly0abcdefgh1234',CK='cleo0test0only0abcdefgh12345',BID=idOf(BK);
const lb=b=>fetch(SITE+'/lb',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
const get=async me=>(await fetch(SITE+'/lb'+(me?'?me='+me:''))).json();
const until=async(p,fn,arg,t)=>{try{await p.waitForFunction(fn,arg,{timeout:t||10000});return true}catch(e){return false}};
(async()=>{const br=await chromium.launch({args:ARGS});const errs=[];
 /* two riders on the board: Browny (the browser below is this rider, and has a gift waiting) and Cleo, who has won two tournaments */
 await lb({k:BK,kills:30,life:40,nm:'Browny',c:1,pf:'d'});await lb({k:CK,kills:30,life:50,nm:'Cleo',c:1,pf:'m'});
 await lb({k:CK,win:{i:'CLEO:1:uCleo',p:'First Cup',q:0,n:3}});await sleep(1700);await lb({k:CK,win:{i:'CLEO:2:uCleo',p:'Second Cup',q:10,n:5}});
 const seed={name:'Browny',key:BK};
 const ctx=await br.newContext({viewport:{width:1100,height:760}});
 await ctx.addInitScript(s=>{if(!localStorage.getItem('gr-pro')){localStorage.setItem('gr-name',s.name);localStorage.setItem('gr-lbk',s.key);localStorage.setItem('gr-pro',JSON.stringify({cur:'',p:{[s.name.toLowerCase()]:{n:s.name,k:30,b:40,key:s.key,x:0,s:0,gf:0,bf:0,h:0,d:1,f:1,c:0}}}))}},seed);
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|favicon|400|404|429|net::ERR/i.test(m.text()))errs.push('console '+m.text())});
 await p.route('**/fonts.*/**',r=>r.abort());await p.goto(SITE);

 console.log('== a prize the host gave');
 ok(await until(p,()=>typeof WNG!=='undefined'&&WNG.l.some(e=>e.i==='srv:gift-1g-cart')),'the 1G Cart lands in Winnings by itself');
 let w=await p.evaluate(()=>WNG.l.filter(e=>e.i==='srv:gift-1g-cart').map(e=>({k:e.k,p:e.p,n:e.n,v:e.v,c:e.c,cv:e.cv})));
 ok(w.length===1&&w[0].k==='w'&&w[0].p==='1G Cart'&&w[0].v===300&&w[0].n==='Grid Runner'&&!w[0].cv,'as something won, worth 300 credits, not yet cashed in',w);
 await sleep(1200);
 ok((await get(BID)).gifts.length===0,'the site was told, so it is not offered again');
 const ui=await p.evaluate(()=>{prgShow(true,'win');const t=$('prg').innerText.replace(/\s+/g,' ');return{t,btn:[...$('prg').querySelectorAll('button')].map(b=>b.textContent).filter(x=>/Cash in/.test(x))}});
 ok(/Won 1G Cart from Grid Runner/.test(ui.t)&&ui.btn.length===1&&/300 credits/.test(ui.btn[0]),'it shows in the Winnings list with a Cash in button',ui);
 const ci=await p.evaluate(()=>{const e=WNG.l.find(x=>x.i==='srv:gift-1g-cart');const before=CR.b;crCash(e);return{before,after:CR.b,cv:e.cv}});
 ok(ci.before===0&&ci.after===300&&ci.cv===1,'cashing it in adds 300 credits',ci);
 await p.reload();await sleep(2500);
 const again=await p.evaluate(()=>({n:WNG.l.filter(e=>e.i==='srv:gift-1g-cart').length,cv:WNG.l.find(e=>e.i==='srv:gift-1g-cart').cv,cr:CR.b,g:GR_LB.gifts().length}));
 ok(again.n===1&&again.cv===1&&again.cr===300&&again.g===0,'after a reload it is still one entry, still cashed in, and not given twice',again);

 console.log('== the Tourney wins tab (recent wins, 2.26)');
 await p.evaluate(()=>{showG(true);document.querySelector('#glb .tabs [data-t=tw]').click();if(!gRecent)document.querySelector('#glr .grec').click()});
 ok(await until(p,()=>/Est x 99/.test($('glr').innerText)),'it lists the earlier winners');
 const wt=await p.evaluate(()=>({t:$('glr').innerText.replace(/\s+/g,' '),on:document.querySelector('#glb .tabs [data-t=tw]').getAttribute('aria-pressed'),kills:document.querySelector('#glb .tabs [data-t=kills]').getAttribute('aria-pressed'),rows:[...document.querySelectorAll('#glr .grecl .row')].map(r=>r.innerText.replace(/\s+/g,' ').trim())}));
 ok(/Est x 99/.test(wt.t)&&/XIM/.test(wt.t)&&['Est x 99','XIM','Browny'].every(n=>wt.rows.some(r=>r.startsWith(n)&&/1G Cart/.test(r))),'with the 1G Cart next to Est x 99, XIM and Browny',wt.rows);
 ok(wt.rows.some(r=>/^Cleo.*Second Cup/.test(r)&&/5 riders/.test(r)&&/10 credits from the prize pool/.test(r))&&wt.rows.some(r=>/^Cleo.*First Cup/.test(r)&&/3 riders/.test(r)),'a recorded win shows the prize, the riders and the pool credits',wt.rows);
 ok(wt.rows.filter(r=>/earlier tournament/.test(r)).length>=3&&wt.rows.some(r=>/Cleo/.test(r)&&/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/.test(r)),'gifts say "earlier tournament" and real wins carry a date',wt.rows);
 const order=wt.rows.map(r=>r.split(' ')[0]);
 ok(order.indexOf('Cleo')<order.indexOf('XIM')&&wt.on==='true'&&wt.kills==='false','newest first, and the tab button shows it is on',order);
 const chs=(await get()).champs||[];const chOf=n=>chs.filter(c=>c.nm===n);
 ok(['Est x 99','XIM'].every(n=>chOf(n).length===1&&chOf(n)[0].n===1&&chOf(n)[0].p==='1G Cart')&&!chOf('Browny').length,'Est x 99 and XIM each count 1 tournament win for their earlier win (2.41.1); a gift that is not marked as a win (Browny) does not',chs);
 const twb=await p.evaluate(()=>[...document.querySelectorAll('#glr .row.gr:not(.gempty)')].map(r=>({n:r.querySelector('.gnm').textContent,v:r.querySelector('.gv').textContent})));
 ok(['Est x 99','XIM'].every(n=>twb.some(r=>r.n===n&&r.v==='1'))&&!twb.some(r=>r.n==='Browny'),'the Tourney wins board lists Est x 99 and XIM with 1 win each',twb);
 const me=await p.evaluate(()=>[...document.querySelectorAll('#glr .grecl .row.me')].map(r=>r.innerText.split('\n')[0]));
 ok(me.length===1&&me[0]==='Browny','the rider\'s own entry is highlighted',me);

 console.log('== the badge');
 await p.evaluate(()=>document.querySelector('#glb .tabs [data-t=kills]').click());await sleep(300);
 const bd=await p.evaluate(()=>[...document.querySelectorAll('#glr .wbd')].map(b=>{const prev=b.closest('.row');return{t:b.getAttribute('aria-label'),n:b.innerText.trim(),row:prev?prev.innerText.replace(/\s+/g,' ').trim():'',svg:!!b.querySelector('svg')}}));
 ok(bd.some(b=>/Cleo/.test(b.row)&&b.t==='2 tournament wins'&&b.n==='2'&&b.svg)&&!bd.some(b=>/Browny/.test(b.row)),'riders who won get a trophy badge with just the number of wins; a gifted prize is not a win',bd);
 const withWins=(await get()).rows.filter(r=>r.tw>0).length;
 ok(bd.length===withWins&&withWins===1,'and nobody else does (one badge for each rider who has a win)',[bd.length,withWins]);
ok(!(await p.evaluate(()=>!!document.querySelector('#plv .bdc.tw'))),'a rider with only a gifted prize has no badge on their profile card either');
 await p.evaluate(()=>document.querySelector('#glb .tabs [data-t=life]').click());await sleep(300);
 ok((await p.evaluate(()=>document.querySelectorAll('#glr .wbd').length))===withWins,'the badge is on the Game time board as well');
 await p.setViewportSize({width:360,height:700});await p.evaluate(()=>document.querySelector('#glb .tabs [data-t=tw]').click());await sleep(300);
 const ov=await p.evaluate(()=>{const g=$('glb');return{sw:g.scrollWidth,cw:g.clientWidth,bw:document.documentElement.scrollWidth,vw:innerWidth}});
 ok(ov.sw<=ov.cw+1&&ov.bw<=ov.vw+1,'nothing runs off the side on a phone',ov);
 await p.setViewportSize({width:1100,height:760});

 console.log('== the reigning champion (2.42)');
 ok(await p.evaluate(()=>champIs('Cleo')&&!champIs('Browny')&&!champIs('Est x 99')),'the crown goes to Cleo, who has the newest real win (a gift like the one for Est x 99 does not count)');
 ok(await p.evaluate(()=>{const r=[...document.querySelectorAll('#glr .row.gr')].find(x=>/Cleo/.test(x.textContent));return !!(r&&r.querySelector('.gch'))&&document.querySelectorAll('#glr .gch').length===1}),'the leaderboard shows one crown, next to Cleo');
 console.log('== a win from a finished tournament');
 const rp=await p.evaluate(()=>{lob.code='TST123';window.myUid=()=>'uWin';const t={st:3,seq:4,w:'uWin',p:'Trophy Pie',q:25,r:['uWin','uB','uC']};
  const q0=JSON.parse(localStorage.getItem('gr-wq')||'[]').length;tnRep(t);tnRep(t);const q1=JSON.parse(localStorage.getItem('gr-wq')||'[]').length;
  tnRep({...t,seq:5,w:'uB'});tnRep({...t,seq:6,st:2});const q2=JSON.parse(localStorage.getItem('gr-wq')||'[]').length;return{q0,q1,q2}});
 ok(rp.q0===0&&rp.q1===1&&rp.q2===1,'the winner reports once; other riders and unfinished matches report nothing',rp);
 ok(await until(p,()=>JSON.parse(localStorage.getItem('gr-wq')||'[]').length===0,null,12000),'the report is sent and leaves the waiting list');
 const sv=(await get()).wins.find(x=>x.p==='Trophy Pie');
 ok(sv&&sv.id===BID&&sv.nm==='Browny'&&sv.q===25&&sv.n===3,'the site has it under the rider\'s name, with the pool and the riders',sv);
 await p.evaluate(()=>{GR_LB.refresh()});
 ok(await until(p,()=>/Trophy Pie/.test($('glr').innerText),null,12000),'the open Winners tab picks it up');
 ok(await until(p,()=>champIs('Browny')&&!champIs('Cleo'),null,15000),'Browny wins a tournament: the crown moves from Cleo to Browny');
 ok(await p.evaluate(()=>{document.querySelector('#glb .tabs [data-t=kills]').click();const c=[...document.querySelectorAll('#glr .gch')];return c.length===1&&/Browny/.test(c[0].closest('.row').textContent)}),'the leaderboard crown moves with it');
 ok(await p.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');const fake={col:0x19e6ff,lv:5};const sp={userData:{cv:document.createElement('canvas'),tx:{}}};sp.userData.cv.width=TGW;sp.userData.cv.height=TGH;tagPaint(sp,fake,'Browny',true);const d=sp.userData.cv.getContext('2d').getImageData(0,0,TGW,40).data;let gold=0;for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]>190&&d[i+1]<225&&d[i+2]<90)gold++;return gold>40}),'the name tag of Browny in the arena has the gold crown');
 const bt=await p.evaluate(()=>{document.querySelector('#glb .tabs [data-t=kills]').click();return new Promise(r=>setTimeout(()=>r([...document.querySelectorAll('#glr .wbd')].map(b=>b.getAttribute('aria-label'))),400))});
 ok(bt.includes('1 tournament win')&&!bt.some(t=>/Trophy Pie|1G Cart/.test(t)),'and the rider now has a badge for their 1 win, with no prize text',bt);
await p.evaluate(()=>{showG(false)});await sleep(200); ok(await until(p,()=>{const b=document.querySelector('#plv .bdc.tw');return b&&b.innerText.trim()==='1 tournament win'&&!!b.querySelector('svg')},null,8000),'their own profile card in the menu shows the trophy badge with 1 tournament win (2.34)',await p.evaluate(()=>$('plv').innerText));
 ok(await until(p,()=>{const b=document.querySelector('#plv .bdc.ch');return !!b&&/champion/i.test(b.innerText)},null,8000),'and, as the reigning champion, the Champion badge (2.42)',await p.evaluate(()=>$('plv').innerText));

 console.log('== a report waits for the site');
 const sw=await p.evaluate(()=>{window.myUid=()=>'uWin';const o=[];lob.code='TST124';const keep=localStorage.getItem('gr-wq');GR_LB.win({i:'TST124:1:uWin',p:'Later',q:0,n:2});o.push(JSON.parse(localStorage.getItem('gr-wq')).length);
  GR_LB.win({i:'bad id!',p:'x',q:0,n:2});o.push(JSON.parse(localStorage.getItem('gr-wq')).length);return o});
 ok(JSON.stringify(sw)==='[1,1]','a report is kept on the device until the site takes it, and a malformed id is ignored',sw);
 await p.reload();await sleep(1000);
 ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('gr-wq')||'[]').length)<=1,'it survives a reload (or has been delivered by now)');

 console.log('== not on the Claude copy');
 const c2=await br.newContext({viewport:{width:1000,height:700}});const q=await c2.newPage();
 await q.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await q.route('**/fonts.*/**',r=>r.abort());
 await q.goto('file://'+path.join(__dirname,'..','game','grid-runner.html'));await q.waitForTimeout(600);
 const off=await q.evaluate(()=>({hid:!document.querySelector('#glb .tabs [data-t=win]'),vis:'none',live:LIVE,g:(()=>{try{gGifts();return 'ok'}catch(e){return e.message}})()}));
 ok(off.hid&&off.vis==='none'&&!off.live&&off.g==='ok','there is no separate Winners tab any more (2.26), and nothing breaks without a Worker',off);
 const ch=await p.evaluate(()=>{const c=CHANGES.find(x=>x[0]==='2.16.0');return{v:VER,c:c?c[1]:''}});
 ok(/Tournament winners/.test(ch.c),'the what is new list has the 2.16.0 entry (VER is always the newest version, so it is not compared)',ch);
 ok(!errs.length,'no page errors',errs);await br.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})();
