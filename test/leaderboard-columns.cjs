/* The Global leaderboard (2.20): the rank, the rider, the kills or game time and the friend button sit in fixed columns, so every row lines up whatever
   the name, the number or the button. Needs Playwright with Chromium. Start the site first (a dev server with --var ACCT_OFF:1), then:
     SITE=http://localhost:8799 node test/leaderboard-columns.cjs */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const UA='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mobile/15E148 Safari/604.1)';
const errs=[];
(async()=>{const b=await chromium.launch({args:ARGS});
 for(const [tag,o] of [['desktop',{viewport:{width:1100,height:760}}],['phone',{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}],['small phone',{viewport:{width:360,height:740},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:UA}]]){
  console.log('== '+tag);
  const ctx=await b.newContext(o);await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Colm')}catch(e){}});
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(BASE+'/');await sleep(1500);
  for(const tab of ['kills','life']){
   await p.evaluate(()=>{try{GR_LB.refresh=()=>{}}catch(e){}window.frSync=()=>{};FR.on=true;
    FR.snap={friends:[{id:'a2'}],reqs:[{id:'a4'}],out:[{id:'a3'}],unread:0};
    gMe='a5';gState='ok';const nm=['Zephyr','WWWWWWWWWWWWWWWW','Cleopatra','Dana','Me','Ember','Volt','Mx','Ultra Long Rider','Pulse'];
    gRows=nm.map((n,i)=>({id:'a'+(i+1),nm:n,kills:[12345,3081,96,45,44,21,9,3,2,1][i],life:[7544,311,186,99,75,64,22,9,8,5][i],tw:i===0?3:0,tp:i===0?'a free month':''}));
    showG(true);gRender()});
   await p.evaluate(t=>{document.querySelector('#glb .tabs button[data-t='+t+']').click()},tab);await sleep(250);
   const m=await p.evaluate(()=>{const r=[...document.querySelectorAll('#glr .row.gr:not(.gempty)')].map(row=>{const n=row.querySelector('.gn'),v=row.querySelector('.gv'),a=row.querySelector('.ga'),k=row.querySelector('.gk'),rb=row.getBoundingClientRect();
     const nm=[...n.childNodes].find(c=>c.nodeType===3);const rg=document.createRange();rg.selectNodeContents(n);
     return{kr:Math.round(k.getBoundingClientRect().right*10)/10,vr:Math.round(v.getBoundingClientRect().right*10)/10,al:a?Math.round(a.getBoundingClientRect().left*10)/10:null,ar:a?Math.round(a.getBoundingClientRect().right*10)/10:null,nl:Math.round(k.getBoundingClientRect().right*10)/10,rr:Math.round(rb.right*10)/10,nr:Math.round(n.getBoundingClientRect().right*10)/10,vl:Math.round(v.getBoundingClientRect().left*10)/10,h:Math.round(rb.height),clip:n.scrollWidth>n.clientWidth+1,txt:row.textContent.replace(/\s+/g,' ')}});
     return{r,panel:(()=>{const q=document.getElementById('glb');return{sw:q.scrollWidth,cw:q.clientWidth}})()}});
   const r=m.r;const same=(f)=>new Set(r.map(x=>x[f])).size===1;
   ok(r.length===10,tag+' '+tab+': ten rows',r.length);
   ok(same('vr'),tag+' '+tab+': every '+(tab==='kills'?'kills':'game time')+' value ends at the same place, whatever the digits',r.map(x=>x.vr));
   ok(same('kr'),tag+' '+tab+': every name starts in the same place (the rank column has a fixed width)',r.map(x=>x.kr));
   const wa=r.filter(x=>x.al!==null);ok(wa.length===10&&new Set(wa.map(x=>x.al)).size===1&&new Set(wa.map(x=>x.ar)).size===1,tag+' '+tab+': the Add friend, Friends, Requested and Accept cells share one column (my own row keeps an empty one)',wa.map(x=>[x.al,x.ar]));
   ok(r.every(x=>x.nr<=x.vl+0.5),tag+' '+tab+': a long name is cut off before the number instead of pushing it',r.map(x=>[x.nr,x.vl]));
   ok(r.every(x=>x.ar===undefined||x.ar===null||x.ar<=x.rr),tag+' '+tab+': nothing runs out of its row');
   ok(new Set(r.map(x=>x.h)).size<=2,tag+' '+tab+': the rows are the same height',r.map(x=>x.h));
   ok(m.panel.sw<=m.panel.cw+1,tag+' '+tab+': the panel does not scroll sideways',m.panel);
  }
  const hs=[];for(const tab of ['kills','life','rw','tw']){await p.evaluate(t=>document.querySelector('#glb .tabs button[data-t='+t+']').click(),tab);await sleep(250);
   hs.push(await p.evaluate(()=>({h:Math.round(document.getElementById('glr').getBoundingClientRect().height),n:document.querySelectorAll('#glr > .row').length,x:Math.round(document.querySelector('#glr .grec').getBoundingClientRect().top-document.getElementById('glr').getBoundingClientRect().top)})))}
  ok(new Set(hs.map(x=>x.h)).size===1&&new Set(hs.map(x=>x.x)).size===1&&hs.every(x=>x.n===17),tag+': all four tabs have the same shape (a header and 16 rows, same height, so nothing jumps when switching)',hs);
  await p.screenshot({path:require('os').tmpdir()+'/gr-leaderboard-columns_'+tag.replace(' ','_')+'.png'});
  await ctx.close()}
 ok(!errs.length,'no page errors',errs.slice(0,5));
 await b.close();
 console.log(fails?'\n'+fails+' FAILED':'\nall passed');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
