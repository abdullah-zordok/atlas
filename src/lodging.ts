import type { Trip } from "./domain.ts";
import { calendar } from "./zones.ts";

export type Rate = { rate: number; rooms: number };
type Special = Rate & { slug: string; date: string };
export const hasPeriods = (t: Trip) =>
  !!(t.stay?.periods?.length || t.priorStay?.periods?.length);
export type Stay = {
  weekly?: Weekly[];
  periods?: Special[];
  rooms: number;
  cities: (Rate & { slug: string })[];
};
export type StaySnapshot = Stay & { room: number };
export const hasStay = (t: Trip) => !!(t.stay || t.priorStay);
export const validRate = (v: Rate) =>
  Number.isSafeInteger(v.rate) &&
  v.rate >= 0 &&
  v.rate <= 99999999 &&
  Number.isInteger(v.rooms) &&
  v.rooms >= 1 &&
  v.rooms <= 50;
export function validStay(t: Trip) {
  const slugs = new Set(t.days.map((d) => d.city ?? t.slug));
  return [t.stay, t.priorStay].every(
    (s, i) =>
      s === undefined ||
      (!!s &&
        validRate({ rate: i ? t.priorStay!.room : t.room, rooms: s.rooms }) &&
        (s.weekly === undefined ||
          (Array.isArray(s.weekly) &&
            s.weekly.length <= slugs.size &&
            new Set(s.weekly.map((w) => w.slug)).size === s.weekly.length &&
            s.weekly.every((w) => slugs.has(w.slug) && validWeekly(w)))) &&
        (s.periods === undefined ||
          (Array.isArray(s.periods) &&
            s.periods.length <= 366 &&
            new Set(s.periods.map(key)).size === s.periods.length &&
            s.periods.every(
              (p) =>
                validRate(p) &&
                slugs.has(p.slug) &&
                typeof p.date === "string" &&
                /^[1-9]\d{3}-\d\d-\d\d$/.test(p.date) &&
                new Date(p.date + "T12:00Z").toISOString().slice(0, 10) ===
                  p.date,
            ))) &&
        Array.isArray(s.cities) &&
        s.cities.length <= slugs.size &&
        new Set(s.cities.map((c) => c.slug)).size === s.cities.length &&
        s.cities.every((c) => slugs.has(c.slug) && validRate(c))),
  );
}
const key = (p: { slug: string; date: string }) => p.slug + "/" + p.date;
const clean = (s: Stay, include = true, weekly = true): Stay => ({
  ...(weekly && s.weekly?.length ? { weekly: s.weekly.map(copyRule) } : {}),
  ...(include && s.periods?.length
    ? {
        periods: s.periods.map(({ slug, date, rate, rooms }) => ({
          slug,
          date,
          rate,
          rooms,
        })),
      }
    : {}),
  rooms: s.rooms,
  cities: s.cities.map(({ slug, rate, rooms }) => ({ slug, rate, rooms })),
});
export const readStay = (t: Trip, include = true, weekly = true) => ({
  ...(t.stay ? { stay: clean(t.stay, include, weekly) } : {}),
  ...(t.priorStay
    ? {
        priorStay: {
          ...clean(t.priorStay, include, weekly),
          room: t.priorStay.room,
        },
      }
    : {}),
});
export const roomRate = (t: Trip, slug: string): Rate =>
  t.stay?.cities.find((c) => c.slug === slug) ?? {
    rate: t.room,
    rooms: t.stay?.rooms ?? 1,
  };
export function overnight(t: Trip, i: number) {
  if (i < 0 || i >= t.days.length - 1) return 0;
  const slug = t.days[i].city ?? t.slug;
  const { rate, rooms } =
    special(t, slug, i) ?? repeating(t, slug, i) ?? roomRate(t, slug);
  return rate * rooms;
}
export const lodgingTotal = (t: Trip) =>
  t.days.reduce((sum, _, i) => sum + overnight(t, i), 0);
export function nights(t: Trip) {
  return t.days.slice(0, -1).map((d, i) => ({
    slug: d.city ?? t.slug,
    date: calendar(t.date, i),
    end: calendar(t.date, i + 1),
    override: special(t, d.city ?? t.slug, i),
    weekly: repeating(t, d.city ?? t.slug, i),
    amount: overnight(t, i),
  }));
}
export function applyStay(t: Trip, slug: string | null, rate: Rate | null) {
  if (
    (slug !== null && !t.days.some((d) => (d.city ?? t.slug) === slug)) ||
    (rate && !validRate(rate)) ||
    (slug === null && !rate)
  )
    return false;
  const prev = t.stay ?? { rooms: 1, cities: [] };
  const old =
    slug === null
      ? { rate: t.room, rooms: prev.rooms }
      : prev.cities.find((c) => c.slug === slug);
  if (old?.rate === rate?.rate && old?.rooms === rate?.rooms) return false;
  t.priorStay = { room: t.room, ...clean(prev) };
  if (slug === null) {
    t.room = rate!.rate;
    t.stay = { ...prev, rooms: rate!.rooms };
  } else {
    const cities = prev.cities.filter((c) => c.slug !== slug);
    if (rate) cities.push({ slug, rate: rate.rate, rooms: rate.rooms });
    t.stay = { ...prev, cities };
  }
  return true;
}
export function undoStay(t: Trip) {
  if (!t.priorStay) return;
  t.room = t.priorStay.room;
  t.stay = clean(t.priorStay);
  delete t.priorStay;
  if (
    !t.stay.weekly?.length &&
    !t.stay.periods?.length &&
    !t.stay.cities.length &&
    t.stay.rooms === 1
  )
    delete t.stay;
}
export function clearStayCity(t: Trip, slug: string) {
  for (const s of [t.stay, t.priorStay])
    if (s) {
      s.cities = s.cities.filter((c) => c.slug !== slug);
      if (s.weekly) s.weekly = s.weekly.filter((w) => w.slug !== slug);
      if (s.periods) s.periods = s.periods.filter((c) => c.slug !== slug);
    }
}

function special(t: Trip, slug: string, i: number) {
  if (!t.stay?.periods?.length) return;
  const date = calendar(t.date, i);
  return t.stay.periods.find((p) => p.date === date && p.slug === slug);
}
export const cityTotal = (t: Trip, slug: string) =>
  nights(t).reduce((s, v) => s + (slug === v.slug ? v.amount : 0), 0);
export function spans(t: Trip, slug: string) {
  const rows: (Rate & {
    first: string;
    last: string;
    amount: number;
    custom: boolean;
    weekly: boolean;
    count: number;
  })[] = [];
  for (const night of nights(t).filter((v) => v.slug === slug)) {
    const { rate, rooms } = night.override ?? night.weekly ?? roomRate(t, slug),
      custom = !!night.override,
      weekly = !custom && !!night.weekly,
      last = rows.at(-1);
    if (
      last &&
      last.rate === rate &&
      last.rooms === rooms &&
      custom === last.custom &&
      last.weekly === weekly &&
      calendar(last.last, 1) === night.date
    ) {
      last.last = night.date;
      last.count++;
      last.amount += night.amount;
    } else
      rows.push({
        first: night.date,
        last: night.date,
        rate,
        rooms,
        custom,
        weekly,
        count: 1,
        amount: night.amount,
      });
  }
  return rows;
}
export function inactive(t: Trip) {
  const live = new Set(nights(t).map(key));
  return t.stay?.periods?.filter((p) => !live.has(key(p))) ?? [];
}
function commit(t: Trip, periods: Special[]) {
  const prev = t.stay ?? { rooms: 1, cities: [] };
  const ordered = (a: Special[]) =>
    a.slice().sort((a, b) => key(a).localeCompare(key(b)));
  const old = ordered(prev.periods ?? []),
    sorted = ordered(periods);
  if (
    sorted.length > 366 ||
    (old.length === sorted.length &&
      old.every(
        (v, i) =>
          key(v) === key(sorted[i]) &&
          v.rooms === sorted[i].rooms &&
          v.rate === sorted[i].rate,
      ))
  )
    return false;
  t.priorStay = { room: t.room, ...clean(prev) };
  t.stay = clean({ ...prev, periods: sorted });
  return true;
}
export function dropInactive(t: Trip) {
  const remove = new Set(inactive(t).map(key));
  return commit(
    t,
    (t.stay?.periods ?? []).filter((p) => !remove.has(key(p))),
  );
}
export function setSpan(
  t: Trip,
  slug: string,
  first: string,
  last: string,
  value: Rate | null,
) {
  const selected = nights(t).filter((v) => v.date >= first && v.date <= last);
  if (
    selected[0]?.date !== first ||
    selected.at(-1)?.date !== last ||
    selected.some((v) => v.slug !== slug) ||
    (value && !validRate(value))
  )
    return false;
  const keep = (t.stay?.periods ?? []).filter(
    (p) => p.slug !== slug || p.date < first || p.date > last,
  );
  if (value)
    for (const { date } of selected)
      keep.push({ date, slug, rate: value.rate, rooms: value.rooms });
  return commit(t, keep);
}
export function affordable(
  limit: number,
  rest: number,
  count: number,
  rooms: number,
) {
  if (limit < rest || count <= 0 || !validRate({ rate: 0, rooms })) return null;
  return Math.min(99999999, Math.floor((limit - rest) / (rooms * count)));
}

export type Weekly = Rate & {
  slug: string;
  first: string;
  last: string;
  days: number[];
};
export const hasWeekly = (t: Trip) =>
  !!(t.stay?.weekly?.length || t.priorStay?.weekly?.length);
const dateOK = (s: string) =>
  typeof s === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s + "T00:00Z")) &&
  calendar(s, 0) === s;
export const weekday = (s: string) => new Date(s + "T00:00Z").getUTCDay();
export const matches = (rule: Weekly, date: string) =>
  date >= rule.first && date <= rule.last && rule.days.includes(weekday(date));
function validWeekly(w: Weekly) {
  return (
    validRate(w) &&
    dateOK(w.first) &&
    dateOK(w.last) &&
    w.first <= w.last &&
    Date.parse(w.last) - Date.parse(w.first) <= 28 * 86400000 &&
    Array.isArray(w.days) &&
    w.days.length > 0 &&
    w.days.length <= 7 &&
    new Set(w.days).size === w.days.length &&
    w.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
}
const copyRule = ({ slug, first, last, days, rate, rooms }: Weekly) => ({
  slug,
  first,
  last,
  days: [...days].sort(),
  rate,
  rooms,
});
export function setWeekly(t: Trip, slug: string, w: Weekly | null) {
  const prev = t.stay ?? { rooms: 1, cities: [] },
    old = prev.weekly?.find((v) => v.slug === slug);
  if (
    w &&
    (!validWeekly(w) ||
      w.slug !== slug ||
      !nights(t).some((n) => n.slug === slug && matches(w, n.date)))
  )
    return false;
  if (
    (!w && !old) ||
    (w && old && JSON.stringify(copyRule(w)) === JSON.stringify(copyRule(old)))
  )
    return false;
  const weekly = (prev.weekly ?? []).filter((v) => v.slug !== slug);
  if (w) weekly.push(copyRule(w));
  t.priorStay = { room: t.room, ...clean(prev) };
  t.stay = clean({ ...prev, weekly });
  return true;
}
function repeating(t: Trip, slug: string, i: number) {
  const rule = t.stay?.weekly?.find((w) => w.slug === slug);
  return rule && matches(rule, calendar(t.date, i)) ? rule : undefined;
}
