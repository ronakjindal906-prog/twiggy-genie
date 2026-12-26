import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from './server.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

test('HTTP app, authentication, account isolation, MCP and streamed checkout', async () => {
  const runId = randomUUID();
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const base = 'http://127.0.0.1:' + server.address().port;

  const post = (path, data, token) => fetch(base + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(data)
  });

  const get = (path, token) => fetch(base + path, {
    headers: token ? { authorization: `Bearer ${token}` } : {}
  });

  try {
    // Public site and discovery remain accessible.
    assert.match(await (await get('/')).text(), /Twiggy Genie/);

    const cards = await (await get('/api/discover')).json();
    assert.ok(cards.length > 0 && cards.length <= 4);
    assert.ok(cards.every(({ dish }) =>
      dish.veg_type === 'veg' && !dish.allergens.includes('peanut')
    ));

    const photo = cards.find(c => c.photo)?.photo;
    assert.ok(photo);
    assert.equal(
      (await get(photo)).headers.get('content-type'),
      'image/jpeg'
    );

    // Private routes reject unauthenticated requests.
    assert.equal((await get('/api/profile')).status, 401);
    assert.equal((await get('/api/cart')).status, 401);
    assert.equal((await get('/api/catalog')).status, 401);
    assert.equal((await post('/api/chat', { text: 'hello' })).status, 401);
    assert.equal((await post('/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize'
    })).status, 401);

    // Register two independent accounts.
    const registerA = await post('/api/auth/register', {
      email: `alice-${runId}@example.com`,
      password: 'StrongPass123!'
    });
    assert.equal(registerA.status, 201);
    const accountA = await registerA.json();
    assert.ok(accountA.token);

    const registerB = await post('/api/auth/register', {
      email: `bob-${runId}@example.com`,
      password: 'StrongPass456!'
    });
    assert.equal(registerB.status, 201);
    const accountB = await registerB.json();
    assert.ok(accountB.token);
    assert.notEqual(accountA.token, accountB.token);

    const tokenA = accountA.token;
    const tokenB = accountB.token;

    // Both accounts start with independent profiles.
    const profileA = await (await get('/api/profile', tokenA)).json();
    const profileB = await (await get('/api/profile', tokenB)).json();
    assert.equal(profileA.city, 'Bengaluru');
    assert.equal(profileB.city, 'Bengaluru');

    // Update A's budget. B must retain the original budget.
    const updateA = await post('/api/profile', {
      ...profileA,
      budget: 350
    }, tokenA);
    assert.equal(updateA.status, 200);

    const updatedA = await (await get('/api/profile', tokenA)).json();
    const unchangedB = await (await get('/api/profile', tokenB)).json();

    assert.equal(updatedA.budget, 350);
    assert.equal(unchangedB.budget, profileB.budget);

    // Exercise the real Streamable HTTP MCP transport and Bearer authentication.
    const mcpClient = new Client({ name: 'twiggy-http-test', version: '1.0.0' });
    const mcpTransport = new StreamableHTTPClientTransport(
      new URL(base + '/mcp'),
      { requestInit: { headers: { Authorization: `Bearer ${tokenA}` } } }
    );

    try {
      await mcpClient.connect(mcpTransport);
      const listed = await mcpClient.listTools();
      assert.equal(listed.tools.length, 8);
      assert.deepEqual(
        listed.tools.map(tool => tool.name).sort(),
        [
          'add_to_cart',
          'cancel_order',
          'get_menu',
          'place_order',
          'preview_order',
          'search_restaurants',
          'track_order',
          'view_cart'
        ].sort()
      );

      const cartResult = await mcpClient.callTool({ name: 'view_cart', arguments: {} });
      assert.ok(cartResult.content.some(item =>
        item.type === 'text' && item.text.includes('"total"')
      ));
    } finally {
      await mcpClient.close();
    }

    // Evaluation tokens create fresh, profile-specific workspaces.
    const evalProfile = {
      city: 'Pune',
      diet: 'jain',
      allergens: ['peanut'],
      budget: 275
    };

    const evalResponseA = await post('/api/eval/token', evalProfile);
    assert.equal(evalResponseA.status, 201);
    const evalA = await evalResponseA.json();
    assert.ok(evalA.token);

    const evalResponseB = await post('/api/eval/token', {
      city: 'Mumbai',
      diet: 'veg',
      allergens: [],
      budget: 600
    });
    assert.equal(evalResponseB.status, 201);
    const evalB = await evalResponseB.json();
    assert.ok(evalB.token);
    assert.notEqual(evalA.token, evalB.token);

    const evalStoredA = await (await get('/api/profile', evalA.token)).json();
    const evalStoredB = await (await get('/api/profile', evalB.token)).json();
    assert.equal(evalStoredA.city, 'Pune');
    assert.equal(evalStoredA.diet, 'jain');
    assert.deepEqual(evalStoredA.allergens, ['peanut']);
    assert.equal(evalStoredA.budget, 275);
    assert.equal(evalStoredB.city, 'Mumbai');
    assert.equal(evalStoredB.budget, 600);

    const invalidEval = await post('/api/eval/token', {
      city: 'Atlantis',
      diet: 'veg',
      allergens: [],
      budget: 500
    });
    assert.equal(invalidEval.status, 400);

    // Authenticated chat and checkout remain functional.
    const chatResponse = await post('/api/chat', {
      text: 'order spicy food under 300'
    }, tokenA);

    assert.equal(chatResponse.status, 200);

    const chat = await chatResponse.text();
    const events = chat.trim().split('\n').map(x => JSON.parse(x));

    assert.ok(events.some(x => x.type === 'tool'));
    assert.equal(events.at(-1).kind, 'preview');
    assert.ok(events.at(-1).cart.total <= 300);

    const preview = await (await post(
      '/api/tools/preview_order', {}, tokenA
    )).json();

    const order = await (await post('/api/tools/place_order', {
      confirmation_id: preview.confirmation_id,
      budget_confirmed: true
    }, tokenA)).json();

    assert.ok(order.order_id);

    // Order events are scoped to the authenticated account.
    const controller = new AbortController();
    const stream = await fetch(
      base + '/api/order-events?order_id=' + encodeURIComponent(order.order_id),
      {
        headers: { authorization: `Bearer ${tokenA}` },
        signal: controller.signal
      }
    );

    assert.match(stream.headers.get('content-type'), /text\/event-stream/);

    const chunk = await stream.body.getReader().read();
    assert.match(new TextDecoder().decode(chunk.value), /"status":"PLACED"/);
    controller.abort();

    // Logout invalidates A's token, while B remains authenticated.
    const logout = await post('/api/auth/logout', {}, tokenA);
    assert.equal(logout.status, 200);

    assert.equal((await get('/api/profile', tokenA)).status, 401);
    assert.equal((await get('/api/profile', tokenB)).status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
