import { Clock, LoaderCircle, MapPin, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { rupees } from "@/data/menu";
import type { Genie } from "@/hooks/use-genie";

import { Bill, BudgetWarning } from "./cart";
import { VegMark } from "./bits";

export function Checkout({ g }: { g: Genie }) {
  const t = g.totals;
  const needsApproval = g.approvalRequired;
  const [approved, setApproved] = useState(false);
  useEffect(() => { if (!g.checkoutOpen) setApproved(false); }, [g.checkoutOpen]);
  return (
    <Dialog open={g.checkoutOpen} onOpenChange={(open) => !open && g.cancelCheckout()}>
      <DialogContent className="max-h-[92dvh] gap-4 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Review your order</DialogTitle>
          <DialogDescription>Nothing is placed or charged until you confirm.</DialogDescription>
        </DialogHeader>

        <ul className="space-y-1.5 rounded-lg border bg-background p-3 text-sm">
          <li className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
            Delivery · {g.city.name}
          </li>
          <li className="flex items-center gap-2">
            <Clock className="size-4 shrink-0 text-primary" aria-hidden />
            About {t.eta} min after confirming
          </li>
          {g.prefs.allergens.length > 0 && (
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
              Menu checked for {g.prefs.allergens.join(", ").toLowerCase()}
            </li>
          )}
        </ul>

        <ul aria-label="Items" className="divide-y text-sm">
          {t.lines.map((l) => (
            <li key={l.dish.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-medium">
                  <VegMark veg={l.dish.veg} />
                  <span className="truncate">
                    {l.qty} × {l.dish.name}
                  </span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.dish.restaurant} · {rupees(l.dish.price)} each
                </p>
              </div>
              <p className="font-medium tabular-nums">{rupees(l.amount)}</p>
            </li>
          ))}
        </ul>

        <Bill t={t} />
        <BudgetWarning g={g} />
        {needsApproval && (
          <label className="flex items-start gap-2 rounded-lg border border-saffron-deep/40 bg-saffron-soft p-3 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={approved} onChange={e => setApproved(e.target.checked)} />
            <span>I approve the higher total of {rupees(t.total)} for this order.</span>
          </label>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" className="h-11 rounded-full" onClick={g.cancelCheckout} disabled={g.placing}>
            Cancel
          </Button>
          <Button className="h-11 rounded-full" onClick={g.confirmOrder} disabled={g.placing || t.count === 0 || (needsApproval && !approved)}>
            {g.placing ? (
              <>
                <LoaderCircle className="animate-spin" /> Placing order…
              </>
            ) : (
              `Confirm order · ${rupees(t.total)}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
