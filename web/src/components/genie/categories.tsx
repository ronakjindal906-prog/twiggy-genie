import { CUISINES, type Cuisine } from "@/data/menu";
import { cn } from "@/lib/utils";

const CATEGORY_IMAGES: Record<Cuisine, string> = {
  "South Indian": "/photos/masala-dosa.jpg",
  "North Indian": "/photos/paneer-butter-masala.jpg",
  Chinese: "/photos/food/veg-hakka-noodles.jpg",
  "Street Food": "/photos/pav-bhaji.jpg",
  Biryani: "/photos/food/hyderabadi-chicken-biryani.jpg",
  Healthy: "/photos/illustration-healthy.svg",
  Desserts: "/photos/food/gulab-jamun.jpg",
  Seafood: "/photos/food/crab-masala.jpg",
};

export function cuisineImage(cuisine: string): string {
  return CATEGORY_IMAGES[cuisine as Cuisine] ?? `/photos/illustration-${cuisine.toLowerCase().replaceAll(" ", "-")}.svg`;
}

export function Categories({
  selected,
  onSelect,
}: {
  selected: Cuisine | "All";
  onSelect: (next: Cuisine | "All") => void;
}) {
  return (
    <section aria-labelledby="categories-title" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="categories-title" className="font-display text-2xl tracking-tight">
            What are you in the mood for?
          </h2>
          <p className="text-sm text-muted-foreground">Browse real kitchens and dishes by cuisine.</p>
        </div>
        {selected !== "All" && (
          <button
            type="button"
            onClick={() => onSelect("All")}
            className="shrink-0 text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Show all
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Food categories"
        className="no-scrollbar -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
      >
        {CUISINES.map((c) => {
          const active = selected === c;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? "All" : c)}
              className={cn(
                "group flex w-[92px] shrink-0 flex-col items-center gap-2 rounded-2xl border p-2 text-center transition-all motion-safe:hover:-translate-y-0.5 sm:w-[116px]",
                active
                  ? "border-primary bg-accent shadow-soft"
                  : "border-transparent bg-card/60 hover:border-border hover:bg-card",
              )}
            >
              <span className="relative size-16 overflow-hidden rounded-full border bg-muted sm:size-20">
                <img
                  src={cuisineImage(c)}
                  alt=""
                  width={160}
                  height={160}
                  loading="lazy"
                  className="size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
                />
              </span>
              <span className={cn("text-xs font-medium leading-tight sm:text-[13px]", active ? "text-primary font-semibold" : "text-foreground")}>
                {c}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
