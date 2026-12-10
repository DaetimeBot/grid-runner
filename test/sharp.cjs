/* Sharp graphics (2.67): with the glow on, the scene is drawn with 4 samples a pixel (smooth edges), on computers as sharp as the canvas,
   never more than a 4K screen's worth of pixels (also after the window is made bigger), and on phones at 1.5 times the page as before. Also checks that a ride draws and the
   picture is not blank. Needs Playwright with Chromium and a dev server:
     npx wrangler dev --port 8799 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/sharp.cjs */
const {chromium,devices}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
const ARGS=['--mute-audio','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
(async()=>{const b=await chromium.launch({args:ARGS});
 const sets=[
  ['1080p',{viewport:{width:1920,height:1080}},{pr:1.5,w:2880,h:1620}],
  ['4K at 200%',{viewport:{width:1920,height:1080},deviceScaleFactor:2},{pr:2,w:3840,h:2160}],
  ['1440p',{viewport:{width:2560,height:1440}},{pr:1.5,w:3840,h:2160}],
  ['5K at 200% (more than 4K)',{viewport:{width:2560,height:1440},deviceScaleFactor:2},{pr:1.5,w:3840,h:2160}],
  ['iPhone',{...devices['iPhone 13 landscape']},{pr:3,w:2250,h:1026,gw:1125,gh:513}]];
 for(const [n,dev,want] of sets){
  const ctx=await b.newContext(dev);
  await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Sharp');localStorage.setItem('gr-vinfo-x','3')}catch(e){}});
  const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'/');await sleep(1500);
  if(dev.hasTouch)await p.tap('#go');else await p.click('#go');
  await p.waitForFunction(()=>run&&P.alive&&BL.c,null,{timeout:15000}).catch(()=>{});
  await sleep(800);
  const r=await p.evaluate(()=>{const gl=R.getContext(),c=R.domElement,bw=Math.floor(c.width*0.8),px=new Uint8Array(4*bw*48);
   window.requestAnimationFrame=()=>0;frame();
   /* the picture is not blank: some bright pixels in a band across the lower part (the grid floor) */
   gl.readPixels(Math.floor(c.width*0.1),Math.floor(c.height*0.2),bw,48,gl.RGBA,gl.UNSIGNED_BYTE,px);
   let lit=0;for(let i=0;i<px.length;i+=4)if(px[i+1]+px[i+2]>60)lit++;
   return{pr:R.getPixelRatio(),w:c.width,h:c.height,aa:BL.aa,fail:BL.fail,g:[BL.c.renderTarget1.width,BL.c.renderTarget1.height],lit}});
  ok(!r.fail&&r.aa===4,n+': the glow draws with 4 samples a pixel',r);
  ok(r.pr===want.pr&&r.w===want.w&&r.h===want.h,n+': the canvas is '+want.w+' x '+want.h,r);
  ok(r.g[0]===(want.gw||want.w)&&r.g[1]===(want.gh||want.h),n+': the glow draws the scene at '+(want.gw||want.w)+' x '+(want.gh||want.h),r);
  ok(r.w*r.h<=3840*2160,n+': never more than 4K pixels',r);
  ok(r.lit>20,n+': the picture is not blank',r);
  ok(!errs.length,n+': no page errors',errs);
  await ctx.close()}
 /* a window made bigger on a sharp screen: the 4K limit follows the new size */
 {const ctx=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:2});
  await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Sharp');localStorage.setItem('gr-vinfo-x','3')}catch(e){}});
  const p=await ctx.newPage();await p.goto(BASE+'/');await sleep(1500);await p.click('#go');await sleep(1500);
  const a=await p.evaluate(()=>[R.getPixelRatio(),R.domElement.width,R.domElement.height]);
  await p.setViewportSize({width:2560,height:1440});await sleep(800);
  const z=await p.evaluate(()=>[R.getPixelRatio(),R.domElement.width,R.domElement.height,BL.c.renderTarget1.width]);
  ok(a[0]===3&&z[0]===1.5&&z[1]===3840&&z[2]===2160&&z[3]===3840,'a window made bigger on a sharp screen stays within 4K',{a,z});
  await ctx.close()}
 /* Glow off: drawn straight to the canvas, nothing changes there */
 const ctx=await b.newContext({viewport:{width:1280,height:720}});
 await ctx.addInitScript(()=>{try{localStorage.setItem('gr-name','Sharp');localStorage.setItem('gr-gfx',JSON.stringify({v:2,bl:0,cap:0,q:3,fps:false,ll:false}))}catch(e){}});
 const p=await ctx.newPage();await p.goto(BASE+'/');await sleep(1500);await p.click('#go');await sleep(1500);
 const o=await p.evaluate(()=>({bl:GFX.bl,c:!!BL.c,pr:R.getPixelRatio(),drawn:R.info.render.frame>0}));
 ok(o.bl===0&&!o.c&&o.pr===1.5&&o.drawn,'Glow off: no glow loaded, drawn straight at 1.5 times',o);
 await ctx.close();
 await b.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
