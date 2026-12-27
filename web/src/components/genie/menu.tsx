import { Clock, Plus, Search, SearchX, Star, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CUISINES, DISHES, rupees, type Cuisine, type Dish } from "@/data/menu";
import type { Genie } from "@/hooks/use-genie";
import { conflictingAllergens } from "@/lib/genie";
import { cn } from "@/lib/utils";

import { QtyStepper, Spice, VegMark } from "./bits";

function DishCard({ dish, g }: { dish: Dish; g: Genie }) {
  const [imageFailed, setImageFailed] = useState(false);
  const qty = g.cart.find((l) => l.dishId === dish.id)?.qty ?? 0;
  const clash = conflictingAllergens(dish, g.prefs);
  return (
    <li className="group flex w-full flex-col overflow-hidden rounded-2xl border bg-card shadow-soft transition-all motion-safe:hover:-translate-y-0.5 hover:shadow-elevated">
      <div className="relative aspect-[4/3] overflow-hidden border-b bg-muted">
        <img
          src={imageFailed ? "/photos/meal.svg" : dish.image}
          onError={() => setImageFailed(true)}
          alt={imageFailed ? "Food image unavailable" : dish.illustrated ? `${dish.cuisine} cuisine illustration` : dish.representative ? "Representative food photograph" : `${dish.name} photo`}
          width={960}
          height={720}
          loading="lazy"
          className="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-medium text-foreground">
          {dish.cuisine}
        </span>
        {imageFailed && <span className="absolute bottom-2 right-2 rounded-full bg-card/95 px-2 py-0.5 text-[11px] text-foreground">Image unavailable</span>}
        {!imageFailed && dish.illustrated && <span className="absolute bottom-2 right-2 rounded-full bg-card/95 px-2 py-0.5 text-[11px] text-foreground">Cuisine illustration</span>}
        {!imageFailed && dish.representative && <span className="absolute bottom-2 right-2 rounded-full bg-card/95 px-2 py-0.5 text-[11px] text-foreground">Representative photo</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start gap-2">
          <span className="mt-1">
            <VegMark veg={dish.veg} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate font-display text-[17px] leading-snug">{dish.name}</h3>
              {dish.jain && (
                <span className="shrink-0 rounded-full bg-forest-soft px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Jain
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted-foreground">{dish.restaurant}</p>
          </div>
        </div>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{dish.blurb}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground">
          <span className="inline-flex items-center gap-1 font-medium">
            <Star className="size-3 fill-saffron text-saffron-deep" aria-hidden />
            {dish.rating}
            {dish.ratingCount && <span className="font-normal text-muted-foreground">({dish.ratingCount})</span>}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3 text-muted-foreground" aria-hidden />
            {dish.eta + g.city.etaOffset} min
          </span>
          <Spice level={dish.spice} />
        </div>
        {clash.length > 0 ? (
          <p className="inline-flex items-center gap-1 self-start rounded-full bg-destructive-soft px-2 py-0.5 text-[11px] font-medium text-destructive">
            <TriangleAlert className="size-3" aria-hidden />
            Contains {clash.join(", ").toLowerCase()}
          </p>
        ) : (
          <p className="text-[11px] font-medium text-primary">Suitable for your preferences</p>
        )}
        <div className="mt-auto flex items-center justify-between pt-1">
          <span className="text-base font-semibold tabular-nums">{rupees(dish.price)}</span>
          {qty > 0 ? (
            <QtyStepper name={dish.name} qty={qty} onChange={(n) => g.setQty(dish.id, n)} />
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full border-primary/40 text-primary"
              onClick={() => g.add(dish.id)}
              disabled={clash.length > 0}
              aria-label={`Add ${dish.name} to cart`}
            >
              <Plus /> Add
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

export function Menu({
  g,
  selectedCuisine,
  onSelectCuisine,
}: {
  g: Genie;
  selectedCuisine?: Cuisine | "All";
  onSelectCuisine?: (next: Cuisine | "All") => void;
}) {
  const [localCuisine, setLocalCuisine] = useState<Cuisine | "All">("All");
  const cuisine = selectedCuisine ?? localCuisine;
  const setCuisine = onSelectCuisine ?? setLocalCuisine;
  const [limit, setLimit] = useState(12);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const filtered = DISHES.filter(
    (d) => (cuisine === "All" || d.cuisine === cuisine) && (g.prefs.diet === "any" || (g.prefs.diet === "jain" ? d.jain : d.veg))
      && (!term || `${d.name} ${d.restaurant} ${d.cuisine}`.toLowerCase().includes(term)),
  );
  const seen = new Set<string>();
  const ranked = [...filtered].sort((a,b) => Number(a.representative) - Number(b.representative) || b.rating - a.rating || a.eta - b.eta);
  const first: Dish[] = [], rest: Dish[] = [];
  for (const d of ranked) {
    if (!d.illustrated && !seen.has(d.image)) { seen.add(d.image); first.push(d); }
    else rest.push(d);
  }
  const dishes = [...first, ...rest];

  return (
    <section id="menu" aria-labelledby="menu-title" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="menu-title" className="font-display text-2xl">
            Tonight near {g.city.area}
          </h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {g.menuLoading ? "Checking kitchens…" : `${dishes.length} ${dishes.length === 1 ? "dish" : "dishes"} · ${g.prefs.diet === "veg" ? "vegetarian only" : g.prefs.diet === "jain" ? "Jain only" : "all diets"}`}
          </p>
        </div>
        <div role="group" aria-label="Filter by cuisine" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1">
          {(["All", ...CUISINES] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cuisine === c}
              onClick={() => { setCuisine(c); setLimit(24); }}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
                cuisine === c
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-accent",
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <label className="mt-3 flex max-w-sm items-center gap-2 rounded-full border bg-card px-3 py-2 text-sm">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="sr-only">Search dishes or kitchens</span>
        <input value={query} onChange={e => { setQuery(e.target.value); setLimit(24); }}
          placeholder="Search dishes or kitchens" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
        {query && <button type="button" className="text-xs font-medium text-primary" onClick={() => setQuery("")}>Clear</button>}
      </label>

      {g.menuLoading ? (
        <ul aria-label="Loading dishes" aria-busy className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="w-full overflow-hidden rounded-2xl border bg-card">
              <Skeleton className="aspect-[4/3] rounded-none" />
              <div className="space-y-2 p-3.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-8 w-full" />
              </div>
            </li>
          ))}
        </ul>
      ) : dishes.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center">
          <SearchX className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-display text-lg">No dishes match these filters</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Try another cuisine or change your dietary preference to see more dishes.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { setCuisine("All"); setQuery(""); }}>
              Clear search and cuisine
            </Button>
            <Button size="sm" onClick={() => g.setDiet("any")}>
              Include non-veg
            </Button>
          </div>
        </div>
      ) : (
        <ul
          aria-label="Dishes"
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {dishes.slice(0, limit).map((d) => (
            <DishCard key={d.id} dish={d} g={g} />
          ))}
        </ul>
      )}
      {dishes.length > limit && !g.menuLoading && (
        <div className="mt-5 text-center">
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => setLimit(n => n + 12)}>
            Show more dishes
          </Button>
        </div>
      )}
    </section>
  );
}
