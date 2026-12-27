import { Bike, Check, ShoppingBag, Trash2, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { rupees } from "@/data/menu";
import { ORDER_STEPS, type Genie } from "@/hooks/use-genie";
import type { Totals } from "@/lib/genie";
import { cn } from "@/lib/utils";

import { QtyStepper, VegMark } from "./bits";

export function BudgetWarning({ g }: { g: Genie }) {
  if (g.totals.overBy === 0) return null;
  return (
    <div role="alert" className="flex gap-2.5 rounded-lg border border-saffron-deep/40 bg-saffron-soft p-3 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-saffron-deep" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">
          {rupees(g.totals.overBy)} over your {rupees(g.prefs.budget)} budget
        </p>
        <p className="text-xs text-muted-foreground">Remove an item, or raise the budget to match this order.</p>
        <button
          type="button"
          onClick={() => g.setBudget(Math.ceil(g.totals.total / 50) * 50)}
          className="mt-1 text-xs font-semibold text-primary underline underline-offset-2"
        >
          Raise budget to {rupees(Math.ceil(g.totals.total / 50) * 50)}
        </button>
      </div>
    </div>
  );
}

export function Bill({ t }: { t: Totals }) {
  const row = "flex justify-between gap-4";
  return (
    <dl className="space-y-1.5 text-sm tabular-nums">
      <div className={row}>
        <dt className="text-muted-foreground">Item total</dt>
        <dd>{rupees(t.subtotal)}</dd>
      </div>
      <div className="text-xs text-muted-foreground">No additional fees in this demo.</div>
      <div className={cn(row, "border-t pt-2 text-base font-semibold")}>
        <dt>To pay</dt>
        <dd>{rupees(t.total)}</dd>
      </div>
    </dl>
  );
}

function Tracker({ g }: { g: Genie }) {
  const o = g.order;
  if (!o) return null;
  const done = o.step === ORDER_STEPS.length - 1;
  const cancelled = o.step === -1;
  return (
    <section aria-labelledby="track-title" className="rounded-2xl border bg-card p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="track-title" className="font-display text-lg leading-tight">
            {cancelled ? "Order cancelled" : done ? "Delivered. Enjoy!" : `Arriving in about ${Math.max(2, Math.round(o.eta * (1 - o.step / 4)))} min`}
          </h2>
          <p className="text-xs text-muted-foreground">
            Order {o.id} · {rupees(o.total)} · {o.lines.map((l) => `${l.qty} × ${l.dish.name}`).join(", ")}
          </p>
          {!done && !cancelled && <p className="mt-1 text-xs text-muted-foreground" role="status">{g.trackingConnected ? "Live updates connected" : "Reconnecting to live updates…"}</p>}
        </div>
        <Bike className="size-5 shrink-0 text-primary" aria-hidden />
      </div>
      {!cancelled && <ol className="mt-4">
        {ORDER_STEPS.map((s, i) => (
          <li key={s} aria-current={i === o.step ? "step" : undefined} className="relative flex gap-3 pb-4 last:pb-0">
            {i < ORDER_STEPS.length - 1 && (
              <span aria-hidden className={cn("absolute left-[9px] top-5 h-full w-0.5", i < o.step ? "bg-primary" : "bg-border")} />
            )}
            <span
              className={cn(
                "relative z-10 mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                i < o.step && "border-primary bg-primary text-primary-foreground",
                i === o.step && "border-saffron-deep bg-saffron",
                i > o.step && "border-border bg-card",
              )}
            >
              {i < o.step && <Check className="size-3" aria-hidden />}
            </span>
            <span className={cn("text-sm", i === o.step ? "font-semibold" : i > o.step ? "text-muted-foreground" : "")}>
              {s}
              <span className="sr-only">{i < o.step ? " (done)" : i === o.step ? " (current)" : " (upcoming)"}</span>
            </span>
          </li>
        ))}
      </ol>}
      <div className="mt-4 flex flex-wrap gap-2">
        {done || cancelled ? (
          <Button variant="outline" size="sm" onClick={g.dismissOrder}>
            Close tracker
          </Button>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={g.advanceOrder}>
              Refresh status
            </Button>
            {o.step <= 1 && (
              <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive-soft" disabled={g.cancelling} onClick={() => { void g.cancelOrder(); }}>
                {g.cancelling ? "Cancelling…" : "Cancel order"}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function Cart({ g }: { g: Genie }) {
  const t = g.totals;
  return (
    <div className="space-y-4">
      <Tracker g={g} />
      <section id="cart" aria-labelledby="cart-title" className="rounded-2xl border bg-card p-4 shadow-soft">
        <div className="flex items-center justify-between gap-3">
          <h2 id="cart-title" className="font-display text-lg">
            Your cart
            {t.count > 0 && <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">{t.count} {t.count === 1 ? "item" : "items"} · ~{t.eta} min</span>}
          </h2>
          {t.count > 0 && (
            <Button variant="ghost" size="sm" onClick={g.clearCart}>
              <Trash2 /> Clear
            </Button>
          )}
        </div>

        {t.count === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <ShoppingBag className="size-6 text-muted-foreground" aria-hidden />
            <p className="font-display text-lg">Nothing here yet</p>
            <p className="max-w-[16rem] text-sm text-muted-foreground">Add a dish from the menu, or ask the Genie to pick something for you.</p>
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <ul className="divide-y">
              {t.lines.map((l) => (
                <li key={l.dish.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3 first:pt-0">
                  <img src={l.dish.image} alt="" width={56} height={56} loading="lazy" className="size-14 rounded-lg border object-cover" />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <VegMark veg={l.dish.veg} />
                      <span className="truncate">{l.dish.name}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {l.dish.restaurant} · {rupees(l.dish.price)} each
                    </p>
                    <QtyStepper className="mt-1.5" name={l.dish.name} qty={l.qty} onChange={(n) => g.setQty(l.dish.id, n)} />
                  </div>
                  <p className="self-start text-sm font-semibold tabular-nums">{rupees(l.amount)}</p>
                </li>
              ))}
            </ul>
            <Bill t={t} />
            <BudgetWarning g={g} />
            <Button className="h-11 w-full rounded-full text-sm" onClick={g.openCheckout}>
              Review order · {rupees(t.total)}
            </Button>
            <p className="text-center text-xs text-muted-foreground">You'll see an itemised preview before anything is placed.</p>
          </div>
        )}
      </section>
    </div>
  );
}
