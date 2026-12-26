import test from 'node:test';
import assert from 'node:assert/strict';
import { Commerce } from '../commerce.js';
import { respond } from '../genie.js';
import { CommerceStore } from './commerce-store.js';

test('commerce snapshot preserves cart, preview and conversation state', () => {
  const original = new Commerce({ city:'Bengaluru', diet:'veg', budget:1500 });
  const result = respond(original, 'order spicy food under 300');
  assert.equal(result.kind, 'preview');
  const restored = Commerce.fromSnapshot(JSON.parse(JSON.stringify(original.snapshot())));
  assert.deepEqual(restored.view(), original.view());
  assert.equal(restored.pending.confirmation_id, original.pending.confirmation_id);
  assert.deepEqual(restored.previews, original.previews);
});

test('commerce store round trips state and detects conflicting saves', async () => {
  const rows = new Map();
  const pool = { async query(sql, args) {
    const [id, snapshot, version] = args;
    if (sql.startsWith('SELECT')) return { rows: rows.has(id) ? [rows.get(id)] : [] };
    const current = rows.get(id);
    if ((sql.startsWith('INSERT') && current) || (sql.startsWith('UPDATE') && current?.version !== version)) return { rows: [] };
    const next = { snapshot:JSON.parse(snapshot), version:(current?.version ?? 0) + 1 };
    rows.set(id, next);
    return { rows:[next] };
  }};
  const store = new CommerceStore(pool);
  const commerce = new Commerce();
  assert.equal(await store.load('example'), null);
  assert.equal(await store.save('example', commerce), 1);
  const loaded = await store.load('example');
  assert.equal(loaded.version, 1);
  assert.equal(await store.save('example', loaded.commerce, loaded.version), 2);
  await assert.rejects(store.save('example', loaded.commerce, loaded.version), /changed/);
});
