import { getDish, type Allergen, type Dish } from "@/data/menu";
export interface CartLine { dishId: string; qty: number }
export interface Prefs { cityId: string; diet: "veg" | "jain" | "any"; allergens: Allergen[]; budget: number }
export interface ToolCall { name: string; args: string; result: string; ms: number }
export interface PricedLine { dish: Dish; qty: number; amount: number }
export interface Totals { lines: PricedLine[]; count: number; subtotal: number; delivery: number; packaging: number; tax: number; total: number; overBy: number; eta: number }
export const MAX_QTY = 99;
export function conflictingAllergens(d: Dish, p: Prefs) { return d.allergens.filter(a => p.allergens.includes(a)); }
export function cartTotals(cart: CartLine[], budget: number): Totals {
  const lines = cart.flatMap(({ dishId, qty }): PricedLine[] => {
    const dish = getDish(dishId);
    return dish ? [{ dish, qty, amount: dish.price * qty }] : [];
  });
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  return { lines, count, subtotal, delivery: 0, packaging: 0, tax: 0, total: subtotal,
    overBy: Math.max(0, subtotal - budget), eta: Math.max(0, ...lines.map(l => l.dish.eta)) };
}
