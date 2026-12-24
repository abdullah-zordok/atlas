import {
  type Trip,
  type Stop,
  type Transit,
  type Estimate,
  isEstimate,
  next,
  town,
} from "./domain.ts";
import { calendar, resolveLocal, zones } from "./zones.ts";
import { km } from "./route.ts";
import { city } from "./data.ts";

export type Travel = Exclude<Estimate, "auto">;
// Rules of thumb for a city centre, not routing: streets run longer than the
// straight line, and rides include walking to a stop, waiting or parking.
const pace: Record<Travel, { detour: number; kmh: number; extra: number }> = {
  walk: { detour: 1.3, kmh: 4.8, extra: 0 },
  ride: { detour: 1.3, kmh: 18, extra: 12 },
  drive: { detour: 1.4, kmh: 22, extra: 8 },
};
// Rounded up to five minutes so the number never looks more exact than it is.
export function estimate(dist: number, mode: Travel) {
  if (!dist) return 0;
  const { detour, kmh, extra } = pace[mode];
  return Math.ceil(((dist * detour * 60) / kmh + extra) / 5) * 5;
}
// Automatic: walk up to 20 minutes, otherwise take public transport.
export const travelBy = (dist: number, mode: Estimate): Travel =>
  mode !== "auto" ? mode : estimate(dist, "walk") <= 20 ? "walk" : "ride";

export function setTransit(t: Trip, setting?: Transit) {
  t.priorTransit = t.transit ?? null;
  if (setting) t.transit = { ...setting };
  else delete t.transit;
}
export function undoTransit(t: Trip) {
  if (t.priorTransit === undefined) return;
  if (t.priorTransit) t.transit = t.priorTransit;
  else delete t.transit;
  delete t.priorTransit;
}
export function section(
  t: Trip,
  i: number,
  a: Stop,
  b: Stop,
  setting: Transit | null = t.transit ?? null,
) {
  const slug = town(t, i),
    places = city(slug).places,
    dist = km(places[a.place], places[b.place]);
  const by =
    setting && isEstimate(setting.mode)
      ? travelBy(dist, setting.mode)
      : undefined;
  const required = !setting
    ? 0
    : by
      ? estimate(dist, by)
      : setting.mode === "fixed"
      ? setting.value
      : Math.ceil((dist * 60) / setting.value);
  let available = b.start - a.start - a.duration,
    uncertain = false;
  if (setting) {
    const date = calendar(t.date, i),
      z = zones[slug];
    const left = resolveLocal(date, a.start + a.duration, z),
      right = resolveLocal(date, b.start, z);
    uncertain = left.length !== 1 || right.length !== 1;
    if (!uncertain)
      available = Math.min(available, (right[0] - left[0]) / 60000);
  }
  return {
    a,
    b,
    dist,
    by,
    required,
    available,
    uncertain,
    short: Math.max(0, required - available),
  };
}
export type Segment = ReturnType<typeof section>;
// First start for a visit added after the current last one, travel included.
export function startAfter(t: Trip, i: number, stop: Omit<Stop, "start">) {
  const d = t.days[i],
    usual = next(d);
  const last = d.stops.reduce<Stop | undefined>(
    (a, s) => (!a || s.start + s.duration > a.start + a.duration ? s : a),
    undefined,
  );
  if (!last || !t.transit) return usual;
  const { required } = section(t, i, last, { ...stop, start: usual });
  return Math.min(1439, Math.max(usual, last.start + last.duration + required));
}
export function neighbors(t: Trip, i: number, proposed: Stop) {
  const sorted = [...t.days[i].stops].sort((a, b) => a.start - b.start);
  const before = sorted.filter((s) => s.start <= proposed.start).at(-1);
  const after = sorted.find((s) => s.start > proposed.start);
  return [
    ...(before ? [section(t, i, before, proposed)] : []),
    ...(after ? [section(t, i, proposed, after)] : []),
  ];
}
