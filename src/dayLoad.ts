import { town, type Trip, type Stop } from "./domain.ts";
import { section } from "./transit.ts";
import { dayBounds } from "./reschedule.ts";
import { inspectDay } from "./flow.ts";
import { issues } from "./zones.ts";

export const defaultLimit = 360;
export function readLimit(value: string | null) {
  const text = value
    ?.trim()
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));
  return text && /^\d{1,4}$/.test(text) && +text > 0 && +text <= 1440
    ? +text
    : null;
}

export function loadFor(t: Trip, i: number) {
  const { stops, transfer } = t.days[i];
  const visits = stops.reduce((n, s) => n + s.duration, 0);
  const gaps = t.transit
    ? stops.reduce(
        (n, s, k) => (k ? n + section(t, i, stops[k - 1], s).required : n),
        0,
      )
    : 0;
  // One allocation per intercity leg, on its itinerary (arrival) day.
  const travel = transfer?.duration ?? 0;
  return {
    count: stops.length,
    visits,
    gaps,
    travel,
    total: visits + gaps + travel,
  };
}

function safeDay(t: Trip, i: number) {
  const bounds = dayBounds(t, i);
  if (bounds.reason) return false;
  for (const j of [i, i + 1]) {
    if (t.days[j]?.transfer && issues(t, j).any) return false;
  }
  return !inspectDay(t, i).some((row) => row.reasons.length > 0);
}

function replace(t: Trip, i: number, stops: Stop[]) {
  const days = t.days.slice();
  days[i] = { ...days[i], stops };
  return { ...t, days };
}

export type Suggestion = {
  from: number;
  to: number;
  original: Stop;
  proposed: Stop;
  result: Trip;
  before: string;
};
type Block =
  "empty" | "light" | "clock" | "locked" | "city" | "capacity" | "schedule";
type Outcome =
  | { reason: Block; proposal?: never }
  | { proposal: Suggestion; reason?: never };

export function balanceDay(t: Trip, from: number, limit: number): Outcome {
  const source = t.days[from];
  if (!source?.stops.length) return { reason: "empty" };
  if (!["iana", "converted"].includes(t.clock ?? ""))
    return { reason: "clock" };
  const loads = t.days.map((_, i) => loadFor(t, i).total);
  if (loads[from] <= limit) return { reason: "light" };
  const flexible = source.stops.filter((s) => !s.fixed && !s.slot && !s.prepId);
  if (source.flex || !flexible.length) return { reason: "locked" };
  const same = t.days
    .map((_, j) => j)
    .filter((j) => j !== from && town(t, j) === town(t, from));
  if (!same.length) return { reason: "city" };
  const targets = same
    .filter(
      (j) => loads[j] < limit && !t.days[j].flex && t.days[j].stops.length < 48,
    )
    .sort(
      (a, b) => loads[a] - loads[b] || Math.abs(a - from) - Math.abs(b - from),
    );
  if (!targets.length) return { reason: "capacity" };
  // Keep all other starts, the visit's duration, and the original local
  // start when possible. Only consider a gap if both neighbours fit.
  const choices = targets.map((to) => ({ to, bounds: dayBounds(t, to) }));
  const order = flexible.slice().sort((a, b) => b.duration - a.duration);
  let enough = false;
  for (const original of order) {
    const removed = replace(
      t,
      from,
      source.stops.filter((s) => s !== original),
    );
    if (!safeDay(removed, from) || loadFor(removed, from).total >= loads[from])
      continue;
    for (const { to, bounds } of choices) {
      const stops = t.days[to].stops;
      if (original.duration + loads[to] > limit) continue;
      enough = true;
      if (bounds.reason || stops.some((s) => s.place === original.place))
        continue;
      const candidates: { k: number; start: number }[] = [];
      for (let k = 0; k <= stops.length; k++) {
        const prev = stops[k - 1],
          next = stops[k];
        const earliest = Math.max(
          420,
          bounds.from,
          prev
            ? prev.start +
                prev.duration +
                section(t, to, prev, original).required
            : 0,
        );
        const latest =
          Math.min(
            1320,
            bounds.to,
            next ? next.start - section(t, to, original, next).required : 1440,
          ) - original.duration;
        if (earliest <= latest)
          candidates.push({
            k,
            start: Math.min(latest, Math.max(earliest, original.start)),
          });
      }
      candidates.sort(
        (a, b) =>
          Math.abs(a.start - original.start) -
          Math.abs(b.start - original.start),
      );
      for (const { k, start } of candidates) {
        const proposed = { ...original, start };
        const after = stops.slice();
        after.splice(k, 0, proposed);
        const result = replace(removed, to, after);
        if (
          loadFor(result, to).total > limit ||
          !safeDay(result, to) ||
          !safeDay(result, from)
        )
          continue;
        delete result.repairBack;
        delete result.moveBack;
        return {
          proposal: {
            from,
            to,
            original,
            proposed,
            result,
            before: JSON.stringify(t),
          },
        };
      }
    }
  }
  return { reason: enough ? "schedule" : "capacity" };
}

export function applyPreview(current: Trip, preview: Suggestion) {
  if (JSON.stringify(current) !== preview.before) return;
  return {
    trip: preview.result,
    undo: { previous: current, after: JSON.stringify(preview.result) },
  };
}

export function undoMove(
  current: Trip,
  undo: { previous: Trip; after: string },
) {
  if (JSON.stringify(current) === undo.after) return undo.previous;
}
