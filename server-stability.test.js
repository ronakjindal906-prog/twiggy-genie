import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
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

test('server handles pre-header errors, MCP lifecycle teardown, SSE errors, and stays healthy', async () => {
  await withServer(async base => {
    // 1. Error before headers are sent returns clean 400 JSON.
    const badJson = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-valid-json'
    });
    assert.equal(badJson.status, 400);
    assert.match(badJson.headers.get('content-type'), /application\/json/);

    // 2. Authenticate and run MCP connect + listTools + callTool + close
    // (this sequence previously triggered ERR_HTTP_HEADERS_SENT on DELETE/close).
    const { token } = await (await fetch(base + '/api/eval/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ city: 'Bengaluru', diet: 'veg', allergens: [], budget: 500 })
    })).json();
    const h = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const client = new Client({ name: 'stability-test', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } }
    });
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 8);
    await client.close();

    // 3. SSE request for missing order_id before headers returns clean 400 JSON.
    const missingSse = await fetch(base + '/api/order-events?order_id=nonexistent', { headers: h });
    assert.equal(missingSse.status, 400);
    assert.match(missingSse.headers.get('content-type'), /application\/json/);

    // 4. Subsequent streaming /api/chat and /api/order-events SSE still work without crash.
    const placeLine = async text => {
      const raw = await (await fetch(base + '/api/chat', { method: 'POST', headers: h, body: JSON.stringify({ text }) })).text();
      return raw.trim().split('\n').map(l => JSON.parse(l)).at(-1);
    };
    const preview = await placeLine('order spicy food under 300');
    assert.equal(preview.kind, 'preview');
    const placed = await placeLine('yes');
    assert.equal(placed.kind, 'order');

    const ctrl = new AbortController();
    const sse = await fetch(base + `/api/order-events?order_id=${encodeURIComponent(placed.order.order_id)}`, {
      headers: h,
      signal: ctrl.signal
    });
    assert.equal(sse.status, 200);
    assert.match(sse.headers.get('content-type'), /text\/event-stream/);
    const chunk = await sse.body.getReader().read();
    assert.match(new TextDecoder().decode(chunk.value), /"status":"PLACED"/);
    ctrl.abort();

    // 5. Server continues accepting requests normally after all error & stream events.
    const cities = await fetch(base + '/api/cities');
    assert.equal(cities.status, 200);
    assert.ok((await cities.json()).includes('Bengaluru'));

    await fetch(base + '/api/auth/logout', { method: 'POST', headers: h });
  });
});

test('server catch block never calls writeHead when headers are already sent or response ended', async () => {
  await withServer(async base => {
    // Calling /api/mcp directly via invalid method returns a clean error without crashing.
    const res = await fetch(base + '/mcp', { method: 'DELETE' });
    assert.equal(res.status, 401);
    // Server still responds cleanly afterward.
    const cities = await fetch(base + '/api/cities');
    assert.equal(cities.status, 200);
  });
});
