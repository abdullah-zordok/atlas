import { z } from "zod";
import { snapshot } from "../src/snapshot.ts";
import { valid, town, total, cost, isEstimate, type Trip } from "../src/domain.ts";
import { balances, blankBook } from "../src/ledger.ts";
import { calendar, issues, zones } from "../src/zones.ts";
import { city } from "../src/data.ts";
import { conflicts, breakdown } from "../src/route.ts";
import { section } from "../src/transit.ts";
import { agenda } from "../src/agenda.ts";

const schema = z.object({
  version: z.literal(11),
  active: z.string().max(40),
  lang: z.union([z.literal(0), z.literal(1)]),
  selected: z.string().max(32),
  saved: z.array(z.string().max(40)).max(500),
  trips: z
    .array(
      z.custom<Trip>((x) => !!x && typeof x === "object" && valid(x as Trip)),
    )
    .max(833),
});
export function project(
  input: unknown,
  _previous: unknown | null,
): { state: unknown; tables: Record<string, unknown[]> } {
  if (Buffer.byteLength(JSON.stringify(input)) > 524288)
    throw Error("Snapshot too large");
  const parsed = schema.parse(input);
  const safe = snapshot(parsed);
  if (
    safe.active !== parsed.active ||
    safe.saved.length !== parsed.saved.length
  )
    throw Error("Invalid references");
  const tables: Record<string, unknown[]> = {
    destinations: [],
    attractions: [],
    trips: [],
    itineraries: [],
    activities: [],
    expenses: [],
    travelers: [],
  };
  const places = new Set<string>(),
    destinations = new Set<string>();
  function destination(slug: string) {
    if (destinations.has(slug)) return;
    destinations.add(slug);
    const { name, lat, lon } = city(slug);
    tables.destinations.push({ slug, name, lat, lon, zone: zones[slug] });
  }
  function attraction(slug: string, index: number) {
    const id = slug + index;
    destination(slug);
    if (!places.has(id)) {
      const { name, lat, lon } = city(slug).places[index];
      tables.attractions.push({
        id,
        slug,
        index,
        name,
        lat,
        lon,
        saved: safe.saved.includes(id),
      });
      places.add(id);
    }
    return id;
  }
  for (const code of safe.saved)
    attraction(code.replace(/\d+$/, ""), Number(code.match(/\d+$/)![0]));
  const summary = safe.trips.map((t) => {
    const tripId = t.id,
      book = t.book ?? blankBook(),
      b = balances(book, t.party);
    const planned = total(t),
      parts = breakdown(t);
    if (
      !Number.isSafeInteger(planned) ||
      planned !== parts.reduce((x, y) => x + y, 0) ||
      b.net.reduce((x, y) => x + y, 0) !== 0
    )
      throw Error("Invalid balances");
    const events = agenda(t, 0);
    const modern = t.clock !== "legacy";
    if (modern && events.some((e) => e.issue))
      throw Error("Unresolved local clock");
    const timed = events
      .filter((e) => e.start && e.end)
      .sort((a, b) => a.start!.instant - b.start!.instant);
    if (
      timed.some(
        (e, k) => k > 0 && timed[k - 1].end!.instant > e.start!.instant,
      )
    )
      throw Error("Overlapping events");
    const bySlot = new Map(events.map((e) => [e.i + ":" + e.k, e]));
    t.days.forEach((d, i) => {
      const slug = town(t, i),
        date = calendar(t.date, i);
      destination(slug);
      if (d.transfer && issues(t, i).any) throw Error("Transfer conflict");
      const leg = bySlot.get(i + ":-1");
      tables.itineraries.push({
        tripId,
        date,
        day: i,
        slug,
        transfer: d.transfer ?? null,
        departure: leg?.start ?? null,
        arrival: leg?.end ?? null,
        planned: cost(t, i),
        transport: d.transport,
        extra: d.extra,
      });
      d.stops.forEach((s, k) => {
        if (conflicts(t, i, k)) throw Error("Visit conflict");
        // Minutes the traveler set are a rule. Our own estimate only warns.
        if (k && t.transit && !isEstimate(t.transit.mode)) {
          const gap = section(t, i, d.stops[k - 1], s);
          if (gap.short || gap.uncertain) throw Error("Travel gap");
        }
        const e = bySlot.get(i + ":" + k)!;
        tables.activities.push({
          tripId,
          day: i,
          date,
          index: k,
          attraction: attraction(slug, s.place),
          start: s.start,
          duration: s.duration,
          fixed: !!s.fixed,
          tickets: s.price * t.party,
          startUTC: e.start?.instant ?? null,
          endUTC: e.end?.instant ?? null,
        });
      });
    });
    book.entries.forEach((entry, index) =>
      tables.expenses.push({ tripId, index, kind: "expense", ...entry }),
    );
    book.settlements?.forEach((record) =>
      tables.expenses.push({ tripId, kind: "settlement", ...record }),
    );
    b.people.forEach((person, index) =>
      tables.travelers.push({
        tripId,
        index,
        paidCents: person.paid,
        shareCents: person.share,
        netCents: b.net[index],
        sentCents: b.sent[index],
        receivedCents: b.received[index],
      }),
    );
    const result = {
      tripId,
      currency: t.currency,
      planned,
      spentCents: b.spent,
      remainingCents: b.remaining,
      netCents: b.net,
      transfers: b.transfers,
      unresolved: events.filter((e) => e.issue).length,
    };
    tables.trips.push({
      ...result,
      slug: t.slug,
      date: t.date,
      party: t.party,
      limit: t.limit,
      parts,
    });
    return result;
  });
  if (Object.values(tables).reduce((n, list) => n + list.length, 0) > 2500)
    throw Error("Too many rows");
  const state = { ...safe, summary };
  if (Buffer.byteLength(JSON.stringify(state)) > 524288)
    throw Error("Snapshot too large");
  return { state, tables };
}
