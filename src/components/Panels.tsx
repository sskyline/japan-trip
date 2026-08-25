"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { CalendarDays, Check, ExternalLink, RotateCcw } from "lucide-react";
import { trip } from "@/lib/data";
import { cn } from "@/lib/cn";

// localStorage-backed checklist, synced via the external-store API
function useStoredChecks(storageKey: string) {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const handler = (e: StorageEvent) => {
        if (e.key === storageKey || e.key === null) onStoreChange();
      };
      window.addEventListener("storage", handler);
      return () => window.removeEventListener("storage", handler);
    },
    [storageKey]
  );
  const getSnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(storageKey) ?? "{}";
    } catch {
      return "{}";
    }
  }, [storageKey]);
  const getServerSnapshot = useCallback(() => "{}", []);

  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const checks = useMemo<Record<string, boolean>>(() => {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }, [raw]);

  const write = useCallback(
    (next: Record<string, boolean>) => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // storage unavailable (private mode) — checklist just won't persist
      }
      // same-tab notification (the storage event only fires across tabs)
      window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
    },
    [storageKey]
  );

  const toggle = useCallback(
    (id: string) => write({ ...checks, [id]: !checks[id] }),
    [checks, write]
  );
  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
  }, [storageKey]);

  return { checks, toggle, reset };
}

export function RestaurantsPanel() {
  return (
    <div>
      <h2 className="font-display text-lg font-semibold">餐厅候选</h2>
      <p className="mt-1 text-xs text-ink-soft">
        全部在京都;地图上前四个京都日(D1–D4)均显示为橙色点位,定下来哪天后可再收敛。
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {trip.restaurants.map((r) => (
          <article key={r.id} className="rounded-xl border border-line bg-paper p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-semibold leading-snug">{r.name}</h3>
              <span className="shrink-0 rounded-full bg-paper-deep px-2 py-0.5 text-[11px] text-ink-soft">
                {r.type}
              </span>
            </div>
            <dl className="mt-2 space-y-1 text-xs leading-relaxed">
              <div className="flex gap-2">
                <dt className="w-12 shrink-0 text-ink-soft">区域</dt>
                <dd>{r.area}</dd>
              </div>
              {r.price !== "—" && (
                <div className="flex gap-2">
                  <dt className="w-12 shrink-0 text-ink-soft">价位</dt>
                  <dd>{r.price}</dd>
                </div>
              )}
              <div className="flex gap-2">
                <dt className="w-12 shrink-0 text-ink-soft">预约</dt>
                <dd className="flex items-start gap-1">
                  <CalendarDays size={13} className="mt-px shrink-0 text-shu" />
                  {r.booking}
                </dd>
              </div>
              {r.note && (
                <div className="flex gap-2">
                  <dt className="w-12 shrink-0 text-ink-soft">备注</dt>
                  <dd className="text-ink-soft">{r.note}</dd>
                </div>
              )}
            </dl>
            {r.link && (
              <a
                href={r.link}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] text-ai hover:bg-paper-deep"
              >
                预订 / 详情 <ExternalLink size={11} />
              </a>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

export function MemosPanel() {
  const { checks, toggle } = useStoredChecks("k3-memos-v1");
  const done = trip.memos.filter((m) => checks[m.id]).length;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold">备忘 · 预约任务</h2>
        <span className="text-xs text-ink-soft">
          已办 {done}/{trip.memos.length}
        </span>
      </div>
      <ul className="mt-4 space-y-2">
        {trip.memos.map((m) => {
          const checked = Boolean(checks[m.id]);
          const spare = m.tag.includes("备用");
          return (
            <li
              key={m.id}
              className={cn(
                "flex items-start gap-3 rounded-xl border bg-paper p-3.5 transition-opacity",
                spare ? "border-dashed border-line" : "border-line",
                checked && "opacity-55"
              )}
            >
              <button
                onClick={() => toggle(m.id)}
                aria-label={checked ? `标记「${m.title}」为未办` : `标记「${m.title}」为已办`}
                aria-pressed={checked}
                className={cn(
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                  checked ? "border-shu bg-shu text-paper" : "border-line hover:border-ink-soft"
                )}
              >
                {checked && <Check size={13} strokeWidth={3} />}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn("text-sm font-medium", checked && "line-through")}>
                    {m.title}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px]",
                      spare ? "bg-paper-deep text-ink-soft" : "bg-shu/10 text-shu"
                    )}
                  >
                    {m.tag}
                  </span>
                  <span className="rounded-full bg-paper-deep px-1.5 py-px text-[10px] text-ink-soft">
                    {m.due}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">{m.detail}</p>
                {m.link && (
                  <a
                    href={m.link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-ai hover:underline"
                  >
                    官网 <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-ink-soft">勾选状态仅保存在本机浏览器。</p>
    </div>
  );
}

export function PackingPanel() {
  const { checks, toggle, reset } = useStoredChecks("k3-packing-v1");
  const all = trip.packing.flatMap((g) => g.items);
  const done = all.filter((it) => checks[it]).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">物品清单</h2>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-soft">
            {done}/{all.length}
          </span>
          <button
            onClick={reset}
            className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] text-ink-soft hover:bg-paper-deep"
          >
            <RotateCcw size={11} /> 重置
          </button>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-deep">
        <div className="h-full rounded-full bg-shu transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {trip.packing.map((g) => (
          <section key={g.group} className="rounded-xl border border-line bg-paper p-3.5">
            <h3 className="text-[13px] font-semibold">{g.group}</h3>
            <ul className="mt-2 space-y-1">
              {g.items.map((it) => {
                const checked = Boolean(checks[it]);
                return (
                  <li key={it}>
                    <button
                      onClick={() => toggle(it)}
                      aria-pressed={checked}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors",
                        checked ? "text-ink-soft line-through" : "hover:bg-paper-deep"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          checked ? "border-shu bg-shu text-paper" : "border-line"
                        )}
                      >
                        {checked && <Check size={11} strokeWidth={3} />}
                      </span>
                      {it}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-ink-soft">勾选状态仅保存在本机浏览器,出发前打包时逐项确认。</p>
    </div>
  );
}
