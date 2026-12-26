import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handler from '../api/[...path].js';

// Local HTTP smoke check for the adapter and built static files.
const server = http.createServer(handler);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const legacyPhotos = ['dal-makhani.jpg','idli-sambar.jpg','masala-dosa.jpg','misal-pav.jpg','paneer-butter-masala.jpg','pav-bhaji.jpg'];
  for (const name of legacyPhotos) {
    const source = readFileSync(new URL('../photos/' + name, import.meta.url));
    const built = readFileSync(new URL('../web/dist/photos/' + name, import.meta.url));
    assert.ok(source.equals(built), `static build contains ${name}`);
  }
  const page = await fetch(base + '/');
  assert.equal(page.status, 200, 'built homepage');
  const html = await page.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)"/g)].map(m => m[1]);
  assert.ok(assets.length > 0, 'homepage references build assets');
  for (const asset of assets) assert.equal((await fetch(base + asset)).status, 200, asset);
  assert.equal((await fetch(base + '/photos/meal.svg')).status, 200, 'meal image');
  const cities = await fetch(base + '/api/cities');
  assert.equal(cities.status, 200, 'cities API');
  assert.ok((await cities.json()).includes('Bengaluru'), 'dataset cities');
  console.log(`Local hosting layout passed: homepage, ${assets.length} assets, image, and cities API.`);
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
