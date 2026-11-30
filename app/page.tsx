"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LANES,
  PRODUCT_MAP,
  STATUS_LABEL,
  createEvent,
  createInitialEvents,
  findSuspect,
  getStatus,
  hhmm,
  kg,
  laneState,
  signed,
  tolOf,
  type CartEvent,
  type Kind,
  type Light,
  type Status,
} from "@/lib/shrinkshield";

type Filter = "all" | Status;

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

/* ---------- small inline icons ---------- */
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

/* ---------- KPI card (solid, data) ---------- */
type Tone = "slate" | "emerald" | "amber" | "red";

const TONE: Record<Tone, { icon: string; value: string; bar: string; wash: string }> = {
  slate: {
    icon: "bg-slate-900 text-white",
    value: "text-slate-900",
    bar: "bg-slate-900",
    wash: "from-slate-100",
  },
  emerald: {
    icon: "bg-emerald-100 text-emerald-700",
    value: "text-emerald-700",
    bar: "bg-emerald-500",
    wash: "from-emerald-50",
  },
  amber: {
    icon: "bg-amber-100 text-amber-700",
    value: "text-amber-700",
    bar: "bg-amber-500",
    wash: "from-amber-50",
  },
  red: {
    icon: "bg-red-100 text-red-700",
    value: "text-red-700",
    bar: "bg-red-500",
    wash: "from-red-50",
  },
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
  share: number; // 0-100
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

export default function LiveDashboardPage() {
  const [events, setEvents] = useState<CartEvent[]>(() => createInitialEvents());
  const [clock, setClock] = useState(19 * 60 + 35);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [laneFilter, setLaneFilter] = useState(0);
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const [acked, setAcked] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const first = createInitialEvents()
      .sort((a, b) => b.id - a.id)
      .find((e) => getStatus(e) === "alert");
    return first ? first.id : null;
  });
  const clockRef = useRef(clock);

  /* live feed: a new cart every 6 seconds */
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      let next = clockRef.current + 1 + Math.floor(Math.random() * 2);
      if (next >= 20 * 60) next = 19 * 60 + 59;
      clockRef.current = next;
      setClock(next);

      const r = Math.random();
      const kind: Kind = r < 0.15 ? "extra" : r < 0.22 ? "missing" : r < 0.3 ? "drift" : null;
      setEvents((prev) => {
        const id = Math.max(...prev.map((e) => e.id)) + 1;
        return [...prev, createEvent(id, next, kind, Math.random)];
      });
    }, 6000);
    return () => clearInterval(timer);
  }, [paused]);

  /* derived data */
  const counts = useMemo(() => {
    const c = { ok: 0, review: 0, alert: 0 };
    let loss = 0;
    events.forEach((e) => {
      const s = getStatus(e);
      c[s]++;
      if (s !== "ok" && e.delta > 0) {
        const p = findSuspect(e);
        if (p) loss += p.price;
      }
    });
    return { ...c, loss, total: events.length };
  }, [events]);

  const lanes = useMemo(
    () => LANES.map((l: { n: number; zone: string }) => ({ ...l, info: laneState(events, l.n, acked) })),
    [events, acked]
  );
  const redLanes = lanes.filter((l) => l.info.light === "red");

  const rows = useMemo(
    () =>
      events
        .slice()
        .sort((a, b) => b.id - a.id)
        .filter(
          (e) => (filter === "all" || getStatus(e) === filter) && (!laneFilter || e.lane === laneFilter)
        ),
    [events, filter, laneFilter]
  );

  const selected = events.find((e) => e.id === selectedId) ?? null;

  const hourly = useMemo(() => {
    const hours = Array.from({ length: 11 }, (_, i) => 9 + i);
    return hours.map((h) => {
      const d = { h, ok: 0, review: 0, alert: 0 };
      events.forEach((e) => {
        if (Math.floor(e.min / 60) === h) d[getStatus(e)]++;
      });
      return d;
    });
  }, [events]);
  const hourMax = Math.max(4, ...hourly.map((d) => d.ok + d.review + d.alert));
  const peak = hourly.reduce((a, b) => (b.ok + b.review + b.alert > a.ok + a.review + a.alert ? b : a), hourly[0]);
  const peakTotal = peak.ok + peak.review + peak.alert;
  const currentHour = Math.floor(clock / 60);

  const clearLight = (lane: number) => {
    const maxId = Math.max(0, ...events.filter((e) => e.lane === lane).map((e) => e.id));
    setAcked((a) => ({ ...a, [lane]: maxId }));
  };

  const toggleResolved = (id: number) =>
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, resolved: !e.resolved } : e)));

  const pct = (n: number) => (counts.total ? Math.round((n / counts.total) * 100) : 0);

  const gridSteps = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Live dashboard</h1>
          <p className="text-sm text-slate-500">Cart weight checks at the exit lanes</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-600 shadow-sm">
            <span className="relative flex h-2 w-2">
              {!paused && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${paused ? "bg-slate-300" : "bg-emerald-500"}`} />
            </span>
            {paused ? "Paused" : "Live"} · {hhmm(clock)}
          </span>
          {/* <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {paused ? "Resume live feed" : "Pause live feed"}
          </button> */}
        </div>
      </div>

      {/* Alert banner */}
      {redLanes.length > 0 && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-100">
            <AlertIcon />
          </span>
          <span>
            Alert at {redLanes.map((l) => `Lane ${l.n}`).join(", ")}. Red light is on at the lane. A staff member
            should check the cart.
          </span>
        </div>
      )}

      {/* KPIs */}
      <section aria-label="Today's summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Carts checked"
          value={counts.total}
          sub="since 09:00"
          tone="slate"
          icon={<CartIcon />}
          share={100}
        />
        <Kpi
          label="Cleared"
          value={counts.ok}
          sub={`${pct(counts.ok)}% of carts`}
          tone="emerald"
          icon={<CheckIcon />}
          share={pct(counts.ok)}
        />
        <Kpi
          label="In review"
          value={counts.review}
          sub={`${pct(counts.review)}% · slightly out of tolerance`}
          tone="amber"
          icon={<EyeIcon />}
          share={pct(counts.review)}
        />
        <Kpi
          label="Alerts"
          value={counts.alert}
          sub={`${pct(counts.alert)}% of carts`}
          tone="red"
          icon={<AlertIcon />}
          share={pct(counts.alert)}
        />
      </section>

      {/* Lanes (glass) */}
      <section
        aria-label="Lane status"
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5"
      >
        {/* colour blobs give the glass something to blur */}
        <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-sky-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-emerald-400/25 blur-3xl" />

        {/* <div className="relative mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Exit lanes</h2>
          <span className="text-xs text-white/60">{LANES.length} lanes monitored</span>
        </div> */}

        <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {lanes.map(({ n, zone, info }) => {
            const isRed = info.light === "red";
            const isAmber = info.light === "amber";
            const label = isRed ? "Red light on" : isAmber ? "Needs review" : "All clear";
            const alertShare = info.count ? Math.round((info.alerts / info.count) * 100) : 0;
            return (
              <div
                key={n}
                className={`relative overflow-hidden rounded-2xl border p-4 text-white shadow-xl backdrop-blur-xl ${
                  isRed
                    ? "border-red-300/50 bg-red-500/15 shadow-red-900/30"
                    : isAmber
                    ? "border-amber-200/40 bg-white/10"
                    : "border-white/20 bg-white/10"
                }`}
              >
                {/* glass sheen */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/60" />

                <div className="relative flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-semibold">Lane {n}</div>
                    <div className="text-xs text-white/60">{zone}</div>
                  </div>
                  <span className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium backdrop-blur">
                    <span className="relative flex h-2.5 w-2.5">
                      {isRed && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75 motion-reduce:animate-none" />
                      )}
                      <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${DOT[info.light]}`} />
                    </span>
                    {label}
                  </span>
                </div>

                <div className="relative mt-5 flex items-end justify-between">
                  <div>
                    <div className="text-3xl font-semibold tabular-nums">{info.count}</div>
                    <div className="text-xs text-white/60">carts checked</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-semibold tabular-nums">{info.alerts}</div>
                    <div className="text-xs text-white/60">alerts</div>
                  </div>
                </div>

                <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${isRed ? "bg-red-400" : isAmber ? "bg-amber-300" : "bg-emerald-300"}`}
                    style={{ width: `${Math.max(alertShare, info.alerts ? 4 : 0)}%` }}
                  />
                </div>

                <div className="relative mt-3 flex items-center justify-between gap-2 text-xs tabular-nums text-white/70">
                  <span>
                    {info.last ? `Last cart ${hhmm(info.last.min)} · ${signed(info.last.delta)}` : "No carts yet"}
                  </span>
                  {info.light !== "ok" && (
                    <button
                      type="button"
                      onClick={() => clearLight(n)}
                      className="rounded-md border border-white/30 bg-white/15 px-2.5 py-1 text-xs font-medium text-white backdrop-blur hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Clear light
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cart log + detail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4">
            <h2 className="mr-auto text-sm font-semibold text-slate-900">Cart log</h2>
            {(["all", "alert", "review", "ok"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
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
              onChange={(e) => setLaneFilter(Number(e.target.value))}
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
                  <th className="px-4 py-2">Time</th>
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
                {rows.map((e) => {
                  const s = getStatus(e);
                  return (
                    <tr
                      key={e.id}
                      tabIndex={0}
                      onClick={() => setSelectedId(e.id)}
                      onKeyDown={(ev) => ev.key === "Enter" && setSelectedId(e.id)}
                      className={`cursor-pointer whitespace-nowrap border-b border-slate-100 tabular-nums hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                        e.id === selectedId ? "bg-blue-50 hover:bg-blue-50" : ""
                      }`}
                    >
                      <td className="px-4 py-2 text-slate-600">{hhmm(e.min)}</td>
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
            <CartDetail event={selected} onToggle={() => toggleResolved(selected.id)} />
          )}
        </section>
      </div>

      {/* Hourly chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Carts per hour today</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Busiest hour: {String(peak.h).padStart(2, "0")}:00 with {peakTotal} carts
            </p>
          </div>
          <div className="flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Cleared
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Review
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-sm bg-red-500" />
              Alert
            </span>
          </div>
        </div>

        <div role="img" aria-label="Stacked bars of carts per hour by status" className="flex gap-3">
          {/* y-axis labels */}
          <div className="relative h-52 w-6 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
            {gridSteps.map((f) => (
              <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
                {Math.round(hourMax * f)}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative h-52">
              {/* gridlines */}
              {gridSteps.map((f) => (
                <div
                  key={f}
                  className={`absolute inset-x-0 border-t ${f === 0 ? "border-slate-300" : "border-dashed border-slate-200"}`}
                  style={{ top: `${(1 - f) * 100}%` }}
                />
              ))}

              {/* bars */}
              <div className="absolute inset-0 flex items-end gap-2 sm:gap-3">
                {hourly.map((d) => {
                  const total = d.ok + d.review + d.alert;
                  const isNow = d.h === currentHour;
                  const isHover = hoverHour === d.h;
                  return (
                    <div
                      key={d.h}
                      className="relative flex h-full flex-1 items-end justify-center"
                      onMouseEnter={() => setHoverHour(d.h)}
                      onMouseLeave={() => setHoverHour(null)}
                    >
                      {isNow && <div className="absolute inset-y-0 inset-x-0 rounded-md bg-blue-50/70" />}
                      {total > 0 && (
                        <div
                          className={`relative flex w-full max-w-12 flex-col-reverse gap-0.5 transition-opacity ${
                            hoverHour !== null && !isHover ? "opacity-50" : "opacity-100"
                          }`}
                          style={{ height: `${(total / hourMax) * 100}%` }}
                        >
                          <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-medium tabular-nums text-slate-500">
                            {total}
                          </span>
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

                      {/* tooltip */}
                      {isHover && (
                        <div className="pointer-events-none absolute bottom-full z-10 mb-6 w-32 rounded-lg bg-slate-900 p-2.5 text-xs text-white shadow-lg">
                          <div className="mb-1 font-medium">{String(d.h).padStart(2, "0")}:00 · {total} carts</div>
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

            <div className="mt-2 flex gap-2 sm:gap-3">
              {hourly.map((d) => (
                <div
                  key={d.h}
                  className={`flex-1 text-center text-[11px] tabular-nums ${
                    d.h === currentHour ? "font-semibold text-blue-600" : "text-slate-400"
                  }`}
                >
                  {String(d.h).padStart(2, "0")}:00
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <p className="text-xs text-slate-400">
        All weights and receipts are made-up sample data. Net weight is the weighing machine reading minus the
        empty cart weight.
      </p>
    </div>
  );
}

const BANNER: Record<Status, { wrap: string; text: string; sub: string }> = {
  ok: { wrap: "from-emerald-50 to-white border-emerald-100", text: "text-emerald-700", sub: "Weight matches the receipt" },
  review: { wrap: "from-amber-50 to-white border-amber-100", text: "text-amber-700", sub: "Slightly outside the allowed range" },
  alert: { wrap: "from-red-50 to-white border-red-100", text: "text-red-700", sub: "Well outside the allowed range" },
};

function CartDetail({ event: e, onToggle }: { event: CartEvent; onToggle: () => void }) {
  const s = getStatus(e);
  const t = tolOf(e);
  const span = t * 5;
  const pos = (v: number) => Math.max(0, Math.min(100, 50 + (v / span) * 50));
  const b = BANNER[s];

  return (
    <>
      {/* header */}
      <div className={`border-b bg-gradient-to-b p-5 ${b.wrap}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-semibold text-slate-900">Cart C-{e.id}</div>
            <div className="mt-0.5 text-xs text-slate-500">
              Receipt {e.receipt} · Lane {e.lane} · {hhmm(e.min)}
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
        {/* expected vs measured */}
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

        {/* tolerance gauge */}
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

        {/* receipt items */}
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
                        {/* <div className="mt-1 h-1 w-full max-w-[120px] overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-slate-400" style={{ width: `${share}%` }} />
                        </div> */}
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