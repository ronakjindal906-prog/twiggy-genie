export const CUISINES = ["South Indian", "North Indian", "Chinese", "Street Food", "Biryani", "Healthy", "Desserts", "Seafood"] as const;
export type Cuisine = (typeof CUISINES)[number];
export const ALLERGENS = ["Dairy", "Gluten", "Tree nuts", "Peanuts", "Soy", "Egg", "Shellfish"] as const;
export type Allergen = (typeof ALLERGENS)[number];
export type SpiceLevel = 0 | 1 | 2 | 3;
export const SPICE_LABEL: Record<SpiceLevel, string> = { 0: "Not spicy", 1: "Mild", 2: "Medium", 3: "Hot" };
export interface Dish {
  id: string; name: string; restaurant: string; cuisine: Cuisine; price: number;
  rating: number; ratingCount: string; eta: number; veg: boolean; jain: boolean; spice: SpiceLevel;
  allergens: Allergen[]; image: string; illustrated: boolean; representative: boolean; blurb: string;
}
export const DISHES: Dish[] = [];
export function replaceDishes(rows: any[]) {
  const labels: Record<string, Allergen> = { dairy: "Dairy", gluten: "Gluten", tree_nut: "Tree nuts", peanut: "Peanuts", soy: "Soy", egg: "Egg", shellfish: "Shellfish" };
  DISHES.splice(0, DISHES.length, ...rows.map(d => ({
    id: d.id, name: d.name, restaurant: d.restaurant, cuisine: d.cuisine,
    price: d.price, rating: d.rating, ratingCount: "", eta: d.eta_minutes,
    veg: d.veg_type === "veg", jain: d.veg_type === "veg" && d.jain_friendly, spice: Math.min(3, Math.max(0, d.spice_level - 1)) as SpiceLevel,
    allergens: d.allergens.map((a: string) => labels[a]).filter(Boolean),
    image: d.photo ?? `/photos/illustration-${d.cuisine.toLowerCase().replaceAll(" ", "-")}.svg`,
    illustrated: !d.photo,
    representative: !!d.photo_representative,
    blurb: `${d.cuisine} · ${d.restaurant}`,
  })));
}
export function getDish(id: string) { return DISHES.find(d => d.id === id); }
export interface City { id: string; name: string; area: string; etaOffset: number }
export const CITIES: City[] = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(name => ({ id: name, name, area: name, etaOffset: 0 }));
export function getCity(id: string) { return CITIES.find(c => c.id === id) ?? CITIES[0]!; }
export function rupees(amount: number) { return `₹${amount.toLocaleString("en-IN")}`; }
