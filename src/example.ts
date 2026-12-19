import { city } from "./data";
import { appendCity, create, town } from "./domain";

export function example() {
  const trip = create("marrakech");
  trip.limit = 3200;
  trip.room = 155;
  trip.party = 2;
  for (const [slug, duration, price] of [
    ["rome", 180, 175],
    ["cairo", 160, 140],
    ["dubai", 210, 180],
  ] as const)
    appendCity(trip, slug, 2, { start: 480, duration, price });
  trip.days.forEach((d, i) => {
    const place = i % 2,
      p = city(town(trip, i)).places[place];
    d.stops = [
      {
        place,
        start: d.transfer ? 780 : 570,
        duration: p.time,
        price: p.price,
      },
    ];
  });
  return trip;
}
