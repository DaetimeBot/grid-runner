/* Claude in the 1v1 duel (2.27): the space-reading brain, its moods and look, and the exclusive ladder for beating it.
   Needs Playwright. Run: node test/claude-duel.cjs [path to grid-runner.html]
   The strength check plays Claude against a scripted rider with the page's own game loop stepped by hand (no drawing), so it runs in seconds.
   Easy, Normal and Hard are measured in round wins against that rider: the 2.24 brain (vor 0) scored 55 to 57% on Normal and Hard; 2.27 scores about 70% on Normal and 80 to 85% on Hard.
   2.71.5: Normal is a bit harder, about 77% (68% before); Hard about 94%. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const THREE=fs.readFileSync(path.join(__dirname,'..','public','vendor','three.min.js'),'utf8');
const FILE=process.argv[2]||path.join(__dirname,'..','game','grid-runner.html');
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
async function open(browser,ctx){const page=await ctx.newPage();const errs=[];
 page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/fonts|net::ERR|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
 await page.route('**/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:THREE}));await page.route('**/fonts.*/**',r=>r.abort());
 await page.goto('file://'+FILE);await page.waitForTimeout(800);return{page,errs}}
(async()=>{const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1000,height:640}});
 {const {page,errs}=await open(browser,ctx);

  /* ---- the ladder ---- */
  const L0=await page.evaluate(()=>({n:CWN,d:cwNext(),ex:EXR.length,bits:EXR.length<=31,names:EXR.filter(e=>/^cl\d/.test(e[0])).map(e=>e[0]),rungs:CLD.map(c=>c[0])}));
  ok(L0.n===0&&L0.d===5&&L0.bits&&L0.names.join()==='cl5,cl10,cl25,cl50,cl100'&&L0.rungs.join()==='5,10,25,50,100','the ladder starts at 0 wins with rungs 5, 10, 25, 50, 100',L0);
  const E=await page.evaluate(()=>{dname='easy';const t=duelWinRewards();return{n:CWN,t,duelist:exHas('duelist'),slayer:exHas('slayer')}});
  ok(E.n===0&&E.duelist&&!E.slayer&&/Easy/.test(E.t),'a win on Easy gives Duelist but does not count toward the ladder',E);
  const N4=await page.evaluate(()=>{dname='normal';let t='';for(let i=0;i<4;i++)t=duelWinRewards();return{n:CWN,t,cl5:exHas('cl5'),slayer:exHas('slayer')}});
  ok(N4.n===4&&!N4.cl5&&!N4.slayer&&/Claude defeats: 4 \(next reward at 5\)/.test(N4.t),'4 wins on Normal: counted, no reward yet, next reward at 5',N4);
  const N5=await page.evaluate(()=>{const t=duelWinRewards();return{n:CWN,t,cl5:exHas('cl5'),clay:colOK(0xb85c3a),kraft:colOK(0xd2b48c),parchment:colOK(0xfff0c2),syn:okL(STY[8][1],STY[8][2]),banner:document.getElementById('pk').textContent}});
  ok(N5.n===5&&N5.cl5&&N5.clay&&N5.kraft&&!N5.parchment&&!N5.syn&&/Sparring Partner/.test(N5.banner)&&/Clay color/.test(N5.banner),'the 5th win unlocks Sparring Partner (Clay and Kraft) and says so',N5);
  const N10=await page.evaluate(()=>{for(let i=0;i<5;i++)duelWinRewards();return{n:CWN,cl10:exHas('cl10'),syn:okL(STY[8][1],STY[8][2]),name:STY[8][0],cl25:exHas('cl25')}});
  ok(N10.n===10&&N10.cl10&&N10.syn&&N10.name==='Synapse'&&!N10.cl25,'the 10th win unlocks Debugger: the Synapse trail',N10);
  const N25=await page.evaluate(()=>{for(let i=0;i<15;i++)duelWinRewards();return{n:CWN,cl25:exHas('cl25'),burst:okL(DBR[8][1],DBR[8][3]),name:DBR[8][0],cl50:exHas('cl50')}});
  ok(N25.n===25&&N25.cl25&&N25.burst&&N25.name==='Segfault'&&!N25.cl50,'the 25th win unlocks Red Teamer: the Segfault derez burst',N25);
  const H=await page.evaluate(()=>{dname='hard';duelWinRewards();return{n:CWN,slayer:exHas('slayer'),neural:okL(GLOW[10][1],GLOW[10][3])}});
  ok(H.n===26&&H.slayer&&H.neural,'a Hard win counts too and gives Claude Slayer (Neural glow)',H);
  const N50=await page.evaluate(()=>{dname='normal';for(let i=0;i<24;i++)duelWinRewards();return{n:CWN,cl50:exHas('cl50'),glow:okL(GLOW[11][1],GLOW[11][3]),name:GLOW[11][0],cl100:exHas('cl100')}});
  ok(N50.n===50&&N50.cl50&&N50.glow&&N50.name==='Token Stream'&&!N50.cl100,'the 50th win unlocks Grandmaster: the Token Stream glow',N50);

  /* ---- saved per rider, shown in Progress ---- */
  await page.evaluate(()=>{prgShow(true,'prog')});await page.waitForTimeout(200);
  const U=await page.evaluate(()=>{const t=document.getElementById('cld').textContent,rows=[...document.querySelectorAll('#prg .rw.ex')].map(r=>r.textContent);return{t,sp:rows.find(r=>/Sparring/.test(r)),sing:rows.find(r=>/Singularity/.test(r))}});
  ok(/Normal or Hard: 50\. Next reward at 100/.test(U.t)&&/earned/.test(U.sp)&&/\(50\/100\)/.test(U.sing),'Progress shows the count, the next rung and N/100 on the rungs not yet earned',U);
  await page.evaluate(()=>{prgShow(false)});
  await page.reload();await page.waitForTimeout(800);
  const R=await page.evaluate(()=>({n:CWN,cl50:exHas('cl50'),cl100:exHas('cl100')}));
  ok(R.n===50&&R.cl50&&!R.cl100,'the count and the unlocks survive a reload',R);
  const C100=await page.evaluate(()=>{dname='normal';for(let i=0;i<50;i++)duelWinRewards();return{n:CWN,cl100:exHas('cl100'),parchment:colOK(0xfff0c2),sing:okL(DBR[9][1],DBR[9][3]),next:cwNext(),t:duelWinRewards()}});
  ok(C100.n===100&&C100.cl100&&C100.parchment&&C100.sing&&C100.next===0&&/Every Claude reward is yours/.test(C100.t.replace(/Claude defeats: \d+/,'')+' '),'the 100th win unlocks Singularity (burst and Parchment color) and the ladder is complete',C100);
  const P2=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('gr-ex')||'{}'),w=JSON.parse(localStorage.getItem('gr-cw')||'{}');return{ex:Object.keys(s).length,w:Object.keys(w).length}});
  ok(P2.ex===1&&P2.w===1,'one record per rider name, kept on this device',P2);

  /* ---- Claude's look and moods ---- */
  const K=await page.evaluate(()=>{const b=AIs[0],ember=b.col;myCol=0x19e6ff;$('duel').onclick();const a={col:b.col,gfx:b.gfx,sty:b.sty,bfx:b.bfx,name:b.name};
   myCol=0xd97757;recolor(P,myCol);duelLook(false);duelLook(true);a.sameCol=b.col;duelLook(false);myCol=0x19e6ff;recolor(P,myCol);duelLook(true);toMenu();
   return{a,ember,after:{col:b.col,gfx:b.gfx,sty:b.sty,bfx:b.bfx,name:b.name,col0:b.col0}}});
  ok(K.a.col===0xd97757&&K.a.gfx===10&&K.a.sty===8&&K.a.bfx===8&&K.a.name==='Claude','in a duel Claude is orange with the Neural glow, Synapse trail and Segfault burst',K.a);
  ok(K.a.sameCol===0xff7a18,'if you ride Claude Orange yourself, Claude switches to Ember orange so you can tell the bikes apart',K.a);
  ok(K.after.col===K.ember&&!K.after.gfx&&!K.after.sty&&!K.after.bfx&&K.after.name==='Ember'&&!K.after.col0,'leaving the duel gives the bot its own look and name back',K);
  const M=await page.evaluate(()=>{const o={};for(const d of['easy','normal','hard']){dname=d;D=DIFFS[d];$('duel').onclick();duelReset();o[d]=document.querySelector('#kills small').firstChild.textContent;o[d+'M']=AIs[0].mood;toMenu()}
   let seen=new Set(),beh=0,ah=0;dname='hard';D=DIFFS.hard;dw.me=3;dw.bot=0;for(let i=0;i<400;i++){const m=duelMood();seen.add(m);if(m===1)beh++}dw.me=0;dw.bot=3;for(let i=0;i<400;i++)if(duelMood()===2)ah++;dw.me=dw.bot=0;
   return{o,seen:[...seen].sort().join(),beh,ah}});
  ok(/\((Balanced|Hunter|Architect)\)/.test(M.o.hard)&&/\((Balanced|Hunter|Architect)\)/.test(M.o.normal)&&!/\(/.test(M.o.easy)&&M.o.easyM===0,'the scoreboard names Claude\'s mood on Normal and Hard; Easy has no moods',M.o);
  ok(M.seen==='0,1,2'&&M.beh>170&&M.ah>150,'behind it hunts more, ahead it builds more (Hunter '+M.beh+'/400 when behind, Architect '+M.ah+'/400 when ahead)',M);

  /* ---- the space-reading brain on a built position ---- */
  const B=await page.evaluate(()=>{dname='hard';D=Object.assign({},DIFFS.hard,{vor:1});$('duel').onclick();duelReset();window.tw=()=>null;TWC.clear();vgInit();/* an empty arena: the towers are the same every time, but this position should not depend on where they stand */
   const c=AIs[0],o=P;const wall=(r,x0,z0,x1,z1)=>{const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));for(let i=0;i<=n;i++){r.p.set(x0+(x1-x0)*i/n,0,z0+(z1-z0)*i/n);addPt(r)}};
   clearTrail(o);clearTrail(c);
   /* a wall across the arena at z=-70, and to Claude's left (+x) a corridor that is shut at the far end and, behind Claude, by its own light wall; to its right (-x) the arena is open */
   wall(o,-200,-70,200,-70);wall(o,3,-74,60,-74);wall(o,3,-86,60,-86);wall(o,60,-86,60,-74);wall(c,0,-150,0,-80);
   c.p.set(0,0,-80);c.a=0;c.v=52;c.alive=true;o.p.set(150,0,150);o.a=Math.PI;o.v=52;o.alive=true;
   const e=vgEval(c,o),out={S:e.S};
   const turns=[];for(let i=0;i<40;i++){c.dT=0;c.vt=0;c.pt=0;c.p.set(0,0,-80);c.a=0;turns.push(duelBrain(c,o))}
   out.turns=turns.reduce((a,t)=>{a[t]=(a[t]||0)+1;return a},{});
   toMenu();return out});
  ok(B.S[0]>B.S[2]+1500&&B.S[2]<-1000,'the grid prefers the open side (right '+B.S[0]+') over the dead-end corridor (left '+B.S[2]+')',B.S);
  ok((B.turns['-1']|0)===40,'against the wall Claude turns right, into the open arena, every time',B.turns);

  /* ---- new rewards draw without errors ---- */
  const V=await page.evaluate(()=>{const o={};try{SET.fx=true;run=true;paused=false;spawn(P,true);P.alive=true;P.g.visible=true;
   for(const k of['cl5','cl10','cl25','cl50','cl100'])exGrant(k,true);PROG.sty=8;setSty(P,8);PROG.gfx=11;PROG.bfx=9;
   for(let i=0;i<60;i++){P.p.x+=1;addPt(P)}trailFill(P);for(let i=0;i<30;i++)fxTick(performance.now()+i*30);
   burst(P.p,P.col,-1,8);burst(P.p,P.col,-1,9);burst(P.p,P.col,3,9);for(let i=0;i<10;i++)fxTick(performance.now()+1000+i*30);
   o.ok=1;o.sty=P.sty;o.cols=Array.from(P.geo.attributes.color.array.slice(0,12)).every(v=>v>=0&&v<=1.0001)}catch(e){o.err=String(e&&e.stack||e)}
   run=false;return o});
  ok(V.ok&&V.sty===8&&V.cols&&!V.err,'the Synapse trail, Token Stream glow and Segfault and Singularity bursts draw without errors',V);
  ok(errs.length===0,'no page errors',errs.slice(0,3));
  await page.close()}

 /* ---- strength: round wins against a scripted rider, the game loop stepped by hand ---- */
 {const {page,errs}=await open(browser,ctx);
  await page.evaluate(()=>{window.requestAnimationFrame=()=>0;window.frame=()=>{};GFX.cap=0;SET.fx=false;SND.play=()=>{};window.say=()=>{};window.banner=()=>{};
   let s=12345;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}});
  const play=(base,over,rounds)=>page.evaluate(({base,over,rounds})=>{
   const CD=Object.assign({},DIFFS[base],over),PD=Object.assign({},DIFFS.hard,{sp:1,react:.11,err:.05,vor:0,learn:.2,lead:.6,look:1});
   dname=base;D=CD;$('duel').onclick();let T=1000,w={me:0,bot:0},ticks=0,rt=0,rd=0;const B=AIs[0];BR.rounds=2;
   while(rd<rounds&&ticks<3e6){ticks++;T+=1000/60;
    if(!duelOver&&P.alive){const sv=D;D=PD;let tn=0;try{tn=duelBrain(P,B)}finally{D=sv}if(tn)turnQ.push({d:tn,ts:T})}
    const a=dw.me,b=dw.bot;loop(T);if(dw.me!==a||dw.bot!==b){rd++;if(dw.me>a)w.me++;else w.bot++;rt=0}
    if(duelOver)duelNew();rt++;if(rt>6000&&duelRound==null){duelRound={l:'me',draw:true};duelT=now+.01;rt=0}}
   toMenu();return Math.round(100*w.bot/(w.me+w.bot))},{base,over,rounds});
  const N=120,hard=await play('hard',{},N),hard24=await play('hard',{vor:0},N),normal=await play('normal',{},N),easy=await play('easy',{},N);
  /* 2.64.4: the new Hard (reads the board on every move) against the Hard before it (vor .6) riding as the player */
  const vsOld=await page.evaluate(rounds=>{const CD=DIFFS.hard,PD=Object.assign({},DIFFS.hard,{vor:.6});dname='hard';D=CD;$('duel').onclick();let T=1000,w={me:0,bot:0},ticks=0,rt=0,rd=0;const B=AIs[0];BR.rounds=2;
   while(rd<rounds&&ticks<3e6){ticks++;T+=1000/60;if(!duelOver&&P.alive){const sv=D;D=PD;let tn=0;try{tn=duelBrain(P,B)}finally{D=sv}if(tn)turnQ.push({d:tn,ts:T})}
    const a=dw.me,b=dw.bot;loop(T);if(dw.me!==a||dw.bot!==b){rd++;if(dw.me>a)w.me++;else w.bot++;rt=0}if(duelOver)duelNew();rt++;if(rt>6000&&duelRound==null){duelRound={l:'me',draw:true};duelT=now+.01;rt=0}}
   toMenu();return Math.round(100*w.bot/(w.me+w.bot))},N);
  console.log('     Hard against the Hard before 2.64.4 riding as the player: '+vsOld+'% (the old Hard against itself: about 60%)');
  ok(await page.evaluate(()=>DIFFS.hard.vor)===1,'Hard reads the board on every move');ok(vsOld>=72,'the new Hard beats the old Hard in at least 72% of rounds ('+vsOld+'%)');
  console.log('     Claude round wins vs the scripted rider ('+N+' rounds each): Easy '+easy+'%, Normal '+normal+'%, Hard '+hard+'%, Hard with the 2.24 brain '+hard24+'%');
  ok(hard>=85,'Hard wins at least 85% of rounds ('+hard+'%)');
  ok(hard24<=66,'the 2.24 brain stays at or under 66% on the same setup ('+hard24+'%), so the new brain is the difference');
  ok(hard-hard24>=10,'the new Hard is at least 10 points stronger than the 2.24 Hard ('+(hard-hard24)+')');
  ok(normal>=68&&normal<=88&&hard-normal>=5,'Normal is harder than before but beatable: 68 to 88%, and below Hard ('+normal+'%; it was about 68% before 2.71.5)');
  ok(easy<=55&&normal-easy>=15,'Easy stays easy: 55% or less, and Normal is 15 points above it ('+easy+'%)');
  ok(errs.length===0,'no page errors in the simulation',errs.slice(0,3));
  await page.close()}
 await browser.close();console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})();
