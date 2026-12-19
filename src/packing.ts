import { groups, type Trip } from "./domain.ts";

export type Item = {
  id: string;
  name?: string;
  qty: number;
  done: boolean;
  manual?: boolean;
};
export type Bag = {
  days: number;
  cities: string[];
  party: number;
  items: Item[];
};

export const labels = {
  ids: ["Travel IDs", "وثائق السفر"],
  stays: ["Accommodation confirmations", "تأكيدات الإقامة"],
  shirts: ["Tops", "قطع ملابس علوية"],
  socks: ["Pairs of socks", "أزواج الجوارب"],
  kits: ["Toiletry kits", "حقائب العناية الشخصية"],
  chargers: ["Phone chargers", "شواحن الهواتف"],
};
export type Basic = keyof typeof labels;
export const basics = Object.keys(labels) as Basic[];
export const maxItems = 106;
export function quantity(value: string) {
  const text = value
    .trim()
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15));
  return /^\d{1,4}$/.test(text) && Number(text) > 0 ? Number(text) : null;
}
export function suggest(trip: Trip): Bag {
  const days = trip.days.length,
    party = trip.party;
  const cities = groups(trip).map((g) => g.slug);
  const items = basics.map((id) => ({
    id,
    qty:
      id === "stays"
        ? cities.length
        : id === "shirts" || id === "socks"
          ? days * party
          : party,
    done: false,
  }));
  return { days, party, cities, items };
}

export function revised(bag: Bag, next: Bag): Bag | null {
  if (
    bag.days === next.days &&
    bag.party === next.party &&
    bag.cities.join("/") === next.cities.join("/")
  )
    return null;
  return {
    ...next,
    items: bag.items.map((item) => {
      const auto = next.items.find((x) => x.id === item.id);
      return auto && !item.manual ? { ...item, qty: auto.qty } : item;
    }),
  };
}

export function readBag(raw: string): Bag {
  const bag: Bag = JSON.parse(raw);
  const within = (n: number, max: number) =>
    Number.isInteger(n) && n > 0 && n <= max;
  if (
    !bag ||
    !within(bag.days, 30) ||
    !within(bag.party, 50) ||
    !Array.isArray(bag.cities) ||
    !within(bag.cities.length, bag.days) ||
    !bag.cities.every(
      (s) => typeof s === "string" && /^[a-z-]{1,40}$/.test(s),
    ) ||
    !Array.isArray(bag.items) ||
    !within(bag.items.length, maxItems) ||
    !bag.items.every(
      (i) =>
        i &&
        typeof i.id === "string" &&
        typeof i.done === "boolean" &&
        within(i.qty, 9999) &&
        (i.manual === undefined || typeof i.manual === "boolean") &&
        (basics.includes(i.id as Basic)
          ? i.name === undefined
          : /^custom-[a-z0-9-]{1,64}$/.test(i.id) &&
            typeof i.name === "string" &&
            i.name.trim() &&
            i.name.length <= 80),
    ) ||
    !basics.every((id) => bag.items.some((i) => i.id === id)) ||
    new Set(bag.items.map((i) => i.id)).size !== bag.items.length
  )
    throw new Error("Invalid packing list");
  return bag;
}
