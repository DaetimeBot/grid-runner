/* The new look (2.68): the sky, the glossy floor with its reflection, glowing towers and arena barrier, light walls, the bike's tail light and
   underglow, the derez flash and floor pulse, speed streaks while boosting, and the two new Graphics settings (Floor reflections, Speed streaks).
   Needs Playwright with Chromium and a dev server:
     npx wrangler dev --port 8799 --var ACCT_OFF:1
     SITE=http://localhost:8799 node test/look.cjs */
const {chromium,devices}=require('playwright');
const BASE=process.env.SITE||'http://localhost:8787';
const ARGS=['--mute-audio','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(!c&&x!==undefined?' '+JSON.stringify(x):''));if(!c)fails++};
async function open(b,dev,gfx){
 const ctx=await b.newContext(dev);
 await ctx.addInitScript(g=>{try{localStorage.setItem('gr-name','Look');localStorage.setItem('gr-vinfo-x','3');localStorage.setItem('gr-tips','1');if(g)localStorage.setItem('gr-gfx',JSON.stringify(g))}catch(e){}},gfx||null);
 const p=await ctx.newPage(),errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||/shader|WebGL: |THREE\./.test(m.text()))errs.push('console: '+m.text().slice(0,200))});
 await p.goto(BASE+'/');await sleep(1500);
 return{ctx,p,errs};
}
async function ride(p,touch){
 if(touch)await p.tap('#go');else await p.click('#go');
 await p.waitForFunction(()=>run&&P.alive,null,{timeout:15000}).catch(()=>{});
 /* nobody derezzes the tester, so every check sees a rider */
 await p.evaluate(()=>{const k0=kill;window.__k0=k0;kill=(c,by)=>(c===P?0:k0(c,by))});
 await sleep(1500);
}
(async()=>{const b=await chromium.launch({args:ARGS});
 /* ---- a computer, everything on ---- */
 {const {ctx,p,errs}=await open(b,{viewport:{width:1280,height:720}});
  /* the Garage on the menu: the bike there has the new parts and the floor reflects it */
  const g=await p.evaluate(async()=>{garShow(true);await new Promise(r=>setTimeout(r,1200));
   const c=GAR.c||C.find(x=>x.g.visible&&x!==P)||P,o={on:GAR.on,lk:!!(P.lk&&P.lk.tail&&P.lk.core&&P.lk.head&&P.lk.ug),rk:LK.rk.value,fail:LK.fail};garShow(false);return o});
  ok(g.on&&g.lk&&!g.fail,'the Garage opens and the bike has a tail light, a white core, a head light and underglow',g);
  ok(g.rk>0,'the Garage floor reflects the bike',g);
  await ride(p,false);
  const s=await p.evaluate(()=>{
   const tw=[],bar=[],barl=[];S.traverse(o=>{if(!o.material)return;const f=o.material.onBeforeCompile;if(f===LK_TOWER)tw.push(o);if(f===LK_BAR)bar.push(o);if(f===LK_BARL)barl.push(o)});
   return{ready:LKREADY,fail:LK.fail,floor:floor.material===LK_FLOOR,sky:LK_SKY.parent===S,camL:cam.layers.test({mask:1<<LKL}),
    rt:LK.rt?[LK.rt.width,LK.rt.height]:null,buf:[R.domElement.width,R.domElement.height],rk:LK.rk.value,
    towers:tw.length,bar:bar.length,barl:barl.length,wall:P.tm&&P.tm.material.onBeforeCompile===LK_WALL,
    bots:AIs.filter(c=>c.lk&&c.lk.tail).length+'/'+AIs.length,stars:LK_SKY.children[1].geometry.attributes.position.count}});
  ok(s.ready&&!s.fail,'the new look loaded without trouble',s);
  ok(s.floor&&s.sky&&s.camL,'the glossy grid floor and the sky are in place',s);
  ok(!!s.rt&&s.rk>0,'the floor reflection is drawn',s);
  ok(s.rt&&Math.abs(s.rt[0]-Math.round(s.buf[0]*0.45))<=1,'on a computer the reflection is drawn at 0.45 times the screen',s);
  ok(s.towers>0&&s.bar>0&&s.barl>0,'towers have lit windows and bands, the arena barrier glows and its edge lines fade far off',s);
  ok(s.wall,'your light wall has the light-wall shader (a solid band, a bright top edge, the shimmer)',s);
  ok(/^(\d+)\/\1$/.test(s.bots)&&s.stars>100,'every bot bike has the new parts too, and there are stars',s);
  /* 2.71.7: the scene's positions are worked out once a frame (by the reflection's drawing), not again for the picture, and every object
     is still where it should be when the picture is drawn */
  const mw=await p.evaluate(async()=>{let ups=0,frames=0,stale=0,checked=0,between=0;
   const U=S.updateMatrixWorld.bind(S);S.updateMatrixWorld=function(f){ups++;return U(f)};
   const OR=R.render.bind(R);R.render=function(sc,c){if(sc===S&&c===cam){const m=[];S.traverse(x=>m.push([x,x.matrixWorld.clone()]));U(true);for(const [x,w] of m){checked++;if(!x.matrixWorld.equals(w))stale++}}return OR(sc,c)};
   const t0=performance.now();await new Promise(d=>{const f=()=>{frames++;if(S.autoUpdate)between++;if(performance.now()-t0>1500)return d();requestAnimationFrame(f)};requestAnimationFrame(f)});
   R.render=OR;delete S.updateMatrixWorld;return{frames,ups:+(ups/frames).toFixed(2),checked,stale,between:between===frames}});
  ok(mw.frames>5&&mw.ups<=1.1&&mw.checked>100&&mw.stale===0&&mw.between,'the scene\'s positions are worked out once a frame, and are up to date for the picture',mw);
  /* the reflection really has something in it */
  const lit=await p.evaluate(()=>{const w=LK.rt.width,h=LK.rt.height,px=new Uint8Array(w*h*4);R.readRenderTargetPixels(LK.rt,0,0,w,h,px);let n=0;for(let i=0;i<px.length;i+=4)if(px[i]+px[i+1]+px[i+2]>40)n++;return n});
  ok(lit>50,'the reflection picture is not empty',lit);
  /* the sky is drawn: the top of the screen is not pure black */
  const sky=await p.evaluate(()=>{window.__raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;frame();const gl=R.getContext(),c=R.domElement,w=Math.floor(c.width*0.8),px=new Uint8Array(w*4*40);
   gl.readPixels(Math.floor(c.width*0.1),Math.floor(c.height*0.58),w,40,gl.RGBA,gl.UNSIGNED_BYTE,px);let n=0;for(let i=0;i<px.length;i+=4)if(px[i]+px[i+1]+px[i+2]>12)n++;window.requestAnimationFrame=window.__raf;requestAnimationFrame(loop);return n});
  ok(sky>100,'the sky glows above the horizon',sky);
  /* a derez: a white flash, white-hot shards that take the bike's colour, and a ring of light across the floor */
  const d=await p.evaluate(async()=>{const a=AIs.find(c=>c.alive)||AIs[0];const pn=LK.pn,n0=PR.length;window.__k0(a,'w');
   const shards=PR.slice(n0).filter(m=>m.userData.wc!==undefined).length,flash=PR.slice(n0).some(m=>m.userData.kd);
   await new Promise(r=>setTimeout(r,400));
   const pulse=LK.pn>pn,age=+(LK.t.value-LK.pu.value[(LK.pn-1)%4].z).toFixed(2),col=()=>PR.filter(m=>m.userData.rv&&m.userData.wc!==undefined).length;
   /* 2.71.6: up to 1.5 s more for the colour on a busy machine (a fixed 0.4 s failed now and then) */
   for(let i=0;i<11&&col();i++)await new Promise(r=>setTimeout(r,100));
   return{pulse,age,shards,flash,coloured:col()}});
  ok(d.pulse&&d.age>=0&&d.age<1,'a derez sends a ring of light across the floor',d);
  ok(d.flash&&d.shards>=8,'a derez flashes white and throws glowing shards',d);
  ok(d.coloured===0,'the shards take the bike\'s colour a moment later',d);
  /* boosting: streaks of light; they go away after */
  await p.evaluate(()=>{P.e=1});await p.keyboard.down('Space');await sleep(1200);
  const bo=await p.evaluate(()=>({vis:LKS.o.visible,a:+LKS.a.toFixed(2),v:Math.round(P.v)}));
  await p.keyboard.up('Space');
  ok(bo.vis&&bo.a>0.5&&bo.v>95,'speed streaks rush past while you boost',bo);
  await sleep(2500);
  const af=await p.evaluate(()=>({vis:LKS.o.visible,v:Math.round(P.v)}));
  ok(!af.vis,'the streaks fade once the boost ends',af);
  /* the settings: both rows are there and switching them works, and is saved */
  const st=await p.evaluate(async()=>{showSet(true);await new Promise(r=>setTimeout(r,300));
   const rows=[...document.querySelectorAll('#stg .sr')],f=l=>rows.find(r=>r.querySelector('.sl')&&r.querySelector('.sl').textContent===l);
   const rf=f('Floor reflections'),sk=f('Speed streaks'),o={rows:!!rf&&!!sk};
   if(rf&&sk){[...rf.querySelectorAll('button')].find(x=>x.textContent==='Off').click();[...f('Speed streaks').querySelectorAll('button')].find(x=>x.textContent==='Off').click()}
   o.rf=GFX.rf;o.st=GFX.st;const sv=JSON.parse(localStorage.getItem('gr-gfx')||'{}');o.saved=[sv.rf,sv.st];showSet(false);return o});
  ok(st.rows,'Graphics settings have Floor reflections and Speed streaks',st);
  ok(st.rf===0&&st.st===0&&st.saved[0]===0&&st.saved[1]===0,'switching both off works and is saved',st);
  await sleep(400);
  const off=await p.evaluate(()=>({rk:LK.rk.value}));
  ok(off.rk===0,'with Floor reflections off the floor shows no reflection',off);
  await p.evaluate(()=>{P.e=1});await p.keyboard.down('Space');await sleep(1200);
  const so=await p.evaluate(()=>({vis:LKS.o.visible,v:Math.round(P.v)}));await p.keyboard.up('Space');
  ok(!so.vis,'with Speed streaks off boosting shows none',so);
  /* automatic quality: once it has had to lower the resolution a lot, the reflection goes (like the glow) */
  const aq=await p.evaluate(async()=>{GFX.rf=1;GFX.q=4;autoK=0.6;await new Promise(r=>setTimeout(r,300));const a=LK.rk.value;autoK=1;await new Promise(r=>setTimeout(r,300));return[a,LK.rk.value]});
  ok(aq[0]===0&&aq[1]>0,'automatic quality drops the reflection when it has to lower the resolution, and brings it back',aq);
  ok(!errs.length,'no page errors on a computer',errs.slice(0,5));
  await ctx.close()}
 /* ---- saved with Floor reflections off: no reflection is ever drawn ---- */
 {const {ctx,p,errs}=await open(b,{viewport:{width:1024,height:640}},{v:2,bl:2,cap:0,q:3,fps:false,ll:false,rf:0,st:1});
  await ride(p,false);
  const r=await p.evaluate(()=>({rf:GFX.rf,st:GFX.st,rt:!!LK.rt,rk:LK.rk.value}));
  ok(r.rf===0&&r.st===1&&!r.rt&&r.rk===0,'saved with reflections off: none is ever drawn',r);
  ok(!errs.length,'no page errors with reflections off',errs.slice(0,5));
  await ctx.close()}
 /* ---- a phone ---- */
 {const {ctx,p,errs}=await open(b,{...devices['iPhone 13 landscape']});
  await ride(p,true);
  /* 2.71.6: a quarter of the screen's pixels (with the glow on a phone's canvas is only 1.5 times the page; the reflection kept its size) */
  const r=await p.evaluate(()=>({fail:LK.fail,rt:LK.rt?[LK.rt.width,LK.rt.height]:null,buf:[Math.floor(rsW*devicePixelRatio),Math.floor(rsH*devicePixelRatio)],rk:LK.rk.value}));
  ok(!r.fail&&r.rt&&Math.abs(r.rt[0]-Math.round(r.buf[0]*0.25))<=1&&r.rk>0,'on a phone the reflection is drawn small, at a quarter of the screen',r);
  ok(!errs.length,'no page errors on a phone',errs.slice(0,5));
  await ctx.close()}
 await b.close();console.log(fails?'FAILED '+fails:'ALL OK');process.exit(fails?1:0)})().catch(e=>{console.log('CRASH',e);process.exit(1)});
