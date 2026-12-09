/* 2.43: the Discord invite on the main menu, and the welcome card for new riders who came in on a friend's link.
   Needs the Worker:  npx wrangler dev --port 8799 --var ACCT_OFF:1   then   SITE=http://localhost:8799 node test/discord-invite.cjs
   (the check that Join opens the invite reaches discord.com, so it needs a connection). */
const {chromium}=require('playwright');const SITE=process.env.SITE||'http://localhost:8799',D=require('os').tmpdir()+'/';
let n=0,f=0;const ok=(c,m)=>{n++;if(!c)f++;console.log((c?'ok   ':'FAIL ')+m)};const w=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const errs=[];
/* window.GR_NOEV (2.50.1): no Level Rush card popping up over the menu, where it would take the first tap */
const pg=async(url,ctx)=>{const c=ctx||await b.newContext({viewport:{width:1280,height:850}});if(!c.__noev){c.__noev=1;await c.addInitScript(()=>{window.GR_NOEV=1})}const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await w(2500);return [p,c]};
// 1 plain new visitor
let [p,c]=await pg(SITE+'/');
ok(await p.evaluate(()=>!$('dcm').hidden&&$('dcm').offsetParent!==null),'the Discord button is on the main menu');
ok(await p.evaluate(()=>$('dcw').hidden),'no welcome card for someone who did not come from a friend');
await p.click('#dcm');await w(300);
ok(await p.evaluate(()=>$('dci').style.display==='block'&&$('dci').querySelectorAll('li').length===7&&/Join the Discord/.test($('dci').innerText)),'it opens the panel with what you can do and a Join button');
await p.screenshot({path:D+'dci.png'});
const [pop]=await Promise.all([c.waitForEvent('page'),p.locator('#dci button',{hasText:'Join the Discord'}).click()]);
ok(/vQZ5Vnk9sD/.test(pop.url()),'Join opens the invite link in a new tab: '+pop.url());await pop.close();
await c.close();
// 2 new visitor from a friend's match link
[p,c]=await pg(SITE+'/?m=ABCDE');
await p.evaluate(()=>{try{lobLeave&&lobLeave()}catch(e){};$('lobby').style.display='none'});await w(300);
ok(await p.evaluate(()=>!$('dcw').hidden&&/A friend brought you here/.test($('dcw').innerText)),'a new rider from a friend link gets the welcome card');
await p.screenshot({path:D+'dcw.png'});
await p.reload();await w(2500);
ok(await p.evaluate(()=>!$('dcw').hidden),'it stays until they act on it');
await p.evaluate(()=>fdShow('dcw'));/* 2.51: one card at a time in the menu box */await p.click('#dcw .dcx');await w(200);
ok(await p.evaluate(()=>$('dcw').hidden),'closing it hides it');
await p.reload();await w(2500);
ok(await p.evaluate(()=>$('dcw').hidden&&!$('dcm').hidden),'and it stays closed, while the menu button stays');
await c.close();
// 3 returning rider with a friend link: no card
const c3=await b.newContext({viewport:{width:1280,height:850}});await c3.addInitScript(()=>{if(!localStorage.getItem('gr-name'))localStorage.setItem('gr-name','Oldie')});
[p]=await pg(SITE+'/?m=ABCDE',c3);
ok(await p.evaluate(()=>$('dcw').hidden),'a rider who has played before gets no welcome card from a link');
// 4 phone
const c4=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});[p]=await pg(SITE+'/?s=ABCDE',c4);
await p.evaluate(()=>{document.querySelectorAll('#lobby,#prg').forEach(e=>e.style.display='none')});await w(300);
await p.screenshot({path:D+'dcw-phone.png'});
ok(await p.evaluate(()=>!$('dcm').hidden),'the button is there on a phone too');
ok(errs.length===0,'no page errors '+errs.join(' | '));
console.log(f?'FAILED '+f:'ALL OK '+n);await b.close();process.exit(f?1:0)})();
