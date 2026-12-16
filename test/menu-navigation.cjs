/* Back, input prompts and focus recovery. Run node test/menu-navigation.cjs [game/grid-runner.html].
   Standalone only. Synthetic friends, scores and gamepad. No user accounts or remote services. */
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const file = pathToFileURL(process.argv[2] || join(__dirname, '..', 'game/grid-runner.html')).href;
const asset = name => join(__dirname, '..', 'public', name);
const fonts = [500, 800]
  .map(w => {
    const font = readFileSync(asset('fonts/orbitron-' + w + '.woff2')).toString('base64');
    return '@font-face{font-family:Orbitron;font-weight:' + w + ';src:url(data:font/woff2;base64,' + font + ')}';
  })
  .join('\n');
const errors = [];

async function check(browser, name, width, height) {
  const touch = name !== 'desktop';
  const p = await browser.newPage({ ...(touch ? devices['iPhone 13'] : {}), viewport: { width, height }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/^https?:/, r => {
    const url = r.request().url();
    if (url.endsWith('/three.min.js')) return r.fulfill({ path: asset('vendor/three.min.js'), contentType: 'application/javascript' });
    if (url.startsWith('https://fonts.googleapis.com/')) return r.fulfill({ contentType: 'text/css', body: fonts });
    return r.abort();
  });
  await p.addInitScript(() => {
    localStorage.setItem('gr-wn', '9.9.9');
    localStorage.setItem('gr-name', 'Pilot');
    localStorage.setItem('gr-ex', '{"_":1}');
  });
  const click = sel => (touch ? p.tap(sel) : p.click(sel));
  const focus = sel => p.evaluate(s=>document.activeElement.matches(s),sel);
  const escape = ()=>p.keyboard.press('Escape');
  await p.goto(file);
  await p.evaluate(() => document.fonts.ready);
  assert.equal(await p.getAttribute('#how','data-input'), touch?'touch':'keys');
  await p.evaluate(()=>{
    rootRoom = {peers:()=>[]};
    FR.on=true;
    FR.snap = {friends:Array.from({length:18},(_,i)=>({id:'user'+i,nm:'Rider '+(i+10),lv:1})),reqs:[],out:[],unread:0};
    frSync = frThLoad = async()=>{};
    $('frm').style.display='';
    $('frm').onclick=()=>frShow(true);
  });
  await click('#frm');
  await click('#frd .frplay');
  assert(await p.isVisible('#lobby'));
  await p.fill('#lobby input','RIDE');
  if (touch) await click('#lobby .pnx'); else await escape();
  assert(await focus('#frd .frplay'),'Back returns to Friends from the private match');
  assert(await p.evaluate(()=>!run && !lob.r),'no unintended join or ride');
  const rider='#frd [data-rider="user16"] .frmain';
  await p.locator(rider).scrollIntoViewIfNeeded();
  await p.focus(rider);
  await p.evaluate(()=>frList());
  assert(await focus(rider),'a live update keeps the right friend selected');
  const y = await p.evaluate(()=>$('frd').scrollTop);
  assert(y>0,'exercise a scrolled list');
  await click(rider);
  assert(await p.isVisible('#frth'));
  if(touch) await click('#frd .frbk'); else await escape();
  assert(await focus(rider),'Back from a conversation selects the same friend');
  assert(Math.abs(await p.evaluate(()=>$('frd').scrollTop)-y)<=2,'Back restores the list scroll');
  await escape();
  assert(await focus('#frm'),'second Back returns to the menu');
  await click('#prgm');
  await click('#prg .tl button:nth-child(2)');
  await click('#prg .pgar button');
  assert(await p.evaluate(()=>GAR.on));
  if(touch) await click('#gar .gback'); else await p.evaluate(()=>padKey('Escape'));
  assert(await focus('#prg .pgar button'),'Garage restores the launch control in the same Progress section');
  await escape();
  assert(await focus('#prgm'));
  if(!touch) {
    await click('#glm');
    await p.evaluate(()=>{
      window.GR_LB={profile:async()=>null};
      const rider=btn('Pilot',()=>pfShow('pilot','Pilot'),'gnm gpl');
      rider.dataset.rider='pilot';
      $('glr').replaceChildren(rider);
      rider.focus();
      $('glr').replaceChildren(rider.cloneNode(true));
      $('glr').firstChild.onclick=()=>pfShow('pilot','Pilot');
    });
    assert(await focus('#glr .gpl'),'leaderboard replacement preserves focus by rider');
    await click('#glr .gpl');
    assert(await focus('#pfd .pfbt button:last-child'),'profile focus stays inside the dialog');
    await escape();
    assert(await focus('#glr .gpl'),'Back from a profile selects the same rider');
    await escape();
    await p.evaluate(()=>{ delete window.GR_LB; });
  }
  await click('#stgm');
  await click('#stg [data-panel="display"]');
  const displayY=await p.evaluate(()=>{const s=$('stg');s.scrollTop=s.scrollHeight;return s.scrollTop;});
  /* Hit the visible sticky header directly. A locator click auto-scrolls its original position to the top. */
  const control=await p.locator('#stg [data-panel="controls"]').boundingBox();
  if(touch) await p.touchscreen.tap(control.x+8,control.y+8);
  else await p.mouse.click(control.x+8,control.y+8);
  await click('#stg [data-panel="display"]');
  assert.equal(await p.evaluate(()=>$('stg').scrollTop),displayY);
  if (!touch) {
    await click('#stg [data-panel="controls"]');
    await click('#st-controls .kcap');
    await escape();
    assert(await p.evaluate(()=>!kCap && !!$('stg').getClientRects().length),'Esc cancels a key remap before closing Settings');
  }
  await click('#stgx');
  const prompts=await p.evaluate(()=>{
    const button={pressed:false,value:0}, buttons=Array(17).fill(button);
    navigator.getGamepads=()=>[{connected:true,id:'DualSense',buttons,axes:[0,0]}];
    padPoll();
    const ps=$('how').textContent;
    document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowDown',bubbles:true}));
    const kb=$('how').textContent;
    buttons[12]={pressed:true,value:1};
    padPoll();
    const after=$('how').textContent;
    navigator.getGamepads=()=>[];
    padPoll();
    return [ps,kb,after,$('how').dataset.input];
  });
  assert.match(prompts[0],/Square/);
  assert.match(prompts[1],/F/);
  assert.doesNotMatch(prompts[1],/Square/);
  assert.equal(prompts[2],prompts[0]);
  assert.equal(prompts[3],touch?'touch':'keys');
  if(!touch) {
    await p.evaluate(()=>{
      $('alive').hidden=false;
      $('alDetails').hidden=false;
      const rows=$('alRows');
      rows.tabIndex=0;
      for(let i=0;i<30;i++) rows.append(mkEl('div','alr','Pilot '+i));
      padFocus(rows);
    });
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.evaluate(()=>$('alRows').scrollTop),52);
    assert(await focus('#alRows'));
    await p.evaluate(()=>padMove('u'));
    assert.equal(await p.evaluate(()=>$('alRows').scrollTop),0);
  }
  assert(await p.evaluate(()=>!run && !menuPanel() && !menuTrail.length));
  await p.close();
  console.log('ok',name,'Back, controller, focus and scroll');
}
(async()=>{
 const browser=await chromium.launch({args:['--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
  await check(browser,'desktop',1280,800);
  await check(browser,'phone',390,844);
  await check(browser,'landscape',844,390);
  assert.deepEqual(errors,[]);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
