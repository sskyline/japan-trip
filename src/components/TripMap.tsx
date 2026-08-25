"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, MapMouseEvent } from "maplibre-gl";
import bbox from "@turf/bbox";
import { Layers } from "lucide-react";
import {
  KIND_META,
  MODE_META,
  dayPlaces,
  dayRoutes,
  places,
  placeById,
  routes,
  trip,
  type Kind,
  type Mode,
} from "@/lib/data";
import { cn } from "@/lib/cn";
import type { Sel } from "./TripApp";

const BASEMAPS = {
  positron: { label: "素色", url: "https://tiles.openfreemap.org/styles/positron" },
  liberty: { label: "丰富", url: "https://tiles.openfreemap.org/styles/liberty" },
} as const;

type BasemapId = keyof typeof BASEMAPS;

// Turbopack rewrites import.meta.url, so MapLibre's default worker-URL
// resolution yields "" and the worker never starts. Point it at the vendored
// worker in public/ (worker + shared chunk must stay in sync with the
// installed maplibre-gl version).
maplibregl.setWorkerUrl(
  `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/vendor/maplibre-gl-worker.mjs`
);

const SOLID_MODES: Mode[] = ["shinkansen", "express", "rail", "bus", "tour"];
const ALL_MODES = Object.keys(MODE_META) as Mode[];
const ALL_KINDS = Object.keys(KIND_META) as Kind[];

const MODE_ORDER: Mode[] = ["flight", "shinkansen", "express", "rail", "bus", "tour", "walk"];
const KIND_ORDER: Kind[] = ["sight", "food", "lodging", "station", "airport", "viewpoint", "nature"];

const INTERACTIVE_LAYERS = ["places-circle", "routes-solid", "routes-flight", "routes-walk"];

function lineWidth(base: number): maplibregl.ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    4,
    base * 0.55,
    10,
    base,
    14,
    base * 1.4,
  ] as unknown as maplibregl.ExpressionSpecification;
}

const MODE_COLOR_EXPR = [
  "match",
  ["get", "mode"],
  ...ALL_MODES.flatMap((m) => [m, MODE_META[m].color]),
  "#666666",
] as unknown as maplibregl.ExpressionSpecification;

const KIND_COLOR_EXPR = [
  "match",
  ["get", "kind"],
  ...ALL_KINDS.flatMap((k) => [k, KIND_META[k].color]),
  "#888888",
] as unknown as maplibregl.ExpressionSpecification;

const MODE_WIDTH: Record<Mode, number> = {
  shinkansen: 4.2,
  express: 3.6,
  rail: 3.2,
  tour: 3.4,
  bus: 2.8,
  flight: 2.2,
  walk: 2.4,
};

// A paint value may hold only one zoom-based subexpression, so per-mode widths
// go in the interpolate stop outputs instead of nesting lineWidth() in a match.
function solidModeWidth(scale: number): maplibregl.ExpressionSpecification {
  return [
    "match",
    ["get", "mode"],
    ...SOLID_MODES.flatMap((mo) => [mo, MODE_WIDTH[mo] * scale]),
    3 * scale,
  ] as unknown as maplibregl.ExpressionSpecification;
}

const SOLID_LINE_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  4,
  solidModeWidth(0.55),
  10,
  solidModeWidth(1),
  14,
  solidModeWidth(1.4),
] as unknown as maplibregl.ExpressionSpecification;

// helpers to resolve timeline entry -> geo refs
function entryRoute(entryId: string | undefined): string | null {
  if (!entryId) return null;
  for (const d of trip.days) {
    const e = d.entries.find((x) => x.id === entryId);
    if (e) return e.routeId ?? null;
  }
  return null;
}
function entryPlaces(entryId: string | undefined): string[] {
  if (!entryId) return [];
  for (const d of trip.days) {
    const e = d.entries.find((x) => x.id === entryId);
    if (e) return e.placeIds ?? [];
  }
  return [];
}

interface TripMapProps {
  day: number | null;
  sel: Sel;
  hov: Sel;
  onSelect: (s: Sel) => void;
  onHover: (s: Sel) => void;
}

export default function TripMap({ day, sel, hov, onSelect, onHover }: TripMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const readyRef = useRef(false);
  const hoverFeatRef = useRef<{ source: string; id: string } | null>(null);
  const reducedMotionRef = useRef(false);
  const prevSelPlacesRef = useRef<string[]>([]);
  const prevHovFeatRef = useRef<{ source: string; id: string } | null>(null);

  const [failed, setFailed] = useState(false);
  const [basemap, setBasemap] = useState<BasemapId>("positron");
  const [legendOpen, setLegendOpen] = useState(false);
  const [modesOn, setModesOn] = useState<Mode[]>(ALL_MODES);
  const [kindsOn, setKindsOn] = useState<Kind[]>(ALL_KINDS);

  const applyFilters = useCallback(
    (m: MLMap, d: number | null, modes: Mode[], kinds: Kind[], selNow: Sel) => {
      const dayRoute: maplibregl.FilterSpecification =
        d === null
          ? (["!=", ["get", "mode"], "flight"] as unknown as maplibregl.FilterSpecification)
          : (["==", ["get", "day"], d] as unknown as maplibregl.FilterSpecification);
      const modeFilter = [
        "in",
        ["get", "mode"],
        ["literal", modes],
      ] as unknown as maplibregl.FilterSpecification;

      const perMode = (extra: maplibregl.FilterSpecification) =>
        ["all", dayRoute, modeFilter, extra] as unknown as maplibregl.FilterSpecification;

      if (m.getLayer("routes-casing")) m.setFilter("routes-casing", perMode(["has", "mode"]));
      if (m.getLayer("routes-solid"))
        m.setFilter(
          "routes-solid",
          perMode([
            "in",
            ["get", "mode"],
            ["literal", SOLID_MODES],
          ] as unknown as maplibregl.FilterSpecification)
        );
      if (m.getLayer("routes-flight"))
        m.setFilter("routes-flight", perMode(["==", ["get", "mode"], "flight"]));
      if (m.getLayer("routes-walk")) m.setFilter("routes-walk", perMode(["==", ["get", "mode"], "walk"]));
      if (m.getLayer("route-labels"))
        m.setFilter(
          "route-labels",
          perMode([
            "in",
            ["get", "mode"],
            ["literal", ["flight", "shinkansen", "express"]],
          ] as unknown as maplibregl.FilterSpecification)
        );

      const dayPlace: maplibregl.FilterSpecification =
        d === null
          ? (["!=", ["get", "id"], "pek"] as unknown as maplibregl.FilterSpecification)
          : ([
              "in",
              ["literal", d],
              ["get", "days"],
            ] as unknown as maplibregl.FilterSpecification);
      const kindFilter = [
        "in",
        ["get", "kind"],
        ["literal", kinds],
      ] as unknown as maplibregl.FilterSpecification;
      const placeFilter = ["all", dayPlace, kindFilter] as unknown as maplibregl.FilterSpecification;
      if (m.getLayer("places-circle")) m.setFilter("places-circle", placeFilter);
      if (m.getLayer("places-label")) m.setFilter("places-label", placeFilter);

      // selection highlight follows current filters
      if (m.getLayer("route-selected")) {
        const selId =
          selNow?.kind === "route" ? selNow.id : selNow?.kind === "entry" ? entryRoute(selNow.id) : null;
        m.setFilter(
          "route-selected",
          ["all", dayRoute, modeFilter, ["==", ["get", "id"], selId ?? "__none__"]] as unknown as maplibregl.FilterSpecification
        );
      }
    },
    []
  );

  const fitDay = useCallback((m: MLMap, d: number | null, animate = true) => {
    const rf = dayRoutes(d);
    const pf = dayPlaces(d);
    const features = [...rf, ...pf];
    if (!features.length) return;
    const b = bbox({ type: "FeatureCollection", features } as GeoJSON.FeatureCollection);
    const w = m.getContainer().clientWidth;
    const pad = w < 1024 ? 36 : 64;
    const duration = reducedMotionRef.current || !animate ? 0 : 700;
    m.fitBounds(
      [
        [b[0], b[1]],
        [b[2], b[3]],
      ],
      { padding: pad, duration, maxZoom: 13.5 }
    );
  }, []);

  const addTripData = useCallback((m: MLMap) => {
    m.addSource("routes", {
      type: "geojson",
      data: routes as unknown as GeoJSON.FeatureCollection,
      promoteId: "id",
    });
    m.addSource("places", {
      type: "geojson",
      data: places as unknown as GeoJSON.FeatureCollection,
      promoteId: "id",
    });

    m.addLayer({
      id: "route-selected",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "id"], "__none__"],
      paint: {
        "line-color": "#2a2d33",
        "line-opacity": 0.3,
        "line-width": lineWidth(8),
      },
      layout: { "line-cap": "round", "line-join": "round" },
    });
    m.addLayer({
      id: "routes-casing",
      type: "line",
      source: "routes",
      paint: { "line-color": "#ffffff", "line-opacity": 0.85, "line-width": lineWidth(5.4) },
      layout: { "line-cap": "round", "line-join": "round" },
    });
    m.addLayer({
      id: "routes-solid",
      type: "line",
      source: "routes",
      filter: ["in", ["get", "mode"], ["literal", SOLID_MODES]],
      paint: {
        "line-color": MODE_COLOR_EXPR,
        "line-width": SOLID_LINE_WIDTH,
      },
      layout: { "line-cap": "round", "line-join": "round" },
    });
    m.addLayer({
      id: "routes-flight",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "mode"], "flight"],
      paint: {
        "line-color": MODE_META.flight.color,
        "line-width": lineWidth(MODE_WIDTH.flight),
        "line-dasharray": [3, 2.4],
      },
    });
    m.addLayer({
      id: "routes-walk",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "mode"], "walk"],
      paint: {
        "line-color": MODE_META.walk.color,
        "line-width": lineWidth(MODE_WIDTH.walk),
        "line-dasharray": [0.7, 1.9],
      },
      layout: { "line-cap": "round" },
    });
    m.addLayer({
      id: "places-circle",
      type: "circle",
      source: "places",
      paint: {
        "circle-color": KIND_COLOR_EXPR,
        "circle-radius": [
          "case",
          ["boolean", ["feature-state", "selected"], false],
          9,
          ["boolean", ["feature-state", "hover"], false],
          8,
          6.5,
        ],
        "circle-opacity": ["case", ["==", ["get", "status"], "candidate"], 0.75, 1],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });
    m.addLayer({
      id: "places-label",
      type: "symbol",
      source: "places",
      layout: {
        "text-field": ["get", "name"],
        "text-size": 11.5,
        "text-offset": [0, 1.05],
        "text-anchor": "top",
        "text-font": ["Noto Sans Regular"],
      },
      paint: {
        "text-color": "#3a3d43",
        "text-halo-color": "#faf7f2",
        "text-halo-width": 1.4,
      },
    });
    m.addLayer({
      id: "route-labels",
      type: "symbol",
      source: "routes",
      filter: ["==", ["get", "id"], "__none__"],
      layout: {
        "symbol-placement": "line",
        "text-field": ["concat", ["get", "from"], " → ", ["get", "to"]],
        "text-size": 11,
        "text-font": ["Noto Sans Regular"],
      },
      paint: {
        "text-color": "#4a4e57",
        "text-halo-color": "#faf7f2",
        "text-halo-width": 1.2,
      },
    });
  }, []);

  // latest-value bridges for maplibre's imperative handlers
  const selectNow = useEffectEvent((s: Sel) => onSelect(s));
  const hoverNow = useEffectEvent((s: Sel) => onHover(s));
  const applyNow = useEffectEvent((m: MLMap) => applyFilters(m, day, modesOn, kindsOn, sel));
  const fitNow = useEffectEvent((m: MLMap, animate: boolean) => fitDay(m, day, animate));
  const reapplyAfterStyleChange = useEffectEvent((m: MLMap) => {
    addTripData(m);
    applyFilters(m, day, modesOn, kindsOn, sel);
    if (sel?.kind === "place") {
      const ids = [sel.id];
      prevSelPlacesRef.current = ids;
      for (const pid of ids) m.setFeatureState({ source: "places", id: pid }, { selected: true });
    } else if (sel?.kind === "entry") {
      const ids = entryPlaces(sel.id);
      prevSelPlacesRef.current = ids;
      for (const pid of ids) m.setFeatureState({ source: "places", id: pid }, { selected: true });
    }
  });

  // ---- init once ----
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    reducedMotionRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let m: MLMap;
    try {
      m = new maplibregl.Map({
        container: containerRef.current,
        style: BASEMAPS.positron.url,
        center: [136.2, 35.6],
        zoom: 5,
        cooperativeGestures: true,
        attributionControl: { compact: true },
        // Without this the canvas reads back blank, so users (and QA) can't
        // screenshot or print the map.
        canvasContextAttributes: { preserveDrawingBuffer: true },
      });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    mapRef.current = m;
    // Dev-only handle so QA can drive the map from the browser console.
    if (process.env.NODE_ENV === "development") {
      (window as unknown as { __tripmap?: MLMap }).__tripmap = m;
    }
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    m.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

    const clearHoverFeat = () => {
      const hf = hoverFeatRef.current;
      if (hf) {
        m.setFeatureState({ source: hf.source, id: hf.id }, { hover: false });
        hoverFeatRef.current = null;
      }
    };

    m.on("load", () => {
      addTripData(m);
      applyNow(m);
      fitNow(m, false);
      readyRef.current = true;
    });

    m.on("click", (e: MapMouseEvent) => {
      const feats = m.queryRenderedFeatures(e.point, {
        layers: INTERACTIVE_LAYERS.filter((l) => m.getLayer(l)),
      });
      popupRef.current?.remove();
      popupRef.current = null;
      if (!feats.length) {
        selectNow(null);
        return;
      }
      const f = feats[0];
      const id = (f.id ?? f.properties?.id) as string;
      if (f.layer.id === "places-circle") {
        selectNow({ kind: "place", id });
        const p = placeById.get(id)?.properties;
        if (p) {
          const el = document.createElement("div");
          if (p.img) {
            const im = document.createElement("img");
            im.src = p.img;
            im.alt = p.name;
            im.className = "popup-img";
            el.appendChild(im);
          }
          const t = document.createElement("div");
          t.className = "popup-title";
          t.textContent = p.name + (p.nameJa ? ` · ${p.nameJa}` : "");
          el.appendChild(t);
          if (p.note) {
            const n = document.createElement("div");
            n.className = "popup-note";
            n.textContent = p.note;
            el.appendChild(n);
          }
          if (p.link) {
            const a = document.createElement("a");
            a.href = p.link;
            a.target = "_blank";
            a.rel = "noreferrer";
            a.textContent = "预订/详情 →";
            el.appendChild(a);
          }
          if (p.img && p.imgCredit) {
            const c = document.createElement("div");
            c.className = "popup-credit";
            const text = `照片 ${p.imgCredit}${p.imgLicense ? ` · ${p.imgLicense}` : ""}`;
            if (p.imgCreditUrl) {
              const a = document.createElement("a");
              a.href = p.imgCreditUrl;
              a.target = "_blank";
              a.rel = "noreferrer";
              a.textContent = text;
              c.appendChild(a);
            } else {
              c.textContent = text;
            }
            el.appendChild(c);
          }
          popupRef.current = new maplibregl.Popup({ closeButton: true, offset: 12, maxWidth: "280px" })
            .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
            .setDOMContent(el)
            .addTo(m);
        }
      } else {
        selectNow({ kind: "route", id });
        const r = routes.features.find((x) => x.properties.id === id)?.properties;
        if (r) {
          const el = document.createElement("div");
          const t = document.createElement("div");
          t.className = "popup-title";
          t.textContent = r.label;
          el.appendChild(t);
          const n = document.createElement("div");
          n.className = "popup-note";
          n.textContent = "示意线 · 非精确走向";
          el.appendChild(n);
          popupRef.current = new maplibregl.Popup({ closeButton: true, offset: 10, maxWidth: "280px" })
            .setLngLat(e.lngLat)
            .setDOMContent(el)
            .addTo(m);
        }
      }
    });

    m.on("mousemove", (e: MapMouseEvent) => {
      const feats = m.queryRenderedFeatures(e.point, {
        layers: INTERACTIVE_LAYERS.filter((l) => m.getLayer(l)),
      });
      m.getCanvas().style.cursor = feats.length ? "pointer" : "";
      clearHoverFeat();
      if (feats.length) {
        const f = feats[0];
        const source = f.layer.id === "places-circle" ? "places" : "routes";
        const id = (f.id ?? f.properties?.id) as string;
        hoverFeatRef.current = { source, id };
        m.setFeatureState({ source, id }, { hover: true });
        hoverNow(source === "places" ? { kind: "place", id } : { kind: "route", id });
      } else {
        hoverNow(null);
      }
    });

    m.on("error", (e) => {
      console.warn("[map]", e.error?.message ?? e);
    });

    return () => {
      readyRef.current = false;
      popupRef.current?.remove();
      m.remove();
      mapRef.current = null;
      if (process.env.NODE_ENV === "development") {
        const w = window as unknown as { __tripmap?: MLMap };
        if (w.__tripmap === m) delete w.__tripmap;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- basemap switch ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    popupRef.current?.remove();
    popupRef.current = null;
    m.setStyle(BASEMAPS[basemap].url);
    m.once("style.load", () => reapplyAfterStyleChange(m));
  }, [basemap]);

  // ---- day / visibility filters + fit ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    popupRef.current?.remove();
    popupRef.current = null;
    applyFilters(m, day, modesOn, kindsOn, sel);
    fitDay(m, day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, modesOn, kindsOn, applyFilters, fitDay]);

  // ---- selection ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;

    if (prevSelPlacesRef.current.length) {
      for (const pid of prevSelPlacesRef.current) {
        m.setFeatureState({ source: "places", id: pid }, { selected: false });
      }
      prevSelPlacesRef.current = [];
    }

    const routeId =
      sel?.kind === "route" ? sel.id : sel?.kind === "entry" ? entryRoute(sel.id) : null;
    const placeIds = sel?.kind === "place" ? [sel.id] : sel?.kind === "entry" ? entryPlaces(sel.id) : [];

    if (routeId && m.getLayer("route-selected")) {
      m.setFilter("route-selected", [
        "all",
        day === null
          ? ["!=", ["get", "mode"], "flight"]
          : ["==", ["get", "day"], day],
        ["==", ["get", "id"], routeId],
      ] as unknown as maplibregl.FilterSpecification);
      const feat = routes.features.find((f) => f.properties.id === routeId);
      if (feat) {
        const b = bbox(feat as unknown as GeoJSON.Feature);
        const duration = reducedMotionRef.current ? 0 : 650;
        m.fitBounds(
          [
            [b[0], b[1]],
            [b[2], b[3]],
          ],
          { padding: m.getContainer().clientWidth < 1024 ? 44 : 90, duration, maxZoom: 13 }
        );
      }
    } else if (placeIds.length) {
      for (const pid of placeIds) {
        m.setFeatureState({ source: "places", id: pid }, { selected: true });
      }
      prevSelPlacesRef.current = placeIds;
      const feats = placeIds
        .map((pid) => placeById.get(pid))
        .filter((f): f is NonNullable<typeof f> => Boolean(f));
      if (feats.length) {
        const duration = reducedMotionRef.current ? 0 : 650;
        if (feats.length === 1) {
          const c = feats[0].geometry.coordinates;
          m.easeTo({ center: c, zoom: Math.max(m.getZoom(), 13), duration });
        } else {
          const b = bbox({
            type: "FeatureCollection",
            features: feats,
          } as unknown as GeoJSON.FeatureCollection);
          m.fitBounds(
            [
              [b[0], b[1]],
              [b[2], b[3]],
            ],
            { padding: m.getContainer().clientWidth < 1024 ? 44 : 90, duration, maxZoom: 13.5 }
          );
        }
      }
    } else if (m.getLayer("route-selected")) {
      m.setFilter("route-selected", ["==", ["get", "id"], "__none__"]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);

  // ---- external hover from timeline ----
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    if (prevHovFeatRef.current) {
      m.setFeatureState(
        { source: prevHovFeatRef.current.source, id: prevHovFeatRef.current.id },
        { hover: false }
      );
      prevHovFeatRef.current = null;
    }
    if (!hov) return;
    if (hov.kind === "place") {
      m.setFeatureState({ source: "places", id: hov.id }, { hover: true });
      prevHovFeatRef.current = { source: "places", id: hov.id };
    } else if (hov.kind === "route") {
      m.setFeatureState({ source: "routes", id: hov.id }, { hover: true });
      prevHovFeatRef.current = { source: "routes", id: hov.id };
    }
  }, [hov]);

  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-paper-deep px-6 text-center">
        <p className="text-sm font-medium">地图初始化失败（WebGL 不可用）</p>
        <p className="text-xs text-ink-soft">行程列表不受影响，可正常浏览全部内容。</p>
      </div>
    );
  }

  const toggleMode = (mo: Mode) =>
    setModesOn((cur) => (cur.includes(mo) ? cur.filter((x) => x !== mo) : [...cur, mo]));
  const toggleKind = (k: Kind) =>
    setKindsOn((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" aria-label="行程地图" role="application" />

      {/* basemap + legend controls */}
      <div className="pointer-events-none absolute left-2 top-2 flex flex-col gap-1.5">
        <div className="pointer-events-auto flex overflow-hidden rounded-lg border border-line bg-paper/95 text-xs shadow-sm">
          {(Object.keys(BASEMAPS) as BasemapId[]).map((b) => (
            <button
              key={b}
              onClick={() => setBasemap(b)}
              className={cn(
                "px-2.5 py-1.5 transition-colors",
                basemap === b ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-deep"
              )}
            >
              {BASEMAPS[b].label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setLegendOpen((v) => !v)}
          className="pointer-events-auto flex w-fit items-center gap-1 rounded-lg border border-line bg-paper/95 px-2.5 py-1.5 text-xs text-ink-soft shadow-sm hover:bg-paper-deep"
          aria-expanded={legendOpen}
        >
          <Layers size={13} /> 图层
        </button>
        {legendOpen && (
          <div className="pointer-events-auto max-w-[240px] rounded-lg border border-line bg-paper/95 p-2.5 shadow-md">
            <p className="mb-1 text-[10px] font-medium text-ink-soft">线路</p>
            <div className="mb-2 flex flex-wrap gap-1">
              {MODE_ORDER.map((mo) => (
                <button
                  key={mo}
                  onClick={() => toggleMode(mo)}
                  className={cn(
                    "flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px]",
                    modesOn.includes(mo) ? "bg-paper" : "opacity-40"
                  )}
                  aria-pressed={modesOn.includes(mo)}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: MODE_META[mo].color }} />
                  {MODE_META[mo].label}
                </button>
              ))}
            </div>
            <p className="mb-1 text-[10px] font-medium text-ink-soft">点位</p>
            <div className="flex flex-wrap gap-1">
              {KIND_ORDER.map((k) => (
                <button
                  key={k}
                  onClick={() => toggleKind(k)}
                  className={cn(
                    "flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px]",
                    kindsOn.includes(k) ? "bg-paper" : "opacity-40"
                  )}
                  aria-pressed={kindsOn.includes(k)}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: KIND_META[k].color }} />
                  {KIND_META[k].label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-6 left-2 rounded-md bg-paper/85 px-2 py-1 text-[10px] text-ink-soft">
        线路均为示意，非精确走向
      </div>
    </div>
  );
}

