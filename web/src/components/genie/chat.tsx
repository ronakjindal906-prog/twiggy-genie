import { Check, ChevronRight, RotateCcw, SendHorizontal, Sparkles, SquarePen, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { getDish, rupees } from "@/data/menu";
import type { ChatMessage, Genie } from "@/hooks/use-genie";
import { cn } from "@/lib/utils";

function Tools({ m }: { m: ChatMessage }) {
  if (m.tools.length === 0) return null;
  const ms = m.tools.reduce((n, t) => n + t.ms, 0);
  return (
    <Collapsible className="mt-2">
      <CollapsibleTrigger className="group inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3 transition-transform group-data-[state=open]:rotate-90" aria-hidden />
        {m.tools.length} tool {m.tools.length === 1 ? "call" : "calls"} · {(ms / 1000).toFixed(1)}s
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="mt-1.5 space-y-1 rounded-lg border bg-muted/60 p-2.5 font-mono text-[11px] leading-relaxed">
          {m.tools.map((t, i) => (
            <li key={i} className="flex gap-2">
              {m.error ? (
                <X className="mt-0.5 size-3 shrink-0 text-destructive" aria-label="Failed" />
              ) : (
                <Check className="mt-0.5 size-3 shrink-0 text-veg" aria-label="Succeeded" />
              )}
              <span className="min-w-0 break-words">
                <span className="font-semibold text-foreground">{t.name}</span>
                <span className="text-muted-foreground">({t.args})</span>
                <span className="text-foreground"> → {t.result}</span>
                <span className="text-muted-foreground"> · {t.ms} ms</span>
              </span>
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}

function Bubble({ m, g }: { m: ChatMessage; g: Genie }) {
  if (m.role === "user") {
    return (
      <li className="flex justify-end animate-genie-rise">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-primary-foreground">
          <span className="sr-only">You: </span>
          {m.text}
        </p>
      </li>
    );
  }
  return (
    <li className="flex gap-2.5 animate-genie-rise">
      <span aria-hidden className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-saffron text-saffron-foreground">
        <Sparkles className="size-3.5" />
      </span>
      <div className="min-w-0 max-w-[88%]">
        <div
          className={cn(
            "rounded-2xl rounded-tl-md border px-3.5 py-2.5 text-sm leading-relaxed",
            m.error ? "border-destructive/40 bg-destructive-soft" : "bg-card",
          )}
          role={m.error ? "alert" : undefined}
        >
          <span className="sr-only">Genie: </span>
          {m.error && <TriangleAlert className="mr-1.5 inline size-4 -translate-y-px text-destructive" aria-hidden />}
          {m.text}
          {m.error && (
            <div className="mt-2">
              <Button size="sm" variant="outline" onClick={g.retry}>
                <RotateCcw /> Try again
              </Button>
            </div>
          )}
          {m.dishIds.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {m.dishIds.map((id, i) => {
                const d = getDish(id);
                return d ? (
                  <li key={id} className="flex items-center gap-2 rounded-lg border bg-background py-1 pl-1 pr-2.5">
                    <img src={d.image} alt="" width={36} height={36} loading="lazy" className="size-9 rounded-md object-cover" />
                    <span className="text-xs leading-tight">
                      <span className="block font-medium">{d.name}</span>
                      <span className="text-muted-foreground">
                        {rupees(d.price)}
                        {i === 0 ? " · in cart" : ""}
                      </span>
                    </span>
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </div>
        <Tools m={m} />
      </div>
    </li>
  );
}

export function Chat({ g }: { g: Genie }) {
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const count = g.messages.length;

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, g.thinking]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    g.send(draft);
    setDraft("");
  };

  return (
    <section id="genie" aria-labelledby="genie-title" className="flex flex-col overflow-hidden rounded-2xl border bg-background shadow-soft">
      <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </span>
          <div>
            <h2 id="genie-title" className="font-display text-lg leading-tight">
              Ask the Genie
            </h2>
            <p className="text-xs text-muted-foreground">Tool-powered · asks before it orders</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <label className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-3.5 accent-primary"
              checked={g.failNext}
              onChange={(e) => g.setFailNext(e.target.checked)}
            />
            Fail next reply
          </label>
          <Button variant="ghost" size="sm" onClick={g.newChat}>
            <SquarePen /> New chat
          </Button>
        </div>
      </header>

      <div ref={log} role="log" aria-live="polite" aria-label="Conversation with the Genie" tabIndex={0} className="h-[420px] overflow-y-auto px-4 py-4 sm:h-[480px]">
        {count === 0 && !g.thinking ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <span aria-hidden className="inline-flex size-11 items-center justify-center rounded-full bg-saffron-soft text-saffron-deep">
              <Sparkles className="size-5" />
            </span>
            <p className="font-display text-xl">What are you craving?</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Give me a dish, a mood or a budget. English or Hinglish, dono chalega.
            </p>
          </div>
        ) : (
          <ol className="space-y-3.5">
            {g.messages.map((m) => (
              <Bubble key={m.id} m={m} g={g} />
            ))}
            {g.thinking && (
              <li className="flex items-center gap-2.5" aria-label="Genie is working">
                <span aria-hidden className="inline-flex size-7 items-center justify-center rounded-full bg-saffron text-saffron-foreground">
                  <Sparkles className="size-3.5" />
                </span>
                <span className="inline-flex items-center gap-2 rounded-2xl rounded-tl-md border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
                  <span aria-hidden className="inline-flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-1.5 rounded-full bg-primary animate-genie-dot" style={{ animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </span>
                  Calling tools…
                </span>
              </li>
            )}
          </ol>
        )}
      </div>

      <div className="border-t bg-card px-4 py-3">
        {g.suggestions.length > 0 && (
          <div role="group" aria-label="Suggested messages" className="no-scrollbar -mx-4 mb-2.5 flex gap-1.5 overflow-x-auto px-4 py-0.5">
            {g.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={g.thinking}
                onClick={() => g.send(s)}
                className="shrink-0 rounded-full border border-saffron-deep/30 bg-saffron-soft px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-saffron/40 disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="flex gap-2">
          <label htmlFor="genie-input" className="sr-only">
            Message the Genie
          </label>
          <input
            id="genie-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Try “spicy food under 300”"
            autoComplete="off"
            className="h-10 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-sm placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon-lg" className="rounded-full" disabled={!draft.trim() || g.thinking} aria-label="Send message">
            <SendHorizontal />
          </Button>
        </form>
      </div>
    </section>
  );
}
