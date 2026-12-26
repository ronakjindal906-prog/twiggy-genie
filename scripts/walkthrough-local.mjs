// Functional walkthrough using an isolated, in-memory local server only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

delete process.env.DATABASE_URL;
const { createServer } = await import('../server.js');
const server = createServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
async function request(path, { token, data, method = data ? 'POST' : 'GET' } = {}) {
  const res = await fetch(base + path, {
    method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(data ? { 'content-type': 'application/json' } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {})
  });
  const text = await res.text();
  assert.ok(res.ok, `${method} ${path.split('?')[0]} returned ${res.status}`);
  return { status: res.status, text, json: res.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null };
}
async function scenario(id, name, fn) {
  try {
    const observed = await fn();
    results.push({ id, name, status: observed?.alternativeRestaurantVerified === false ? 'FAIL' : 'PASS', observed });
  }
  catch (error) { results.push({ id, name, status: 'FAIL', observed: error.message }); }
}
const email = `walkthrough-${randomUUID()}@example.com`;
const password = randomUUID();
let token, dish, restaurant, preview, order;
const api = (path, data) => request(path, { token, data });
const tool = async (name, args = {}) => (await api('/api/tools/' + name, args)).json;
const chat = async text => {
  const r = await api('/api/chat', { text });
  return r.text.trim().split('\n').map(line => JSON.parse(line)).find(e => e.type === 'result');
};
try {
  await scenario(1, 'Registration and profile', async () => {
    const r = await request('/api/auth/register', { data: { email, password } });
    token = r.json.token; assert.ok(token);
    const p = (await api('/api/profile', { city:'Bengaluru', diet:'veg', allergens:['peanut'], budget:500 })).json;
    assert.equal(p.city, 'Bengaluru'); assert.equal(p.diet, 'veg');
    return { registration: r.status, profile: p };
  });
  await scenario(2, 'City and budget discovery', async () => {
    const rs = await tool('search_restaurants', { city:'Bengaluru', max_price:500 });
    assert.ok(rs.length); assert.ok(rs.every(r => r.city === 'Bengaluru' && r.min_price <= 500));
    restaurant = rs[0]; return { count:rs.length, first:restaurant };
  });
  await scenario(3, 'Diet filtering', async () => {
    const menu = await tool('get_menu', { restaurant_id:restaurant.id });
    assert.ok(menu.length && menu.every(d => d.veg_type === 'veg'));
    return { count:menu.length, types:[...new Set(menu.map(d => d.veg_type))] };
  });
  await scenario(4, 'Allergen exclusion', async () => {
    const menu = await tool('get_menu', { restaurant_id:restaurant.id });
    assert.ok(menu.length && menu.every(d => !d.allergens.includes('peanut')));
    return { count:menu.length, excluded:'peanut' };
  });
  await scenario(5, 'Menu discovery', async () => {
    const menu = await tool('get_menu', { restaurant_id:restaurant.id });
    dish = menu[0]; assert.ok(Number.isFinite(dish.eta_minutes));
    return { id:dish.id, name:dish.name, price:dish.price, eta_minutes:dish.eta_minutes };
  });
  await scenario(6, 'Cart selection and edit', async () => {
    await tool('add_to_cart', { dish_id:dish.id });
    const cart = await tool('update_cart', { dish_id:dish.id, quantity:2 });
    assert.equal(cart.items[0].quantity, 2); return { quantity:2, total:cart.total };
  });
  await scenario(7, 'Cart review', async () => {
    const cart = await tool('view_cart'); assert.equal(cart.items[0].quantity, 2);
    return { item:cart.items[0].name, total:cart.total };
  });
  await scenario(8, 'Preview and confirmation', async () => {
    preview = await tool('preview_order'); assert.ok(preview.confirmation_id);
    return { total:preview.total, confirmationIssued:true, needsBudgetConfirmation:preview.needs_budget_confirmation };
  });
  await scenario(9, 'Place confirmed order', async () => {
    order = await tool('place_order', { confirmation_id:preview.confirmation_id, budget_confirmed:preview.needs_budget_confirmation });
    assert.equal(order.status, 'PLACED'); return { status:order.status, total:order.total };
  });
  await scenario(10, 'Track and retain order across login', async () => {
    const login = await request('/api/auth/login', { data:{ email, password } });
    token = login.json.token;
    const tracked = await tool('track_order', { order_id:order.order_id });
    assert.ok(tracked.status); return { status:tracked.status, retainedAfterLogin:true, persistence:'process memory only' };
  });
  await scenario(11, 'Cancel order', async () => {
    const cancelled = await tool('cancel_order', { order_id:order.order_id });
    assert.equal(cancelled.status, 'CANCELLED'); return { status:cancelled.status };
  });
  await scenario(12, 'Multi-turn edit and clarification', async () => {
    const first = await chat('order spicy food under 300'); assert.equal(first.kind, 'preview');
    const edit = await chat('make it two'); assert.equal(edit.preview.items[0].quantity, 2);
    await chat('clear cart'); const ask = await chat('something nice'); assert.equal(ask.kind, 'ask');
    return { first:first.kind, editedQuantity:2, clarification:ask.message };
  });
  await scenario(13, 'Alternative suggestion', async () => {
    await api('/api/profile', { city:'Mumbai', diet:'veg', allergens:['peanut'], budget:1000 });
    const offered = await chat('chicken biryani for two'); assert.equal(offered.kind, 'ask');
    const accepted = await chat('yes'); assert.equal(accepted.kind, 'preview');
    assert.ok(accepted.preview.items.every(d => d.veg_type === 'veg' && !d.allergens.includes('peanut')));
    await chat('clear cart');
    const restaurants = await tool('search_restaurants');
    const requested = restaurants.find(r => r.name === 'Chaat Darbar 92');
    assert.ok(requested);
    const input = `order chicken biryani from ${requested.name} for two`;
    const named = await chat(input);
    assert.equal(named.kind, 'ask');
    const acceptedNamed = await chat('yes');
    assert.equal(acceptedNamed.kind, 'preview');
    const alternative = restaurants.find(r => r.id === acceptedNamed.preview.restaurant_id);
    const alternativeRestaurantVerified = !!alternative && alternative.id !== requested.id &&
      alternative.city === 'Mumbai' && alternative.is_open && acceptedNamed.preview.total <= 1000 &&
      acceptedNamed.preview.items.every(d => d.veg_type === 'veg' && !d.allergens.includes('peanut'));
    return { offer:offered.message, accepted:accepted.preview.items[0].name,
      quantity:accepted.preview.items[0].quantity, namedRequest:input,
      namedResponse:named.message, acceptedRestaurant:alternative?.name, alternativeRestaurantVerified };
  });
  await scenario(14, 'Higher total confirmation', async () => {
    await chat('clear cart');
    const rs = await tool('search_restaurants');
    let selected;
    for (const r of rs) { const menu = await tool('get_menu', { restaurant_id:r.id }); selected = menu.find(d => d.price * 10 > 2000); if (selected) break; }
    assert.ok(selected); await tool('add_to_cart', { dish_id:selected.id, quantity:10 });
    const review = await chat('review cart'); assert.ok(review.preview.total > 2000 && review.preview.needs_budget_confirmation);
    const ask = await chat('yes'); assert.equal(ask.kind, 'ask');
    const placed = await chat('confirm higher total'); assert.equal(placed.kind, 'order');
    return { total:review.preview.total, ordinaryYes:ask.kind, explicitConfirmation:placed.kind };
  });
  await scenario(15, 'Hinglish', async () => {
    const r = await chat('mujhe spicy veg food chahiye'); assert.equal(r.kind, 'preview');
    const yes = await chat('haan'); assert.equal(yes.kind, 'order');
    return { preview:r.kind, response:yes.message };
  });
  await scenario(16, 'Eight MCP tools over local Streamable HTTP', async () => {
    const fresh = await request('/api/eval/token', { data:{ city:'Bengaluru', diet:'veg', allergens:['peanut'], budget:5000 } });
    const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), { requestInit:{ headers:{ authorization:`Bearer ${fresh.json.token}` } } });
    const client = new Client({ name:'local-walkthrough', version:'1.0.0' });
    const calls = [];
    async function invoke(name, args = {}) {
      const r = await client.callTool({ name, arguments:args }); assert.ok(!r.isError, `${name} failed`);
      calls.push(name); return r.structuredContent.result;
    }
    try {
      await client.connect(transport);
      const { tools } = await client.listTools(); assert.equal(tools.length, 8);
      const rs = await invoke('search_restaurants');
      const menu = await invoke('get_menu', { restaurant_id:rs[0].id });
      await invoke('add_to_cart', { dish_id:menu[0].id }); await invoke('view_cart');
      const p = await invoke('preview_order');
      const o = await invoke('place_order', { confirmation_id:p.confirmation_id, budget_confirmed:p.needs_budget_confirmation });
      await invoke('track_order', { order_id:o.order_id });
      const cancelled = await invoke('cancel_order', { order_id:o.order_id });
      assert.equal(cancelled.status, 'CANCELLED');
      return { listed:tools.map(t => t.name), executed:calls, finalStatus:cancelled.status };
    } finally { await client.close(); }
  });
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
console.log(JSON.stringify(results, null, 2));
if (results.some(r => r.status !== 'PASS')) process.exitCode = 1;
