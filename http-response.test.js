import test from 'node:test';
import assert from 'node:assert/strict';
import { readJsonResponse } from './web/src/lib/http-response.mjs';

test('reads JSON API responses', async () => {
  assert.deepEqual(await readJsonResponse(new Response('{"ok":true}', {
    headers: { 'content-type': 'application/json' }
  })), { ok: true });
});

test('reports a useful error for HTML and malformed API responses', async () => {
  for (const [body, status] of [['<html>The page could not be found</html>', 404], ['<html>Fallback</html>', 200], ['{', 502]]) {
    await assert.rejects(readJsonResponse(new Response(body, { status })),
      new RegExp(`unexpected response \\(HTTP ${status}\\)`));
  }
});
