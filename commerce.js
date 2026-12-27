import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
export const restaurants = read('restaurants.json');
export const dishes = read('dishes.json');
const restaurantById = new Map(restaurants.map(r => [r.id, r]));
const dishById = new Map(dishes.map(d => [d.id, d]));
const stages = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export const normalize = s => String(s ?? '').toLowerCase().trim().replace(/s$/, '');
export function distanceKm(a, b) {
  const rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function eta(r, d, address) {
  const km = distanceKm(r, address);
  return { distance_km: Math.round(km*100)/100, eta_minutes: d.prep_minutes + Math.ceil(km/18*60) };
}
export function cityCenter(city) {
  const rs = restaurants.filter(r => r.city.toLowerCase() === city.toLowerCase());
  if (!rs.length) throw Error('Unknown city');
  return { lat: rs.reduce((s,r)=>s+r.lat,0)/rs.length, lng: rs.reduce((s,r)=>s+r.lng,0)/rs.length };
}
export class Commerce {
  constructor(profile = {}) {
    this.profile = { city:'Bengaluru', diet:'nonveg', allergens:[], budget:500, ...profile };
    this.address = profile.address ?? cityCenter(this.profile.city);
    this.cart = new Map();
    this.orders = new Map();
    this.previews = new Map();
  }
  snapshot() {
    const conversation = Object.fromEntries(
      ['pending','suggestion','clarification','preferences','hinglish']
        .filter(key => this[key] !== undefined).map(key => [key,this[key]])
    );
    return structuredClone({ format:1, profile:this.profile, address:this.address,
      cart:[...this.cart], orders:[...this.orders], previews:[...this.previews], conversation });
  }
  static fromSnapshot(snapshot) {
    if (snapshot?.format !== 1 || !Array.isArray(snapshot.cart) || !Array.isArray(snapshot.orders)
      || !Array.isArray(snapshot.previews)) throw Error('Unsupported commerce snapshot');
    const commerce = new Commerce({ ...snapshot.profile, address:snapshot.address });
    commerce.cart = new Map(snapshot.cart);
    commerce.orders = new Map(snapshot.orders);
    commerce.previews = new Map(snapshot.previews);
    for (const key of ['pending','suggestion','clarification','preferences','hinglish']) {
      if (snapshot.conversation?.[key] !== undefined) commerce[key] = snapshot.conversation[key];
    }
    return commerce;
  }
  eligible(d, extra = {}) {
    for (const diet of [this.profile.diet, extra.diet]) {
      if (diet === 'veg' && d.veg_type !== 'veg') return false;
      if (diet === 'jain' && (d.veg_type !== 'veg' || !d.jain_friendly)) return false;
      if (diet === 'eggetarian' && d.veg_type === 'nonveg') return false;
    }
    const excluded = [...this.profile.allergens, ...(extra.allergens ?? [])].map(normalize);
    return !d.allergens.some(a => excluded.includes(normalize(a)));
  }
  menu(restaurant_id, filters = {}) {
    const r = restaurantById.get(restaurant_id);
    if (!r) throw Error('Restaurant not found');
    return dishes.filter(d => d.restaurant_id === r.id && this.eligible(d, filters))
      .map(d => ({...d, ...eta(r,d,this.address)}))
      .filter(d => (filters.max_price == null || d.price <= filters.max_price)
        && (filters.max_eta == null || d.eta_minutes <= filters.max_eta)
        && (filters.min_spice == null || d.spice_level >= filters.min_spice));
  }
  search(f = {}) {
    const city = f.city ?? this.profile.city;
    return restaurants.filter(r => r.city.toLowerCase() === city.toLowerCase()
      && (f.open_only === false || r.is_open)
      && (!f.cuisine || r.cuisine.toLowerCase().includes(f.cuisine.toLowerCase()))
      && (!f.name || r.name.toLowerCase().includes(f.name.toLowerCase()))
      && (f.min_rating == null || r.rating >= f.min_rating))
      .map(r => {
        const menu = this.menu(r.id, f);
        return { id:r.id, name:r.name, city:r.city, cuisine:r.cuisine, rating:r.rating, is_open:r.is_open,
          qualifying_dishes:menu.length, min_price:menu.length ? Math.min(...menu.map(d=>d.price)) : null,
          eta_minutes:menu.length ? Math.min(...menu.map(d=>d.eta_minutes)) : null };
      }).filter(r => r.qualifying_dishes > 0)
      .sort((a,b)=>b.rating-a.rating || a.eta_minutes-b.eta_minutes);
  }
  add(dish_id, quantity = 1) {
    const d = dishById.get(dish_id);
    if (!d || !this.eligible(d)) throw Error('Dish unavailable for your dietary profile');
    const r = restaurantById.get(d.restaurant_id);
    if (!r.is_open || r.city !== this.profile.city) throw Error('Restaurant unavailable');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw Error('Invalid quantity');
    const first = dishById.get(this.cart.keys().next().value);
    if (first && first.restaurant_id !== d.restaurant_id) throw Error('Cart must use one restaurant');
    const total = (this.cart.get(dish_id) ?? 0) + quantity;
    if (total > 99) throw Error('Quantity too large');
    this.cart.set(dish_id,total);
    this.previews.clear();
    return this.view();
  }
  set(dish_id, quantity) {
    if (!this.cart.has(dish_id) || !Number.isInteger(quantity) || quantity < 0 || quantity > 99) throw Error('Invalid cart edit');
    if (!quantity) this.cart.delete(dish_id); else this.cart.set(dish_id,quantity);
    this.previews.clear();
    return this.view();
  }
  view() {
    const items = [...this.cart].map(([id,quantity])=>({...dishById.get(id),quantity}));
    return { items, total:items.reduce((s,d)=>s+d.price*d.quantity,0), restaurant_id:items[0]?.restaurant_id ?? null };
  }
  preview() {
    const cart = this.view();
    if (!cart.items.length) throw Error('Cart is empty');
    const confirmation_id = randomUUID();
    this.previews.set(confirmation_id,{expires:Date.now()+300000,cart});
    return {...cart, confirmation_id, expires_in_seconds:300, needs_budget_confirmation:cart.total > Math.min(2000,this.profile.budget)};
  }
  place(confirmation_id, budget_confirmed = false) {
    if (typeof confirmation_id !== 'string' || !confirmation_id) throw Error('Preview the current cart again');
    const p = this.previews.get(confirmation_id);
    if (!p || p.expires < Date.now()) throw Error('Preview the current cart again');
    if (p.cart.total > Math.min(2000,this.profile.budget) && !budget_confirmed) throw Error('Confirm the higher total first');
    const r = restaurantById.get(p.cart.restaurant_id);
    if (!r?.is_open || r.city !== this.profile.city) throw Error('Restaurant closed');
    for (const item of p.cart.items) {
      const current = dishById.get(item.id);
      if (!current || !this.eligible(current)) throw Error('Cart item no longer matches your dietary preferences');
    }
    const order = {order_id:randomUUID(), ...p.cart, created_at:Date.now(), status:'PLACED'};
    this.orders.set(order.order_id,order);
    this.cart.clear(); this.previews.clear();
    return order;
  }
  track(id) {
    const o = this.orders.get(id);
    if (!o) throw Error('Order not found');
    if (o.status !== 'CANCELLED') o.status = stages[Math.min(4,Math.floor((Date.now()-o.created_at)/12000))];
    return {...o};
  }
  cancel(id) {
    const o = this.track(id);
    if (!['PLACED','ACCEPTED'].includes(o.status)) throw Error('Order can no longer be cancelled');
    this.orders.get(id).status = 'CANCELLED';
    return this.track(id);
  }
}
