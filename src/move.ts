import type { Trip } from "./domain.ts";
import {
  nights,
  inactive,
  validStay,
  readStay,
  type Stay,
  type StaySnapshot,
} from "./lodging.ts";
import { calendar } from "./zones.ts";

export type MoveReceipt = {
  date: string;
  stay?: Stay;
  priorStay?: StaySnapshot;
  scope: string;
};
export const dated = (t: Trip) =>
  !!(t.stay?.periods?.length || t.stay?.weekly?.length);
export const scope = (t: Trip) =>
  JSON.stringify([
    t.id,
    t.date,
    t.room,
    t.stay,
    t.priorStay,
    t.days.map((d) => d.city ?? t.slug),
  ]);
export const validStart = (s: string) =>
  typeof s === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
  s <= "9999-01-01" &&
  Number.isFinite(Date.parse(s)) &&
  calendar(s, 0) === s;
export const offset = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;
export function reviewMove(t: Trip, date: string, shift: boolean) {
  if (!validStart(date) || date === t.date) return { error: "date" } as const;
  const next: Trip = { ...t, ...readStay(t), date };
  delete next.moveBack;
  delete next.priorStay;
  if (shift && next.stay) {
    const step = offset(t.date, date);
    const live = new Set(nights(t).map((v) => v.slug + "/" + v.date));
    const used = new Set<string>();
    for (const p of next.stay.periods ?? []) {
      if (live.has(p.slug + "/" + p.date)) p.date = calendar(p.date, step);
      const key = p.slug + "/" + p.date;
      if (used.has(key))
        return { error: "collision", slug: p.slug, date: p.date } as const;
      used.add(key);
    }
    for (const w of next.stay.weekly ?? []) {
      w.first = calendar(w.first, step);
      w.last = calendar(w.last, step);
    }
    if (!validStay(next)) return { error: "bounds" } as const;
  }
  return { trip: next } as const;
}
export function commitMove(
  t: Trip,
  date: string,
  shift: boolean,
  expected: string,
) {
  if (scope(t) !== expected) return false;
  const result = reviewMove(t, date, shift);
  if (!result.trip) return false;
  const undo = { date: t.date, ...readStay(t), scope: scope(result.trip) };
  t.date = date;
  t.stay = result.trip.stay;
  delete t.priorStay;
  t.moveBack = undo;
  return true;
}
export function canRestore(t: Trip) {
  const b = t.moveBack;
  if (!b || b.scope !== scope(t) || !validStart(b.date)) return false;
  try {
    return validStay({ ...t, stay: b.stay, priorStay: b.priorStay });
  } catch {
    return false;
  }
}
export function restoreMove(t: Trip) {
  if (!canRestore(t)) return false;
  const b = t.moveBack!;
  t.date = b.date;
  t.stay = b.stay;
  t.priorStay = b.priorStay;
  delete t.moveBack;
  return true;
}
export function counts(t: Trip) {
  const rows = nights(t);
  const weekly = rows.filter((v) => v.weekly && !v.override);
  const paused =
    t.stay?.weekly?.filter((w) => !weekly.some((v) => v.slug === w.slug)) ?? [];
  return {
    rows,
    manual: rows.filter((v) => v.override).length,
    weekly: weekly.length,
    paused,
    off: inactive(t),
  };
}
