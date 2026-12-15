import { type Trip, type Flex, type Stop, town, overlap } from "./domain.ts";
import { neighbors, section } from "./transit.ts";
import { calendar, timing, resolveLocal, zones } from "./zones.ts";

export function booked(t: Trip, f: Flex, k: number) {
  if (!f.queueId) return;
  for (const [day, d] of t.days.entries()) {
    const stop = d.stops.find(
      (s) => s.slot?.id === f.queueId && s.slot?.k === k,
    );
    if (stop) return { day, stop };
  }
}
export function unchanged(t: Trip, f: Flex, k: number) {
  const b = booked(t, f, k);
  if (!b) return true;
  const { day, stop: s } = b,
    o = f.source[k];
  return (
    !s.fixed &&
    s.start === s.slot!.start &&
    s.price === o.price &&
    s.duration === o.duration &&
    s.slot!.date === calendar(t.date, day)
  );
}
export function unschedule(t: Trip, i: number, k: number) {
  const f = t.days[i].flex;
  if (!f?.applied || !unchanged(t, f, k)) return false;
  const b = booked(t, f, k);
  if (!b) return false;
  const a = t.days[b.day].stops;
  a.splice(a.indexOf(b.stop), 1);
  return true;
}
export function discardCopy(t: Trip, i: number) {
  const id = t.days[i].flex?.queueId;
  if (id)
    for (const d of t.days)
      for (const s of d.stops) if (s.slot?.id === id) delete s.slot;
  delete t.days[i].flex;
}
export function windowsFor(t: Trip, i: number, k: number, j: number) {
  const f = t.days[i]?.flex,
    d = t.days[j],
    slug = town(t, i),
    zone = zones[slug];
  const date = calendar(t.date, j);
  let from = 0,
    to = 1440;
  let reason = "";
  if (
    !f?.applied ||
    !f.deferred.includes(k) ||
    booked(t, f, k) ||
    !d ||
    i === j ||
    town(t, j) !== slug
  )
    reason = "invalid";
  else if (d.stops.length >= 48) reason = "full";
  else {
    ({ from, to, reason } = dayBounds(t, j));
    if (!reason) {
      let cursor = from,
        gap = 0;
      for (const s of [...d.stops].sort((a, b) => a.start - b.start)) {
        gap = Math.max(gap, Math.min(s.start, to) - cursor);
        cursor = Math.max(cursor, s.start + s.duration);
      }
      if (Math.max(gap, to - cursor) < f.source[k].duration) reason = "packed";
    }
  }
  const source = f?.source[k];
  const duration = source?.duration ?? 0;
  const legs = (start: number) =>
    t.transit && source ? neighbors(t, j, { ...source, start }) : [];
  const check = (start: number) => {
    if (reason) return reason;
    const end = start + duration;
    if (!Number.isInteger(start) || start < 0 || end > 1440) return "bounds";
    if (start < from || end > to) return "transfer";
    if (overlap(d, { ...source!, start })) return "busy";
    const begin = resolveLocal(date, start, zone),
      finish = resolveLocal(date, end, zone);
    if (
      begin.length !== 1 ||
      finish.length !== 1 ||
      finish[0] - begin[0] !== duration * 60000
    )
      return "clock";
    if (t.transit) {
      const sides = legs(start);
      if (sides.some((s) => s.uncertain)) return "clock";
      if (sides.some((s) => s.short)) return "buffer";
    }
    return "";
  };
  let rejected: number | undefined;
  const choices: number[] = [];
  if (!reason) {
    // Keep distinct free periods and also offer later starts in long openings.
    const starts = [
      from,
      420,
      ...d.stops.flatMap((s) => [
        s.start + s.duration,
        ...(t.transit
          ? [
              s.start + s.duration + section(t, j, s, source!).required,
              s.start - duration - section(t, j, source!, s).required,
            ]
          : []),
      ]),
    ].sort((a, b) => a - b);
    for (let at = 420; at + duration <= 1320; at += 15)
      if (!check(at) && (!choices.length || at - choices.at(-1)! >= 120))
        choices.push(at);
    for (const at of starts)
      if (
        at >= 420 &&
        at + duration <= 1320 &&
        !check(at) &&
        choices.every((q) => Math.abs(q - at) >= 30)
      )
        choices.push(at);
    if (t.transit) {
      rejected = starts.find(
        (at) => at >= 420 && at + duration <= 1320 && check(at) === "buffer",
      );
      if (!choices.length)
        for (let at = 420; at + duration <= 1320; at++) {
          const failure = check(at);
          if (!failure) {
            choices.push(at);
            break;
          }
          if (failure === "buffer") rejected ??= at;
        }
    }
    choices.sort((a, b) => a - b);
  }
  return { from, to, reason, choices, check, date, zone, legs, rejected };
}
export function reserve(
  t: Trip,
  i: number,
  k: number,
  j: number,
  start: number,
) {
  if (windowsFor(t, i, k, j).check(start)) return false;
  const f = t.days[i].flex!;
  f.queueId ??= crypto.randomUUID();
  const s = {
    ...f.source[k],
    start,
    slot: { id: f.queueId, k, start, date: calendar(t.date, j) },
  };
  const a = t.days[j].stops;
  const p = a.findIndex((o) => o.start > start);
  a.splice(p < 0 ? a.length : p, 0, s);
  return true;
}

export function dayBounds(t: Trip, j: number) {
  const d = t.days[j],
    slug = town(t, j);
  let from = 0,
    to = 1440,
    reason = "",
    arrivalInstant: number | undefined,
    departureInstant: number | undefined; // An overnight arrival may also constrain the next day in the same city.
  for (let a = j; a >= 0 && town(t, a) === slug; a--) {
    if (t.days[a].transfer) {
      const info = timing(t, a);
      arrivalInstant = info.arrival?.instant;
      const arrival = info.arrivalMinute;
      if (arrival === null) reason = "clock";
      else from = Math.max(0, arrival - 1440 * (j - a));
      break;
    }
  }
  const next = t.days[j + 1]?.transfer;
  if (next) {
    const out = timing(t, j + 1);
    if (out.modern && !out.departure) reason = "clock";
    if (out.modern && next.previous) {
      to = next.start;
      departureInstant = out.departure?.instant;
    }
  }
  if (!d.transfer)
    for (const s of t.days[j - 1]?.stops ?? [])
      from = Math.max(from, s.start + s.duration - 1440);
  if (from >= to) reason = "transfer";
  return { from, to, reason, arrivalInstant, departureInstant };
}
