import { issues, readyAt, validLegOptions } from "./zones.ts";
import {
  overnight,
  readStay,
  validStay,
  type Stay,
  type StaySnapshot,
} from "./lodging.ts";
import { city } from "./data.ts";
export const delta = (from: number, to: number) =>
  ((((to - from + 540) % 360) + 360) % 360) - 180;
export type Stop = {
  prepId?: string;
  slot?: { id: string; k: number; start: number; date: string };
  place: number;
  start: number;
  duration: number;
  price: number;
  fixed?: boolean;
};
export type Transfer = {
  previous?: boolean;
  occurrence?: number;
  start: number;
  duration: number;
  price: number;
};
export type Flex = {
  queueId?: string;
  mode: "time" | "cost";
  limit: number;
  source: Stop[];
  deferred: number[];
  applied: boolean;
};
export type Day = {
  flex?: Flex;
  city?: string;
  transfer?: Transfer;
  stops: Stop[];
  transport: number;
  extra: number;
  label: string;
};
import { validBook, type Book } from "./ledger.ts";
// Estimate modes derive their minutes from each leg and store no number.
export const estimates = ["auto", "walk", "ride", "drive"] as const;
export type Estimate = (typeof estimates)[number];
export type Transit = { mode: "fixed" | "speed" | Estimate; value: number };
export const isEstimate = (mode: Transit["mode"]): mode is Estimate =>
  (estimates as readonly string[]).includes(mode);
const validTransit = (s: Transit) =>
  Number.isFinite(s.value) &&
  (isEstimate(s.mode)
    ? s.value === 0
    : s.mode === "fixed"
    ? num(s.value, 720)
    : s.mode === "speed" &&
      s.value >= 1 &&
      s.value <= 120 &&
      Number.isInteger(s.value * 10));
export type Trip = {
  repairBack?: import("./repair.ts").RepairBack;
  moveBack?: import("./move.ts").MoveReceipt;
  stay?: Stay;
  priorStay?: StaySnapshot;
  transit?: Transit;
  priorTransit?: Transit | null;
  book?: Book;
  clock?: "iana" | "converted" | "legacy";
  id: string;
  name: string;
  slug: string;
  date: string;
  days: Day[];
  party: number;
  room: number;
  limit: number;
  currency: string;
};
export function localDate(offset = 0, date = new Date()) {
  const d = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offset,
    12,
  );
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const day = (): Day => ({
  stops: [],
  transport: 0,
  extra: 0,
  label: "",
});
export const create = (slug: string): Trip => ({
  id: crypto.randomUUID(),
  clock: "iana",
  transit: { mode: "auto", value: 0 },
  slug,
  name: "",
  date: localDate(),
  days: [day(), day()],
  room: 300,
  party: 1,
  limit: 1500,
  currency: "USD",
});
export const cost = (t: Trip, i: number) =>
  overnight(t, i) +
  (t.days[i].transfer?.price ?? 0) +
  t.days[i].transport +
  t.days[i].extra +
  t.party * t.days[i].stops.reduce((a, s) => a + s.price, 0);
export const total = (t: Trip) => t.days.reduce((a, _, i) => a + cost(t, i), 0);
export const next = (d: Day) =>
  Math.min(
    1439,
    Math.max(540, ...d.stops.map((s) => s.start + s.duration + 30)),
  );
export function move(t: Trip, i: number, k: number, j: number) {
  if (
    town(t, i) !== town(t, j) ||
    t.days[i].stops[k].fixed ||
    (t.days[i].stops[k].slot &&
      t.days[i].stops[k].slot!.id === t.days[j].flex?.queueId) ||
    t.days[j].stops.length >= 48 ||
    i === j
  )
    return;
  const [s] = t.days[i].stops.splice(k, 1);
  t.days[j].stops.push({
    ...s,
    start: Math.max(readyAt(t, j), next(t.days[j])),
  });
}
export const overlap = (d: Day, s: Stop) =>
  d.stops.some(
    (o) =>
      s !== o &&
      o.start < s.start + s.duration &&
      s.start < o.start + o.duration,
  );
export const time = (n: number) =>
  [Math.floor(n / 60) % 24, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
const num = (n: number, max = 99999999, min = 0) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const str = (s: string, n = 80) => typeof s === "string" && s.length <= n;
const safeId = (s: string) =>
  typeof s === "string" && /^[a-z0-9-]{1,40}$/.test(s);
function validSlot(s: Stop) {
  const a = s.slot;
  return (
    a === undefined ||
    (!!a &&
      safeId(a.id) &&
      num(a.k, 47) &&
      num(a.start, 1439) &&
      str(a.date, 10) &&
      /^\d{4}-\d{2}-\d{2}$/.test(a.date))
  );
}
function validLinks(t: Trip) {
  const queues = new Map<string, number>(),
    seen = new Set<string>();
  for (const [i, d] of t.days.entries()) {
    const id = d.flex?.queueId;
    if (id === undefined) continue;
    if (!d.flex?.applied || !safeId(id) || queues.has(id)) return false;
    queues.set(id, i);
  }
  for (const [i, d] of t.days.entries())
    for (const s of d.stops) {
      if (!validSlot(s)) return false;
      if (!s.slot) continue;
      const { id, k } = s.slot,
        origin = queues.get(id),
        key = id + ":" + k;
      if (
        origin === undefined ||
        origin === i ||
        town(t, origin) !== town(t, i) ||
        seen.has(key)
      )
        return false;
      const f = t.days[origin].flex!;
      if (!f.deferred.includes(k) || f.source[k].place !== s.place)
        return false;
      seen.add(key);
    }
  return true;
}
function validFlex(f: Flex, places: number) {
  return (
    ["time", "cost"].includes(f.mode) &&
    num(f.limit, 999999999999) &&
    typeof f.applied === "boolean" &&
    Array.isArray(f.source) &&
    num(f.source.length, 48, 1) &&
    f.source.every(
      (s) =>
        validSlot(s) &&
        num(s.place, places - 1) &&
        num(s.start, 1439) &&
        num(s.duration, 1440, 1) &&
        num(s.price) &&
        (s.fixed === undefined || typeof s.fixed === "boolean"),
    ) &&
    Array.isArray(f.deferred) &&
    num(f.deferred.length, f.source.length, 1) &&
    f.deferred.every(
      (id, k) =>
        num(id, f.source.length - 1) &&
        (!k || id > f.deferred[k - 1]) &&
        !f.source[id].fixed &&
        !f.source[id].slot,
    )
  );
}
export function valid(t: Trip) {
  try {
    return !!(
      t &&
      (t.clock === undefined ||
        ["legacy", "converted", "iana"].includes(t.clock)) &&
      str(t.id, 40) &&
      /^[a-z0-9-]+$/.test(t.id) &&
      str(t.name) &&
      city(t.slug) &&
      str(t.date, 10) &&
      t.date <= "9999-01-01" &&
      /^[1-9]\d{3}-\d\d-\d\d$/.test(t.date) &&
      localDate(0, new Date(t.date + "T12:00")) === t.date &&
      num(t.party, 50, 1) &&
      (t.transit === undefined || validTransit(t.transit)) &&
      (t.priorTransit == null || validTransit(t.priorTransit)) &&
      (t.book === undefined || validBook(t.book, t.party)) &&
      ["USD", "SAR", "EUR"].includes(t.currency) &&
      num(t.room) &&
      num(t.limit) &&
      Array.isArray(t.days) &&
      num(t.days.length, 30, 1) &&
      validRoute(t) &&
      validStay(t) &&
      validLinks(t) &&
      t.days.every(
        (d, i) =>
          (d.flex === undefined ||
            validFlex(d.flex, city(town(t, i)).places.length)) &&
          str(d.label) &&
          num(d.transport) &&
          num(d.extra) &&
          Array.isArray(d.stops) &&
          d.stops.length <= 48 &&
          d.stops.every(
            (s) =>
              num(s.place, city(town(t, i)).places.length - 1) &&
              num(s.start, 1439) &&
              num(s.duration, 1440, 1) &&
              num(s.price) &&
              (s.fixed === undefined || typeof s.fixed === "boolean"),
          ),
      )
    );
  } catch {
    return false;
  }
}
export function importTrip(raw: string): Trip {
  const data = JSON.parse(raw);
  if (
    ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(data?.version) ||
    !valid(data.trip) ||
    (data.version >= 3 && data.trip.clock === undefined)
  )
    throw Error();
  const t: Trip = data.trip;
  // Only new trips start with travel checks. A file without them stays off.
  const { transit: _, ...base } = create(t.slug);
  return {
    ...base,
    ...(data.version >= 8
      ? readStay(t, data.version >= 9, data.version >= 10)
      : {}),
    clock: data.version >= 3 ? t.clock : "legacy",
    ...(data.version >= 7 && t.transit
      ? { transit: { mode: t.transit.mode, value: t.transit.value } }
      : {}),
    ...(data.version >= 7 && t.priorTransit !== undefined
      ? {
          priorTransit: t.priorTransit
            ? { mode: t.priorTransit.mode, value: t.priorTransit.value }
            : null,
        }
      : {}),
    ...(t.book
      ? {
          book: {
            aliases: t.book.aliases,
            ...(data.version >= 11 && t.book.settlements
              ? {
                  settlements: t.book.settlements.map(
                    ({ id, from, to, at, amount, voided }) => ({
                      id,
                      from,
                      to,
                      at,
                      amount,
                      ...(voided ? { voided: true } : {}),
                    }),
                  ),
                }
              : {}),
            entries: t.book.entries.map(
              ({ label, cents, payer, shares, equal }) => ({
                label,
                cents,
                payer,
                shares,
                equal,
              }),
            ),
          },
        }
      : {}),
    name: t.name,
    date: t.date,
    party: t.party,
    currency: t.currency,
    room: t.room,
    limit: t.limit,
    days: t.days.map(
      ({ transport, label, extra, stops, city, transfer, flex }) => ({
        ...(flex
          ? {
              flex: {
                ...(flex.queueId ? { queueId: flex.queueId } : {}),
                mode: flex.mode,
                limit: flex.limit,
                applied: flex.applied,
                deferred: flex.deferred,
                source: flex.source.map(
                  ({ place, start, duration, price, fixed, slot }) => ({
                    ...(slot
                      ? {
                          slot: {
                            id: slot.id,
                            k: slot.k,
                            start: slot.start,
                            date: slot.date,
                          },
                        }
                      : {}),
                    place,
                    start,
                    duration,
                    price,
                    fixed,
                  }),
                ),
              },
            }
          : {}),
        ...(city ? { city } : {}),
        ...(transfer
          ? {
              transfer: {
                start: transfer.start,
                duration: transfer.duration,
                price: transfer.price,
                ...(data.version >= 3 && transfer.previous
                  ? { previous: true }
                  : {}),
                ...(data.version >= 3 && transfer.occurrence !== undefined
                  ? { occurrence: transfer.occurrence }
                  : {}),
              },
            }
          : {}),
        transport,
        label,
        extra,
        stops: stops.map(({ place, start, duration, price, fixed, slot }) => ({
          ...(slot
            ? {
                slot: {
                  id: slot.id,
                  k: slot.k,
                  start: slot.start,
                  date: slot.date,
                },
              }
            : {}),
          place,
          start,
          duration,
          price,
          fixed,
        })),
      }),
    ),
  };
}
export const town = (t: Trip, i: number) => t.days[i]?.city ?? t.slug;
export function groups(t: Trip) {
  const result: { slug: string; first: number; count: number }[] = [];
  t.days.forEach((d, i) => {
    const slug = town(t, i);
    if (result.at(-1)?.slug === slug) result.at(-1)!.count++;
    else result.push({ slug, first: i, count: 1 });
  });
  return result;
}
function validRoute(t: Trip) {
  const seen = new Set<string>();
  return t.days.every((d, i) => {
    const slug = town(t, i);
    if (d.city !== undefined && (!str(d.city, 40) || !city(d.city)))
      return false;
    if (!i && slug !== t.slug) return false;
    const start = i === 0 || town(t, i - 1) !== slug;
    if (start && seen.has(slug)) return false;
    seen.add(slug);
    const tr = d.transfer;
    return start && i > 0
      ? !!tr &&
          num(tr.start, 1439) &&
          num(tr.duration, 1440, 1) &&
          validLegOptions(tr) &&
          num(tr.price)
      : tr === undefined;
  });
}
export function appendCity(
  t: Trip,
  slug: string,
  count: number,
  transfer: Transfer,
) {
  if (
    !city(slug) ||
    groups(t).some((g) => g.slug === slug) ||
    !num(count, 30 - t.days.length, 1)
  )
    return false;
  const copy = {
    ...t,
    days: [
      ...t.days,
      ...Array.from({ length: count }, (_, i) => ({
        ...day(),
        city: slug,
        ...(i ? {} : { transfer }),
      })),
    ],
  };
  if (!valid(copy)) return false;
  t.days = copy.days;
  return true;
}
export function shiftCity(t: Trip, index: number, to: number) {
  const route = groups(t);
  if (!route[index] || !route[to] || index === to) return;
  const links = route.map((g) => t.days[g.first].transfer);
  const blocks = route.map((g) =>
    t.days.slice(g.first, g.first + g.count).map((d) => ({
      ...d,
      city: g.slug,
      transfer: undefined as Transfer | undefined,
    })),
  );
  blocks.splice(to, 0, blocks.splice(index, 1)[0]);
  blocks.forEach((block, i) => (block[0].transfer = links[i]));
  t.days = blocks.flat();
  t.slug = blocks[0][0].city;
}
export const arrival = (d: Day) =>
  d.transfer ? d.transfer.start + d.transfer.duration : 0;
export function connectionIssue(t: Trip, i: number) {
  return !!t.days[i].transfer && issues(t, i).any;
}
export function fitArrival(d: Day, start = arrival(d)) {
  const planned: Stop[] = [];
  for (const o of d.stops) {
    if (o.fixed && o.start < start) return null;
    const at = Math.max(o.start, start);
    if (at + o.duration > 1440) return null;
    planned.push({ ...o, start: at });
    start = at + o.duration;
  }
  return planned;
}
export const removable = (d: Day) =>
  !d.flex && !d.stops.length && !d.label && !d.extra && !d.transport;
