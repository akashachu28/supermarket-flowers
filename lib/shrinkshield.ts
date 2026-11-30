// Shared types, sample data and helpers for the ShrinkShield dashboard.

export type Status = "ok" | "review" | "alert";
export type Light = "ok" | "amber" | "red";
export type Kind = "extra" | "missing" | "drift" | null;

export interface Product {
  id: string;
  name: string;
  g: number; // unit weight in grams
  price: number; // INR
}

export interface CartItem {
  id: string;
  q: number;
}

export interface CartEvent {
  id: number;
  receipt: string;
  min: number; // minutes since midnight
  lane: number;
  items: CartItem[];
  expected: number; // grams, from receipt
  delta: number; // measured - expected, grams
  tare: number; // empty cart weight, grams
  measured: number; // net weight, grams
  resolved: boolean;
}

export interface Config {
  pct: number; // tolerance as % of expected weight
  min: number; // minimum tolerance in grams
}

export const DEFAULT_CONFIG: Config = { pct: 2, min: 40 };

export const LANES = [
  { n: 1, zone: "Main exit" },
  { n: 2, zone: "Fresh and produce" },
  { n: 3, zone: "Dairy and frozen" },
  { n: 4, zone: "Packaged grocery" },
];

export const PRODUCTS: Product[] = [
  { id: "rice", name: "Basmati rice 5 kg", g: 5000, price: 640 },
  { id: "atta", name: "Atta 5 kg", g: 5000, price: 285 },
  { id: "oil", name: "Sunflower oil 1 L", g: 920, price: 165 },
  { id: "milk", name: "Milk 1 L", g: 1030, price: 68 },
  { id: "dal", name: "Toor dal 1 kg", g: 1000, price: 170 },
  { id: "sugar", name: "Sugar 1 kg", g: 1000, price: 48 },
  { id: "tea", name: "Tea 250 g", g: 270, price: 130 },
  { id: "bisc", name: "Biscuits 100 g", g: 115, price: 20 },
  { id: "noodle", name: "Noodles 70 g", g: 78, price: 14 },
  { id: "soap", name: "Soap 100 g", g: 105, price: 42 },
  { id: "shamp", name: "Shampoo 340 ml", g: 380, price: 260 },
  { id: "paste", name: "Toothpaste 150 g", g: 170, price: 95 },
  { id: "det", name: "Detergent 1 kg", g: 1050, price: 210 },
  { id: "eggs", name: "Eggs 12 pack", g: 750, price: 96 },
  { id: "ketch", name: "Tomato ketchup 500 g", g: 540, price: 110 },
  { id: "water", name: "Water 1 L", g: 1020, price: 20 },
  { id: "cola", name: "Cola 2 L", g: 2080, price: 95 },
  { id: "banana", name: "Bananas 1 kg", g: 1000, price: 60 },
  { id: "apple", name: "Apples 1 kg", g: 1000, price: 180 },
  { id: "onion", name: "Onions 1 kg", g: 1000, price: 40 },
  { id: "potato", name: "Potatoes 2 kg", g: 2000, price: 70 },
  { id: "curd", name: "Curd 400 g", g: 420, price: 40 },
  { id: "butter", name: "Butter 100 g", g: 105, price: 58 },
  { id: "paneer", name: "Paneer 200 g", g: 215, price: 90 },
  { id: "bread", name: "Bread 400 g", g: 410, price: 45 },
  { id: "ghee", name: "Ghee 1 L", g: 910, price: 620 },
];

export const PRODUCT_MAP: Record<string, Product> = Object.fromEntries(
  PRODUCTS.map((p) => [p.id, p])
);

/* ---------- random helpers ---------- */

export type Rng = () => number;

/** Deterministic generator so server and client render the same initial data. */
export function createRng(seed: number): Rng {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const pick = <T,>(rnd: Rng, arr: T[]): T => arr[Math.floor(rnd() * arr.length)];

/* ---------- data generation ---------- */

export function createEvent(id: number, min: number, kind: Kind, rnd: Rng): CartEvent {
  const lane = 1 + Math.floor(rnd() * 4);
  const count = 3 + Math.floor(rnd() * 6);
  const used = new Set<string>();
  const items: CartItem[] = [];

  while (items.length < count) {
    const p = pick(rnd, PRODUCTS);
    if (used.has(p.id)) continue;
    used.add(p.id);
    items.push({ id: p.id, q: rnd() < 0.25 ? 2 : 1 });
  }

  const expected = items.reduce((sum, i) => sum + PRODUCT_MAP[i.id].g * i.q, 0);
  let delta = Math.round((rnd() - 0.5) * 70);

  if (kind === "extra") {
    const p = pick(rnd, PRODUCTS.filter((x) => x.g < 2100));
    delta = p.g + Math.round((rnd() - 0.5) * 40);
  } else if (kind === "missing") {
    const it = pick(rnd, items);
    delta = -PRODUCT_MAP[it.id].g + Math.round((rnd() - 0.5) * 40);
  } else if (kind === "drift") {
    delta = (rnd() < 0.5 ? -1 : 1) * (110 + Math.floor(rnd() * 90));
  }

  const tare = 14200 + Math.round((rnd() - 0.5) * 60);

  return {
    id,
    receipt: "R-" + (880000 + Math.floor(rnd() * 99999)),
    min,
    lane,
    items,
    expected,
    delta,
    tare,
    measured: expected + delta,
    resolved: false,
  };
}

export function createInitialEvents(): CartEvent[] {
  const rnd = createRng(11);
  const events: CartEvent[] = [];
  let id = 1040;
  let min = 9 * 60;
  const end = 19 * 60 + 35;
  while (min <= end) {
    const r = rnd();
    const kind: Kind = r < 0.15 ? "extra" : r < 0.22 ? "missing" : r < 0.3 ? "drift" : null;
    events.push(createEvent(id++, min, kind, rnd));
    min += 3 + Math.floor(rnd() * 4);
  }
  return events;
}

/* ---------- derived values ---------- */

export const tolOf = (e: CartEvent, cfg: Config = DEFAULT_CONFIG) =>
  Math.max(cfg.min, (e.expected * cfg.pct) / 100);

export function getStatus(e: CartEvent, cfg: Config = DEFAULT_CONFIG): Status {
  const a = Math.abs(e.delta);
  const t = tolOf(e, cfg);
  if (a <= t) return "ok";
  return a <= t * 2.5 ? "review" : "alert";
}

/** Product whose weight is closest to the difference (if close enough). */
export function findSuspect(e: CartEvent): Product | null {
  const a = Math.abs(e.delta);
  const pool = e.delta > 0 ? PRODUCTS : e.items.map((i) => PRODUCT_MAP[i.id]);
  let best: Product | null = null;
  let bd = Infinity;
  for (const p of pool) {
    const d = Math.abs(p.g - a);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best && bd <= Math.max(60, best.g * 0.08) ? best : null;
}

export interface LaneInfo {
  light: Light;
  last: CartEvent | null;
  count: number;
  alerts: number;
}

export function laneState(
  events: CartEvent[],
  lane: number,
  acked: Record<number, number>
): LaneInfo {
  const ev = events.filter((e) => e.lane === lane);
  if (ev.length === 0) return { light: "ok", last: null, count: 0, alerts: 0 };

  const last = ev.reduce((a, b) => (b.id > a.id ? b : a));
  const s = getStatus(last);
  let light: Light = "ok";
  if (s === "alert" && last.id > (acked[lane] ?? 0)) light = "red";
  else if (s === "review" && last.id > (acked[lane] ?? 0)) light = "amber";

  return {
    light,
    last,
    count: ev.length,
    alerts: ev.filter((e) => getStatus(e) === "alert").length,
  };
}

/* ---------- formatting ---------- */

export const hhmm = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

export const signed = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("en-IN") + " g";

export const kg = (g: number) => (g / 1000).toFixed(2) + " kg";

export const STATUS_LABEL: Record<Status, string> = {
  ok: "Cleared",
  review: "Review",
  alert: "Alert",
};