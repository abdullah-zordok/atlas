import { town, type Trip } from "./domain.ts";
import { city } from "./data.ts";
import {
  calendar,
  resolveLocal,
  zones,
  endpoint,
  timing,
  type Endpoint,
} from "./zones.ts";

type Problem = "legacy" | "gap" | "repeat" | "duration" | "unsupported";
export type Entry = {
  i: number;
  k: number;
  from: string;
  to: string;
  title: string;
  date: string;
  minutes: number;
  duration: number;
  issue?: Problem;
  ending?: boolean;
  start?: Endpoint;
  end?: Endpoint;
  uid: string;
  ordinal?: string;
};
export function agenda(trip: Trip, l: number) {
  const entries: Entry[] = [];
  const modern = trip.clock === "iana" || trip.clock === "converted";
  for (const [i, d] of trip.days.entries()) {
    const to = town(trip, i),
      date = calendar(trip.date, i),
      zone = zones[to];
    if (d.transfer) {
      const from = town(trip, i - 1);
      const row: Entry = {
        i,
        k: -1,
        from,
        to,
        title: city(from).name[l] + (l ? " ← " : " → ") + city(to).name[l],
        minutes: d.transfer.start,
        date,
        duration: d.transfer.duration,
        uid: "",
      };
      try {
        const info = timing(trip, i);
        row.date = info.departDate;
        if (info.status !== "ok") row.issue = info.status;
        else {
          row.start = info.departure!;
          row.end = info.arrival!;
        }
      } catch {
        row.issue = "unsupported";
      }
      entries.push(row);
    }
    for (const [k, s] of d.stops.entries()) {
      const row: Entry = {
        i,
        k,
        from: to,
        to,
        title: city(to).places[s.place].name[l],
        date,
        minutes: s.start,
        duration: s.duration,
        uid: "",
      };
      entries.push(row);
      if (!modern) {
        row.issue = "legacy";
        continue;
      }
      try {
        const a = resolveLocal(date, s.start, zone),
          b = resolveLocal(date, s.start + s.duration, zone);
        if (a.length !== 1 || b.length !== 1) {
          row.ending = a.length === 1;
          row.issue = (row.ending ? b : a).length ? "repeat" : "gap";
        } else if (b[0] - a[0] !== s.duration * 60000) row.issue = "duration";
        else {
          row.start = endpoint(a[0], zone);
          row.end = endpoint(b[0], zone);
        }
      } catch {
        row.issue = "unsupported";
      }
    }
  }
  // Distinguish identical visits without depending on their translated names.
  const seen = new Map<string, Entry[]>();
  for (const e of entries) {
    if (!e.start || !e.end) continue;
    const id = [
      trip.id,
      e.from,
      e.to,
      e.k < 0 ? "leg" : trip.days[e.i].stops[e.k].place,
      e.start.instant,
      e.end.instant,
    ].join("-");
    const group = seen.get(id) ?? [];
    group.push(e);
    seen.set(id, group);
    e.uid = id + "-" + group.length + "@atlas.invalid";
  }
  for (const group of seen.values()) {
    if (group.length < 2) continue;
    const num = (v: number) => v.toLocaleString(l ? "ar-EG" : "en-US");
    group.forEach(
      (e, k) =>
        (e.ordinal = l
          ? "تكرار " + num(k + 1) + " من " + num(group.length)
          : "Repeat " + num(k + 1) + " of " + num(group.length)),
    );
  }
  return entries;
}
export const escapeText = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[;,]/g, "\\$&")
    .replace(/[\x00-\x1f\x7f]/g, "");
export function fold(line: string) {
  let out = "",
    size = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0)!,
      bytes = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += ch;
    size += bytes;
  }
  return out;
}
const utc = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
export function calendarFile(
  rows: Entry[],
  l: number,
  partial = false,
  now = Date.now(),
) {
  const accepted = rows.filter((e) => e.start && e.end && !e.issue);
  if (!accepted.length || (!partial && accepted.length !== rows.length))
    return null;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ATLAS//Trip Planner//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const e of accepted) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + e.uid,
      "DTSTAMP:" + utc(now),
      "DTSTART:" + utc(e.start!.instant),
      "DTEND:" + utc(e.end!.instant),
      "SUMMARY:" + escapeText(e.title + (e.ordinal ? " · " + e.ordinal : "")),
      "LOCATION:" +
        escapeText(e.k < 0 ? e.title : e.title + ", " + city(e.to).name[l]),
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
