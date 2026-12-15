import { valid, type Trip, type Stop } from "./domain.ts";
import { city } from "./data.ts";
import { readStay } from "./lodging.ts";

export type Snapshot = {
  version: 11;
  active: string;
  lang: number;
  selected: string;
  saved: string[];
  trips: Trip[];
};

function stop({ place, start, duration, price, fixed, slot }: Stop): Stop {
  return {
    place,
    start,
    duration,
    price,
    fixed,
    ...(slot
      ? { slot: { id: slot.id, k: slot.k, start: slot.start, date: slot.date } }
      : {}),
  };
}

// Never send free text, raw imports or undo receipts, even on an explicit save.
function clean(t: Trip): Trip {
  if (!valid(t)) throw Error("Invalid trip");
  const {
    id,
    slug,
    date,
    party,
    room,
    limit,
    currency,
    clock,
    stay,
    transit,
    book,
  } = t;
  return {
    id,
    slug,
    date,
    party,
    room,
    limit,
    currency,
    clock: clock ?? "legacy",
    name: "",
    ...(stay ? { stay: readStay(t).stay } : {}),
    ...(transit
      ? { transit: { mode: transit.mode, value: transit.value } }
      : {}),
    ...(book
      ? {
          book: {
            aliases: [],
            entries: book.entries.map(({ cents, payer, equal, shares }, i) => ({
              label: "Expense " + (i + 1),
              cents,
              payer,
              equal,
              shares: shares.map(([a, b]): [number, number] => [a, b]),
            })),
            ...(book.settlements
              ? {
                  settlements: book.settlements.map(
                    ({ id, from, to, at, amount, voided }) => ({
                      id,
                      from,
                      to,
                      at,
                      amount,
                      voided,
                    }),
                  ),
                }
              : {}),
          },
        }
      : {}),
    days: t.days.map(({ city, transport, extra, transfer, stops, flex }) => ({
      city,
      transport,
      extra,
      label: "",
      stops: stops.map(stop),
      ...(transfer
        ? {
            transfer: {
              start: transfer.start,
              duration: transfer.duration,
              price: transfer.price,
              previous: transfer.previous,
              occurrence: transfer.occurrence,
            },
          }
        : {}),
      ...(flex
        ? {
            flex: {
              queueId: flex.queueId,
              mode: flex.mode,
              limit: flex.limit,
              applied: flex.applied,
              source: flex.source.map(stop),
              deferred: [...flex.deferred],
            },
          }
        : {}),
    })),
  };
}
export function snapshot(s: Omit<Snapshot, "version">): Snapshot {
  const { lang, selected, active, trips, saved } = s;
  if (
    ![0, 1].includes(lang) ||
    !city(selected) ||
    !Array.isArray(trips) ||
    !Array.isArray(saved) ||
    new Set(trips.map((t) => t.id)).size !== trips.length
  )
    throw Error("Invalid workspace");
  const bookmarks = saved.filter((code) => {
    if (typeof code !== "string") return false;
    const match = /^([a-z-]+)(0|[1-9]\d*)$/.exec(code);
    return !!match && !!city(match[1])?.places[+match[2]];
  });
  return {
    version: 11,
    lang,
    selected,
    active: trips.some((t) => t.id === active) ? active : (trips[0]?.id ?? ""),
    saved: [...new Set(bookmarks)],
    trips: trips.map(clean),
  };
}
