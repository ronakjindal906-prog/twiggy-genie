import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { createRouteAdapter } from './serverless/route-adapter.js';

async function fixture(run) {
  const app = new EventEmitter();
  const server = http.createServer(createRouteAdapter(app));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await run(app, `http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('routes preserve method, body, query values and ordinary headers', async () => {
  await fixture(async (app, base) => {
    app.on('request', async (req, res) => {
      let body = ''; for await (const chunk of req) body += chunk;
      res.writeHead(200, { 'content-type':'application/json' });
      res.end(JSON.stringify({ url:req.url, method:req.method, label:req.headers['x-example'], body }));
    });
    const response = await fetch(base + '/api/dispatch?__tg_route=chat&tag=a%20b&tag=c', {
      method:'POST', headers:{'x-example':'fixture'}, body:'sample'
    });
    const value = await response.json();
    const url = new URL(value.url, base);
    assert.equal(url.pathname, '/api/chat');
    assert.deepEqual(url.searchParams.getAll('tag'), ['a b','c']);
    assert.equal(url.searchParams.has('__tg_route'), false);
    assert.equal(value.method, 'POST'); assert.equal(value.body, 'sample');
    assert.equal(value.label, 'fixture');
  });
});

test('all application paths are forwarded without consuming the request', async () => {
  const routes = ['auth/register','auth/login','auth/logout','eval/token','chat','cart','catalog',
    'profile','cities','discover','order-events','tools/add_to_cart','tools/update_cart',
    'tools/view_cart','tools/search_restaurants','tools/get_menu','tools/preview_order',
    'tools/place_order','tools/track_order','tools/cancel_order','tools/order_history','mcp'];
  await fixture(async (app, base) => {
    app.on('request', (req, res) => { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({url:req.url})); });
    for (const route of routes) {
      const response = await fetch(base + '/api/dispatch?__tg_route=' + encodeURIComponent(route));
      assert.equal((await response.json()).url, route === 'mcp' ? '/mcp' : '/api/' + route);
    }
    for (const method of ['GET','POST','DELETE']) {
      const response = await fetch(base + '/api/dispatch?__tg_route=mcp&cursor=abc', {method});
      assert.equal((await response.json()).url, '/mcp?cursor=abc');
    }
  });
});

test('invalid and colliding routing parameters return JSON errors', async () => {
  await fixture(async (_, base) => {
    for (const query of ['', '?__tg_route=chat&__tg_route=cart', '?__tg_route=../chat', '?__tg_route=chat&__tg_reject=1']) {
      const response = await fetch(base + '/api/dispatch' + query);
      assert.ok([400,404].includes(response.status));
      assert.match(response.headers.get('content-type'), /application\/json/);
      assert.ok((await response.json()).error);
    }
  });
});

test('NDJSON and event streams are forwarded before completion', async () => {
  for (const [route, type, first, last] of [
    ['chat','application/x-ndjson','{"type":"tool"}\n','{"type":"result"}\n'],
    ['order-events','text/event-stream','data: first\n\n','data: last\n\n']
  ]) {
    await fixture(async (app, base) => {
      let finish;
      app.on('request', (_, res) => {
        res.writeHead(200, {'content-type':type}); res.write(first);
        finish = () => res.end(last);
      });
      const response = await fetch(base + '/api/dispatch?__tg_route=' + route);
      assert.match(response.headers.get('content-type'), new RegExp(type));
      const reader = response.body.getReader();
      const chunk = await reader.read();
      assert.equal(new TextDecoder().decode(chunk.value), first);
      finish();
      let rest = ''; for (;;) { const part = await reader.read(); if (part.done) break; rest += new TextDecoder().decode(part.value); }
      assert.equal(rest, last);
    });
  }
});

test('dispatcher serves real public city data and JSON not-found responses', async () => {
  const { createServer } = await import('./server.js');
  const server = http.createServer(createRouteAdapter(createServer()));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const cities = await fetch(base + '/api/dispatch?__tg_route=cities');
    assert.equal(cities.status, 200);
    assert.match(cities.headers.get('content-type'), /application\/json/);
    assert.ok((await cities.json()).length > 0);
    const missing = await fetch(base + '/api/dispatch?__tg_route=missing-route');
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /application\/json/);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
