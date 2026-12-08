/* Hosting a tournament does not post to Discord by itself (2.20): the host sets the prize, then presses "Announce in Discord".
   Needs Playwright with Chromium. Starts a stand-in for Discord on port 8791, then talks to a dev server started with it:
     npx wrangler dev --port 8797 --var ACCT_OFF:1 --var DISCORD_TEST_URL:http://localhost:8791/hook --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var TFEED_IP:7
     SITE=http://localhost:8797 node test/tournament-announce.cjs
   (use a fresh local state, so no earlier run has used up the tournament posts an address may cause in an hour) */
const {chromium}=require('playwright');const http=require('http');
const BASE=process.env.SITE||'http://localhost:8797';
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ARGS=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const posts=[];
const srv=http.createServer((req,res)=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>{let j;try{j=JSON.parse(b)}catch(e){j={}}
 if(/wait=true/.test(req.url)){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"id":"1"}');return}posts.push(j);res.writeHead(204);res.end()})});
async function until(f,ms=6000,step=100){const t0=Date.now();while(Date.now()-t0<ms){try{if(await f())return true}catch(e){}await sleep(step)}return false}
const errs=[];
(async()=>{await new Promise(r=>srv.listen(8791,r));
 const b=await chromium.launch({args:ARGS});
 const ctx=await b.newContext({viewport:{width:1100,height:760}});
 await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Hosty');localStorage.setItem('gr-voice','{"on":0}')}catch(e){}});
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|favicon|net::ERR|Failed to load resource/i.test(m.text()))errs.push('console: '+m.text())});
 await p.goto(BASE+'/');await sleep(1500);
 const tp=()=>posts.filter(x=>/tournament/.test(x.content||''));
 console.log('== hosting');
 await p.evaluate(()=>tqOpen());
 await p.click('#lobby button:has-text("Host a tournament")');
 ok(await until(()=>p.evaluate(()=>!!document.getElementById('tnann'))),'the host sees an Announce in Discord button in the lobby');
 ok(await p.evaluate(()=>/Announce in Discord/.test(document.getElementById('tnann').textContent)&&!document.getElementById('tnann').disabled),'it is ready to press');
 ok(await p.evaluate(()=>/Nothing is posted to Discord/.test(document.getElementById('lobby').textContent)),'and the lobby says nothing is posted until then');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#lobby button')].some(b=>/^Start tournament/.test(b.textContent))),'next to the Start tournament button');
 console.log('== nothing is posted while the prize is being set up (waiting longer than the old 15 second delay)');
 const prize=p.locator('#lobby input[aria-label="Prize"]');
 await prize.fill('Pizza night');await sleep(400);
 await p.locator('#lobby input[aria-label="What the prize is worth in credits"]').fill('25');
 await sleep(17000);
 ok(tp().length===0,'17 seconds after hosting there is still no post',tp().map(x=>x.content));
 console.log('== Announce');
 const code=await p.evaluate(()=>lob.code);
 await p.click('#tnann');
 ok(await until(()=>tp().length>=1,6000),'pressing it posts the tournament',tp().length);
 const c=(tp()[0]||{}).content||'';
 ok(/opened a tournament/.test(c)&&/Hosty/.test(c),'it says Hosty opened a tournament',c);
 ok(/Pizza night/.test(c)&&/worth 25 credits/.test(c),'with the prize the host typed and what it is worth',c);
 ok(c.includes(code),'and the join code',[c,code]);
 ok(await p.evaluate(()=>{const e=document.getElementById('tnann');return e.disabled&&/Announced/.test(e.textContent)}),'the button now says it is announced');
 await sleep(5000);
 ok(tp().length===1,'the host\'s game repeating the lobby every few seconds posts it only once',tp().length);
 await p.screenshot({path:require('os').tmpdir()+'/gr-tournament-announce.png'});
 ok(!errs.length,'no page errors',errs.slice(0,4));
 await b.close();srv.close();
 console.log(fails?'\n'+fails+' FAILED':'\nall passed');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
