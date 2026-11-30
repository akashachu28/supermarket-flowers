"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  LANES,
  PRODUCT_MAP,
  STATUS_LABEL,
  createEvent,
  getStatus,
  hhmm,
  kg,
  signed,
  tolOf,
  type CartEvent,
  type Kind,
  type Light,
  type Status,
} from "@/lib/shrinkshield";

/* ------------------------------------------------------------------ */
/* Static history: 30 days of sample carts, generated with a seeded    */
/* random function so the data is the same on every load.              */
/* ------------------------------------------------------------------ */

type LogEvent = CartEvent & { day: number }; // day 0 = today, 1 = yesterday, ...

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildHistory(): LogEvent[] {
  const out: LogEvent[] = [];
  let id = 1000;
  for (let day = 29; day >= 0; day--) {
    const rng = mulberry32(day * 7919 + 17);
    const extraP = 0.1 + rng() * 0.1;
    const missingP = 0.04 + rng() * 0.06;
    const driftP = 0.06 + rng() * 0.04;
    const end = day === 0 ? 19 * 60 + 35 : 19 * 60 + 59;
    let min = 9 * 60 + Math.floor(rng() * 4);
    while (min <= end) {
      const r = rng();
      const kind: Kind =
        r < extraP ? "extra" : r < extraP + missingP ? "missing" : r < extraP + missingP + driftP ? "drift" : null;
      id += 1;
      out.push({ ...createEvent(id, min, kind, rng), day });
      min += 4 + Math.floor(rng() * 6);
    }
  }
  return out;
}

const ALL_EVENTS = buildHistory();

type Range = "today" | "yesterday" | "7d" | "30d";
type Filter = "all" | Status;

const RANGES: { value: Range; label: string; days: number; from: number }[] = [
  { value: "today", label: "Today", days: 1, from: 0 },
  { value: "yesterday", label: "Yesterday", days: 1, from: 1 },
  { value: "7d", label: "Last 7 days", days: 7, from: 0 },
  { value: "30d", label: "Last 30 days", days: 30, from: 0 },
];

const PAGE_SIZE = 60;

/* ------------------------------------------------------------------ */
/* Styling helpers                                                     */
/* ------------------------------------------------------------------ */

const PILL: Record<Status, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  review: "bg-amber-50 text-amber-700 ring-amber-200",
  alert: "bg-red-50 text-red-700 ring-red-200",
};

const PILL_DOT: Record<Status, string> = {
  ok: "bg-emerald-500",
  review: "bg-amber-500",
  alert: "bg-red-500",
};

const DOT: Record<Light, string> = {
  ok: "bg-emerald-400",
  amber: "bg-amber-400",
  red: "bg-red-500",
};

function Pill({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${PILL[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${PILL_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const CartIcon = () => (
  <svg {...iconProps}>
    <circle cx="9" cy="20" r="1.4" />
    <circle cx="18" cy="20" r="1.4" />
    <path d="M2.5 3.5h2.7l2.4 11.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.7l1.9-7.3H6.2" />
  </svg>
);
const CheckIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.3 2.8 2.8L16.3 9.5" />
  </svg>
);
const EyeIcon = () => (
  <svg {...iconProps}>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);
const AlertIcon = () => (
  <svg {...iconProps}>
    <path d="M12 3.5 2.8 19.5h18.4L12 3.5Z" />
    <path d="M12 10v4.2M12 17.2v.1" />
  </svg>
);

type Tone = "slate" | "emerald" | "amber" | "red";

const TONE: Record<Tone, { icon: string; value: string; bar: string; wash: string }> = {
  slate: { icon: "bg-slate-900 text-white", value: "text-slate-900", bar: "bg-slate-900", wash: "from-slate-100" },
  emerald: { icon: "bg-emerald-100 text-emerald-700", value: "text-emerald-700", bar: "bg-emerald-500", wash: "from-emerald-50" },
  amber: { icon: "bg-amber-100 text-amber-700", value: "text-amber-700", bar: "bg-amber-500", wash: "from-amber-50" },
  red: { icon: "bg-red-100 text-red-700", value: "text-red-700", bar: "bg-red-500", wash: "from-red-50" },
};

function Kpi({
  label,
  value,
  sub,
  tone,
  icon,
  share,
}: {
  label: string;
  value: string | number;
  sub: string;
  tone: Tone;
  icon: ReactNode;
  share: number;
}) {
  const t = TONE[tone];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b ${t.wash} to-transparent`} />
      <div className="relative flex items-start justify-between">
        <div>
          <div className="text-sm font-medium text-slate-500">{label}</div>
          <div className={`mt-2 text-4xl font-semibold tabular-nums tracking-tight ${t.value}`}>{value}</div>
        </div>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${t.icon}`}>{icon}</span>
      </div>
      <div className="relative mt-5">
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-700 ${t.bar}`}
            style={{ width: `${Math.max(share, share > 0 ? 3 : 0)}%` }}
          />
        </div>
        <div className="mt-2 text-xs text-slate-500">{sub}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LogsPage() {
  const [range, setRange] = useState<Range>("today");
  const [filter, setFilter] = useState<Filter>("all");
  const [laneFilter, setLaneFilter] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [today, setToday] = useState<Date | null>(null);

  // real dates are filled in after mount so server and client markup match
  useEffect(() => { setTimeout(() => setToday(new Date()), 0); }, []);

  const dateLabel = (offset: number, short = false) => {
    if (!today) return offset === 0 ? "Today" : offset === 1 ? "Yesterday" : `${offset} days ago`;
    if (!short && offset === 0) return "Today";
    if (!short && offset === 1) return "Yesterday";
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  const cfg = RANGES.find((r) => r.value === range)!;
  const hourMode = cfg.days === 1;

  /* events inside the chosen date range */
  const ranged = useMemo(
    () => ALL_EVENTS.filter((e) => e.day >= cfg.from && e.day < cfg.from + cfg.days),
    [cfg.from, cfg.days]
  );

  const counts = useMemo(() => {
    const c = { ok: 0, review: 0, alert: 0 };
    ranged.forEach((e) => {
      c[getStatus(e)]++;
    });
    return { ...c, total: ranged.length };
  }, [ranged]);

  const pct = (n: number) => (counts.total ? Math.round((n / counts.total) * 100) : 0);

  /* per-lane summary for the range */
  const lanes = useMemo(
    () =>
      LANES.map((l) => {
        const evs = ranged.filter((e) => e.lane === l.n);
        let alerts = 0;
        let reviews = 0;
        evs.forEach((e) => {
          const s = getStatus(e);
          if (s === "alert") alerts++;
          if (s === "review") reviews++;
        });
        const rate = evs.length ? (alerts / evs.length) * 100 : 0;
        const light: Light = rate >= 12 ? "red" : rate >= 6 ? "amber" : "ok";
        return { ...l, count: evs.length, alerts, reviews, rate, light };
      }),
    [ranged]
  );

  /* log rows */
  const rows = useMemo(
    () =>
      ranged
        .slice()
        .sort((a, b) => b.id - a.id)
        .filter(
          (e) => (filter === "all" || getStatus(e) === filter) && (!laneFilter || e.lane === laneFilter)
        ),
    [ranged, filter, laneFilter]
  );
  const visible = rows.slice(0, limit);

  const selected =
    rows.find((e) => e.id === selectedId) ?? rows.find((e) => getStatus(e) === "alert") ?? rows[0] ?? null;

  /* chart buckets: hours for one day, days for a week or month */
  const buckets = useMemo(() => {
    if (hourMode) {
      return Array.from({ length: 11 }, (_, i) => {
        const h = 9 + i;
        const d = { key: String(h), label: `${String(h).padStart(2, "0")}:00`, title: `${String(h).padStart(2, "0")}:00`, ok: 0, review: 0, alert: 0 };
        ranged.forEach((e) => {
          if (Math.floor(e.min / 60) === h) d[getStatus(e)]++;
        });
        return d;
      });
    }
    return Array.from({ length: cfg.days }, (_, i) => {
      const day = cfg.days - 1 - i;
      const d = { key: String(day), label: dateLabel(day, true), title: dateLabel(day, true), ok: 0, review: 0, alert: 0 };
      ranged.forEach((e) => {
        if (e.day === day) d[getStatus(e)]++;
      });
      return d;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranged, hourMode, cfg.days, today]);

  const bucketMax = Math.max(4, ...buckets.map((d) => d.ok + d.review + d.alert));
  const peak = buckets.reduce((a, b) => (b.ok + b.review + b.alert > a.ok + a.review + a.alert ? b : a), buckets[0]);
  const peakTotal = peak.ok + peak.review + peak.alert;
  const gridSteps = [1, 0.75, 0.5, 0.25, 0];
  const dense = buckets.length > 12;

  const changeRange = (r: Range) => {
    setRange(r);
    setLimit(PAGE_SIZE);
    setSelectedId(null);
  };
  const changeFilter = (f: Filter) => {
    setFilter(f);
    setLimit(PAGE_SIZE);
  };
  const changeLane = (n: number) => {
    setLaneFilter(n);
    setLimit(PAGE_SIZE);
  };

  const avgPerDay = Math.round(counts.total / cfg.days);

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">All logs</h1>
          <p className="text-sm text-slate-500">Cart weight checks at the exit lanes, over time</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          Date range
          <select
            value={range}
            onChange={(e) => changeRange(e.target.value as Range)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* KPIs */}
      <section aria-label="Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Carts checked"
          value={counts.total}
          sub={hourMode ? cfg.label : `${cfg.label} · about ${avgPerDay} a day`}
          tone="slate"
          icon={<CartIcon />}
          share={100}
        />
        <Kpi label="Cleared" value={counts.ok} sub={`${pct(counts.ok)}% of carts`} tone="emerald" icon={<CheckIcon />} share={pct(counts.ok)} />
        <Kpi
          label="In review"
          value={counts.review}
          sub={`${pct(counts.review)}% · slightly out of tolerance`}
          tone="amber"
          icon={<EyeIcon />}
          share={pct(counts.review)}
        />
        <Kpi label="Alerts" value={counts.alert} sub={`${pct(counts.alert)}% of carts`} tone="red" icon={<AlertIcon />} share={pct(counts.alert)} />
      </section>

      {/* Lanes (glass) */}
      <section
        aria-label="Lane summary"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5"
      >
        <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-sky-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-emerald-400/25 blur-3xl" />

        {/* <div className="relative mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Exit lanes</h2>
          <span className="text-xs text-white/60">{cfg.label}</span>
        </div> */}
        <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {lanes.map((l) => {
            const isRed = l.light === "red";
            const isAmber = l.light === "amber";
            const label = isRed ? "High alerts" : isAmber ? "Some alerts" : "All clear";
            return (
              <div
                key={l.n}
                className="relative overflow-hidden rounded-2xl border border-white/20 bg-white/10 p-4 text-white shadow-xl backdrop-blur-xl"
              >
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/60" />

                <div className="relative flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-semibold">Lane {l.n}</div>
                    <div className="text-xs text-white/60">{l.zone}</div>
                  </div>
                </div>

                <div className="relative mt-5 flex items-end justify-between">
                  <div>
                    <div className="text-3xl font-semibold tabular-nums">{l.count}</div>
                    <div className="text-xs text-white/60">carts checked</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-semibold tabular-nums">{l.alerts}</div>
                    <div className="text-xs text-white/60">alerts</div>
                  </div>
                </div>

                <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${isRed ? "bg-red-400" : isAmber ? "bg-amber-300" : "bg-emerald-300"}`}
                    style={{ width: `${Math.max(l.rate, l.alerts ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {hourMode ? "Carts per hour" : "Carts per day"} · {cfg.label.toLowerCase()}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Busiest {hourMode ? "hour" : "day"}: {peak.title} with {peakTotal} carts
            </p>
          </div>
          <div className="flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Cleared</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Review</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-red-500" />Alert</span>
          </div>
        </div>

        <div role="img" aria-label="Stacked bars of carts by status" className="flex gap-3">
          <div className="relative h-52 w-6 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
            {gridSteps.map((f) => (
              <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
                {Math.round(bucketMax * f)}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative h-52">
              {gridSteps.map((f) => (
                <div
                  key={f}
                  className={`absolute inset-x-0 border-t ${f === 0 ? "border-slate-300" : "border-dashed border-slate-200"}`}
                  style={{ top: `${(1 - f) * 100}%` }}
                />
              ))}

              <div className={`absolute inset-0 flex items-end ${dense ? "gap-1" : "gap-2 sm:gap-3"}`}>
                {buckets.map((d) => {
                  const total = d.ok + d.review + d.alert;
                  const isHover = hoverKey === d.key;
                  return (
                    <div
                      key={d.key}
                      className="relative flex h-full flex-1 items-end justify-center"
                      onMouseEnter={() => setHoverKey(d.key)}
                      onMouseLeave={() => setHoverKey(null)}
                    >
                      {total > 0 && (
                        <div
                          className={`relative flex w-full flex-col-reverse gap-0.5 transition-opacity ${dense ? "max-w-5" : "max-w-12"} ${
                            hoverKey !== null && !isHover ? "opacity-50" : "opacity-100"
                          }`}
                          style={{ height: `${(total / bucketMax) * 100}%` }}
                        >
                          {!dense && (
                            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-medium tabular-nums text-slate-500">
                              {total}
                            </span>
                          )}
                          {d.ok > 0 && (
                            <div
                              className="min-h-[3px] rounded-sm bg-gradient-to-t from-emerald-600 to-emerald-400 first:rounded-b-md"
                              style={{ height: `${(d.ok / total) * 100}%` }}
                            />
                          )}
                          {d.review > 0 && (
                            <div
                              className="min-h-[3px] rounded-sm bg-gradient-to-t from-amber-500 to-amber-300"
                              style={{ height: `${(d.review / total) * 100}%` }}
                            />
                          )}
                          {d.alert > 0 && (
                            <div
                              className="min-h-[3px] rounded-sm bg-gradient-to-t from-red-600 to-red-400 last:rounded-t-md"
                              style={{ height: `${(d.alert / total) * 100}%` }}
                            />
                          )}
                        </div>
                      )}

                      {isHover && (
                        <div className="pointer-events-none absolute bottom-full z-10 mb-6 w-32 rounded-lg bg-slate-900 p-2.5 text-xs text-white shadow-lg">
                          <div className="mb-1 font-medium">{d.title} · {total} carts</div>
                          <div className="flex items-center justify-between text-slate-300">
                            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-emerald-500" />Cleared</span>
                            <span className="tabular-nums">{d.ok}</span>
                          </div>
                          <div className="flex items-center justify-between text-slate-300">
                            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-amber-500" />Review</span>
                            <span className="tabular-nums">{d.review}</span>
                          </div>
                          <div className="flex items-center justify-between text-slate-300">
                            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-red-500" />Alert</span>
                            <span className="tabular-nums">{d.alert}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={`mt-2 flex ${dense ? "gap-1" : "gap-2 sm:gap-3"}`}>
              {buckets.map((d, i) => (
                <div key={d.key} className="min-w-0 flex-1 text-center text-[10px] tabular-nums text-slate-400 sm:text-[11px]">
                  {dense && i % 5 !== 0 && i !== buckets.length - 1 ? "" : (
                    <span className="inline-block whitespace-nowrap">{d.label}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Cart log + detail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4">
            <h2 className="mr-auto text-sm font-semibold text-slate-900">
              Cart log <span className="font-normal text-slate-400">· {rows.length}</span>
            </h2>
            {(["all", "alert", "review", "ok"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => changeFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  filter === f
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f === "all" ? "All" : f === "alert" ? "Alerts" : f === "review" ? "Review" : "Cleared"}
              </button>
            ))}
            <select
              aria-label="Filter by lane"
              value={laneFilter}
              onChange={(e) => changeLane(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            >
              <option value={0}>All lanes</option>
              {LANES.map((l) => (
                <option key={l.n} value={l.n}>
                  Lane {l.n}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-400">
                  <th className="px-4 py-2">{hourMode ? "Time" : "Date · time"}</th>
                  <th className="px-2 py-2">Cart</th>
                  <th className="px-2 py-2">Lane</th>
                  <th className="px-2 py-2 text-right">Expected</th>
                  <th className="px-2 py-2 text-right">Measured</th>
                  <th className="px-2 py-2 text-right">Diff</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                      No carts match these filters.
                    </td>
                  </tr>
                )}
                {visible.map((e) => {
                  const s = getStatus(e);
                  return (
                    <tr
                      key={e.id}
                      tabIndex={0}
                      onClick={() => setSelectedId(e.id)}
                      onKeyDown={(ev) => ev.key === "Enter" && setSelectedId(e.id)}
                      className={`cursor-pointer whitespace-nowrap border-b border-slate-100 tabular-nums hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                        e.id === selected?.id ? "bg-blue-50 hover:bg-blue-50" : ""
                      }`}
                    >
                      <td className="px-4 py-2 text-slate-600">
                        {hourMode ? hhmm(e.min) : `${dateLabel(e.day, true)} · ${hhmm(e.min)}`}
                      </td>
                      <td className="px-2 py-2 font-medium text-slate-900">C-{e.id}</td>
                      <td className="px-2 py-2 text-slate-600">{e.lane}</td>
                      <td className="px-2 py-2 text-right text-slate-600">{kg(e.expected)}</td>
                      <td className="px-2 py-2 text-right text-slate-600">{kg(e.measured)}</td>
                      <td className="px-2 py-2 text-right text-slate-900">{signed(e.delta)}</td>
                      <td className="px-4 py-2">
                        <Pill status={s} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {rows.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
              <span className="tabular-nums">
                Showing {visible.length} of {rows.length} carts
              </span>
              {visible.length < rows.length && (
                <button
                  type="button"
                  onClick={() => setLimit((n) => n + PAGE_SIZE)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  Show more
                </button>
              )}
            </div>
          )}
        </section>

        <section
          aria-live="polite"
          className="self-start overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2"
        >
          {!selected ? (
            <div className="p-5">
              <h2 className="mb-2 text-sm font-semibold text-slate-900">Cart detail</h2>
              <p className="text-sm text-slate-500">
                Select a cart in the log to compare its receipt with the weight.
              </p>
            </div>
          ) : (
            <CartDetail event={selected} when={dateLabel(selected.day)} />
          )}
        </section>
      </div>

      <p className="text-xs text-slate-400">
        All weights and receipts are made-up sample data. Net weight is the weighing machine reading minus the
        empty cart weight.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cart detail                                                         */
/* ------------------------------------------------------------------ */

const BANNER: Record<Status, { wrap: string; text: string; sub: string }> = {
  ok: { wrap: "from-emerald-50 to-white border-emerald-100", text: "text-emerald-700", sub: "Weight matches the receipt" },
  review: { wrap: "from-amber-50 to-white border-amber-100", text: "text-amber-700", sub: "Slightly outside the allowed range" },
  alert: { wrap: "from-red-50 to-white border-red-100", text: "text-red-700", sub: "Well outside the allowed range" },
};

function CartDetail({ event: e, when }: { event: LogEvent; when: string }) {
  const s = getStatus(e);
  const t = tolOf(e);
  const span = t * 5;
  const pos = (v: number) => Math.max(0, Math.min(100, 50 + (v / span) * 50));
  const b = BANNER[s];

  return (
    <>
      <div className={`border-b bg-gradient-to-b p-5 ${b.wrap}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-semibold text-slate-900">Cart C-{e.id}</div>
            <div className="mt-0.5 text-xs text-slate-500">
              Receipt {e.receipt} · Lane {e.lane} · {when}, {hhmm(e.min)}
            </div>
          </div>
          <Pill status={s} />
        </div>
        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <div className={`text-4xl font-semibold tabular-nums tracking-tight ${b.text}`}>{signed(e.delta)}</div>
            <div className="mt-1 text-xs text-slate-500">{b.sub}</div>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div>Allowed</div>
            <div className="text-sm font-medium tabular-nums text-slate-900">± {Math.round(t)} g</div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5 p-5">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
          <div className="bg-white px-4 py-3">
            <div className="text-xs text-slate-500">Expected from receipt</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{kg(e.expected)}</div>
          </div>
          <div className="bg-white px-4 py-3">
            <div className="text-xs text-slate-500">Measured net weight</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{kg(e.measured)}</div>
          </div>
        </div>

        <div aria-label="Difference against tolerance band">
          <div className="mb-2 text-xs font-medium text-slate-500">Difference against allowed range</div>
          <div className="relative h-8">
            <div className="absolute inset-x-0 top-3 h-2 rounded-full bg-red-100" />
            <div
              className="absolute top-3 h-2 bg-amber-100"
              style={{ left: `${pos(-t * 2.5)}%`, width: `${pos(t * 2.5) - pos(-t * 2.5)}%` }}
            />
            <div
              className="absolute top-3 h-2 rounded-full bg-emerald-200 outline outline-1 outline-emerald-500"
              style={{ left: `${pos(-t)}%`, width: `${pos(t) - pos(-t)}%` }}
            />
            <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
            <div
              className="absolute top-1 h-6 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white transition-all duration-500"
              style={{ left: `${pos(e.delta)}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-400">
            <span>−{Math.round(span)} g</span>
            <span>0</span>
            <span>+{Math.round(span)} g</span>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-xs font-medium text-slate-500">Receipt items</div>
            <div className="text-xs tabular-nums text-slate-400">{e.items.length} lines</div>
          </div>
          <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50">
                <tr className="text-left text-xs font-medium text-slate-500">
                  <th className="px-3 py-2">Item</th>
                  <th className="px-2 py-2 text-right">Qty</th>
                  <th className="px-2 py-2 text-right">Unit</th>
                  <th className="px-3 py-2 text-right">Line</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {e.items.map((i) => {
                  const p = PRODUCT_MAP[i.id];
                  const line = p.g * i.q;
                  const share = e.expected ? (line / e.expected) * 100 : 0;
                  return (
                    <tr key={i.id} className="border-t border-slate-100">
                      <td className="px-3 py-2">
                        <div className="text-slate-900">{p.name}</div>
                        <div className="mt-1 h-1 w-full max-w-[120px] overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-slate-400" style={{ width: `${share}%` }} />
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right text-slate-600">{i.q}</td>
                      <td className="px-2 py-2 text-right text-slate-600">{p.g} g</td>
                      <td className="px-3 py-2 text-right text-slate-600">{line} g</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-slate-200 bg-slate-50 font-medium">
                  <td className="px-3 py-2" colSpan={3}>
                    Total expected
                  </td>
                  <td className="px-3 py-2 text-right">{e.expected} g</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}