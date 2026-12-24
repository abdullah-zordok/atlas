import { estimate, type Segment, type Travel } from "./transit";
import { Route } from "lucide-react";
import { type Trip, type Stop, time } from "./domain";
import { city } from "./data";
import { project, lengthOf } from "./route";
import { StreetFrame } from "./StreetFrame";
export function words(l: number) {
  const locale = l ? "ar-EG" : "en-US";
  const t = (en: string, ar: string) => (l ? ar : en);
  const n = (v: number) =>
    v.toLocaleString(locale, { maximumFractionDigits: 2 });
  const distance = (v: number) => n(v) + " " + t("km", "كم");
  const clock = (v: number) => time(v).replace(/\d/g, (d) => n(+d));
  return { locale, t, n, distance, clock };
}
export const travelName = (l: number, by: Travel) =>
  ({
    walk: ["on foot", "سيرًا على الأقدام"],
    ride: ["by public transport", "بالمواصلات العامة"],
    drive: ["by car or taxi", "بالسيارة أو التاكسي"],
  })[by][l];
// "about" stays next to every automatic number: none of them is routed.
export function needed(l: number, s: Segment) {
  const { t, n } = words(l);
  return s.by && s.required
    ? t("about ", "نحو ") +
        n(s.required) +
        t(" min ", " د ") +
        travelName(l, s.by)
    : n(s.required) + t(" min needed", " د مطلوبة");
}
export function byMode(l: number, dist: number) {
  const { t, n } = words(l);
  return [
    [t("On foot", "سيرًا"), "walk"],
    [t("Public transport", "مواصلات عامة"), "ride"],
    [t("Car or taxi", "سيارة"), "drive"],
  ]
    .map(
      ([name, by]) =>
        name + " ≈ " + n(estimate(dist, by as Travel)) + t(" min", " د"),
    )
    .join(" · ");
}
export function segmentInfo(l: number, s: Segment) {
  const { t, n } = words(l),
    min = (v: number) => n(v) + t(" min", " د");
  return s.uncertain
    ? t("Check local clock", "راجع الساعة المحلية")
    : (s.available < 0
        ? t("Overlap ", "تداخل ") + min(-s.available)
        : min(s.available) + t(" available", " متاحة")) +
        " · " +
        (s.short
          ? min(s.short) + t(" short", " ناقصة")
          : s.required === s.available
            ? s.by
              ? t("Just enough", "تكفي دون زيادة")
              : t("Exact fit", "تكفي بالضبط")
            : min(s.available - s.required) + t(" spare", " فائضة"));
}
export function Sketch({
  trip,
  l,
  stops,
  focus,
  short = false,
  proposed = false,
  slug = trip.slug,
  street = false,
}: {
  trip: Trip;
  l: number;
  stops: Stop[];
  focus?: number;
  short?: boolean;
  proposed?: boolean;
  slug?: string;
  street?: boolean;
}) {
  const places = city(slug).places,
    { t, n, distance } = words(l);
  const base = project(places);
  const coords = stops.map((o) => base[o.place]);
  const groups: { x: number; y: number; indices: number[] }[] = [];
  coords.forEach(({ x, y }, i) => {
    const group = groups.find((o) => Math.hypot(o.x - x, o.y - y) < 33);
    if (group) group.indices.push(i);
    else groups.push({ x, y, indices: [i] });
  });
  const drawing = (
      <svg
        viewBox="0 0 336 212"
        role="img"
        aria-label={stops
          .map((o, i) => n(i + 1) + " " + places[o.place].name[l])
          .join(" · ")}
      >
        <path
          d="M12 30V9L7 19M12 9L17 19"
          stroke="#315674"
          strokeWidth="1.5"
          fill="none"
        />
        <text x="12" y="42" textAnchor="middle" fontSize="10">
          N
        </text>
        {base.map(
          ({ x, y }, i) =>
            !stops.some((o) => o.place === i) && (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="6"
                fill="#f6fafc"
                stroke="#587b94"
                strokeWidth="2"
              >
                <title>{places[i].name[l]}</title>
              </circle>
            ),
        )}
        <polyline
          fill="none"
          stroke="#004e93"
          strokeWidth="2.6"
          strokeDasharray="6 4"
          points={coords.map((p) => p.x + "," + p.y).join(" ")}
        />
        {focus !== undefined && coords[focus] && coords[focus + 1] && (
          <g
            className="focusedPath"
            stroke={short ? "#bf3525" : "#00766f"}
            strokeLinecap="round"
          >
            <line
              x1={coords[focus].x}
              y1={coords[focus].y}
              x2={coords[focus + 1].x}
              y2={coords[focus + 1].y}
              strokeWidth="11"
              stroke="white"
            />
            <line
              x1={coords[focus].x}
              y1={coords[focus].y}
              x2={coords[focus + 1].x}
              y2={coords[focus + 1].y}
              strokeWidth="6"
            />
            {[focus, focus + 1].map((k) => (
              <circle
                key={k}
                cx={coords[k].x}
                cy={coords[k].y}
                r="18"
                fill="white"
                strokeWidth="3"
              />
            ))}
          </g>
        )}
        {groups.map(({ x, y, indices }, i) => (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <title>
              {indices
                .map((k) => n(k + 1) + " " + places[stops[k].place].name[l])
                .join(" · ")}
            </title>
            <rect
              x={indices.length === 1 ? -15 : -28}
              width={indices.length === 1 ? 30 : 56}
              y="-15"
              height="30"
              rx="15"
              fill={i ? "#004e93" : "#c43124"}
              stroke="white"
              strokeWidth="2"
            />
            <text
              y="5"
              fill="white"
              fontSize="13"
              fontWeight="800"
              textAnchor="middle"
            >
              {indices.length > 3
                ? n(indices[0] + 1) + " +" + n(indices.length - 1)
                : indices.map((k) => n(k + 1)).join("·")}
            </text>
          </g>
        ))}
      </svg>
  );
  return (
    <figure className="sketch">
      <figcaption>
        <span>
          <Route size={17} />
          {proposed
            ? t("Proposed route", "المسار المقترح")
            : t("Day route", "مسار اليوم")}
        </span>
        <bdi>{distance(lengthOf(slug, stops))}</bdi>
      </figcaption>
      {street && stops.length ? (
        <StreetFrame
          places={places}
          stops={stops.map((o) => o.place)}
          focus={focus}
          short={short}
          l={l}
        >
          {drawing}
        </StreetFrame>
      ) : (
        drawing
      )}
      <small>
        {t(
          "Straight lines between stops, not a street route · Not for navigation",
          "خطوط مستقيمة بين المحطات وليست مسار الشوارع · ليست للملاحة",
        )}
        {places.some((_, i) => !stops.some((o) => o.place === i)) &&
          t(
            " · Hollow dots show other sights",
            " · الدوائر الفارغة معالم أخرى",
          )}
        {groups.length < coords.length &&
          t(" · Nearby stops grouped", " · جُمعت النقاط المتقاربة")}
      </small>
    </figure>
  );
}
