import { useEffect, useRef, useState } from "react";
import { getCity, replaceDishes, type Allergen } from "@/data/menu";
import { cartTotals, type CartLine, type Prefs, type PricedLine, type ToolCall } from "@/lib/genie";
import { readJsonResponse } from "@/lib/http-response.mjs";

export interface ChatMessage {
  id: number; role: "user" | "genie"; text: string; tools: ToolCall[]; dishIds: string[]; error: boolean;
}
export interface Order { id: string; lines: PricedLine[]; total: number; eta: number; step: number }
export const ORDER_STEPS = ["Order placed", "Accepted", "Preparing", "Out for delivery", "Delivered"];
const initial: Prefs = { cityId: "Bengaluru", diet: "veg", allergens: ["Peanuts"], budget: 500 };
const labels: Record<string, Allergen> = { dairy: "Dairy", gluten: "Gluten", tree_nut: "Tree nuts", peanut: "Peanuts", soy: "Soy", egg: "Egg", shellfish: "Shellfish" };
const codes = Object.fromEntries(Object.entries(labels).map(([k, v]) => [v, k]));
async function json(path: string, token: string, data?: unknown) {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (data !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(path, {
    method: data === undefined ? "GET" : "POST",
    headers,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const value = await readJsonResponse(r);
  if (!r.ok) throw Error(value.error ?? "Request failed");
  return value;
}
function fromProfile(p: any): Prefs {
  return { cityId: p.city, diet: p.diet === "veg" || p.diet === "jain" ? p.diet : "any",
    allergens: p.allergens.map((a: string) => labels[a]).filter(Boolean), budget: p.budget };
}
function cartLines(cart: any): CartLine[] {
  return cart.items.map((d: any) => ({ dishId: d.id, qty: d.quantity }));
}
export function useGenie(token: string) {
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const current = useRef(prefs);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: 1, role: "genie", text: "Tell me what you’re craving. I’ll find a match and show you the bill before you order.", tools: [], dishIds: [], error: false }]);
  const [suggestions, setSuggestions] = useState(["spicy food under 300", "find a Jain lunch", "make it two"]);
  const [thinking, setThinking] = useState(false);
  const [activeTools, setActiveTools] = useState<string[]>([]);
  const [failNext, setFailNext] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [trackingConnected, setTrackingConnected] = useState(false);
  const lastTracking = useRef<{id: string; step: number} | null>(null);
  const [error, setError] = useState("");
  const nextId = useRef(2);
  const busy = useRef(false);
  const lastText = useRef("");
  const lastReplyKind = useRef("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const push = (role: ChatMessage["role"], text: string, extra: Partial<ChatMessage> = {}) => {
    const id = nextId.current++;
    setMessages(m => [...m, { id, role, text, tools: [], dishIds: [], error: false, ...extra }]);
  };
  async function sync() {
    const [profile, catalog, view] = await Promise.all([json("/api/profile", token), json("/api/catalog", token), json("/api/cart", token)]);
    replaceDishes(catalog);
    const p = fromProfile(profile); current.current = p; setPrefs(p);
    setCart(cartLines(view)); setReady(true); setError("");
  }
  useEffect(() => { sync().catch(e => setError(e.message)); return () => clearTimeout(saveTimer.current); }, []);
  async function persist(p: Prefs) {
    const p2 = await json("/api/profile", token, { city: p.cityId, diet: p.diet === "any" ? "nonveg" : p.diet,
      allergens: p.allergens.map(a => codes[a]), budget: p.budget });
    const normalized = fromProfile(p2); current.current = normalized; setPrefs(normalized);
    const [catalog, view] = await Promise.all([json("/api/catalog", token), json("/api/cart", token)]);
    replaceDishes(catalog); setCart(cartLines(view)); setCheckoutOpen(false); setError("");
  }
  function change(p: Prefs, delayed = false) {
    current.current = p; setPrefs(p); clearTimeout(saveTimer.current);
    const run = () => persist(current.current).catch(e => { setError(e.message); sync().catch(() => {}); });
    if (delayed) saveTimer.current = setTimeout(run, 350); else void run();
  }
  async function chat(text: string) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) throw Error("Genie could not reach the kitchen");
    if (!response.body) throw Error("Genie returned an empty response");
    const reader = response.body.getReader(), decoder = new TextDecoder();
    const events: any[] = [];
    let buffer = "";
    setActiveTools([]);
    const consume = (line: string) => {
      if (!line.trim()) return;
      const event = JSON.parse(line); events.push(event);
      if (event.type === "tool") setActiveTools(prev => [...prev, event.name]);
    };
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
        lines.forEach(consume);
        if (done) { consume(buffer); break; }
      }
    } finally { reader.releaseLock(); setActiveTools([]); }
    const failure = events.find(e => e.type === "error");
    if (failure) throw Error(failure.message);
    const result = events.find(e => e.type === "result");
    if (!result) throw Error("No response from Genie");
    setCart(cartLines(result.cart));
    const tools: ToolCall[] = events.filter(e => e.type === "tool").map(e => ({
      name: e.name, args: JSON.stringify(e.args), result: "completed", ms: e.ms ?? 0,
    }));
    return { ...result, tools };
  }
  async function send(raw: string) {
    const text = raw.trim(); if (!text || busy.current) return;
    if (/^(yes|haan|confirm|checkout|place (the |my )?order)[.! ]*$/i.test(text) && lastReplyKind.current !== "ask" && cart.length) {
      await openCheckout(); return;
    }
    busy.current = true; setThinking(true); lastText.current = text; push("user", text);
    try {
      if (failNext) { setFailNext(false); throw Error("The kitchen lookup timed out. Your cart is unchanged."); }
      const r = await chat(text);
      lastReplyKind.current = r.kind;
      push("genie", r.message, { tools: r.tools, dishIds: r.preview?.items?.map((d: any) => d.id) ?? [] });
      setSuggestions(r.kind === "preview" ? ["yes", "make it two", "swap for something less spicy"] : ["spicy food under 300", "find a Jain lunch"]);
    } catch (e) { push("genie", (e as Error).message, { error: true }); }
    finally { busy.current = false; setThinking(false); }
  }
  async function openCheckout() {
    if (busy.current || !cart.length) return;
    busy.current = true;
    try {
      const r = await chat("review cart");
      if (!r.preview) throw Error("Could not prepare the checkout preview");
      setApprovalRequired(!!r.preview.needs_budget_confirmation);
      setCheckoutOpen(true);
    }
    catch (e) { push("genie", (e as Error).message, { error: true }); }
    finally { busy.current = false; }
  }
  const city = getCity(prefs.cityId);
  const totals = cartTotals(cart, prefs.budget);
  async function confirmOrder() {
    if (busy.current || !cart.length) return;
    busy.current = true; setPlacing(true);
    try {
      const r = await chat(approvalRequired ? "confirm higher total" : "yes");
      if (!r.order) throw Error("Checkout did not return an order");
      setOrder({ id: r.order.order_id, lines: totals.lines, total: totals.total, eta: totals.eta, step: 0 });
      lastTracking.current = { id: r.order.order_id, step: 0 };
      setCheckoutOpen(false); push("genie", r.message, { tools: r.tools }); setSuggestions(["spicy food under 300"]);
    } catch (e) { push("genie", (e as Error).message, { error: true }); setCheckoutOpen(false); }
    finally { busy.current = false; setPlacing(false); }
  }
  function applyStatus(id: string, status: string) {
    if (status === "CANCELLED") {
      if (lastTracking.current?.id === id && lastTracking.current.step !== -1) {
        lastTracking.current = { id, step: -1 };
        push("genie", "Order update · Cancelled.");
      }
      setOrder(prev => prev?.id === id ? { ...prev, step: -1 } : prev);
      return;
    }
    const step = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"].indexOf(status);
    if (step < 0) return;
    const previous = lastTracking.current;
    if (previous?.id === id && step > previous.step) {
      lastTracking.current = { id, step };
      push("genie", `Order update · ${ORDER_STEPS[step]}.`);
    }
    setOrder(prev => prev?.id === id ? { ...prev, step } : prev);
  }
  async function refreshOrder() {
    const id = order?.id;
    if (!id) return;
    try {
      const o = await json("/api/tools/track_order", token, { order_id: id });
      applyStatus(id, o.status);
    } catch {}
  }
  useEffect(() => {
    if (!order || order.step === 4 || order.step === -1) return;
    const id = order.id;
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    async function connect() {
      let delay = 1000;
      while (!controller.signal.aborted) {
        try {
          const response = await fetch(
            `/api/order-events?order_id=${encodeURIComponent(id)}`,
            { headers: { authorization: `Bearer ${token}` }, signal: controller.signal },
          );
          if (!response.ok || !response.body) throw Error("Order tracking unavailable");
          setTrackingConnected(true);
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          try {
            while (!controller.signal.aborted) {
              const { done, value } = await reader.read();
              buffer += decoder.decode(value, { stream: !done });
              const frames = buffer.split(/\r?\n\r?\n/);
              buffer = frames.pop() ?? "";
              for (const frame of frames) {
                const dataLine = frame.split(/\r?\n/).find(line => line.startsWith("data:"));
                if (!dataLine) continue;
                const data = JSON.parse(dataLine.slice(5).trim());
                if (data.order_id !== id) continue;
                delay = 1000;
                applyStatus(id, data.status);
                if (data.status === "DELIVERED" || data.status === "CANCELLED") return;
              }
              if (done) break;
            }
          } finally { reader.releaseLock(); }
        } catch {
          if (controller.signal.aborted) return;
        } finally { setTrackingConnected(false); }
        if (controller.signal.aborted) return;
        await new Promise<void>(resolve => { retryTimer = setTimeout(resolve, delay); });
        delay = Math.min(delay * 2, 15000);
      }
    }
    void connect();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
      setTrackingConnected(false);
    };
  }, [order?.id, token]);
  async function edit(name: string, args: unknown) {
    try { const view = await json("/api/tools/" + name, token, args); setCart(cartLines(view)); setCheckoutOpen(false); }
    catch (e) { push("genie", (e as Error).message, { error: true }); }
  }
  return {
    ready, error, prefs, city, cart, totals, messages, suggestions, thinking, activeTools, failNext, menuLoading,
    checkoutOpen, approvalRequired, placing, order, trackingConnected, send, setFailNext, openCheckout, confirmOrder,
    cancelCheckout: () => { setCheckoutOpen(false); push("genie", "Checkout cancelled. Your cart is unchanged."); },
    retry: () => { if (lastText.current) void send(lastText.current); },
    newChat: () => { lastReplyKind.current = ""; setMessages([]); setSuggestions(["spicy food under 300", "find a Jain lunch"]); },
    add: (dishId: string) => { void edit("add_to_cart", { dish_id: dishId, quantity: 1 }); },
    setQty: (dishId: string, qty: number) => { void edit("update_cart", { dish_id: dishId, quantity: Math.max(0, qty) }); },
    clearCart: () => { void (async () => { for (const l of cart) await edit("update_cart", { dish_id: l.dishId, quantity: 0 }); })(); },
    setCity: (cityId: string) => { setMenuLoading(true); change({ ...current.current, cityId }); setMessages([]); setTimeout(() => setMenuLoading(false), 700); },
    setDiet: (diet: Prefs["diet"]) => change({ ...current.current, diet }),
    setBudget: (budget: number) => change({ ...current.current, budget }, true),
    toggleAllergen: (a: Allergen) => change({ ...current.current, allergens: current.current.allergens.includes(a) ? current.current.allergens.filter(x => x !== a) : [...current.current.allergens, a] }),
    advanceOrder: () => { void refreshOrder(); }, dismissOrder: () => setOrder(null),
  };
}
export type Genie = ReturnType<typeof useGenie>;
