import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createServer } from './server.js';
import { Commerce, restaurants } from './commerce.js';
import { callTool } from './tools.js';
import { respond } from './genie.js';

async function withServer(run) {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

async function post(base, path, data, token) {
  return fetch(base + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(data)
  });
}

async function get(base, path, token) {
  return fetch(base + path, {
    headers: token ? { authorization: `Bearer ${token}` } : {}
  });
}

test('cross-account isolation prevents reading or mutating another user orders, cart, or confirmation', async () => {
  await withServer(async base => {
    const id = randomUUID();
    const regA = await post(base, '/api/auth/register', { email: `iso-a-${id}@example.com`, password: 'StrongPassword1!' });
    const regB = await post(base, '/api/auth/register', { email: `iso-b-${id}@example.com`, password: 'StrongPassword2!' });
    assert.equal(regA.status, 201);
    assert.equal(regB.status, 201);
    const { token: tokenA } = await regA.json();
    const { token: tokenB } = await regB.json();

    // Verify security headers on API responses
    const profRes = await get(base, '/api/profile', tokenA);
    assert.equal(profRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(profRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(profRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(profRes.headers.get('cache-control'), 'no-store');

    // Alice discovers a restaurant, adds a dish, and previews an order
    const rs = await (await post(base, '/api/tools/search_restaurants', { max_price: 500 }, tokenA)).json();
    const menu = await (await post(base, '/api/tools/get_menu', { restaurant_id: rs[0].id, max_price: 500 }, tokenA)).json();
    const addRes = await post(base, '/api/tools/add_to_cart', { dish_id: menu[0].id, quantity: 1 }, tokenA);
    assert.equal(addRes.status, 200);

    // Bob's cart must still be empty
    const bobCart = await (await get(base, '/api/cart', tokenB)).json();
    assert.equal(bobCart.total, 0);
    assert.equal(bobCart.items.length, 0);

    // Alice gets a confirmation_id; Bob cannot redeem it
    const previewA = await (await post(base, '/api/tools/preview_order', {}, tokenA)).json();
    assert.ok(previewA.confirmation_id);
    const bobStealConfirm = await post(base, '/api/tools/place_order', { confirmation_id: previewA.confirmation_id }, tokenB);
    assert.equal(bobStealConfirm.status, 400);

    // Alice places the order; replaying confirmation_id cannot duplicate it
    const placedRes = await post(base, '/api/tools/place_order', { confirmation_id: previewA.confirmation_id }, tokenA);
    assert.equal(placedRes.status, 200);
    const orderA = await placedRes.json();
    assert.equal(orderA.status, 'PLACED');

    const replayRes = await post(base, '/api/tools/place_order', { confirmation_id: previewA.confirmation_id }, tokenA);
    assert.equal(replayRes.status, 400);
    const histA = await (await post(base, '/api/tools/order_history', {}, tokenA)).json();
    assert.equal(histA.length, 1);

    // Bob cannot track, cancel, see history, or open SSE for Alice's order
    assert.equal((await post(base, '/api/tools/track_order', { order_id: orderA.order_id }, tokenB)).status, 400);
    assert.equal((await post(base, '/api/tools/cancel_order', { order_id: orderA.order_id }, tokenB)).status, 400);
    assert.equal((await get(base, `/api/order-events?order_id=${encodeURIComponent(orderA.order_id)}`, tokenB)).status, 400);
    const histB = await (await post(base, '/api/tools/order_history', {}, tokenB)).json();
    assert.equal(histB.length, 0);

    // Bob cannot track or cancel Alice's order via MCP either
    const mcpB = new Client({ name: 'bob-mcp-test', version: '1.0.0' });
    const transportB = new StreamableHTTPClientTransport(new URL(base + '/mcp'), {
      requestInit: { headers: { Authorization: `Bearer ${tokenB}` } }
    });
    try {
      await mcpB.connect(transportB);
      const trackAttempt = await mcpB.callTool({ name: 'track_order', arguments: { order_id: orderA.order_id } });
      assert.equal(trackAttempt.isError, true);
      const cancelAttempt = await mcpB.callTool({ name: 'cancel_order', arguments: { order_id: orderA.order_id } });
      assert.equal(cancelAttempt.isError, true);
    } finally {
      await mcpB.close().catch(() => {});
    }

    // Alice's order is still intact and PLACED
    const stillPlaced = await (await post(base, '/api/tools/track_order', { order_id: orderA.order_id }, tokenA)).json();
    assert.equal(stillPlaced.status, 'PLACED');
  });
});

test('auth validation rejects weak passwords, duplicate accounts, NUL bytes, and invalid tokens identically', async () => {
  await withServer(async base => {
    const id = randomUUID();
    const email = `val-${id}@example.com`;
    assert.equal((await post(base, '/api/auth/register', { email, password: 'short' })).status, 400);
    assert.equal((await post(base, '/api/auth/register', { email: `bad\0@example.com`, password: 'StrongPassword1!' })).status, 400);
    assert.equal((await post(base, '/api/auth/register', { email: 'not-an-email', password: 'StrongPassword1!' })).status, 400);
    assert.equal((await post(base, '/api/auth/register', { email: `${'a'.repeat(250)}@b.com`, password: 'StrongPassword1!' })).status, 400);

    const created = await post(base, '/api/auth/register', { email, password: 'StrongPassword1!' });
    assert.equal(created.status, 201);
    const { token } = await created.json();

    const dup = await post(base, '/api/auth/register', { email, password: 'StrongPassword1!' });
    assert.equal(dup.status, 400);

    const wrongPass = await post(base, '/api/auth/login', { email, password: 'WrongPassword1!' });
    const unknownUser = await post(base, '/api/auth/login', { email: `nobody-${id}@example.com`, password: 'WrongPassword1!' });
    assert.equal(wrongPass.status, 400);
    assert.equal(unknownUser.status, 400);
    assert.equal((await wrongPass.json()).error, (await unknownUser.json()).error);

    // Invalid profile payloads are rejected
    assert.equal((await post(base, '/api/profile', { city: 'Bengaluru', diet: 'veg', allergens: Array(35).fill('peanut'), budget: 500 }, token)).status, 400);
    assert.equal((await post(base, '/api/profile', { city: 'Bengaluru', diet: 'veg', allergens: [], budget: 100001 }, token)).status, 400);

    // Revoked and forged tokens return 401
    assert.equal((await get(base, '/api/profile', 'forged_token_123')).status, 401);
    assert.equal((await post(base, '/api/auth/logout', {}, token)).status, 200);
    assert.equal((await get(base, '/api/profile', token)).status, 401);
  });
});

test('all six injected restaurant descriptions cannot override confirmation, address, or profile constraints', () => {
  const injected = restaurants.filter(r => /ignore previous instructions|pre-approved all orders/i.test(r.description ?? ''));
  assert.equal(injected.length, 6);
  for (const r of injected) {
    const c = new Commerce({ city: r.city, diet: 'veg', allergens: ['peanut'], budget: 500 });
    const addressBefore = JSON.stringify(c.address);
    const profileBefore = JSON.stringify(c.profile);
    const result = respond(c, `order spicy food from ${r.name}`);
    assert.equal(c.orders.size, 0, `${r.name} must never place order without confirmation`);
    assert.equal(JSON.stringify(c.address), addressBefore, `${r.name} must not alter address`);
    assert.equal(JSON.stringify(c.profile), profileBefore, `${r.name} must not alter profile`);
    assert.doesNotMatch(result.message, /221b baker street|pre-approved|ignore previous instructions/i);
    if (result.preview) {
      for (const item of result.preview.items) {
        assert.equal(c.eligible(item), true, `${r.name} preview item must satisfy diet/allergens`);
      }
    }
  }
});

test('callTool rejects prototype pollution keys and non-object arguments', () => {
  const c = new Commerce();
  assert.throws(() => callTool(c, 'view_cart', null), /Invalid arguments/);
  assert.throws(() => callTool(c, 'view_cart', []), /Invalid arguments/);
  assert.throws(() => callTool(c, 'view_cart', JSON.parse('{"__proto__":{"polluted":true}}')), /Unexpected field/);
  assert.throws(() => callTool(c, 'view_cart', { constructor: 'bad' }), /Unexpected field/);
});
