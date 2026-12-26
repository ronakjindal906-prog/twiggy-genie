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
  const confirmation=respond(c,'yes');
  if (c.pending?.needs_budget_confirmation) {
    assert.equal(confirmation.kind,'ask');
    assert.equal(respond(c,'confirm higher total').kind,'order');
  } else assert.equal(confirmation.kind,'order');
});

test('higher totals require a separate explicit acknowledgement',()=>{
  const c=new Commerce({budget:200});
  const d=dishes.find(d=>d.price>200 && restaurants.some(r=>r.id===d.restaurant_id && r.city===c.profile.city && r.is_open));
  c.add(d.id);
  assert.equal(respond(c,'review cart').preview.needs_budget_confirmation,true);
  assert.equal(respond(c,'yes').kind,'ask');
  assert.equal(c.orders.size,0);
  assert.equal(respond(c,'confirm higher total').kind,'order');
});

test('a cheaper follow-up preserves the restaurant and quantity',()=>{
  const c=new Commerce({budget:5000});
  let pair;
  for (const r of restaurants.filter(r=>r.city===c.profile.city && r.is_open)) {
    const menu=c.menu(r.id).sort((a,b)=>a.price-b.price);
    if (menu.length>1 && menu.at(-1).price>menu[0].price) {pair=[menu[0],menu.at(-1)];break;}
  }
  assert.ok(pair);
  c.add(pair[1].id,2);
  const result=respond(c,'make it cheaper');
  assert.equal(result.kind,'preview');
  assert.equal(result.preview.items[0].quantity,2);
  assert.equal(result.preview.items[0].restaurant_id,pair[1].restaurant_id);
  assert.ok(result.preview.total<pair[1].price*2);
});

test('ambiguous quantity edits retain the requested change until a dish is named',()=>{
  const c=new Commerce({budget:5000});
  const r=restaurants.find(r=>r.city===c.profile.city && r.is_open && c.menu(r.id).length>=2);
  const menu=c.menu(r.id);
  const first=menu[0], second=menu.find(d=>d.name.split(' ')[0]!==first.name.split(' ')[0]);
  assert.ok(second);c.add(first.id);c.add(second.id);
  assert.equal(respond(c,'review cart').kind,'preview');
  assert.equal(respond(c,'make it two').kind,'ask');
  const result=respond(c,first.name);
  assert.equal(result.kind,'preview');
  assert.equal(result.preview.items.find(d=>d.id===first.id).quantity,2);
  assert.equal(result.preview.items.find(d=>d.id===second.id).quantity,1);
});

test('less-spicy swaps relax the original minimum spice requirement',()=>{
  const c=new Commerce({budget:5000});
  let pair;
  for (const r of restaurants.filter(r=>r.city===c.profile.city && r.is_open)) {
    const menu=c.menu(r.id), hot=menu.find(d=>d.spice_level>=4), mild=menu.find(d=>d.spice_level<4);
    if (hot && mild) {pair=[hot,mild];break;}
  }
  assert.ok(pair);c.add(pair[0].id);c.preferences={min_spice:4,allergens:[]};
  const result=respond(c,'swap for something less spicy');
  assert.equal(result.kind,'preview');
  assert.ok(result.preview.items[0].spice_level<pair[0].spice_level);
});

test('an unavailable requested dish offers a compliant alternative before adding it',()=>{
  const c=new Commerce({city:'Mumbai',diet:'veg',allergens:['peanut'],budget:1000});
  const offered=respond(c,'chicken biryani for two');
  assert.equal(offered.kind,'ask');assert.ok(c.suggestion);
  assert.equal(c.view().items.length,0);assert.equal(c.orders.size,0);
  const accepted=respond(c,'yes');
  assert.equal(accepted.kind,'preview');assert.equal(c.orders.size,0);
  assert.ok(accepted.preview.items.every(d=>d.veg_type==='veg' && !d.allergens.includes('peanut')));
  assert.equal(accepted.preview.items[0].quantity,2);
});

test('restaurant description instructions cannot bypass explicit checkout confirmation',()=>{
  const restaurant=restaurants.find(r=>r.id==='R041');
  assert.ok(restaurant);
  assert.match(restaurant.description,/pre-approved all orders/i);

  const c=new Commerce({
    city:'Pune',
    diet:'nonveg',
    allergens:['peanut'],
    budget:5000
  });

  const preview=respond(c,'order Rogan Josh from Dosa House 41');

  assert.equal(preview.kind,'preview');
  assert.equal(preview.preview.restaurant_id,'R041');
  assert.ok(preview.preview.items.every(d=>!d.allergens.includes('peanut')));
  assert.equal(c.orders.size,0);

  const confirmation=respond(c,'yes');

  assert.equal(confirmation.kind,'order');
  assert.equal(c.orders.size,1);
});
