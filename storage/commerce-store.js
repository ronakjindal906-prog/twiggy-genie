import pg from 'pg';
import { Commerce } from '../commerce.js';

// Storage for commerce state only. The caller supplies the record identifier.
export class CommerceStore {
  constructor(pool) { this.pool = pool; }

  async load(id) {
    const result = await this.pool.query(
      'SELECT snapshot, version FROM commerce_snapshots WHERE id = $1', [id]);
    if (!result.rows.length) return null;
    const row = result.rows[0];
    return { commerce: Commerce.fromSnapshot(row.snapshot), version: Number(row.version) };
  }

  async save(id, commerce, version = null) {
    const snapshot = JSON.stringify(commerce.snapshot());
    const result = version === null
      ? await this.pool.query(
        'INSERT INTO commerce_snapshots (id, snapshot, version) VALUES ($1, $2::jsonb, 1) ON CONFLICT (id) DO NOTHING RETURNING version',
        [id, snapshot])
      : await this.pool.query(
        'UPDATE commerce_snapshots SET snapshot = $2::jsonb, version = version + 1, updated_at = now() WHERE id = $1 AND version = $3 RETURNING version',
        [id, snapshot, version]);
    if (!result.rows.length) throw Error('Commerce state changed. Reload before saving.');
    return Number(result.rows[0].version);
  }
}

export function createCommercePool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw Error('DATABASE_URL is required');
  return new pg.Pool({ connectionString, max: 3 });
}
