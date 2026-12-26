import { randomUUID } from 'node:crypto';
import { Commerce } from '../commerce.js';
import { CommerceStore, createCommercePool } from '../storage/commerce-store.js';

const id = `development-check-${randomUUID()}`;
let pool = createCommercePool();
let created = false;
try {
  const store = new CommerceStore(pool);
  const commerce = new Commerce({ city:'Bengaluru', budget:750 });
  await store.save(id, commerce);
  created = true;
  await pool.end();
  pool = createCommercePool();
  const restored = await new CommerceStore(pool).load(id);
  if (restored?.commerce.profile.budget !== 750 || restored.version !== 1)
    throw Error('Commerce state did not survive a new database connection.');
  console.log('Commerce persistence check passed with a new database connection.');
} finally {
  if (created) await pool.query('DELETE FROM commerce_snapshots WHERE id = $1', [id]);
  await pool.end();
}
