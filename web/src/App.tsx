import { useEffect, useState, type FormEvent } from "react";
import { Check, MapPin, SendHorizontal, ShoppingBag, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Cart } from "@/components/genie/cart";
import { Categories } from "@/components/genie/categories";
import { Chat } from "@/components/genie/chat";
import { Checkout } from "@/components/genie/checkout";
import { Menu } from "@/components/genie/menu";
import { Restaurants } from "@/components/genie/restaurants";
import { ALLERGENS, CITIES, rupees, type Cuisine } from "@/data/menu";
import { useGenie, type Genie } from "@/hooks/use-genie";
import { cn } from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-response.mjs";

function DietToggle({ g }: { g: Genie }) {
  return (
    <div role="group" aria-label="Dietary preference" className="inline-flex shrink-0 rounded-full border bg-card p-0.5 text-sm">
      {(["veg", "jain", "any"] as const).map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={g.prefs.diet === d}
          onClick={() => g.setDiet(d)}
          className={cn(
            "rounded-full px-3 py-1 transition-colors",
            g.prefs.diet === d ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent",
          )}
        >
          {d === "veg" ? "Veg only" : d === "jain" ? "Jain" : "All"}
        </button>
      ))}
    </div>
  );
}

function Nav({ g }: { g: Genie }) {
  const [scrolled, setScrolled] = useState(false);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (g.totals.count === 0) return;
    setPulse(true);
    const t = setTimeout(() => setPulse(false), 350);
    return () => clearTimeout(t);
  }, [g.totals.count]);
  return (
    <header className={cn("sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md transition-shadow", scrolled && "shadow-soft")}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
        <a href="#main" className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" width={28} height={28} className="size-7 rounded-lg" />
          <span className="font-display text-xl font-medium tracking-tight">Twiggy Genie</span>
        </a>
        <div className="order-3 flex w-full items-center gap-2 overflow-x-auto no-scrollbar sm:order-none sm:ml-auto sm:w-auto">
          <Select value={g.prefs.cityId} onValueChange={g.setCity}>
            <SelectTrigger aria-label="Delivery city" className="h-9 w-auto min-w-0 gap-2 rounded-full bg-card">
              <MapPin className="size-4 text-primary" aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DietToggle g={g} />
          <Button asChild variant="ghost" size="sm" className="hidden h-9 rounded-full text-sm sm:inline-flex">
            <a href="#restaurants">Kitchens</a>
          </Button>
          <Button asChild variant="ghost" size="sm" className="hidden h-9 rounded-full text-sm md:inline-flex">
            <a href="#genie">
              <Sparkles className="text-saffron-deep" /> Genie
            </a>
          </Button>
        </div>
        <Button asChild variant="outline" size="sm" className={cn("ml-auto h-9 rounded-full sm:ml-0", pulse && "animate-cart-pop border-primary")}>
          <a href="#cart" aria-label={`Cart, ${g.totals.count} items`}>
            <ShoppingBag /> {g.totals.count}
          </a>
        </Button>
        <a
          href="#preferences"
          aria-label="Profile and preferences"
          className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
        >
          AR
        </a>
      </div>
    </header>
  );
}

function Hero({ g }: { g: Genie }) {
  const [prompt, setPrompt] = useState("");
  const tiles = ["/photos/paneer-butter-masala.jpg", "/photos/idli-sambar.jpg", "/photos/dal-makhani.jpg"].map((image) => ({ id: image, image }));
  const ask = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    g.send(cleaned);
    setPrompt("");
    document.getElementById("genie")?.scrollIntoView({ behavior: "smooth" });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(prompt);
  };
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-8 pb-2 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:pt-10">
      <div className="animate-genie-rise">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-saffron-deep/20 bg-saffron-soft px-3 py-1 text-xs font-medium text-saffron-deep">
          <Sparkles className="size-3.5" aria-hidden /> AI food ordering concierge · {g.city.name}
        </p>
        <h1 className="mt-3 font-display text-4xl leading-[1.06] tracking-tight sm:text-5xl">
          Say the craving. <em className="text-primary">The Genie</em> handles the rest.
        </h1>
        <p className="mt-3 max-w-xl text-base text-muted-foreground">
          Real kitchens in {g.city.name}. Strict diet, allergen, and budget checks. Always confirms the bill before placing an order.
        </p>
        <form onSubmit={submit} className="mt-5 flex max-w-xl items-center gap-2 rounded-full border bg-card p-1.5 shadow-elevated focus-within:ring-2 focus-within:ring-ring">
          <Sparkles className="ml-2.5 size-4 shrink-0 text-saffron-deep" aria-hidden />
          <label htmlFor="hero-genie-input" className="sr-only">
            Tell the Genie what you want to eat
          </label>
          <input
            id="hero-genie-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Craving something delicious? Tell Genie what you want..."
            autoComplete="off"
            className="h-10 min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" size="sm" className="h-10 shrink-0 rounded-full px-3.5 sm:px-4" disabled={!prompt.trim() || g.thinking}>
            <span className="hidden sm:inline">Ask Genie</span>
            <span className="sm:hidden">Ask</span>
            <SendHorizontal className="size-3.5" />
          </Button>
        </form>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {["Spicy food under ₹300", "Jain-friendly dinner", "Something healthy"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              className="rounded-full border border-saffron-deep/25 bg-saffron-soft/80 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-saffron/20"
            >
              “{s}”
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden className="hidden grid-cols-3 items-end gap-3 sm:grid">
        {tiles.map((d, i) => (
          <img
            key={d.id}
            src={d.image}
            alt=""
            width={960}
            height={720}
            fetchPriority="high"
            className={cn("w-full rounded-2xl border object-cover shadow-elevated", i === 1 ? "aspect-[3/4] mb-4" : "aspect-[4/5]")}
          />
        ))}
      </div>
    </section>
  );
}

function Preferences({ g }: { g: Genie }) {
  return (
    <section id="preferences" aria-labelledby="prefs-title" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="grid gap-6 rounded-2xl border bg-card p-5 shadow-soft md:grid-cols-3">
        <div>
          <h2 id="prefs-title" className="font-display text-xl">
            Your preferences
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">The Genie applies these to every search and suggestion.</p>
          <p className="mt-3 text-sm">
            <span className="text-muted-foreground">Diet</span>{" "}
            <span className="font-medium">{g.prefs.diet === "veg" ? "Vegetarian only" : g.prefs.diet === "jain" ? "Jain" : "Everything"}</span>
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Delivers to</span>{" "}
            <span className="font-medium">
              Home, {g.city.area && g.city.area !== g.city.name ? `${g.city.area}, ` : ""}{g.city.name}
            </span>
          </p>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <h3 id="budget-label" className="text-sm font-semibold">
              Budget per order
            </h3>
            <span className="text-sm font-semibold tabular-nums">{rupees(g.prefs.budget)}</span>
          </div>
          <Slider
            className="mt-4"
            aria-labelledby="budget-label"
            min={200}
            max={1500}
            step={50}
            value={[g.prefs.budget]}
            onValueChange={(v) => {
              const n = v[0];
              if (n !== undefined) g.setBudget(n);
            }}
          />
          <p className="mt-3 text-xs text-muted-foreground">
            {g.totals.overBy > 0
              ? `Your cart is ${rupees(g.totals.overBy)} over this.`
              : "You'll get a warning in the cart if an order goes over."}
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Allergens to avoid</h3>
          <div role="group" aria-label="Allergens to avoid" className="mt-3 flex flex-wrap gap-2">
            {ALLERGENS.map((a) => {
              const on = g.prefs.allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() => g.toggleAllergen(a)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors",
                    on ? "border-destructive bg-destructive-soft font-medium text-destructive" : "bg-background hover:bg-accent",
                  )}
                >
                  {on && <Check className="size-3.5" aria-hidden />}
                  {a}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Dishes that contain these are flagged on the menu and never suggested.</p>
        </div>
      </div>
    </section>
  );
}

function MobileBar({ g }: { g: Genie }) {
  const t = g.totals;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
        <a href="#cart" className="min-w-0 rounded-md">
          <span className="block truncate text-sm font-semibold tabular-nums">
            {t.count === 0 ? "Cart is empty" : `${t.count} ${t.count === 1 ? "item" : "items"} · ${rupees(t.total)}`}
          </span>
          <span className={cn("block truncate text-xs", t.overBy > 0 ? "font-medium text-saffron-deep" : "text-muted-foreground")}>
            {t.count === 0 ? "Ask the Genie for ideas" : t.overBy > 0 ? `${rupees(t.overBy)} over budget` : "View cart"}
          </span>
        </a>
        <Button asChild variant="outline" size="sm" className="h-10 rounded-full">
          <a href="#genie">
            <Sparkles /> Genie
          </a>
        </Button>
        <Button size="sm" className="h-10 rounded-full" disabled={t.count === 0} onClick={g.openCheckout}>
          Checkout
        </Button>
      </div>
    </div>
  );
}

function Workspace({ token, email, onLogout, onUnauthorized }: { token: string; email: string; onLogout: () => void; onUnauthorized: (message: string) => void }) {
  const g = useGenie(token, onUnauthorized);
  const [selectedCuisine, setSelectedCuisine] = useState<Cuisine | "All">("All");
  if (!g.ready) return <main className="min-h-screen bg-background p-8 text-foreground">{g.error || "Loading Twiggy Genie…"}</main>;

  return (
    <div className="min-h-screen pb-24 lg:pb-0">
      <div className="flex justify-end gap-3 border-b bg-card/60 px-4 py-1.5 text-xs sm:px-6">
        <span className="self-center truncate text-muted-foreground">{email}</span>
        <button type="button" onClick={onLogout} className="shrink-0 rounded-full border bg-background px-3 py-1 font-medium hover:bg-accent">Log out</button>
      </div>
      <Nav g={g} />
      <main id="main" className="space-y-10 pb-14">
        <Hero g={g} />
        <Categories selected={selectedCuisine} onSelect={setSelectedCuisine} />
        <Restaurants
          token={token}
          g={g}
          selectedCuisine={selectedCuisine}
          onSelectCuisine={setSelectedCuisine}
          onUnauthorized={onUnauthorized}
        />
        <Menu g={g} selectedCuisine={selectedCuisine} onSelectCuisine={setSelectedCuisine} />
        <div className="mx-auto grid max-w-6xl items-start gap-5 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Chat g={g} />
          <Cart g={g} />
        </div>
        <Preferences g={g} />
      </main>
      <footer className="border-t py-5 text-center text-xs text-muted-foreground">
        Twiggy Genie · Local ordering demonstration · <a className="underline underline-offset-2" href="/photo-credits.html">Photo credits</a>
      </footer>
      <MobileBar g={g} />
      <Checkout g={g} />
    </div>
  );
}

function AuthScreen({ notice, onAuthenticated }: { notice?: string; onAuthenticated: (token: string, email: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice || "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/" + mode, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok) throw Error(result.error || "Authentication failed");
      if (!result.token || !result.email) throw Error("Invalid session response");
      onAuthenticated(result.token, result.email);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-soft sm:p-8">
        <div className="mb-7 text-center">
          <img src="/favicon.svg" alt="" width={48} height={48} className="mx-auto mb-3 rounded-xl" />
          <h1 className="font-display text-3xl font-medium tracking-tight">Twiggy Genie</h1>
          <p className="mt-2 text-sm text-muted-foreground">Your personal food ordering concierge</p>
        </div>
        <div className="mb-6 grid grid-cols-2 rounded-full border bg-background p-1">
          <button type="button" onClick={() => { setMode("login"); setError(""); }} className={cn("rounded-full py-2 text-sm font-medium", mode === "login" ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>Log in</button>
          <button type="button" onClick={() => { setMode("register"); setError(""); }} className={cn("rounded-full py-2 text-sm font-medium", mode === "register" ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>Create account</button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium">
            Email address
            <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-11 w-full rounded-xl border bg-background px-3 font-normal" />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            Password
            <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 10 : undefined} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 10 characters" : "Enter your password"} className="h-11 w-full rounded-xl border bg-background px-3 font-normal" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="h-11 w-full rounded-full">{busy ? "Please wait…" : mode === "login" ? "Log in to Twiggy Genie" : "Create your account"}</Button>
        </form>
        <p className="mt-5 text-center text-xs text-muted-foreground">Your cart and preferences are kept separate from other accounts.</p>
      </section>
    </main>
  );
}

export function Index() {
  const [token, setToken] = useState(() => sessionStorage.getItem("twiggy_session") || "");
  const [email, setEmail] = useState(() => sessionStorage.getItem("twiggy_email") || "");
  const [notice, setNotice] = useState("");

  function clearSession(nextNotice = "") {
    sessionStorage.removeItem("twiggy_session");
    sessionStorage.removeItem("twiggy_email");
    setNotice(nextNotice);
    setToken("");
    setEmail("");
  }

  function acceptSession(nextToken: string, nextEmail: string) {
    sessionStorage.setItem("twiggy_session", nextToken);
    sessionStorage.setItem("twiggy_email", nextEmail);
    setNotice("");
    setEmail(nextEmail);
    setToken(nextToken);
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { authorization: "Bearer " + token } });
    } finally {
      clearSession();
    }
  }

  if (!token) return <AuthScreen notice={notice} onAuthenticated={acceptSession} />;
  return <Workspace token={token} email={email} onLogout={() => { void logout(); }} onUnauthorized={msg => clearSession(msg)} />;
}
