/* Accounts (2.15): the create / log in / URGENT screens, name clashes, forgot password, change password, log out.
   2.66: a new rider is a guest who rides at once; back at the menu after a ride (and from the Guest button) they are asked to save their rider.
   Tournaments are for riders with an account: a guest gets the account screen instead, and the server refuses their sign-ups.
   Needs Playwright and a dev server with accounts ON and short limits:
     npx wrangler dev --port 8798 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var ACCT_RPM:5000 --var ACCT_NEW_DAY:5000
   Run: SITE=http://localhost:8798 OFFSITE=http://localhost:8799 node test/accounts.cjs     (OFFSITE: a server started with --var ACCT_OFF:1)
   The passwords here are made-up test values for this app.
   2.78: the waits for a page and for the account screen are long (90 s, 20 s): with several WebGL pages open a slower PC needs more than 6 s. */
const rename=async(p,v)=>{await p.evaluate(()=>pnlOpen().forEach(id=>PNL[id]()));await p.click('#mpen');await p.fill('#nedi',v);await p.press('#nedi','Enter');}; /* 2.64.1: the pencil opens the name editor */
const {chromium}=require('playwright');
const SITE=process.env.SITE||'http://localhost:8798',OFFSITE=process.env.OFFSITE||'';
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const rnd=n=>Array.from({length:n},()=>'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random()*36)]).join('');
const tag=rnd(4);const PW='good-pass-'+rnd(5),PW2='other-pass-'+rnd(5),PW3='third-pass-'+rnd(5);
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const api=async(b)=>{const r=await fetch(SITE+'/acct',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return{s:r.status,j:await r.json().catch(()=>({}))}};
(async()=>{const br=await chromium.launch({args:ARGS});const errs=[];
 const mk=async(name,seed,opt)=>{const ctx=await br.newContext({viewport:(opt&&opt.vp)||{width:1100,height:760}});
  if(seed)await ctx.addInitScript(s=>{if(!localStorage.getItem('gr-pro')){localStorage.setItem('gr-name',s.name);localStorage.setItem('gr-pro',JSON.stringify({cur:'',p:{[s.name.toLowerCase()]:{n:s.name,k:s.k,b:s.b,key:s.key,x:s.x,s:0,gf:0,bf:0,h:0,d:1,f:1,c:0}}}))}},seed);
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(name+' PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|favicon|400|429|401|409|net::ERR/i.test(m.text()))errs.push(name+' console '+m.text())});
  await p.route('**/fonts.*/**',r=>r.abort());await p.goto((opt&&opt.site)||SITE,{timeout:90000});return{ctx,p}};
 const gate=async(p,t)=>{try{await p.waitForFunction(()=>getComputedStyle(document.getElementById('acg')).display!=='none',null,{timeout:t||20000});return true}catch(e){return false}};
 const open=p=>p.evaluate(()=>getComputedStyle(document.getElementById('acg')).display!=='none');
 const waitClosed=async(p,t)=>{const e=Date.now()+(t||6000);while(Date.now()<e){if(!(await open(p)))return true;await sleep(150)}return false};
 const txt=p=>p.evaluate(()=>document.getElementById('acg').innerText);
 const fill=async(p,o)=>{for(const k of Object.keys(o))await p.fill('#acf-'+k,o[k])};
 const guestAsk=async p=>{await p.waitForSelector('#mgst:not([hidden])',{timeout:20000});await p.click('#mgst');return gate(p,3000)}; /* 2.66: the Guest button on the menu card */
 const press=async(p,re)=>{await p.evaluate(re=>{const b=[...document.querySelectorAll('#acg button')].find(x=>new RegExp(re,'i').test(x.textContent));if(!b)throw new Error('no button '+re);b.click()},re.source||re);await p.waitForFunction(()=>!AC.busy,null,{timeout:20000})};

 /* ===== a brand new rider: a guest who rides at once (2.66), and is asked back at the menu ===== */
 const A=await mk('A');
 ok(!(await gate(A.p,3500)),'a brand new rider gets no account screen: they can ride straight away');
 const g0=await A.p.evaluate(()=>({n:myName,gst:!document.getElementById('mgst').hidden,t:document.getElementById('mgst').innerText,key:PRO.p[PRO.cur].key}));
 ok(/^Rider\d{4}$/.test(g0.n)&&g0.gst&&/guest/i.test(g0.t)&&/Save your rider/.test(g0.t),'they ride under the automatic name, with a Guest button on the menu card',g0);
 await A.p.click('#go');await sleep(2500);
 ok(await A.p.evaluate(()=>run)&&!(await open(A.p)),'Play starts the ride');
 await A.p.evaluate(()=>toMenu());
 ok(await gate(A.p,4000),'back on the menu after the ride, they are asked to save their rider');
 let t=await txt(A.p);
 ok(/Save your rider/.test(t)&&t.includes(g0.n)&&/Not now/.test(t)&&!/URGENT/.test(t),'it says Save your rider, names the guest, has Not now and is not the URGENT version',t.slice(0,160));
 const cov=await A.p.evaluate(()=>{const b=document.getElementById('go').getBoundingClientRect();const e=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return{inG:!!(e&&e.closest('#acg')),inert:document.getElementById('ov').inert}});
 ok(cov.inG&&cov.inert,'the menu behind it cannot be clicked or tabbed to while it is open (Start is covered and inert)',cov);
 await A.p.keyboard.press('Escape');await sleep(200);
 ok(!(await open(A.p))&&!(await A.p.evaluate(()=>document.getElementById('ov').inert)),'Escape (Not now) closes it and gives the menu back');
 await A.p.evaluate(()=>acAsk());await sleep(300);
 ok(!(await open(A.p)),'it does not ask again by itself the same day');
 ok(await guestAsk(A.p),'the Guest button opens it any time');
 const nm='Zed '+tag;
 await fill(A.p,{name:nm,pw:'short',pw2:'short'});await press(A.p,/Create account/);await sleep(200);
 ok(/at least 8/.test(await txt(A.p)),'a short password is refused on the spot');
 await fill(A.p,{pw:PW,pw2:PW2});await press(A.p,/Create account/);await sleep(200);
 ok(/do not match/.test(await txt(A.p)),'two different passwords are refused');
 await fill(A.p,{name:'x',pw:PW,pw2:PW});await press(A.p,/Create account/);await sleep(200);
 ok(/cannot be used/.test(await txt(A.p)),'a one letter name is refused');
 await fill(A.p,{name:'Claude',pw:PW,pw2:PW});await press(A.p,/Create account/);await sleep(500);
 ok(/kept by the game/.test(await txt(A.p)),'a name the game keeps for itself is refused');
 await fill(A.p,{name:nm,pw:PW,pw2:PW});await press(A.p,/Create account/);await sleep(900);
 t=await txt(A.p);
 ok(/You are protected/.test(t)&&!(await A.p.inputValue('#acg input[readonly]')),'the account is made with recovery masked');
 await press(A.p,/^Reveal$/);
 ok(/^GRK1\./.test(await A.p.inputValue('#acg input[readonly]')),'Reveal makes the recovery code available to save');
 const sA=await A.p.evaluate(()=>({n:myName,cur:PRO.cur,a:PRO.p[PRO.cur]&&PRO.p[PRO.cur].a,key:PRO.p[PRO.cur]&&PRO.p[PRO.cur].key,box:document.querySelector('#ov .prof input').value}));
 ok(sA.n===nm&&sA.a===1&&sA.box===nm,'the rider now has that name and is marked protected',sA);
 ok(sA.key===g0.key,'the account is the guest rider itself: the same private key, so their level and records stay',[sA.key,g0.key]);
 const code=await A.p.inputValue('#acg input[readonly]');
 await press(A.p,/^Hide$/);
 await press(A.p,/Start riding/);await sleep(200);
 ok(!(await open(A.p))&&!(await A.p.evaluate(()=>document.getElementById('ov').inert)),'Start riding closes it and gives the menu back');
 ok(await A.p.evaluate(()=>document.getElementById('mgst').hidden),'and the Guest button is gone');
 await A.p.reload();await sleep(1800);
 ok(!(await open(A.p)),'after a reload a protected rider is not asked again');
 ok((await api({a:'chk',u:nm,k:sA.key})).j.s==='mine','the server agrees the name is theirs');

 /* ===== another device logs in ===== */
 const B=await mk('B');await guestAsk(B.p);
 await press(B.p,/already have an account/);await sleep(150);
 t=await txt(B.p);ok(/Log in/.test(t),'"I already have an account" goes to Log in');
 await fill(B.p,{name:nm,pw:PW2});await press(B.p,/^Log in$/);await sleep(700);
 ok(/Wrong name or password/.test(await txt(B.p))&&await open(B.p),'a wrong password is refused and the screen stays');
 await fill(B.p,{name:nm.toUpperCase(),pw:PW});await press(B.p,/^Log in$/);await sleep(1200);
 const sB=await B.p.evaluate(()=>({n:myName,a:PRO.p[PRO.cur]&&PRO.p[PRO.cur].a,key:PRO.p[PRO.cur]&&PRO.p[PRO.cur].key}));
 ok(await waitClosed(B.p),'the right password (name in any case) lets the rider in');
 ok(sB.n===nm&&sB.a===1&&sB.key===sA.key,'it is the same rider: same name as made, same private key, so the same leaderboard row',sB);
 await B.ctx.close();

 /* ===== an existing rider, the URGENT screen ===== */
 const vet='Vet '+tag,vkey=rnd(32);
 const V=await mk('V',{name:vet,k:50,b:30,key:vkey,x:900});
 ok(await gate(V.p),'a rider who already rides gets the account screen too');
 t=await txt(V.p);
 ok(/URGENT/.test(t)&&/Add a password to your account/.test(t)&&/cannot ride until/.test(t),'and it is the URGENT one, saying they cannot ride until it is done',t.slice(0,160));
 const ro=await V.p.evaluate(()=>({ro:document.getElementById('acf-name').readOnly,v:document.getElementById('acf-name').value,col:getComputedStyle(document.querySelector('#acg .urgb')).backgroundColor}));
 ok(ro.ro&&ro.v===vet&&/255, 59, 77/.test(ro.col),'their name is filled in and locked, and the banner is red',ro);
 ok(/Protect "Vet/.test(t),'the button names the rider');
 await fill(V.p,{pw:PW,pw2:PW});await press(V.p,/Protect/);await sleep(1000);
 ok(/You are protected/.test(await txt(V.p)),'adding a password protects them');
 const sV=await V.p.evaluate(()=>({n:myName,k:gKills,x:PROG.xp,key:PRO.p[PRO.cur].key,a:PRO.p[PRO.cur].a}));
 ok(sV.n===vet&&sV.k===50&&sV.key===vkey&&sV.a===1&&sV.x>=900,'their name, kills, level and private key are untouched',sV);
 await press(V.p,/Start riding/);

 /* the same rider on a second device: level and kills come back with the login */
 await V.p.evaluate(()=>{FR.on=true;return frSync(true)});await sleep(1500);
 await V.p.evaluate(()=>{gDirty=true;gFlush()});await sleep(1500);
 const V2=await mk('V2');await guestAsk(V2.p);await press(V2.p,/already have an account/);await sleep(100);
 await fill(V2.p,{name:vet,pw:PW});await press(V2.p,/^Log in$/);await waitClosed(V2.p);
 let lv2=null;for(let i=0;i<14&&!(lv2&&lv2.x>=900);i++){await sleep(1000);lv2=await V2.p.evaluate(()=>({x:PROG.xp,k:gKills,n:myName}))}
 ok(lv2&&lv2.n===vet&&lv2.x>=900&&lv2.k>=50,'logging in on a second device brings the level (XP) and kills back',lv2);
 await V2.ctx.close();
 await V.ctx.close();

 /* ===== a rider who still has the automatic name ===== */
 const au='Rider'+(1000+Math.floor(Math.random()*8999)),AU=await mk('AU',{name:au,k:12,b:8,key:rnd(32),x:200});
 ok(!(await gate(AU.p,3500)),'a rider who has ridden under an automatic name is a guest too: no screen when the game opens (2.66)');
 const auf=await AU.p.evaluate(()=>({n:myName,gst:!document.getElementById('mgst').hidden,x:PROG.xp}));
 ok(auf.n===au&&auf.gst&&auf.x>=200,'they keep their name and level, with the Guest button',auf);
 await AU.ctx.close();
 /* a guest whose automatic name has become somebody's account gets a new automatic name and keeps the rest */
 const at='Rider'+(1000+Math.floor(Math.random()*8999)),atk=rnd(32);
 const taken=await api({a:'new',u:at,p:PW,k:rnd(32)});
 const AT=await mk('AT',{name:at,k:7,b:4,key:atk,x:300});await sleep(3000);
 const atf=await AT.p.evaluate(()=>({n:myName,key:PRO.p[PRO.cur].key,x:PROG.xp,k:gKills,gst:!document.getElementById('mgst').hidden}));
 ok(taken.j.ok&&!(await open(AT.p))&&/^Rider\d{4}$/.test(atf.n)&&atf.n!==at&&atf.key===atk&&atf.x>=300&&atf.k===7&&atf.gst,'a guest whose automatic name became an account gets a new one, no screen, same rider',{taken:taken.j,atf});
 await AT.ctx.close();

 /* ===== the same name, two riders ===== */
 const key2=rnd(32);
 const C=await mk('C',{name:nm,k:20,b:10,key:key2,x:300});
 ok(await gate(C.p),'a rider on another device whose name was already protected gets the screen');
 t=await txt(C.p);
 ok(/URGENT/.test(t)&&/Log in/.test(t)&&/already belongs to an account/.test(t),'it is the Log in screen with the URGENT banner',t.slice(0,200));
 await press(C.p,/Pick a different name/);await sleep(150);
 t=await txt(C.p);ok(/Create your account/.test(t)&&/another account/.test(t),'they can pick a different name instead');
 const nm3='Zee '+tag;
 await fill(C.p,{name:nm,pw:PW3,pw2:PW3});await press(C.p,/Create account/);await sleep(800);
 ok(/already has an account/.test(await txt(C.p)),'choosing the taken name again is refused, pointing to Log in');
 await fill(C.p,{name:nm3,pw:PW3,pw2:PW3});await press(C.p,/Create account/);await sleep(1000);
 const sC=await C.p.evaluate(()=>({n:myName,k:gKills,key:PRO.p[PRO.cur].key,a:PRO.p[PRO.cur].a,old:!!PRO.p[nmKey('x')]}));
 ok(/You are protected/.test(await txt(C.p))&&sC.n===nm3&&sC.k===20&&sC.key===key2&&sC.a===1,'the second rider keeps their kills and key under the new name',sC);
 await press(C.p,/Start riding/);
 await C.ctx.close();

 /* ===== a name already on the leaderboard under somebody else ===== */
 const held='Hold '+tag,hk=rnd(32);
 /* the leaderboard takes 30 writes a minute from one address, and this test (with runs just before it) can use them up: retry until it is taken */
 for(let i=0;i<45;i++){const r=await fetch(SITE+'/lb',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({k:hk,kills:9,life:12,nm:held,c:1,pf:''})});if(r.status===204)break;await sleep(2000)}
 const H=await mk('H',{name:held,k:5,b:5,key:rnd(32),x:100});
 ok(await gate(H.p),'a rider whose name is on the leaderboard under someone else gets the screen');
 t=await txt(H.p);
 ok(/already on the leaderboard under another rider/.test(t)&&await H.p.evaluate(()=>document.getElementById('acf-name').value==='')&&await H.p.evaluate(()=>!document.getElementById('acf-name').readOnly),'it explains, and the name box is empty and open',t.slice(0,200));

 await H.ctx.close();
 /* ===== forgot the password ===== */
 const F=await mk('F');await guestAsk(F.p);await press(F.p,/already have an account/);await sleep(100);await press(F.p,/Forgot password/);await sleep(150);
 t=await txt(F.p);ok(/Set a new password/.test(t),'Forgot password opens the reset screen');
 await fill(F.p,{name:nm,pw:PW3,pw2:PW3});await press(F.p,/Set new password/);await sleep(200);
 ok(/Paste your recovery code/.test(await txt(F.p)),'without a code (and no saved rider on this device) it asks for one');
 await fill(F.p,{code:'GRK1.nonsense'});await press(F.p,/Set new password/);await sleep(200);
 ok(/not valid/.test(await txt(F.p)),'a made up code is refused');
 await fill(F.p,{name:nm3,code});await press(F.p,/Set new password/);await sleep(200);
 ok(/for "Zed/.test(await txt(F.p)),'a code for a different name is refused');
 await fill(F.p,{name:nm,code,pw:PW3,pw2:PW3});await press(F.p,/Set new password/);await sleep(1500);
 ok(await waitClosed(F.p),'the right recovery code sets the new password and logs the rider in');
 await F.ctx.close();
 ok((await api({a:'login',u:nm,p:PW3})).j.ok&&(await api({a:'login',u:nm,p:PW})).s===401,'and the new password is the one that works now');

 /* ===== change the password and log out, from Settings, Account (2.58; it was in Progress) ===== */
 await A.p.evaluate(()=>acctGo());await sleep(300);
 const acc=await A.p.evaluate(()=>document.getElementById('stg').innerText);
 ok(/Account/.test(acc)&&/Password/.test(acc)&&/protected by a password/.test(acc)&&/Change password/.test(acc),'Settings has an Account section with the password',acc.slice(0,60));
 const pws=await A.p.$$('#stac > input[type=password]');
 ok(pws.length===3,'with three password boxes');
 await pws[0].fill('wrong-old-pass');await pws[1].fill(PW2);await pws[2].fill(PW2);
 await A.p.evaluate(()=>[...document.querySelectorAll('#stg button')].find(b=>/Change password/.test(b.textContent)).click());await sleep(800);
 ok(/Wrong name or password/.test(await A.p.evaluate(()=>document.getElementById('stg').innerText)),'the wrong current password changes nothing');
 const pw2s=await A.p.$$('#stac > input[type=password]');
 await pw2s[0].fill(PW3);await pw2s[1].fill(PW2);await pw2s[2].fill(PW2);
 await A.p.evaluate(()=>[...document.querySelectorAll('#stg button')].find(b=>/Change password/.test(b.textContent)).click());await sleep(900);
 ok(/Password changed/.test(await A.p.evaluate(()=>document.getElementById('stg').innerText))&&(await api({a:'login',u:nm,p:PW2})).j.ok,'the right one changes it');
 const lo=async()=>A.p.evaluate(()=>[...document.querySelectorAll('#stg button')].find(b=>/Log out|Press again/.test(b.textContent)).click());
 await lo();await sleep(150);
 ok(/Press again/.test(await A.p.evaluate(()=>document.getElementById('stg').innerText)),'Log out asks to be pressed twice');
 await lo();await sleep(1200);
 const out=await A.p.evaluate(()=>({name:myName,n:Object.keys(PRO.p)}));
 ok(await gate(A.p,3000)&&/Save your rider/.test(await txt(A.p))&&!/URGENT/.test(await txt(A.p))&&!(await A.p.evaluate(n=>Object.values(PRO.p).some(q=>q.n===n),nm)),'logging out removes the rider from the device, which rides as a guest, and offers the account screen',out);
 ok(/^Rider\d{4}$/.test(await A.p.evaluate(()=>myName)),'with a new automatic name',await A.p.evaluate(()=>myName));
 await fill(A.p,{name:nm,pw:PW2});await press(A.p,/already have an account/);await sleep(100);await fill(A.p,{name:nm,pw:PW2});await press(A.p,/^Log in$/);await sleep(1200);
 ok(await waitClosed(A.p)&&(await A.p.evaluate(()=>myName))===nm,'and logging back in brings the same rider back');

 /* ===== switching to a new name on a protected device ===== */
 const nm4='Zoe '+tag;
 await rename(A.p,nm4);
 ok(await gate(A.p,4000),'typing a new name in the menu name box opens the account screen for it');
 t=await txt(A.p);ok(/Create your account/.test(t)&&/Cancel/.test(t),'with a Cancel button',t.slice(0,80));
 await press(A.p,/Cancel/);await sleep(300);
 ok((await A.p.evaluate(()=>myName))===nm&&(await A.p.inputValue('#ov .prof input'))===nm&&!(await open(A.p)),'Cancel puts the old name back');
 await rename(A.p,nm4);await gate(A.p,4000);
 await fill(A.p,{pw:PW3,pw2:PW3});
 ok((await A.p.inputValue('#acf-name'))===nm4,'the typed name is filled in');
 await press(A.p,/Create account/);await sleep(1000);await press(A.p,/Start riding/);await sleep(200);
 const sw=await A.p.evaluate(()=>({n:myName,cur:PRO.cur,names:Object.values(PRO.p).map(q=>q.n+':'+q.a).sort()}));
 ok(sw.n===nm4&&sw.names.includes(nm4+':1')&&sw.names.includes(nm+':1'),'the second name is its own protected rider next to the first',sw);
 await rename(A.p,nm);await sleep(1200);
 ok((await A.p.evaluate(()=>myName))===nm&&!(await open(A.p)),'switching back to the first protected name needs no password on this device');

 /* ===== tournaments need an account (2.66) ===== */
 {const TG=await mk('TG');await sleep(1500);
  const tgKey=await TG.p.evaluate(()=>PRO.p[PRO.cur].key);
  await TG.p.evaluate(()=>document.getElementById('tnm').click());
  ok(await gate(TG.p,3000),'a guest who presses Tournament gets the account screen');
  let tt=await txt(TG.p);
  ok(/Tournaments need an account/.test(tt)&&/Not now/.test(tt)&&await TG.p.evaluate(()=>document.getElementById('lobby').style.display!=='block'),'it says tournaments need an account, and the tournament panel stays shut',tt.slice(0,120));
  await press(TG.p,/Not now/);await sleep(200);
  const tsc=async o=>(await (await fetch(SITE+'/tsched',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)})).json());
  let tj=await tsc({a:'make',k:tgKey,n:'Guesty',at:Date.now()+3600e3,mx:4});
  ok(tj.e==='acct','the server will not let a guest schedule a tournament',tj);
  const mkd=await tsc({a:'make',k:sA.key,n:nm,at:Date.now()+3600e3,mx:4});
  ok(mkd.ok&&mkd.id,'a rider with an account can (this test server has no Discord bot, so the Discord check is off)',mkd);
  await sleep(1600);
  tj=await tsc({a:'join',k:tgKey,n:'Guesty',id:mkd.id});
  ok(tj.e==='acct','and a guest cannot sign up for it',tj);
  const ro=await TG.p.evaluate(()=>{const m=lob.members;lob.members=[{by:'a1',presence:{nm:'A'}},{by:'g1',presence:{nm:'G',gu:1}},{by:'n1',presence:{nm:'N',nd:1}},{by:'b1',presence:{nm:'B'}}];const r=tnRoster(),s=tnStat(lob.members[1]),s2=tnStat(lob.members[2]);lob.members=m;return{r,s,s2}});
  ok(ro.r.join()==='a1,b1'&&/guest/.test(ro.s)&&/Discord/.test(ro.s2),'in a tournament lobby guests and riders without Discord (2.66.2) are left out of the bracket and shown as watching',ro);
  await TG.p.evaluate(()=>document.getElementById('tnm').click());await gate(TG.p,3000);
  await fill(TG.p,{name:'Tg'+tag,pw:PW,pw2:PW});await press(TG.p,/Create account/);await TG.p.waitForFunction(()=>[...document.querySelectorAll('#acg button')].some(x=>/Start riding/.test(x.textContent)),null,{timeout:8000});await press(TG.p,/Start riding/);
  let lo=false;for(let i=0;i<20&&!lo;i++){await sleep(150);lo=await TG.p.evaluate(()=>document.getElementById('lobby').style.display==='block'&&/Upcoming tournaments|Host a tournament/.test(document.getElementById('lobby').textContent))}
  ok(lo,'after making the account there, the tournament panel opens');
  await sleep(1600);
  tj=await tsc({a:'join',k:tgKey,n:'Tg'+tag,id:mkd.id});
  ok(tj.ok,'and now they can sign up',tj);
  await sleep(1600);
  ok((await tsc({a:'cancel',k:sA.key,n:nm,id:mkd.id})).ok,'(test tournament cancelled)');
  await TG.ctx.close()}

 /* ===== a ride is never covered ===== */
 const R=await mk('R');await sleep(1500);
 await R.p.evaluate(()=>{AC.open=0;document.getElementById('acg').style.display='none';for(const e of document.querySelectorAll('[data-acin]')){e.inert=false}});
 await R.p.evaluate(()=>{run=true;AC.pend={t:{name:'',key:'k'.repeat(24),q:null,state:'free',urg:0},cancel:null}});await sleep(2200);
 ok(!(await open(R.p)),'while a ride is on, a waiting account screen stays hidden');
 await R.p.evaluate(()=>{run=false});await sleep(1500);
 ok(await gate(R.p,2000),'and appears when the rider is back at the menu');
 await R.ctx.close();

 /* ===== phone size ===== */
 const M=await mk('M',null,{vp:{width:360,height:640}});await guestAsk(M.p);
 const geo=await M.p.evaluate(()=>{const b=document.querySelector('#acg .box').getBoundingClientRect(),g=document.getElementById('acg');const btns=[...g.querySelectorAll('button')].map(x=>x.getBoundingClientRect());return{w:b.width,l:b.left,r:b.right,sw:g.scrollWidth,cw:g.clientWidth,over:btns.some(x=>x.right>innerWidth+1)}});
 ok(geo.l>=0&&geo.r<=360&&geo.sw<=geo.cw&&!geo.over,'on a 360 pixel wide phone the screen fits without sideways scrolling',geo);
 const reach=await M.p.evaluate(()=>{const g=document.getElementById('acg');g.scrollTop=g.scrollHeight;const b=[...g.querySelectorAll('button')].find(x=>/Create account/.test(x.textContent)).getBoundingClientRect();return b.bottom<=innerHeight+1&&b.top>=0});
 ok(reach,'and the Create account button can be scrolled into view');

 /* ===== accounts switched off on the server ===== */
 if(OFFSITE){const O=await mk('O',null,{site:OFFSITE});await sleep(2000);
  ok(!(await open(O.p))&&await O.p.evaluate(()=>document.getElementById('mgst').hidden),'with accounts switched off on the server there are no account screens (and no Guest button)');
  await rename(O.p,'Plain'+tag);await sleep(600);
  ok((await O.p.evaluate(()=>myName))==='Plain'+tag&&(await O.p.evaluate(()=>PRO.cur))==='plain'+tag,'and names switch as they did before');await O.ctx.close()}

 ok(errs.length===0,'no page errors',errs.slice(0,4));
 await br.close();console.log(fails?'\n'+fails+' FAILED':'\nALL OK');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(1)});
