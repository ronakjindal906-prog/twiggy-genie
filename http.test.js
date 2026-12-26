import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from './server.js';
test('HTTP app, MCP discovery and streamed chat',async()=>{
  const server=createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const post=(path,data)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  try {
    assert.match(await (await fetch(base)).text(),/Twiggy Genie/);
    const cards=await (await fetch(base+'/api/discover')).json();
    assert.ok(cards.length>0 && cards.length<=4);
    assert.ok(cards.every(({dish})=>dish.veg_type==='veg' && !dish.allergens.includes('peanut')));
    const photo=cards.find(c=>c.photo)?.photo;
    assert.ok(photo);
    assert.equal((await fetch(base+photo)).headers.get('content-type'),'image/jpeg');
    const init=await (await post('/mcp',{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}})).json();
    assert.equal(init.result.serverInfo.name,'twiggy-genie');
    const list=await (await post('/mcp',{jsonrpc:'2.0',id:2,method:'tools/list'})).json();
    assert.equal(list.result.tools.length,10);
    const notification=await post('/mcp',{jsonrpc:'2.0',method:'notifications/initialized'});
    assert.equal(notification.status,202);
    const chat=await (await post('/api/chat',{text:'order spicy food under 300'})).text();
    const events=chat.trim().split('\n').map(x=>JSON.parse(x));
    assert.ok(events.some(x=>x.type==='tool'));
    assert.equal(events.at(-1).kind,'preview');
    assert.ok(events.at(-1).cart.total<=300);
  } finally {await new Promise(resolve=>server.close(resolve));}
});
