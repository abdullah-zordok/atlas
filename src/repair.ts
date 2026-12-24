import { type Trip, type Stop, town } from "./domain.ts";
import { section } from "./transit.ts";
import { dayBounds } from "./reschedule.ts";
import { calendar, resolveLocal, zones } from "./zones.ts";

export type RepairBack = { i: number; starts: number[]; after: string };
export const repairKey = (t: Trip, i: number) =>
  JSON.stringify([
    t.id,
    i,
    t.date,
    t.clock,
    t.transit,
    t.days.map((d, k) => [
      town(t, k),
      d.transfer,
      k === i || k === i - 1 ? d.stops : null,
      k === i ? d.flex : null,
    ]),
  ]);
type Obstacle = "fixed" | "linked" | "clock" | "arrival" | "departure" | "end";
// `first` keeps every earlier visit untouched and starts moving from there.
export function repairPlan(t: Trip, i: number, first = 0) {
  const d = t.days[i];
  if (!t.transit || !d?.stops.length) return { state: "none" } as const;
  const before = d.stops,
    after: Stop[] = [];
  const block = (index: number, reason: Obstacle, at?: number) => ({
    state: "blocked" as const,
    index,
    reason,
    at,
  });
  let cursor = 0;
  try {
    const { from, to, reason, arrivalInstant, departureInstant } = dayBounds(
      t,
      i,
    );
    if (reason === "clock") return block(0, "clock");
    if (from >= to) return block(0, "arrival", from);
    const date = calendar(t.date, i),
      zone = zones[town(t, i)];
    for (const [k, s] of before.entries()) {
      cursor = k;
      if (k < first) {
        after.push(s);
        continue;
      }
      const prev = after.at(-1);
      const minimum = prev
        ? prev.start + prev.duration + section(t, i, prev, s).required
        : from;
      const earliest = Math.max(s.start, minimum);
      let candidate: Stop | undefined;
      for (let start = earliest; start + s.duration <= to; start++) {
        const begin = resolveLocal(date, start, zone),
          end = resolveLocal(date, start + s.duration, zone);
        if (
          begin.length !== 1 ||
          end.length !== 1 ||
          end[0] - begin[0] !== s.duration * 60000
        )
          continue;
        if (arrivalInstant !== undefined && begin[0] < arrivalInstant) continue;
        if (departureInstant !== undefined && end[0] > departureInstant) break;
        const trial = { ...s, start };
        if (prev) {
          const gap = section(t, i, prev, trial);
          if (gap.short || gap.uncertain) continue;
        }
        candidate = trial;
        break;
      }
      if ((s.fixed || s.slot) && candidate?.start !== s.start)
        return block(k, s.slot ? "linked" : "fixed", candidate?.start);
      if (!candidate)
        return block(
          k,
          earliest + s.duration > to ? (to < 1440 ? "departure" : "end") : "clock",
          to,
        );
      after.push(candidate);
    }
  } catch {
    return block(cursor, "clock");
  }
  const delays = after.map((s, k) => s.start - before[k].start);
  if (!delays.some(Boolean)) return { state: "none" } as const;
  const finish = (a: Stop[]) => Math.max(...a.map((v) => v.start + v.duration));
  return {
    state: "ready",
    before,
    after,
    delays,
    total: delays.reduce((a, b) => a + b, 0),
    beforeEnd: finish(before),
    afterEnd: finish(after),
  } as const;
}
export function applyRepair(
  t: Trip,
  i: number,
  expected: string,
  first = 0,
) {
  if (expected !== repairKey(t, i)) return false;
  const plan = repairPlan(t, i, first);
  if (plan.state !== "ready") return false;
  const starts = plan.before.map((s) => s.start);
  t.days[i].stops = plan.after;
  t.repairBack = { i, starts, after: repairKey(t, i) };
  return true;
}
export function canUndoRepair(t: Trip) {
  const b = t.repairBack;
  if (
    !b ||
    !Number.isInteger(b.i) ||
    !t.days[b.i] ||
    !Array.isArray(b.starts) ||
    b.after !== repairKey(t, b.i)
  )
    return false;
  const current = t.days[b.i].stops;
  return (
    b.starts.length === current.length &&
    b.starts.every(
      (v, k) =>
        Number.isInteger(v) &&
        v >= 0 &&
        v <= current[k].start &&
        (!(current[k].slot || current[k].fixed) || v === current[k].start),
    )
  );
}
export function undoRepair(t: Trip, expected: string) {
  if (!canUndoRepair(t) || t.repairBack!.after !== expected) return false;
  const { i, starts } = t.repairBack!;
  t.days[i].stops.forEach((s, k) => (s.start = starts[k]));
  delete t.repairBack;
  return true;
}
