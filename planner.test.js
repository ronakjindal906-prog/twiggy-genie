import test from 'node:test';
import assert from 'node:assert/strict';
import { Commerce } from './commerce.js';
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
