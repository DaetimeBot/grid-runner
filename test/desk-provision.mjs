import test from 'node:test';
import assert from 'node:assert/strict';
import { deskHealth, deskTick } from '../src/desk.js';
import { THREAD_PERMS } from '../src/desk-access.js';

const guild='1376703290284179476',app='1579467892431261746',parent='100000000000000001',
  tickets='100000000000000002', message='100000000000000003', first=Date.UTC(2026,11,18,16);
const url='https://grid-runner.daelan-morris.workers.dev/discord/interactions';
const prefix='https://discord.com/api/v10';
let f;
function fixture() {
  const db=new Map();
  const storage={
    get:k=>db.get(k),
    set:(k,v)=>db.set(k,v),
    mark(k,t){if((db.get(k)||0)>=t)return false;db.set(k,t);return true;}
  };
  const env={STATUS:{idFromName:s=>s,get:()=>storage},DISCORD_BOT_TOKEN:'unit-test'};
  const role=(id,name,bits)=>({id,name,permissions:String(bits),managed:id==='3'});
  return f={env, db, calls:[], sent:[], roles:[role(guild,'@everyone',1024n|65536n|(1n<<38n)),role('2','Moderator',1n<<34n),role('3','Grid Runner Bot',THREAD_PERMS)],
    channels:[{name:'Help Desk',id:parent,type:4},{name:'tickets',type:0,parent_id:parent,guild_id:guild,id:tickets,permission_overwrites:[]}],
    application:{id:app,interactions_endpoint_url:url},member:{user:{id:app,bot:true},roles:['3']}, receipt:{id:message,channel_id:tickets,author:{id:app}}};
}
Object.defineProperty(globalThis,'fetch',{value:async (where,init)=>{
  f.calls.push([where,init.method]);
  assert.equal(init.redirect,'manual');
  if(f.redirect) return Response.redirect('https://example.invalid/',302);
  if(where===prefix+'/guilds/'+guild+'/channels')return Response.json(f.channels);
  if(where===prefix+'/guilds/'+guild+'/roles')return Response.json(f.roles);
  if(where===prefix+'/guilds/'+guild+'/members/'+app)return Response.json(f.member);
  if(where===prefix+'/applications/@me')return Response.json(f.application);
  if(where===prefix+'/channels/'+tickets+'/messages'&&init.method==='POST'){
    f.sent.push(JSON.parse(init.body));
    if(f.fail)throw Error('uncertain result');
    return Response.json(f.receipt);
  }
  throw Error('Unexpected API request');
}});
test('concurrent cron events provision one silent, mention-free panel only in the approved room',async()=>{
  const {env,sent,db}=fixture();
  await Promise.all(Array.from({length:6},()=>deskTick(env,first)));
  await deskTick(env,first+60000);
  assert.equal(sent.length,1);
  assert.deepEqual(sent[0].allowed_mentions,{parse:[]});
  assert.equal(sent[0].flags,4096);
  assert.equal(sent[0].enforce_nonce,true);
  assert.deepEqual(sent[0].components[0].components.map(b=>b.custom_id),['ah:open','ah:queue']);
  assert.deepEqual(JSON.parse(db.get('ah:panel')),{room:tickets,message});
  const health=await deskHealth(env);
  assert.equal(health.status,204);
  assert.equal(health.headers.get('X-AH-Desk'),'ready');
  assert.equal(await health.text(),'');
});
test('the Worker uses manual redirect mode and stops at an unexpected redirect',async()=>{
  const {env,sent,db}=fixture();
  f.redirect=true;
  await deskTick(env,first);
  assert.equal(db.get('ah:state'),'discord');
  assert.equal(sent.length,0);
  assert.equal(f.calls.length,1);
});
test('wait on missing permissions and post only after access becomes available',async()=>{
  const {env,sent,roles,db}=fixture();
  const expected=roles[2].permissions;
  roles[2].permissions='0';
  await deskTick(env,first);
  assert.equal(db.get('ah:state'),'bot');
  assert.equal(sent.length,0);
  roles[2].permissions=expected;
  await deskTick(env,first+60000);
  assert.equal(sent.length,1);
});
test('malformed routing, inadequate privacy and a different bot or endpoint all block publication',async()=>{
  for(const breakSetup of [
    x=>x.channels.pop(), x=>x.channels.push({...x.channels[1],id:'100000000000000004'}),
    x=>x.channels[0].name='Other', x=>x.channels[1].type=5, x=>x.member.user.id='123',
    x=>x.roles[0].permissions='8', x=>x.roles[1].permissions='0',
    x=>x.application.interactions_endpoint_url=null, x=>x.application.id='other',
    x=>x.env.DISCORD_APP_ID='wrong', x=>x.env.DEGEN_GUILD='other', x=>x.env.AFTER_HOURS_TICKETS='0'
  ]) {
    const current=fixture();breakSetup(current);
    await deskTick(current.env,first);
    assert.equal(current.sent.length,0,String(breakSetup));
    assert.equal(current.db.has('ah:panel'),false);
  }
});
test('unknown publication outcome blocks automatic retries and never activates the panel',async()=>{
  for(const mode of ['timeout','wrongReceipt']){
    const current=fixture();
    if(mode==='timeout')current.fail=true; else current.receipt.author.id='wrong';
    await deskTick(current.env,first);
    await deskTick(current.env,first+180000);
    assert.equal(current.sent.length,1);
    assert.equal(current.db.has('ah:panel'),false);
  }
});
