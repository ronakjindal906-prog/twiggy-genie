import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

delete process.env.DATABASE_URL;
const { default: original } = await import('./api/[...path].js');
const flat = ['chat','profile','catalog','cart','cities','discover','order-events','mcp'];
const tools = ['search_restaurants','get_menu','add_to_cart','view_cart','update_cart','preview_order','place_order','track_order','order_history','cancel_order'];

test('explicit workspace entry points forward to the shared handler', async () => {
  for (const path of [...flat.map(n => `./api/${n}.js`), ...tools.map(n => `./api/tools/${n}.js`)]) {
    assert.equal((await import(path)).default, original, path);
  }
});

test('explicit cities entry point serves JSON over HTTP', async () => {
  const { default: handler } = await import('./api/cities.js');
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/cities`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.ok((await response.json()).includes('Bengaluru'));
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
