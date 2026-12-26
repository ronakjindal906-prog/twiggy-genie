import test from 'node:test';
import assert from 'node:assert/strict';
import { Commerce, dishes, restaurants, eta } from './commerce.js';
import { callTool, rpc } from './tools.js';
import { respond } from './genie.js';
test('dataset dimensions and ETA',()=>{
  assert.equal(restaurants.length,120);assert.equal(dishes.length,3000);
  const e=eta(restaurants[0],dishes[0],restaurants[0]);
  assert.equal(e.eta_minutes,dishes[0].prep_minutes);
});
test('diet and allergen filters apply to menu and cart',()=>{
  const c=new Commerce({diet:'jain',allergens:['peanut']});
  const invalid=dishes.find(d=>d.veg_type==='nonveg');
  assert.throws(()=>c.add(invalid.id));
  for (const d of c.menu('R001',{diet:'nonveg'})) assert.ok(d.jain_friendly && !d.allergens.includes('peanut'));
});
test('checkout needs a fresh preview and orders progress',()=>{
  const c=new Commerce({budget:5000});
  const d=dishes.find(d=>restaurants.find(r=>r.id===d.restaurant_id)?.is_open && restaurants.find(r=>r.id===d.restaurant_id)?.city===c.profile.city);
  c.add(d.id);const p=c.preview();c.set(d.id,2);
  assert.throws(()=>c.place(p.confirmation_id));
  const o=c.place(c.preview().confirmation_id);
  assert.equal(c.track(o.order_id).status,'PLACED');
  assert.equal(c.cancel(o.order_id).status,'CANCELLED');
});
test('closed restaurants cannot receive items',()=>{
  const r=restaurants.find(r=>!r.is_open);
  const c=new Commerce({city:r.city});
  assert.throws(()=>c.add(dishes.find(d=>d.restaurant_id===r.id).id));
});
test('MCP tool discovery and calls',()=>{
  const c=new Commerce();
  assert.ok(rpc(c,{id:1,method:'tools/list'}).result.tools.some(t=>t.name==='place_order'));
  assert.throws(()=>callTool(c,'add_to_cart',{dish_id:123}));
  assert.equal(rpc(c,{id:2,method:'tools/call',params:{name:'view_cart'}}).result.structuredContent.result.total,0);
});
test('Genie previews, edits and waits for confirmation',()=>{
  const c=new Commerce({diet:'veg',allergens:['peanut'],budget:5000});
  assert.equal(respond(c,'order spicy food under 300').kind,'preview');
  assert.equal(c.orders.size,0);
  assert.equal(respond(c,'make it two').kind,'preview');
  assert.equal(respond(c,'yes').kind,'order');
});
