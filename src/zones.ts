import type { Trip, Transfer } from "./domain.ts";

import { zones } from "./cities-time.ts";
export { zones };
import { rules } from "./zone-rules.ts";
const minute = 60000,
  day = 1440 * minute;
const formats = new Map<string, Intl.DateTimeFormat>();
export function calendar(date: string, offset: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + offset * day)
    .toISOString()
    .slice(0, 10);
}
function wall(instant: number, zone: string) {
  const table = rules.tables[zone],
    at = instant / minute;
  if (table && at >= rules.start && at < rules.end) {
    let lo = 0,
      hi = table.length;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (table[mid][0] <= at) lo = mid;
      else hi = mid;
    }
    return instant + table[lo][1] * minute;
  }
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formats.set(zone, format);
  }
  const parts = Object.fromEntries(
    format.formatToParts(instant).map((p) => [p.type, Number(p.value)]),
  );
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
}
export function endpoint(instant: number, zone: string) {
  const local = wall(instant, zone);
  return {
    instant,
    zone,
    date: new Date(local).toISOString().slice(0, 10),
    minutes: ((Math.floor(local / minute) % 1440) + 1440) % 1440,
    offset: (local - instant) / minute,
  };
}
export type Endpoint = ReturnType<typeof endpoint>;
export function resolveLocal(date: string, minutes: number, zone: string) {
  const wanted = Date.parse(date + "T00:00:00Z") + minutes * minute;
  // Offsets on both sides of a transition give zero, one or two verified instants.
  const offsets = new Set(
    [-day, 0, day].map(
      (delta) => wall(wanted + delta, zone) - (wanted + delta),
    ),
  );
  return [...offsets]
    .map((offset) => wanted - offset)
    .filter((ms) => wall(ms, zone) === wanted)
    .sort((a, b) => a - b);
}
export function timing(t: Trip, i: number) {
  const leg = t.days[i].transfer!;
  const from = t.days[i - 1].city ?? t.slug,
    to = t.days[i].city ?? t.slug;
  const modern = t.clock === "iana" || t.clock === "converted";
  const scheduled = calendar(t.date, i);
  const departDate = calendar(t.date, i + (modern && leg.previous ? -1 : 0));
  const origin = zones[from],
    destination = zones[to];
  const legacyEnd = leg.start + leg.duration;
  const base = { modern, scheduled, departDate, from, to, origin, destination };
  const none = {
    ...base,
    departure: null,
    arrival: null,
    choices: [] as Endpoint[],
    arrivalMinute: null as number | null,
    dayChange: 0,
  };
  if (!modern)
    return {
      ...none,
      status: "legacy" as const,
      arrivalMinute: legacyEnd,
      dayChange: Math.floor(legacyEnd / 1440),
    };
  try {
    const choices = resolveLocal(departDate, leg.start, origin).map((ms) =>
      endpoint(ms, origin),
    );
    if (!choices.length) return { ...none, status: "gap" as const };
    const departure =
      choices.length === 1
        ? choices[0]
        : choices.find((c) => c.instant === leg.occurrence);
    if (!departure) return { ...none, choices, status: "repeat" as const };
    const arrival = endpoint(
      departure.instant + leg.duration * minute,
      destination,
    );
    const dayChange = (Date.parse(arrival.date) - Date.parse(departDate)) / day;
    const arrivalMinute =
      arrival.minutes +
      (Date.parse(arrival.date) - Date.parse(scheduled)) / minute;
    return {
      ...base,
      departure,
      arrival,
      choices,
      status: "ok" as const,
      arrivalMinute,
      dayChange,
    };
  } catch {
    return { ...none, status: "unsupported" as const };
  }
}
export function readyAt(t: Trip, i: number) {
  if (!t.days[i].transfer) return 0;
  const a = timing(t, i).arrivalMinute;
  return a === null || a < 0 || a >= 1440 ? 0 : a;
}
export function issues(t: Trip, i: number) {
  const d = t.days[i],
    leg = d.transfer!;
  const info = timing(t, i);
  const end = info.arrivalMinute;
  const previous = info.modern && leg.previous;
  const priorArrival =
    info.departure && t.days[i - 1]?.transfer ? timing(t, i - 1).arrival : null;
  const transferConflict = !!(
    priorArrival &&
    info.departure &&
    priorArrival.instant > info.departure.instant
  );
  const first = d.stops.reduce((min, o) => Math.min(min, o.start), 1440);
  const uncertainVisit =
    !!info.arrival &&
    first < 1440 &&
    resolveLocal(info.scheduled, first, info.destination).length !== 1;
  const departureConflict = t.days[i - 1].stops.some(
    (o) => o.start + o.duration > leg.start + (previous ? 0 : 1440),
  );
  const wrongDay = end !== null && (end >= 1440 || end < 0);
  const visitConflict = end !== null && d.stops.some((s) => s.start < end);
  const fixedConflict =
    end !== null && d.stops.some((s) => s.fixed && s.start < end);
  return {
    info,
    wrongDay,
    departureConflict,
    visitConflict,
    fixedConflict,
    transferConflict,
    uncertainVisit,
    any:
      end === null ||
      wrongDay ||
      departureConflict ||
      visitConflict ||
      transferConflict ||
      uncertainVisit,
  };
}
export function validLegOptions(leg: Transfer) {
  return (
    (leg.previous === undefined || typeof leg.previous === "boolean") &&
    (leg.occurrence === undefined ||
      (Number.isSafeInteger(leg.occurrence) &&
        Math.abs(leg.occurrence) <= 8.64e15))
  );
}
