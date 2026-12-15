import { type Trip, type Stop, type Transit, town } from "./domain.ts";
import { calendar, resolveLocal, zones } from "./zones.ts";
import { km } from "./route.ts";
import { city } from "./data.ts";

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
  const required = !setting
    ? 0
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
    required,
    available,
    uncertain,
    short: Math.max(0, required - available),
  };
}
export type Segment = ReturnType<typeof section>;
export function neighbors(t: Trip, i: number, proposed: Stop) {
  const sorted = [...t.days[i].stops].sort((a, b) => a.start - b.start);
  const before = sorted.filter((s) => s.start <= proposed.start).at(-1);
  const after = sorted.find((s) => s.start > proposed.start);
  return [
    ...(before ? [section(t, i, before, proposed)] : []),
    ...(after ? [section(t, i, proposed, after)] : []),
  ];
}
