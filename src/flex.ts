import { cost, type Trip, type Flex, type Stop } from "./domain.ts";
import { booked, unchanged, unschedule } from "./reschedule.ts";
import { conflicts } from "./route.ts";
import { issues } from "./zones.ts";
export const minutes = (a: Stop[]) => a.reduce((s, o) => s + o.duration, 0);
export const tickets = (a: Stop[], party: number) =>
  a.reduce((s, o) => s + o.price * party, 0);
export const retained = (f: Flex) =>
  f.source.filter((_, k) => !f.deferred.includes(k));
const same = (a: Stop[], b: Stop[]) =>
  a.length === b.length &&
  a.every(
    (s, i) =>
      s.slot?.id === b[i].slot?.id &&
      s.slot?.k === b[i].slot?.k &&
      s.place === b[i].place &&
      s.start === b[i].start &&
      s.duration === b[i].duration &&
      s.price === b[i].price &&
      !!s.fixed === !!b[i].fixed,
  );
export const current = (f: Flex, a: Stop[]) =>
  same(f.applied ? retained(f) : f.source, a);
export function proposal(
  t: Trip,
  i: number,
  mode: Flex["mode"],
  limit: number,
) {
  const d = t.days[i],
    source = d.stops;
  const weight = (o: Stop) =>
    mode === "time" ? o.duration : o.price * t.party;
  const base = mode === "time" ? 0 : cost(t, i) - tickets(source, t.party);
  const floor = source.reduce(
    (s, o) => s + (o.fixed || o.slot ? weight(o) : 0),
    base,
  );
  let remaining = source.reduce((s, o) => s + weight(o), base);
  if (!source.length) return { error: "empty" as const };
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 999999999999)
    return { error: "limit" as const };
  if (limit < floor) return { error: "fixed" as const, floor };
  if (remaining <= limit) return { error: "fits" as const };
  const deferred: number[] = [];
  const candidates = source
    .map((o, k) => ({ k, w: weight(o) }))
    .filter(({ k, w }) => !source[k].fixed && !source[k].slot && w > 0)
    .sort((a, b) => b.w - a.w || b.k - a.k);
  for (const { k, w } of candidates) {
    if (remaining <= limit) break;
    remaining -= w;
    deferred.push(k);
  }
  const flex: Flex = {
    mode,
    limit,
    source: structuredClone(source),
    deferred: deferred.sort((a, b) => a - b),
    applied: false,
  };
  const stops = retained(flex);
  const preview = {
    ...t,
    days: t.days.map((x, j) => (i === j ? { ...x, stops } : x)),
  };
  if (
    stops.some(
      (s, k) => s.start + s.duration > 1440 || conflicts(preview, i, k),
    ) ||
    (d.transfer && issues(preview, i).any) ||
    (t.days[i + 1]?.transfer && issues(preview, i + 1).departureConflict)
  )
    return { error: "conflict" as const };
  return { flex };
}
export function applyFlex(
  t: Trip,
  i: number,
  mode: Flex["mode"],
  limit: number,
  apply: boolean,
) {
  const day = t.days[i];
  if (day.flex?.applied || (day.flex && !current(day.flex, day.stops)))
    return false;
  const { flex } = proposal(t, i, mode, limit);
  if (!flex) return false;
  day.flex = { ...flex, applied: apply };
  if (apply) day.stops = structuredClone(retained(flex));
  return true;
}
export function undoFlex(t: Trip, i: number) {
  const d = t.days[i],
    f = d.flex;
  if (!f?.applied || !current(f, d.stops)) return false;
  if (f.deferred.some((k) => !unchanged(t, f, k))) return false;
  for (const k of f.deferred) if (booked(t, f, k)) unschedule(t, i, k);
  delete f.queueId;
  d.stops = structuredClone(f.source);
  f.applied = false;
  return true;
}
