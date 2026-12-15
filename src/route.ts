import { lodgingTotal } from "./lodging.ts";
import { timing } from "./zones.ts";
import { delta, overlap, type Stop, type Trip } from "./domain.ts";
import { city } from "./data.ts";
type Point = { lat: number; lon: number };
const rad = Math.PI / 180;
export function km(a: Point, b: Point) {
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin((delta(a.lon, b.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function lengthOf(slug: string, stops: Stop[]) {
  const places = city(slug).places;
  return stops.reduce(
    (sum, o, i) =>
      i ? sum + km(places[stops[i - 1].place], places[o.place]) : 0,
    0,
  );
}
export function project(points: Point[]) {
  if (!points.length) return [];
  const ref = points[0],
    scale = Math.cos(ref.lat * rad);
  const xs = points.map((p) => delta(ref.lon, p.lon) * scale),
    ys = points.map((p) => ref.lat - p.lat);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const zoom = Math.min(274 / (w || 1e-9), 140 / (h || 1e-9));
  return xs.map((v, i) => ({
    x: 168 + (v - x - w / 2) * zoom,
    y: 106 + (ys[i] - y - h / 2) * zoom,
  }));
}
export function breakdown(t: Trip) {
  const sums = [lodgingTotal(t), 0, 0, 0];
  for (const d of t.days) {
    sums[1] += d.stops.reduce((sum, s) => sum + s.price * t.party, 0);
    sums[2] += d.transport + (d.transfer?.price ?? 0);
    sums[3] += d.extra;
  }
  return sums;
}
export function conflicts(trip: Trip, i: number, k: number) {
  const d = trip.days[i],
    s = d.stops[k];
  return (
    overlap(d, s) ||
    !!(d.transfer && s.start < (timing(trip, i).arrivalMinute ?? 0)) ||
    !!(k && d.stops[k - 1].start > s.start) ||
    (!d.transfer &&
      !!trip.days[i - 1]?.stops.some(
        (p) => p.start + p.duration > 1440 + s.start,
      )) ||
    (!trip.days[i + 1]?.transfer &&
      !!trip.days[i + 1]?.stops.some(
        (p) => s.start + s.duration > 1440 + p.start,
      ))
  );
}
export function schedule(original: Stop[], order: Stop[]) {
  let start = original[0]?.start ?? 540;
  return order.map((s, i) => {
    const slot = s.fixed ? s.start : Math.min(start, 1439);
    start = slot + s.duration + 30;
    return { ...s, start: slot };
  });
}
export function suggest(slug: string, stops: Stop[]) {
  const before = lengthOf(slug, stops);
  let best = stops,
    after = before,
    blocked = false;
  const free = stops.flatMap((s, i) => (i && !s.fixed ? [i] : []));
  const trial = stops.slice();
  function check() {
    const distance = lengthOf(slug, trial);
    if (distance >= after - 0.000001) return;
    const timed = schedule(stops, trial);
    if (
      timed.some(
        (s, i) =>
          s.start + s.duration > 1440 ||
          (i && timed[i - 1].start + timed[i - 1].duration > s.start),
      )
    ) {
      blocked = true;
      return;
    }
    best = timed;
    after = distance;
  }
  function swap(a: number, b: number) {
    [trial[a], trial[b]] = [trial[b], trial[a]];
  }
  function visit(k: number) {
    if (k === free.length) {
      check();
      return;
    }
    for (let j = k; j < free.length; j++) {
      swap(free[k], free[j]);
      visit(k + 1);
      swap(free[k], free[j]);
    }
  }
  if (free.length <= 7) visit(0);
  else
    for (const a of free)
      for (const b of free)
        if (a < b) {
          swap(a, b);
          check();
          swap(a, b);
        }
  return { before, after, stops: best, blocked, changed: best !== stops };
}
