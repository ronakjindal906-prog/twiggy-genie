import { readFile } from 'node:fs/promises';
import { createCommercePool } from '../storage/commerce-store.js';

const pool = createCommercePool();
try {
  const sql = await readFile(new URL('../storage/001-commerce.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  console.log('Commerce table is ready.');
} finally {
  await pool.end();
}
