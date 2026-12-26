import { Clock, Plus, SearchX, Star, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CUISINES, DISHES, rupees, type Cuisine, type Dish } from "@/data/menu";
import type { Genie } from "@/hooks/use-genie";
import { conflictingAllergens } from "@/lib/genie";
import { cn } from "@/lib/utils";

import { QtyStepper, Spice, VegMark } from "./bits";

function DishCard({ dish, g }: { dish: Dish; g: Genie }) {
  const qty = g.cart.find((l) => l.dishId === dish.id)?.qty ?? 0;
  const clash = conflictingAllergens(dish, g.prefs);
  return (
    <li className="group flex w-[240px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border bg-card shadow-soft sm:w-[256px]">
      <div className="relative aspect-[4/3] overflow-hidden border-b bg-muted">
        <img
          src={dish.image}
          alt={dish.name}
          width={960}
          height={720}
          loading="lazy"
          className="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-medium text-foreground">
          {dish.cuisine}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start gap-2">
          <span className="mt-1">
            <VegMark veg={dish.veg} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-[17px] leading-snug">{dish.name}</h3>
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
        {clash.length > 0 && (
          <p className="inline-flex items-center gap-1 self-start rounded-full bg-destructive-soft px-2 py-0.5 text-[11px] font-medium text-destructive">
            <TriangleAlert className="size-3" aria-hidden />
            Contains {clash.join(", ").toLowerCase()}
          </p>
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

export function Menu({ g }: { g: Genie }) {
  const [cuisine, setCuisine] = useState<Cuisine | "All">("All");
  const [limit, setLimit] = useState(24);
  const filtered = DISHES.filter(
    (d) => (cuisine === "All" || d.cuisine === cuisine) && (g.prefs.diet === "any" || d.veg),
  );
  const seen = new Set<string>();
  const ranked = [...filtered].sort((a,b) => b.rating - a.rating || a.eta - b.eta);
  const first: Dish[] = [], rest: Dish[] = [];
  for (const d of ranked) {
    if (d.image !== "/photos/meal.svg" && !seen.has(d.image)) { seen.add(d.image); first.push(d); }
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
            {g.menuLoading ? "Checking kitchens…" : `${dishes.length} ${dishes.length === 1 ? "dish" : "dishes"} · ${g.prefs.diet === "veg" ? "vegetarian only" : "all diets"}`}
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

      {g.menuLoading ? (
        <ul aria-label="Loading dishes" aria-busy className="no-scrollbar -mx-4 mt-4 flex gap-4 overflow-hidden px-4 pb-4 sm:mx-0 sm:px-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="w-[240px] shrink-0 overflow-hidden rounded-xl border bg-card sm:w-[256px]">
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
          <p className="font-display text-lg">No {cuisine === "All" ? "" : cuisine} dishes match your diet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            You're browsing vegetarian only. Show all cuisines or switch the diet filter to see more.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCuisine("All")}>
              Show all cuisines
            </Button>
            <Button size="sm" onClick={() => g.setDiet("any")}>
              Include non-veg
            </Button>
          </div>
        </div>
      ) : (
        <ul
          tabIndex={0}
          aria-label="Dishes, scroll sideways for more"
          className="-mx-4 mt-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-1"
        >
          {dishes.slice(0, limit).map((d) => (
            <DishCard key={d.id} dish={d} g={g} />
          ))}
        </ul>
      )}
      {dishes.length > limit && !g.menuLoading && (
        <Button variant="outline" size="sm" onClick={() => setLimit(n => n + 24)}>Show more dishes</Button>
      )}
    </section>
  );
}
