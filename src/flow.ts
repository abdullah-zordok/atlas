import { agenda } from "./agenda.ts";
import { town, type Trip } from "./domain.ts";
import { section } from "./transit.ts";
import { dayBounds } from "./reschedule.ts";
import { calendar, endpoint, resolveLocal, zones, issues } from "./zones.ts";

export type Task = {
  id: string;
  trip: string;
  text: string;
  done: boolean;
  link?: string;
  before: number;
  date: string;
  zone: string;
};
export function due(t: Trip, a: Task, entries?: ReturnType<typeof agenda>) {
  if (a.trip !== t.id) return;
  if (a.link) {
    const row = (entries ?? agenda(t, 0)).find(
      (e) => e.k >= 0 && t.days[e.i].stops[e.k].prepId === a.link,
    );
    if (row?.start)
      return endpoint(row.start.instant - a.before * 60000, row.start.zone);
  } else {
    const [date, time] = a.date.split("T");
    if (!time) return;
    const [h, m] = time.split(":").map(Number);
    const at = resolveLocal(date, h * 60 + m, a.zone);
    if (at.length === 1) return endpoint(at[0], a.zone);
  }
}
export function transferAlerts(t: Trip) {
  return t.days.flatMap((day, i) => {
    if (!day.transfer) return [];
    const state = issues(t, i);
    return state.any || state.info.status !== "ok" ? [{ i, ...state }] : [];
  });
}

function liveFloor(date: string, zone: string, now?: number) {
  return now !== undefined && endpoint(now, zone).date === date
    ? Math.ceil(now / 60000) * 60000
    : -Infinity;
}

export function inspectDay(
  t: Trip,
  i: number,
  delay = 0,
  first = 0,
  now?: number,
) {
  const bounds = dayBounds(t, i),
    slug = town(t, i),
    zone = zones[slug],
    date = calendar(t.date, i);
  const carried = bounds.from > 0 ? resolveLocal(date, bounds.from, zone) : [];
  let last = bounds.arrivalInstant;
  if (carried.length === 1) last = Math.max(last ?? -Infinity, carried[0]);
  let wallEnd: number | undefined;
  const live = liveFloor(date, zone, now);
  let invalid =
    !!bounds.reason ||
    (bounds.from > 0 && carried.length !== 1 &&
      (last === undefined || endpoint(last, zone).date !== date)) ||
    !(t.clock === "iana" || t.clock === "converted");
  return t.days[i].stops.map((stop, k) => {
    const prior = t.days[i].stops[k - 1];
    const gap = prior ? section(t, i, prior, stop) : undefined;
    const starts = resolveLocal(date, stop.start, zone),
      ends = resolveLocal(date, stop.start + stop.duration, zone);
    const begin = starts[0],
      end = ends[0];
    invalid ||=
      starts.length !== 1 ||
      ends.length !== 1 ||
      end - begin !== stop.duration * 60000;
    const required = gap?.required ?? 0;
    const actualFloor =
      last === undefined ? -Infinity : last + required * 60000;
    // Match section: both elapsed and local wall minutes must cover the transfer.
    const wallShort =
      wallEnd === undefined ? 0 : wallEnd + required - stop.start;
    const minGap =
      last === undefined
        ? undefined
        : Math.min(
            (begin - actualFloor) / 60000,
            wallEnd === undefined ? Infinity : -wallShort,
          );
    const wallLimited =
      wallEnd !== undefined &&
      -wallShort < (begin - actualFloor) / 60000 &&
      wallShort > 0;
    let floor = actualFloor;
    if (wallLimited) {
      const valid = resolveLocal(date, wallEnd! + required, zone).find(
        (x) => x >= actualFloor,
      );
      if (valid === undefined) invalid = true;
      else floor = valid;
    }
    const at = Math.max(
      k === first ? Math.max(begin, live) + delay * 60000 : begin,
      floor,
    );
    const reasons: string[] = [];
    if (invalid) reasons.push("clock");
    else {
      if (last !== undefined && begin < last)
        reasons.push(prior ? "overlap" : "arrival");
      if (!prior && stop.start < bounds.from && !reasons.length)
        reasons.push("arrival");
      if (required && floor > begin) reasons.push("travel");
      if (at + stop.duration * 60000 > (bounds.departureInstant ?? Infinity))
        reasons.push("departure");
      if (
        !invalid &&
        endpoint(at + stop.duration * 60000, zone).date !== date &&
        endpoint(at + stop.duration * 60000, zone).minutes !== 0
      )
        reasons.push("end");
    }
    const margin = invalid ? undefined : minGap;
    last = at + stop.duration * 60000;
    if (!invalid) {
      const localEnd = endpoint(last, zone);
      wallEnd =
        localEnd.minutes +
        ((Date.parse(localEnd.date) - Date.parse(date)) / 86400000) * 1440;
    }
    return {
      wallLimited,
      stop,
      k,
      reasons,
      required,
      margin,
      begin: invalid ? undefined : begin,
      end: invalid ? undefined : end,
      arrival: invalid ? undefined : endpoint(at, zone),
      late: invalid ? 0 : (at - begin) / 60000,
    };
  });
}
export const version = (t: Trip) =>
  JSON.stringify([
    t.id,
    t.clock,
    t.date,
    t.transit,
    t.days,
    t.party,
    t.currency,
    t.room,
    t.stay,
    t.limit,
  ]);

export function today(t: Trip, now: number, index?: number) {
  const current = t.days.findIndex(
    (d, j) => endpoint(now, zones[town(t, j)]).date === calendar(t.date, j),
  );
  const i =
    index !== undefined && t.days[index]
      ? index
      : current < 0
        ? Math.max(
            0,
            t.days.findIndex((d) => d.stops.length),
          )
        : current;
  const local = endpoint(now, zones[town(t, i)]);
  const date = calendar(t.date, i);
  const live = date === local.date;
  const rows = inspectDay(t, i);
  const first = live
    ? rows.findIndex((r) => r.end === undefined || r.end > now)
    : rows.length
      ? 0
      : -1;
  return { i, date, local, live, first, rows };
}

export type Choice = "defer" | "skip";
export type Receipt = {
  id: string;
  i: number;
  before: Trip["days"][number]["stops"];
  after: string;
};
export function propose(
  t: Trip,
  tasks: Task[],
  i: number,
  first: number,
  delay: number,
  target: number,
  mode: Choice,
  open: number,
  close: number,
  now?: number,
) {
  const day = t.days[i],
    s = day?.stops[target];
  if (
    !s ||
    target < first ||
    first < 0 ||
    ![0, 35].includes(delay) ||
    !Number.isInteger(open) ||
    !Number.isInteger(close) ||
    open >= close ||
    open < 0 ||
    close > 1440
  )
    return;
  if (
    s.fixed ||
    s.slot ||
    day.flex?.applied ||
    !["iana", "converted"].includes(t.clock ?? "")
  )
    return;
  if (
    mode === "skip" &&
    s.prepId &&
    tasks.some((a) => a.trip === t.id && a.link === s.prepId)
  )
    return;
  const bounds = dayBounds(t, i),
    date = calendar(t.date, i),
    zone = zones[town(t, i)];
  if (bounds.reason) return;
  const original = inspectDay(t, i);
  if (original.some((r) => r.begin === undefined)) return;
  const cutoff =
    Math.max(original[first].begin!, liveFloor(date, zone, now)) +
    delay * 60000;
  const order = day.stops.map((_, k) => k).filter((k) => k !== target);
  if (mode === "defer") order.push(target);
  const stops: typeof day.stops = [];
  let ready = bounds.arrivalInstant ?? -Infinity;
  for (const k of order) {
    const item = day.stops[k],
      prev = stops.at(-1);
    const gap = prev ? section(t, i, prev, item).required : 0;
    const min = Math.max(ready + gap * 60000, k >= first ? cutoff : -Infinity);
    const locked = item.fixed || item.slot || k < first;
    let start = Math.max(
      item.start,
      bounds.from,
      k >= first ? open : 0,
      prev ? prev.start + prev.duration + gap : 0,
      k === target ? item.start + 1 : 0,
    );
    const last = Math.min(bounds.to, k >= first ? close : 1440) - item.duration;
    for (; start <= last; start++) {
      if (locked && start !== item.start) return;
      const a = resolveLocal(date, start, zone),
        b = resolveLocal(date, start + item.duration, zone);
      if (
        a.length !== 1 ||
        b.length !== 1 ||
        b[0] - a[0] !== item.duration * 60000 ||
        a[0] < min
      )
        continue;
      if (b[0] > (bounds.departureInstant ?? Infinity)) return;
      ready = b[0];
      stops.push({ ...item, start });
      break;
    }
    if (start > last) return;
  }
  if (JSON.stringify(stops) === JSON.stringify(day.stops)) return;
  const result = structuredClone(t);
  result.days[i].stops = stops;
  delete result.repairBack;
  delete result.moveBack;
  return {
    result,
    order,
    receipt: { id: t.id, i, before: day.stops, after: version(result) },
  };
}
export function restore(t: Trip, receipt: Receipt) {
  if (t.id !== receipt.id || version(t) !== receipt.after || !t.days[receipt.i])
    return;
  const next = structuredClone(t);
  next.days[receipt.i].stops = structuredClone(receipt.before);
  return next;
}
