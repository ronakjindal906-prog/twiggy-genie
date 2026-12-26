import { Flame, Minus, Plus } from "lucide-react";

import { SPICE_LABEL, type SpiceLevel } from "@/data/menu";
import { MAX_QTY } from "@/lib/genie";
import { cn } from "@/lib/utils";

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-card",
        veg ? "border-veg" : "border-nonveg",
      )}
    >
      <span className={cn("size-1.5 rounded-full", veg ? "bg-veg" : "bg-nonveg")} />
    </span>
  );
}

export function Spice({ level }: { level: SpiceLevel }) {
  if (level === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-saffron-deep">
      <span aria-hidden className="inline-flex">
        {[1, 2, 3].map((i) => (
          <Flame key={i} className={cn("size-3", i <= level ? "fill-saffron text-saffron-deep" : "text-border")} />
        ))}
      </span>
      {SPICE_LABEL[level]}
    </span>
  );
}

export function QtyStepper({
  name,
  qty,
  onChange,
  className,
}: {
  name: string;
  qty: number;
  onChange: (qty: number) => void;
  className?: string;
}) {
  const btn =
    "inline-flex size-8 items-center justify-center rounded-full text-primary transition-colors hover:bg-accent disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label={`Quantity of ${name}`}
      className={cn("inline-flex items-center rounded-full border border-primary/30 bg-card", className)}
    >
      <button type="button" className={btn} onClick={() => onChange(qty - 1)} aria-label={`Decrease ${name}`}>
        <Minus className="size-3.5" />
      </button>
      <span aria-live="polite" className="w-6 text-center text-sm font-semibold tabular-nums">
        {qty}
      </span>
      <button
        type="button"
        className={btn}
        disabled={qty >= MAX_QTY}
        onClick={() => onChange(qty + 1)}
        aria-label={`Increase ${name}`}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
