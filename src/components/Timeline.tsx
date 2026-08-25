"use client";

import {
  BedDouble,
  Bus,
  Footprints,
  Info,
  Landmark,
  Navigation,
  Plane,
  Train,
  TrainFront,
  TramFront,
  UtensilsCrossed,
} from "lucide-react";
import { routeById, trip, type DayEntry, type Mode, type TripDay } from "@/lib/data";
import { cn } from "@/lib/cn";
import type { Sel } from "./TripApp";

const MODE_ICON: Record<Mode, typeof Plane> = {
  flight: Plane,
  shinkansen: TrainFront,
  express: Train,
  rail: TramFront,
  bus: Bus,
  tour: Bus,
  walk: Footprints,
};

function EntryIcon({ entry }: { entry: DayEntry }) {
  if (entry.kind === "transport") {
    const mode = entry.routeId ? routeById.get(entry.routeId)?.properties.mode : undefined;
    const Icon = mode ? MODE_ICON[mode] : Navigation;
    return <Icon size={15} strokeWidth={2} />;
  }
  if (entry.kind === "sight") return <Landmark size={15} strokeWidth={2} />;
  if (entry.kind === "food") return <UtensilsCrossed size={15} strokeWidth={2} />;
  if (entry.kind === "checkin") return <BedDouble size={15} strokeWidth={2} />;
  return <Info size={15} strokeWidth={2} />;
}

function StatusChip({ status }: { status?: DayEntry["status"] }) {
  if (!status) return null;
  return (
    <span
      className={cn(
        "ml-1.5 inline-flex rounded-full border px-1.5 py-px text-[10px] leading-4",
        status === "booking" ? "border-shu/50 text-shu" : "border-line text-ink-soft"
      )}
    >
      {status === "booking" ? "需预约" : "候选"}
    </span>
  );
}

interface TimelineProps {
  day: number | null;
  onDayChange: (d: number | null) => void;
  sel: Sel;
  hov: Sel;
  onSelect: (s: Sel) => void;
  onHover: (s: Sel) => void;
}

export default function Timeline({ day, onDayChange, sel, hov, onSelect, onHover }: TimelineProps) {
  const days = day === null ? trip.days : trip.days.filter((d) => d.id === day);

  return (
    <div className="pb-10">
      {/* day pills */}
      <div className="sticky top-[calc(var(--hh)+38vh)] z-10 -mx-px border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur lg:top-0">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="选择日期">
          <button
            onClick={() => onDayChange(null)}
            className={cn(
              "rounded-full px-3 py-1 text-xs transition-colors",
              day === null ? "bg-shu text-paper" : "border border-line text-ink-soft hover:bg-paper-deep"
            )}
          >
            全程
          </button>
          {trip.days.map((d) => (
            <button
              key={d.id}
              onClick={() => onDayChange(day === d.id ? null : d.id)}
              className={cn(
                "rounded-full px-3 py-1 text-xs transition-colors",
                day === d.id ? "bg-shu text-paper" : "border border-line text-ink-soft hover:bg-paper-deep"
              )}
            >
              D{d.id} {d.date}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
        {days.map((d) => (
          <DayCard key={d.id} d={d} active={day === d.id} sel={sel} hov={hov} onSelect={onSelect} onHover={onHover} onFocusDay={() => onDayChange(d.id)} />
        ))}
      </div>
    </div>
  );
}

function DayCard({
  d,
  active,
  sel,
  hov,
  onSelect,
  onHover,
  onFocusDay,
}: {
  d: TripDay;
  active: boolean;
  sel: Sel;
  hov: Sel;
  onSelect: (s: Sel) => void;
  onHover: (s: Sel) => void;
  onFocusDay: () => void;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border bg-paper transition-shadow",
        active ? "border-shu/40 shadow-[0_2px_16px_rgb(201_59_42/0.08)]" : "border-line"
      )}
    >
      <button onClick={onFocusDay} className="block w-full px-4 pb-2 pt-3.5 text-left">
        <div className="flex items-center gap-2">
          <span className="font-display text-base font-semibold">
            D{d.id} · {d.date} {d.weekday}
          </span>
          <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[10px] text-ink-soft">
            {d.base}
          </span>
        </div>
        <p className="mt-1 text-[13px] font-medium leading-snug">{d.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{d.summary}</p>
      </button>

      {d.notes.length > 0 && (
        <ul className="mx-4 mb-2 space-y-1 rounded-lg bg-paper-deep/70 px-3 py-2">
          {d.notes.map((n, i) => (
            <li key={i} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-soft">
              <Info size={12} className="mt-px shrink-0" />
              {n}
            </li>
          ))}
        </ul>
      )}

      <ol className="px-2 pb-2">
        {d.entries.map((e) => {
          const isSel = sel?.kind === "entry" && sel.id === e.id;
          const isHov =
            (hov?.kind === "route" && hov.id === e.routeId) ||
            (hov?.kind === "place" && e.placeIds?.includes(hov.id));
          const focusable = Boolean(e.routeId || e.placeIds?.length);
          return (
            <li key={e.id}>
              <button
                onClick={() => focusable && onSelect({ kind: "entry", id: e.id })}
                onMouseEnter={() => {
                  if (e.routeId) onHover({ kind: "route", id: e.routeId });
                  else if (e.placeIds?.length) onHover({ kind: "place", id: e.placeIds[0] });
                }}
                onMouseLeave={() => onHover(null)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                  focusable && "cursor-pointer",
                  isSel ? "bg-shu/10 ring-1 ring-shu/40" : isHov ? "bg-paper-deep" : "hover:bg-paper-deep/70"
                )}
              >
                <span className="w-11 shrink-0 pt-0.5 text-right font-mono text-[11px] leading-5 text-ink-soft">
                  {e.time ?? ""}
                </span>
                <span className="mt-0.5 shrink-0 text-ink-soft">
                  <EntryIcon entry={e} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] leading-snug">
                    {e.title}
                    <StatusChip status={e.status} />
                  </span>
                  {e.detail && (
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-soft">
                      {e.detail}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
