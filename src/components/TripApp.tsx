"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { CalendarDays, ClipboardList, Luggage, UtensilsCrossed } from "lucide-react";
import { trip } from "@/lib/data";
import { cn } from "@/lib/cn";
import Timeline from "./Timeline";
import { MemosPanel, PackingPanel, RestaurantsPanel } from "./Panels";

const TripMap = dynamic(() => import("./TripMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-paper-deep text-sm text-ink-soft">
      地图加载中…
    </div>
  ),
});

export type Sel =
  | { kind: "entry"; id: string }
  | { kind: "place"; id: string }
  | { kind: "route"; id: string }
  | null;

const TABS = [
  { id: "itinerary", label: "行程", icon: CalendarDays },
  { id: "food", label: "餐厅", icon: UtensilsCrossed },
  { id: "memos", label: "备忘", icon: ClipboardList },
  { id: "packing", label: "物品", icon: Luggage },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function TripApp() {
  const [tab, setTab] = useState<TabId>("itinerary");
  const [day, setDay] = useState<number | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [hov, setHov] = useState<Sel>(null);

  const entryIndex = useMemo(() => {
    const m = new Map<string, { dayId: number }>();
    for (const d of trip.days) for (const e of d.entries) m.set(e.id, { dayId: d.id });
    return m;
  }, []);

  // The header wraps to 2-3 rows on narrow screens, so sticky offsets for the
  // map and day pills track its real height instead of a fixed 52px.
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    const el = headerRef.current;
    if (!root || !el) return;
    const set = () => root.style.setProperty("--hh", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSelect = (next: Sel) => {
    setSel(next);
    if (next?.kind === "entry") {
      const d = entryIndex.get(next.id)?.dayId;
      if (d && d !== day) setDay(d);
    }
  };

  const handleDay = (d: number | null) => {
    setDay(d);
    setSel(null);
  };

  return (
    <div ref={rootRef} className="flex min-h-screen flex-col" style={{ "--hh": "52px" } as CSSProperties}>
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-lg font-semibold tracking-wide">
              京都 · 东京 七日
            </h1>
            <span className="text-xs text-ink-soft">
              {trip.meta.subtitle} · 2026.11.25 – 12.1
            </span>
          </div>
          <div className="hidden items-center gap-2 text-[11px] text-ink-soft md:flex">
            {trip.meta.flights.map((f) => (
              <span key={f.no} className="rounded-full border border-line bg-paper-deep px-2 py-0.5">
                {f.no} {f.time}
              </span>
            ))}
          </div>
          <nav className="ml-auto flex items-center gap-1" aria-label="板块">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors",
                  tab === id
                    ? "bg-ink text-paper"
                    : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                )}
                aria-current={tab === id ? "page" : undefined}
              >
                <Icon size={14} strokeWidth={2} />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {tab === "itinerary" ? (
        <main className="mx-auto grid w-full max-w-[1600px] flex-1 lg:grid-cols-[minmax(400px,460px)_1fr]">
          <div className="sticky top-[var(--hh)] z-20 h-[38vh] border-b border-line lg:order-2 lg:h-[calc(100vh-var(--hh))] lg:border-b-0 lg:border-l">
            <TripMap day={day} sel={sel} hov={hov} onSelect={handleSelect} onHover={setHov} />
          </div>
          <aside className="lg:order-1 lg:h-[calc(100vh-52px)] lg:overflow-y-auto">
            <Timeline
              day={day}
              onDayChange={handleDay}
              sel={sel}
              hov={hov}
              onSelect={handleSelect}
              onHover={setHov}
            />
          </aside>
        </main>
      ) : (
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
          {tab === "food" && <RestaurantsPanel />}
          {tab === "memos" && <MemosPanel />}
          {tab === "packing" && <PackingPanel />}
        </main>
      )}

      <footer className="border-t border-line px-4 py-3 text-center text-[11px] text-ink-soft">
        {trip.meta.plan} · 数据来源 {trip.meta.source} · 地图 © OpenFreeMap / OpenStreetMap /
        OpenMapTiles · 线路均为示意
      </footer>
    </div>
  );
}
