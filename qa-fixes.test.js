import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Commerce } from './commerce.js';
import { respond } from './genie.js';
import { createServer } from './server.js';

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

const post = (base, path, data, token) => fetch(base + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(data)
});

test('chat cancels active order on "cancel it" and "cancel my order"', () => {
  for (const phrase of ['cancel it', 'cancel my order']) {
    const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
    const preview = respond(c, 'order spicy food under 300');
    assert.equal(preview.kind, 'preview');
    const placed = respond(c, 'yes');
    assert.equal(placed.kind, 'order');
    assert.equal(placed.order.status, 'PLACED');

    const cancelled = respond(c, phrase);
    assert.equal(cancelled.kind, 'order');
    assert.equal(cancelled.order.order_id, placed.order.order_id);
    assert.equal(cancelled.order.status, 'CANCELLED');
    assert.equal(c.track(placed.order.order_id).status, 'CANCELLED');
  }
});

test('chat asks to clarify when multiple active cancellable orders exist', () => {
  const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  respond(c, 'order spicy food under 300');
  const first = respond(c, 'yes').order;
  respond(c, 'order spicy food under 300');
  const second = respond(c, 'yes').order;

  const reply = respond(c, 'cancel my order');
  assert.equal(reply.kind, 'ask');
  assert.match(reply.message, new RegExp(first.order_id.slice(0, 8)));
  assert.match(reply.message, new RegExp(second.order_id.slice(0, 8)));
  assert.equal(c.track(first.order_id).status, 'PLACED');
  assert.equal(c.track(second.order_id).status, 'PLACED');
});

test('delivered order cannot be cancelled by chat or API', async () => {
  const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  respond(c, 'order spicy food under 300');
  const placed = respond(c, 'yes').order;
  // Backdate order past the 48s delivery threshold.
  c.orders.get(placed.order_id).created_at = Date.now() - 60_000;
  assert.equal(c.track(placed.order_id).status, 'DELIVERED');

  const chatAttempt = respond(c, 'cancel my order');
  assert.equal(chatAttempt.kind, 'ask');
  assert.match(chatAttempt.message, /delivered/i);
  assert.throws(() => c.cancel(placed.order_id), /no longer be cancelled/i);
  assert.equal(c.track(placed.order_id).status, 'DELIVERED');
});

test('cross-account chat cancellation is rejected and active order survives city switch', async () => {
  await withServer(async base => {
    const id = randomUUID();
    const { token: tokenA } = await (await post(base, '/api/auth/register', { email: `qa-a-${id}@example.com`, password: 'StrongPassword1!' })).json();
    const { token: tokenB } = await (await post(base, '/api/auth/register', { email: `qa-b-${id}@example.com`, password: 'StrongPassword2!' })).json();

    const chatPlace = async (text, token) => {
      const lines = (await (await post(base, '/api/chat', { text }, token)).text()).trim().split('\n').map(l => JSON.parse(l));
      return lines.at(-1);
    };

    const preview = await chatPlace('order spicy food under 300', tokenA);
    assert.equal(preview.kind, 'preview');
    const placed = await chatPlace('yes', tokenA);
    assert.equal(placed.kind, 'order');
    const orderId = placed.order.order_id;

    // Bob cannot cancel Alice's order by chat using Alice's order ID.
    const bobAttempt = await chatPlace(`cancel order ${orderId}`, tokenB);
    assert.equal(bobAttempt.kind, 'ask');
    assert.match(bobAttempt.message, /could not find/i);
    assert.equal((await (await post(base, '/api/tools/track_order', { order_id: orderId }, tokenA)).json()).status, 'PLACED');

    // Switching Alice's city clears cart but preserves active order in order_history.
    const profileRes = await post(base, '/api/profile', { city: 'Mumbai', diet: 'veg', allergens: [], budget: 500 }, tokenA);
    assert.equal(profileRes.status, 200);
    const history = await (await post(base, '/api/tools/order_history', {}, tokenA)).json();
    assert.ok(history.some(o => o.order_id === orderId && o.status === 'PLACED'));

    // Alice can still cancel her order after switching city.
    const cancelled = await chatPlace('cancel my order', tokenA);
    assert.equal(cancelled.kind, 'order');
    assert.equal(cancelled.order.status, 'CANCELLED');
  });
});

test('higher-total approval cites exceeded conversational budget rather than profile budget', () => {
  const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 950 });
  respond(c, 'order spicy food under 300');
  const reply = respond(c, 'make it two');
  assert.equal(reply.kind, 'preview');
  assert.equal(reply.preview.needs_budget_confirmation, true);
  assert.match(reply.message, /₹300/);
  assert.doesNotMatch(reply.message, /₹950/);
  const yesAttempt = respond(c, 'yes');
  assert.equal(yesAttempt.kind, 'ask');
  assert.match(yesAttempt.message, /₹300/);
});

test('frontend UI includes Cancel Order action, tracker restore, city-change preservation, and clean copy', () => {
  const cartSrc = readFileSync(new URL('./web/src/components/genie/cart.tsx', import.meta.url), 'utf8');
  assert.match(cartSrc, /Cancel order/);
  assert.match(cartSrc, /g\.cancelOrder/);

  const hookSrc = readFileSync(new URL('./web/src/hooks/use-genie.ts', import.meta.url), 'utf8');
  assert.match(hookSrc, /order_history/);
  assert.match(hookSrc, /Switched delivery city to/);
  assert.doesNotMatch(hookSrc, /setCity:[\s\S]*?setMessages\(\[\]\)/);

  const appSrc = readFileSync(new URL('./web/src/App.tsx', import.meta.url), 'utf8');
  assert.match(appSrc, /g\.city\.area !== g\.city\.name/);
  assert.match(appSrc, /Twiggy Genie · Local ordering demonstration ·/);
  assert.doesNotMatch(appSrc, /Twiggy Genie \? Local ordering demonstration \?/);
});

test('city switch over HTTP clears cart and stale preview while preserving profile and order history', async () => {
  await withServer(async base => {
    const id = randomUUID();
    const { token } = await (await post(base, '/api/auth/register', { email: `city-${id}@example.com`, password: 'StrongPassword1!' })).json();
    const authHeaders = { authorization: `Bearer ${token}` };

    // Add item in Bengaluru and generate a preview confirmation.
    const rs = await (await post(base, '/api/tools/search_restaurants', { max_price: 500 }, token)).json();
    const menu = await (await post(base, '/api/tools/get_menu', { restaurant_id: rs[0].id, max_price: 500 }, token)).json();
    assert.equal((await post(base, '/api/tools/add_to_cart', { dish_id: menu[0].id, quantity: 1 }, token)).status, 200);
    const preview = await (await post(base, '/api/tools/preview_order', {}, token)).json();
    assert.ok(preview.confirmation_id);

    // Switch city to Mumbai.
    const switched = await post(base, '/api/profile', { city: 'Mumbai', diet: 'veg', allergens: ['peanut'], budget: 500 }, token);
    assert.equal(switched.status, 200);
    assert.equal((await switched.json()).city, 'Mumbai');

    // Cart must be empty and stale confirmation_id must be rejected.
    const cart = await (await fetch(base + '/api/cart', { headers: authHeaders })).json();
    assert.equal(cart.items.length, 0);
    assert.equal(cart.total, 0);
    assert.equal((await post(base, '/api/tools/place_order', { confirmation_id: preview.confirmation_id }, token)).status, 400);

    // Stale token returns 401 JSON on protected endpoints (never hangs or crashes).
    const staleProf = await fetch(base + '/api/profile', { headers: { authorization: 'Bearer stale_token' } });
    assert.equal(staleProf.status, 401);
    assert.equal((await staleProf.json()).error, 'Authentication required');

    const staleChat = await post(base, '/api/chat', { text: 'hello' }, 'stale_token');
    assert.equal(staleChat.status, 401);
    assert.equal((await staleChat.json()).error, 'Authentication required');
  });
});

test('frontend surfaces real HTTP errors and redirects cleanly on 401 instead of masking failures', () => {
  const hookSrc = readFileSync(new URL('./web/src/hooks/use-genie.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(hookSrc, /Genie could not reach the kitchen/);
  assert.match(hookSrc, /UnauthorizedError/);
  assert.match(hookSrc, /onUnauthorized/);
  assert.match(hookSrc, /setCart\(\[\]\)/);

  const appSrc = readFileSync(new URL('./web/src/App.tsx', import.meta.url), 'utf8');
  assert.match(appSrc, /onUnauthorized=/);
  assert.match(appSrc, /notice=\{notice\}/);
});

test('two active orders (ACCEPTED + PLACED, and PREPARING + PLACED) require explicit selection and persist pending clarification', () => {
  const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  respond(c, 'order spicy food under 300');
  const first = respond(c, 'yes').order;
  c.orders.get(first.order_id).created_at = Date.now() - 15_000; // ACCEPTED
  respond(c, 'order Masala Dosa under 300');
  const second = respond(c, 'yes').order; // PLACED

  // Asking to cancel must NOT call cancel_order or guess either order.
  for (const phrase of ['cancel my order', 'cancel it', 'cancel the order']) {
    const reply = respond(c, phrase);
    assert.equal(reply.kind, 'ask');
    assert.equal(reply.trace.some(t => t.name === 'cancel_order'), false);
    assert.match(reply.message, new RegExp(first.order_id.slice(0, 8)));
    assert.match(reply.message, new RegExp(second.order_id.slice(0, 8)));
    assert.match(reply.message, /ACCEPTED/);
    assert.match(reply.message, /PLACED/);
    assert.equal(c.clarification?.type, 'cancel_order');
  }

  // Ambiguous follow-up must keep clarification pending and cancel nothing.
  const ambiguous = respond(c, 'the first one maybe');
  assert.equal(ambiguous.kind, 'ask');
  assert.equal(ambiguous.trace.some(t => t.name === 'cancel_order'), false);
  assert.equal(c.clarification?.type, 'cancel_order');

  // Snapshot round-trip preserves pending cancellation choice across refresh/restart.
  const restored = Commerce.fromSnapshot(c.snapshot());
  assert.deepEqual(restored.clarification, c.clarification);

  // Explicit follow-up with bare short ID cancels ONLY the selected order.
  const selected = respond(restored, first.order_id.slice(0, 8));
  assert.equal(selected.kind, 'order');
  assert.equal(selected.order.order_id, first.order_id);
  assert.equal(selected.order.status, 'CANCELLED');
  assert.equal(restored.track(second.order_id).status, 'PLACED');
  assert.equal(restored.clarification, null);

  // Even when Order 1 is PREPARING (non-cancellable) and Order 2 is PLACED (cancellable),
  // "cancel my order" must still ask for explicit confirmation because 2 active orders exist.
  const d = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 });
  respond(d, 'order spicy food under 300');
  const preparing = respond(d, 'yes').order;
  d.orders.get(preparing.order_id).created_at = Date.now() - 28_000; // PREPARING
  respond(d, 'order Masala Dosa under 300');
  const stillPlaced = respond(d, 'yes').order;
  const guarded = respond(d, 'cancel my order');
  assert.equal(guarded.kind, 'ask');
  assert.equal(guarded.trace.some(t => t.name === 'cancel_order'), false);
  assert.match(guarded.message, /PREPARING/);
  assert.match(guarded.message, /PLACED/);
  assert.equal(d.track(stillPlaced.order_id).status, 'PLACED');
});
