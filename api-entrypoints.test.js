import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

delete process.env.DATABASE_URL;

function listApiFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) results.push(...listApiFiles(full));
    else results.push(full.replaceAll('\\', '/'));
  }
  return results;
}

test('only api/dispatch.js exists as a Vercel serverless function', () => {
  const files = listApiFiles('api');
  assert.deepEqual(files, ['api/dispatch.js']);
});

test('consolidated dispatcher serves public and auth routes over HTTP', async () => {
  const { default: handler } = await import('./api/dispatch.js');
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cities = await fetch(`${base}/api/dispatch?__tg_route=cities`);
    assert.equal(cities.status, 200);
    assert.match(cities.headers.get('content-type'), /application\/json/);
    assert.ok((await cities.json()).includes('Bengaluru'));

    const token = await fetch(`${base}/api/dispatch?__tg_route=eval/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 })
    });
    assert.equal(token.status, 201);
    const { token: bearer } = await token.json();
    assert.ok(typeof bearer === 'string' && bearer.length > 10);

    const unauth = await fetch(`${base}/api/dispatch?__tg_route=profile`);
    assert.equal(unauth.status, 401);

    const profile = await fetch(`${base}/api/dispatch?__tg_route=profile`, {
      headers: { authorization: `Bearer ${bearer}` }
    });
    assert.equal(profile.status, 200);
    const profileBody = await profile.json();
    assert.equal(profileBody.city, 'Bengaluru');
    assert.equal(profileBody.diet, 'veg');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
