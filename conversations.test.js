import test from 'node:test';
import assert from 'node:assert/strict';
import { Commerce } from './commerce.js';
import { respond } from './genie.js';

test('multi-turn order, quantity edit, confirmation and usual', () => {
  const c = new Commerce({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 1500 });
  const first = respond(c, 'order spicy food under 300');
  assert.equal(first.kind, 'preview');
  const edited = respond(c, 'make it two');
  assert.equal(edited.kind, 'preview');
  assert.equal(edited.preview.items[0].quantity, 2);
  assert.equal(c.orders.size, 0);
  const confirmed = respond(c, edited.preview.needs_budget_confirmation ? 'confirm higher total' : 'yes');
  assert.equal(confirmed.kind, 'order');
  const usual = respond(c, 'my usual');
  assert.equal(usual.kind, 'preview');
  assert.equal(usual.preview.items[0].id, edited.preview.items[0].id);
  assert.equal(usual.preview.items[0].quantity, 2);
  assert.equal(c.orders.size, 1);
});

test('declining a suggested alternative leaves the cart empty', () => {
  const c = new Commerce({ city: 'Mumbai', diet: 'veg', allergens: ['peanut'], budget: 1000 });
  assert.equal(respond(c, 'chicken biryani for two').kind, 'ask');
  assert.ok(c.suggestion);
  respond(c, 'no');
  assert.equal(c.view().items.length, 0);
  assert.equal(c.orders.size, 0);
});
