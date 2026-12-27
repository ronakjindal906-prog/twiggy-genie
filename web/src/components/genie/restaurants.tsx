import { Clock, Plus, Search, Star, Store, TriangleAlert, UtensilsCrossed } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getDish, rupees, type Cuisine } from "@/data/menu";
import type { Genie } from "@/hooks/use-genie";
import { readJsonResponse } from "@/lib/http-response.mjs";
import { cn } from "@/lib/utils";

import { QtyStepper, Spice, VegMark } from "./bits";
import { cuisineImage } from "./categories";

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  is_open: boolean;
  qualifying_dishes: number;
  min_price: number;
  eta_minutes: number;
}

interface MenuItem {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number;
}

type SortKey = "recommended" | "rating" | "eta" | "price";
type DiscoveryMode = "all" | "top_rated" | "fast";

export function Restaurants({
  token,
  g,
  selectedCuisine,
  onSelectCuisine,
  onUnauthorized,
}: {
  token: string;
  g: Genie;
  selectedCuisine: Cuisine | "All";
  onSelectCuisine: (next: Cuisine | "All") => void;
  onUnauthorized?: (message: string) => void;
}) {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<DiscoveryMode>("all");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [openOnly, setOpenOnly] = useState(false);

  const [active, setActive] = useState<RestaurantSummary | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuQuery, setMenuQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch("/api/tools/search_restaurants", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ open_only: false }),
    })
      .then(async (r) => {
        const body = await readJsonResponse(r);
        if (r.status === 401) {
          onUnauthorized?.(body.error || "Your session has expired. Please log in again.");
          return null;
        }
        if (!r.ok) throw Error(body.error || `Failed to load restaurants (HTTP ${r.status})`);
        return body as RestaurantSummary[];
      })
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setRestaurants(rows);
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, g.prefs.cityId, g.prefs.diet, g.prefs.budget, g.prefs.allergens.join(",")]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setMenuLoading(true);
    setMenuQuery("");
    fetch("/api/tools/get_menu", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ restaurant_id: active.id }),
    })
      .then(async (r) => {
        const body = await readJsonResponse(r);
        if (r.status === 401) {
          onUnauthorized?.(body.error || "Your session has expired. Please log in again.");
          return null;
        }
        if (!r.ok) throw Error(body.error || `Failed to load menu (HTTP ${r.status})`);
        return body as MenuItem[];
      })
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setMenu(rows);
      })
      .catch(() => {
        if (!cancelled) setMenu([]);
      })
      .finally(() => {
        if (!cancelled) setMenuLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active?.id, token]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return restaurants
      .filter((r) => selectedCuisine === "All" || r.cuisine === selectedCuisine)
      .filter((r) => !openOnly || r.is_open)
      .filter((r) => mode !== "top_rated" || r.rating >= 4.2)
      .filter((r) => mode !== "fast" || r.eta_minutes <= 35)
      .filter((r) => !term || `${r.name} ${r.cuisine}`.toLowerCase().includes(term))
      .sort((a, b) => {
        if (a.is_open !== b.is_open) return Number(b.is_open) - Number(a.is_open);
        if (sort === "rating") return b.rating - a.rating || a.eta_minutes - b.eta_minutes;
        if (sort === "eta") return a.eta_minutes - b.eta_minutes || b.rating - a.rating;
        if (sort === "price") return a.min_price - b.min_price || b.rating - a.rating;
        return b.rating - a.rating || a.eta_minutes - b.eta_minutes;
      });
  }, [restaurants, selectedCuisine, openOnly, mode, query, sort]);

  const menuItems = useMemo(() => {
    const term = menuQuery.trim().toLowerCase();
    return menu.filter((d) => !term || d.name.toLowerCase().includes(term));
  }, [menu, menuQuery]);

  return (
    <section id="restaurants" aria-labelledby="restaurants-title" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="restaurants-title" className="font-display text-2xl tracking-tight">
            Kitchens in {g.city.name}
          </h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {loading
              ? "Finding kitchens matching your profile…"
              : `${filtered.length} ${filtered.length === 1 ? "kitchen" : "kitchens"} · ${selectedCuisine === "All" ? "all cuisines" : selectedCuisine}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Quick kitchen filters" className="inline-flex rounded-full border bg-card p-0.5 text-xs">
            {(
              [
                ["all", "All"],
                ["top_rated", "Top rated"],
                ["fast", "Fast delivery"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={mode === k}
                onClick={() => setMode(k)}
                className={cn(
                  "rounded-full px-3 py-1.5 font-medium transition-colors",
                  mode === k ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={openOnly}
            onClick={() => setOpenOnly((v) => !v)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              openOnly ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-accent",
            )}
          >
            Open now
          </button>

          <label className="sr-only" htmlFor="restaurant-sort">
            Sort kitchens
          </label>
          <select
            id="restaurant-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="h-8 rounded-full border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="rating">Rating: High to low</option>
            <option value="eta">ETA: Fastest first</option>
            <option value="price">Price: Low to high</option>
          </select>
        </div>
      </div>

      <label className="mt-3 flex max-w-sm items-center gap-2 rounded-full border bg-card px-3.5 py-2 text-sm shadow-soft">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="sr-only">Search restaurants</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search kitchens by name or cuisine"
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        />
        {query && (
          <button type="button" className="text-xs font-medium text-primary" onClick={() => setQuery("")}>
            Clear
          </button>
        )}
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="overflow-hidden rounded-2xl border bg-card">
              <Skeleton className="aspect-[16/9] rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-3.5 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-card px-6 py-10 text-center">
          <Store className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-display text-lg">No kitchens match these filters</p>
          <p className="max-w-sm text-sm text-muted-foreground">Try widening your rating, ETA, or cuisine filter.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("");
              setMode("all");
              setOpenOnly(false);
              onSelectCuisine("All");
            }}
          >
            Reset kitchen filters
          </Button>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, 9).map((r) => (
            <li key={r.id} className="animate-genie-rise">
              <button
                type="button"
                onClick={() => setActive(r)}
                className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-card text-left shadow-soft transition-all motion-safe:hover:-translate-y-0.5 hover:shadow-elevated"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b bg-muted">
                  <img
                    src={cuisineImage(r.cuisine)}
                    alt=""
                    width={640}
                    height={360}
                    loading="lazy"
                    className={cn(
                      "size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.04]",
                      !r.is_open && "grayscale opacity-75",
                    )}
                  />
                  <span
                    className={cn(
                      "absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      r.is_open
                        ? "bg-card/95 text-primary"
                        : "bg-foreground/85 text-background",
                    )}
                  >
                    {r.is_open ? "Open" : "Closed"}
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-card/95 px-2.5 py-0.5 text-xs font-semibold text-foreground">
                    <Star className="size-3 fill-saffron text-saffron-deep" aria-hidden />
                    {r.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <h3 className="font-display text-lg leading-snug text-foreground">{r.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {r.cuisine} · {r.qualifying_dishes} {r.qualifying_dishes === 1 ? "eligible dish" : "eligible dishes"}
                  </p>
                  <div className="mt-auto flex items-center justify-between pt-2 text-xs text-foreground">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock className="size-3.5 text-muted-foreground" aria-hidden />
                      {r.eta_minutes} min
                    </span>
                    <span className="font-semibold tabular-nums text-primary">
                      From {rupees(r.min_price)}
                    </span>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-h-[88dvh] gap-4 overflow-y-auto sm:max-w-2xl">
          {active && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-display text-2xl font-medium">{active.name}</DialogTitle>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      active.is_open ? "bg-forest-soft text-primary" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {active.is_open ? "Open now" : "Closed"}
                  </span>
                </div>
                <DialogDescription>
                  {active.cuisine} · {active.city} · ★ {active.rating.toFixed(1)} · ~{active.eta_minutes} min
                </DialogDescription>
              </DialogHeader>

              {!active.is_open && (
                <p role="alert" className="flex items-center gap-2 rounded-xl border border-saffron-deep/40 bg-saffron-soft p-3 text-sm">
                  <TriangleAlert className="size-4 shrink-0 text-saffron-deep" aria-hidden />
                  This kitchen is currently closed and cannot accept new orders.
                </p>
              )}

              <label className="flex items-center gap-2 rounded-full border bg-background px-3.5 py-2 text-sm">
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <input
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder="Search inside this menu"
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
                />
              </label>

              {menuLoading ? (
                <div className="space-y-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-20 w-full rounded-xl" />
                  ))}
                </div>
              ) : menuItems.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-10 text-center">
                  <UtensilsCrossed className="size-5 text-muted-foreground" aria-hidden />
                  <p className="text-sm text-muted-foreground">No matching eligible dishes on this menu.</p>
                </div>
              ) : (
                <ul className="divide-y">
                  {menuItems.map((d) => {
                    const known = getDish(d.id);
                    const qty = g.cart.find((l) => l.dishId === d.id)?.qty ?? 0;
                    const spice = Math.min(3, Math.max(0, d.spice_level - 1)) as 0 | 1 | 2 | 3;
                    return (
                      <li key={d.id} className="flex items-center gap-3 py-3">
                        <img
                          src={known?.image ?? cuisineImage(active.cuisine)}
                          alt=""
                          width={72}
                          height={54}
                          loading="lazy"
                          className="h-14 w-18 shrink-0 rounded-lg border object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VegMark veg={d.veg_type === "veg"} />
                            <p className="truncate font-medium text-foreground">{d.name}</p>
                            {d.veg_type === "veg" && d.jain_friendly && (
                              <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                                Jain
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground tabular-nums">{rupees(d.price)}</span>
                            <span>{d.eta_minutes} min</span>
                            <Spice level={spice} />
                            {d.allergens.length > 0 && <span>Allergens: {d.allergens.join(", ")}</span>}
                            {active.is_open && <span className="font-medium text-primary">Suitable for your preferences</span>}
                          </div>
                        </div>
                        <div className="shrink-0">
                          {qty > 0 ? (
                            <QtyStepper name={d.name} qty={qty} onChange={(n) => g.setQty(d.id, n)} />
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!active.is_open}
                              className="rounded-full border-primary/40 text-primary"
                              onClick={() => g.add(d.id)}
                              aria-label={`Add ${d.name} to cart`}
                            >
                              <Plus /> Add
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
