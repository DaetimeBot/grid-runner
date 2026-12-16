/* The round prize card on the Public Arena win screen (2.29). Needs Playwright with Chromium and a dev server of the live build
   (the one from test/round-prize.mjs works):    SITE=http://localhost:8796 node test/round-prize-ui.cjs
   The /chal answers are replaced in the page, so this checks only the game: the card, the click, the automatic collect, the link hint. */
const {chromium}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8796';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
async function until(f,ms=6000,step=80){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
(async()=>{const b=await chromium.launch({args:ARGS});const errs=[];
 for(const mobile of [false,true]){const tag=mobile?'phone':'desktop';console.log('== '+tag);
  const ctx=await b.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1100,height:700}});
  await ctx.addInitScript(()=>{try{localStorage.setItem('gr-voice','{"on":0}');localStorage.setItem('gr-name','Prizey')}catch(e){}});
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'/');await sleep(1500);
  await p.evaluate(()=>{window.__rp=[];window.__ans={ok:1,coins:500};const of=window.fetch;window.fetch=async(u,o)=>{if(String(u).includes('/chal')){const bd=JSON.parse(o.body);if(bd.a==='round'){window.__rp.push(bd);return new Response(JSON.stringify(window.__ans))}if(bd.a==='list')return new Response(JSON.stringify(CHL.srv))}return of(u,o)}; /* the challenge list keeps whatever the test set */
   CHL.srv={on:true,rp:500,linked:true,daily:[],weekly:[],claimed:[]};$('go').click()});
  ok(await until(()=>p.evaluate(()=>run&&!!(window.GR_NET&&GR_NET.tok))),tag+': riding in the arena, with the connection secret');
  const win=async()=>{
    await p.evaluate(()=>{P.score=WIN;netSend(true)});
    await p.waitForFunction(()=>over && $('win').style.display==='block');
    return p.evaluate(()=>({shown:$('win').style.display,rpz:!$('rpz').hidden,txt:$('rpz').innerText,btn:[...$('rpz').querySelectorAll('button')].map(x=>x.textContent)}));
  };
  let w=await win();
  ok(w.shown==='block'&&w.rpz&&w.btn.length===1&&/Collect 500 casino coins/.test(w.btn[0]),tag+': winning a round shows the prize card with a Collect button',w);
  ok(/before the next match starts/.test(w.txt),tag+': and says to pick before the next match');
  const bx=await p.evaluate(()=>{const r=$('win').getBoundingClientRect(),c=$('rpz').getBoundingClientRect();return{fits:c.bottom<=r.bottom+1&&c.top>=r.top-1,inView:r.bottom<=innerHeight&&r.top>=0,vw:innerWidth}});
  ok(bx.fits,tag+': the card sits inside the win box',bx);
  await p.evaluate(()=>$('rpz').querySelector('button').click());
  ok(await until(()=>p.evaluate(()=>/\+500 casino coins sent/.test($('rpz').innerText))),tag+': pressing it collects and says so');
  const c1=await p.evaluate(()=>window.__rp.slice());
  ok(c1.length===1&&c1[0].p==="c"&&/^main-\d$/.test(c1[0].r)&&/^[a-f0-9]{24}$/.test(c1[0].tok||""),tag+': the claim carries the kind, the arena and the secret',c1);
  ok(await until(()=>p.evaluate(()=>$('win').style.display==='none'),9000),tag+': the next round starts');
  ok(await p.evaluate(()=>window.__rp.length===1),tag+': and nothing more is claimed for that round');
  /* this time do nothing */
  await sleep(400);w=await win();ok(w.rpz&&w.btn.length===1,tag+": next win, the card again",w);
  ok(await until(()=>p.evaluate(()=>window.__rp.length===2),9500),tag+': left alone, it is collected when the next round starts');
  ok(await until(()=>p.evaluate(()=>/\+500 casino coins/.test(document.body.innerText))),tag+': with a banner, since the win screen is gone');
  /* a failed payment is retried */
  await sleep(300);await p.evaluate(()=>{window.__ans={e:'pay'}});
  w=await win();await p.evaluate(()=>$('rpz').querySelector('button').click());
  ok(await until(()=>p.evaluate(()=>/Trying again/.test($('rpz').innerText))),tag+': a failed payment says it is trying again');
  await p.evaluate(()=>{window.__ans={ok:1,coins:500}});
  ok(await until(()=>p.evaluate(()=>window.__rp.length>=4&&/\+500/.test($('rpz').innerText+document.body.innerText)),9000),tag+': and the retry goes through');
  await until(()=>p.evaluate(()=>$('win').style.display==='none'),9000);
  /* not linked */
  await p.evaluate(()=>{CHL.srv.linked=false;CHL.srv.on=true;orwSave([])});const n0=await p.evaluate(()=>window.__rp.length);
  w=await win();ok(w.rpz&&w.btn.length===0&&/500 COINS SAVED/.test(w.txt)&&/Link Discord in Settings to collect them and spend them in the Garage shop/.test(w.txt),tag+': an unlinked rider is told the 500 coins are kept for the link (2.78), with no button',w.txt);
  ok(await p.evaluate(()=>orwLoad().length===1&&coinsWaiting().n===500),tag+': the win is kept on the device for the link, and counted as 500 coins waiting');
  await until(()=>p.evaluate(()=>$('win').style.display==='none'),9000);
  ok(await p.evaluate(n=>window.__rp.length===n,n0),tag+': and no claim is sent for it now');
  await p.evaluate(()=>orwSave([]));
  /* prizes switched off */
  await p.evaluate(()=>{CHL.srv.linked=true;CHL.srv.rp=0});w=await win();ok(!w.rpz,tag+': with prizes off there is no card');
  await until(()=>p.evaluate(()=>$('win').style.display==='none'),9000);
  /* leaving during the win screen still collects */
  await p.evaluate(()=>{CHL.srv.rp=500});const n1=await p.evaluate(()=>window.__rp.length);w=await win();
  await p.evaluate(()=>{toMenu?toMenu():null});
  ok(await until(()=>p.evaluate(n=>window.__rp.length===n+1,n1),4000),tag+': leaving for the menu during the win screen still collects');
  await ctx.close()}
 ok(errs.length===0,'no page errors',errs);
 await b.close();console.log(fails?`\n${fails} FAILED`:'\nall passed');process.exit(fails?1:0)})();
