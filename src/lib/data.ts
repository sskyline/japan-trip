import placesRaw from "@/data/places.json";
import routesRaw from "@/data/routes.json";
import tripRaw from "@/data/trip.json";

export type Mode =
  | "flight"
  | "shinkansen"
  | "express"
  | "rail"
  | "bus"
  | "walk"
  | "tour";

export type Kind =
  | "airport"
  | "station"
  | "sight"
  | "food"
  | "lodging"
  | "viewpoint"
  | "nature";

export interface PlaceProps {
  id: string;
  name: string;
  nameJa?: string;
  kind: Kind;
  days: number[];
  note?: string;
  status?: "candidate" | "booking";
  link?: string;
  approx?: boolean;
  img?: string;
  imgCredit?: string;
  imgLicense?: string;
  imgCreditUrl?: string;
}

export interface RouteProps {
  id: string;
  day: number;
  mode: Mode;
  from: string;
  to: string;
  label: string;
  geometryAccuracy: "exact" | "schematic";
}

export interface PlaceFeature {
  type: "Feature";
  properties: PlaceProps;
  geometry: { type: "Point"; coordinates: [number, number] };
}

export interface RouteFeature {
  type: "Feature";
  properties: RouteProps;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

export interface FeatureCollection<F> {
  type: "FeatureCollection";
  features: F[];
}

export interface DayEntry {
  id: string;
  time?: string;
  kind: "transport" | "sight" | "food" | "checkin" | "note";
  title: string;
  detail?: string;
  routeId?: string;
  placeIds?: string[];
  status?: "candidate" | "booking";
}

export interface TripDay {
  id: number;
  date: string;
  weekday: string;
  title: string;
  base: string;
  summary: string;
  notes: string[];
  entries: DayEntry[];
}

export interface Memo {
  id: string;
  title: string;
  detail: string;
  due: string;
  tag: string;
  link?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  type: string;
  area: string;
  price: string;
  booking: string;
  link?: string;
  note?: string;
}

export const places = placesRaw as unknown as FeatureCollection<PlaceFeature>;
export const routes = routesRaw as unknown as FeatureCollection<RouteFeature>;

// On GitHub Pages the site lives under /japan-trip; image paths in
// places.json stay root-relative and get prefixed once here.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (BASE) {
  for (const f of places.features) {
    const p = f.properties;
    if (p.img) p.img = BASE + p.img;
  }
}

export const trip = tripRaw as unknown as {
  meta: {
    title: string;
    subtitle: string;
    startDate: string;
    endDate: string;
    plan: string;
    flights: { no: string; route: string; time: string; price: string }[];
    source: string;
  };
  days: TripDay[];
  memos: Memo[];
  restaurants: Restaurant[];
  packing: { group: string; items: string[] }[];
};

export const placeById = new Map(places.features.map((f) => [f.properties.id, f]));
export const routeById = new Map(routes.features.map((f) => [f.properties.id, f]));

export const MODE_META: Record<Mode, { label: string; color: string }> = {
  flight: { label: "航班", color: "#8b93b8" },
  shinkansen: { label: "新干线", color: "#c93b2a" },
  express: { label: "特急", color: "#7c5cbf" },
  rail: { label: "电车·地铁", color: "#3d6fb4" },
  bus: { label: "巴士", color: "#d99a2b" },
  walk: { label: "步行", color: "#4f9d69" },
  tour: { label: "一日团", color: "#e07b39" },
};

export const KIND_META: Record<Kind, { label: string; color: string }> = {
  sight: { label: "景点", color: "#c93b2a" },
  food: { label: "餐饮", color: "#e07b39" },
  lodging: { label: "住宿", color: "#5b6abf" },
  station: { label: "车站", color: "#64748b" },
  airport: { label: "机场", color: "#2f8fb5" },
  viewpoint: { label: "观景", color: "#0f9d8f" },
  nature: { label: "自然", color: "#4f9d69" },
};

export function dayPlaces(day: number | null): PlaceFeature[] {
  if (day === null) return places.features.filter((f) => f.properties.id !== "pek");
  return places.features.filter((f) => f.properties.days.includes(day));
}

export function dayRoutes(day: number | null): RouteFeature[] {
  if (day === null) return routes.features.filter((f) => f.properties.mode !== "flight");
  return routes.features.filter((f) => f.properties.day === day);
}
