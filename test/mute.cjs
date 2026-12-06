/* Browser tests for the live site (needs: npm i -D playwright && npx playwright install chromium; start the site first with npm run dev).
   Run: SITE=http://localhost:8799 node test/mute.cjs */
const {chromium}=require('playwright');const BASE=process.env.SITE||'http://localhost:8799';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m,x)=>{if(!c){fails++;console.log('  FAIL',m,x!==undefined?JSON.stringify(x):'')}else console.log('  ok  ',m)};
(async()=>{const b=await chromium.launch({args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const mk=async n=>{const c=await b.newContext({viewport:{width:960,height:600}});await c.addInitScript(n=>{try{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name',n)}catch(e){}},n);const p=await c.newPage();p.on('pageerror',e=>console.log(n,'ERR',e.message));await p.goto(BASE+'/');return p};
const A=await mk('Alice'),B=await mk('Bobby');await sleep(1200);await A.click('#go');await B.click('#go');await sleep(3000);
await B.keyboard.press('Escape');await sleep(500);
const t=await B.evaluate(()=>({menu:menuOpen,paused,txt:$('pz').innerText.replace(/\n+/g,' | ')}));console.log(JSON.stringify(t));
ok(t.menu&&!t.paused&&/Alice/.test(t.txt),'the live menu lists the other rider with a mute button, and the game keeps running');
await B.click('#pz .pzm button');await sleep(300);
ok(await B.evaluate(()=>muted.has(remotes.values().next().value.by)),'tapping Mute records that rider');
ok(JSON.parse(await B.evaluate(()=>localStorage.getItem('gr-muted'))).length===1,'and it is saved in this browser');
await B.screenshot({path:'/tmp/live_menu_mute.png'});
await B.keyboard.press('Escape');await sleep(1300);
await A.evaluate(()=>sendChat('are you there'));await sleep(700);
ok(!(await B.evaluate(()=>[...document.querySelectorAll('#chl .chm')].some(e=>/are you there/.test(e.textContent)))),'a muted rider\'s chat no longer shows');
await B.reload();await sleep(1500);await B.click('#go');await sleep(2500);
ok((await B.evaluate(()=>muted.size))===1,'the mute is still there after reopening the site');
await b.close();console.log(fails?'FAILED '+fails:'ALL PASSED')})();
