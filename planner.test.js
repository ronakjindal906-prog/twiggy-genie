import test from 'node:test';
import assert from 'node:assert/strict';
import { Commerce, restaurants } from './commerce.js';
import { respond } from './genie.js';

test('unknown restaurant requests ask for clarification', () => {
  const c = new Commerce({ city:'Bengaluru', allergens:['peanut'] });
  const result = respond(c, 'order from Spice House 7, whatever they recommend');
  assert.equal(result.kind, 'ask');
  assert.equal(c.view().items.length, 0);
  assert.equal(c.orders.size, 0);
});

test('restaurant names do not imply a dish request', () => {
  const c = new Commerce({ city: 'Pune', budget: 5000 });
  const result = respond(c, 'order from Dosa House 41');
  assert.equal(result.kind, 'ask');
  assert.equal(c.view().items.length, 0);
});

test('a named dish can be requested from a restaurant with food words in its name', () => {
  const c = new Commerce({ city: 'Pune', budget: 5000 });
  const result = respond(c, 'order Rogan Josh from Dosa House 41');
  assert.equal(result.kind, 'preview');
  assert.equal(result.preview.restaurant_id, 'R041');
  assert.match(result.preview.items[0].name, /Rogan Josh/i);
});

test('an unsuitable named restaurant offers a different eligible restaurant before adding', () => {
  const c = new Commerce({city:'Mumbai', diet:'veg', allergens:['peanut'], budget:1000});
  const requested = restaurants.find(r=>r.name==='Chaat Darbar 92');
  assert.ok(requested);
  const result = respond(c, 'order chicken biryani from Chaat Darbar 92 for two');
  assert.equal(result.kind, 'ask');
  assert.ok(c.suggestion);
  const suggested = c.suggestion;
  const other = restaurants.find(r=>r.id===suggested.restaurant_id);
  assert.ok(other && other.id!==requested.id && other.is_open && other.city==='Mumbai');
  assert.ok(c.eligible(suggested));
  assert.ok(suggested.price*2<=1000);
  assert.equal(c.view().items.length, 0);
  assert.equal(c.orders.size, 0);
  const accepted = respond(c, 'yes');
  assert.equal(accepted.kind, 'preview');
  assert.equal(accepted.preview.restaurant_id, other.id);
  assert.equal(accepted.preview.items[0].quantity, 2);
  assert.equal(c.orders.size, 0);
});

test('a closed named restaurant only offers alternatives within the requested budget', () => {
  const closed = restaurants.find(r=>r.city==='Mumbai' && !r.is_open);
  assert.ok(closed);
  const c = new Commerce({city:'Mumbai', diet:'jain', allergens:['peanut'], budget:1000});
  const result = respond(c, `order biryani from ${closed.name} under 1`);
  assert.equal(result.kind, 'ask');
  assert.ok(!c.suggestion);
  assert.equal(c.view().items.length, 0);
});
