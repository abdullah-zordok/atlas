import { useState } from "react";
import { Footprints, Undo2, ChevronDown, ArrowRight } from "lucide-react";
import { town, type Trip, type Transit } from "./domain";
import { city } from "./data";
import { section, setTransit, undoTransit, type Segment } from "./transit";
import { Sketch, words } from "./Sketch";
import "./transit.css";
type Props = {
  trip: Trip;
  i: number;
  l: number;
  edit: (fn: (x: Trip) => void) => void;
};
export function info(l: number, s: Segment) {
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
            ? t("Exact fit", "تكفي بالضبط")
            : min(s.available - s.required) + t(" spare", " فائضة"));
}
export function TransitPanel(props: Props) {
  const { trip, i, l, edit } = props,
    { t, n } = words(l),
    active = trip.transit;
  const [open, toggle] = useState(false);
  const label = !active
    ? t("Off", "معطّل")
    : active.mode === "fixed"
      ? n(active.value) + t(" min", " د")
      : n(active.value) + t(" km/h", " كم/س");
  return (
    <div className="transit">
      <div className="triggers">
        <button
          className="transitOpen"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <Footprints size={17} />
          {t("Between visits", "وقت الانتقال بين الزيارات")} · {label}
          <ChevronDown size={15} />
        </button>
        {trip.priorTransit !== undefined && (
          <button
            className="undoTransit"
            title={t("Undo setting", "تراجع عن الإعداد")}
            aria-label={t("Undo setting", "تراجع عن الإعداد")}
            onClick={() => {
              edit(undoTransit);
              toggle(false);
            }}
          >
            <Undo2 size={16} />
            <span>{t("Undo setting", "تراجع عن الإعداد")}</span>
          </button>
        )}
      </div>
      {open && (
        <Editor
          key={JSON.stringify([trip.transit, i])}
          {...props}
          close={() => toggle(false)}
        />
      )}
    </div>
  );
}
function Editor({ trip, i, l, edit, close }: Props & { close: () => void }) {
  const { t, n, distance, clock } = words(l);
  const [mode, setMode] = useState<"off" | "fixed" | "speed">(
    trip.transit?.mode ?? "fixed",
  );
  const [raw, input] = useState(String(trip.transit?.value ?? 20));
  const [selected, pick] = useState(0);
  const fixed = mode === "fixed",
    value = Number(raw),
    off = mode === "off";
  const valid =
    off ||
    (raw !== "" &&
      (fixed
        ? Number.isInteger(value) && value >= 0 && value <= 720
        : value >= 1 && value <= 120 && Number.isInteger(value * 10)));
  const setting: Transit | undefined =
    !valid || off ? undefined : { mode, value };
  const d = trip.days[i],
    slug = town(trip, i),
    c = city(slug);
  const sections = d.stops
    .slice(1)
    .map((s, k) => section(trip, i, d.stops[k], s, setting ?? null));
  const focus = Math.min(selected, sections.length - 1),
    leg = sections[focus];
  const misses = sections.filter((s) => s.short || s.uncertain).length;
  return (
    <section className="transitEditor">
      <div className="transitTitle">
        <img src={"/" + slug + "-sm.webp"} alt="" />
        <div>
          <small>
            {c.name[l]} · {t("Day ", "يوم ")}
            {n(i + 1)}
          </small>
          <h3>{t("Time between visits", "الوقت بين الزيارات")}</h3>
        </div>
        <span>{t("Preview", "معاينة")}</span>
      </div>
      <div className="transitPick">
        <div>
          {(["off", "fixed", "speed"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={mode === v}
              onClick={() => {
                setMode(v);
                input(
                  String(
                    trip.transit?.mode === v
                      ? trip.transit.value
                      : v === "fixed"
                        ? 20
                        : 5,
                  ),
                );
              }}
            >
              {v === "off"
                ? t("Off", "تعطيل")
                : v === "fixed"
                  ? t("Fixed time", "مهلة ثابتة")
                  : t("By speed", "حسب السرعة")}
            </button>
          ))}
        </div>
        {!off && (
          <label>
            {fixed ? t("Minutes", "دقائق") : t("Speed · km/h", "السرعة · كم/س")}
            <input
              type="number"
              min={fixed ? 0 : 1}
              max={fixed ? 720 : 120}
              step={fixed ? 1 : 0.1}
              value={raw}
              onChange={(e) => input(e.target.value)}
            />
          </label>
        )}
      </div>
      <p>
        {off
          ? t(
              "Keep the existing schedule without a time allowance.",
              "الاحتفاظ بالجدول دون مهلة إضافية.",
            )
          : fixed
            ? t(
                "Use the same minutes between every pair, even at one location.",
                "مهلة واحدة بين كل زيارتين حتى في الموقع نفسه.",
              )
            : t(
                "Straight-line distance ÷ speed, rounded up to whole minutes. No live routing.",
                "المسافة المستقيمة مقسومة على السرعة، مع التقريب لأعلى بالدقائق. لا ملاحة حية.",
              )}
      </p>
      {!valid ? (
        <p role="alert">
          {fixed
            ? t(
                "Enter 0–720 whole minutes.",
                "أدخل عددًا صحيحًا من ٠ إلى ٧٢٠ دقيقة.",
              )
            : t(
                "Enter 1–120 km/h, up to one decimal.",
                "أدخل سرعة من ١ إلى ١٢٠ كم/س بمنزلة عشرية واحدة كحد أقصى.",
              )}
        </p>
      ) : !leg ? (
        <p>
          {t(
            "Add two visits to see this day’s segments.",
            "أضف زيارتين لعرض مقاطع اليوم.",
          )}
        </p>
      ) : (
        <>
          <div className="segmentGrid">
            <div className="segmentList">
              {sections.map((s, k) => (
                <button
                  className={!off && (s.short || s.uncertain) ? "miss" : ""}
                  aria-pressed={k === focus}
                  key={k}
                  onClick={() => pick(k)}
                >
                  <span>
                    <b>
                      {n(k + 1)} · {c.places[s.a.place].name[l]}
                    </b>
                    <ArrowRight size={15} className="flip" />
                    <b>
                      {n(k + 2)} · {c.places[s.b.place].name[l]}
                    </b>
                  </span>
                  <small>
                    <bdi>{distance(s.dist)}</bdi> · {n(s.required)}{" "}
                    {t("min needed", "د مطلوبة")}
                  </small>
                  <em>{info(l, s)}</em>
                </button>
              ))}
            </div>
            <div className="segmentMap">
              <Sketch
                trip={trip}
                slug={slug}
                stops={d.stops}
                l={l}
                focus={focus}
                short={!!leg.short || leg.uncertain}
              />
              <div className="segmentCaption">
                {t("Segment ", "المقطع ")}
                {n(focus + 1)} ·{" "}
                <bdi dir="ltr">
                  {clock(leg.a.start + leg.a.duration)} – {clock(leg.b.start)}
                </bdi>{" "}
                · {distance(leg.dist)}
              </div>
            </div>
          </div>
          <div className="transitStatus" role="status">
            {off
              ? t("Time checks off", "فحص المهلة معطّل")
              : misses
                ? t("Segments to review · ", "مقاطع للمراجعة · ") + n(misses)
                : t("All gaps allow enough time", "الوقت كافٍ لجميع المقاطع")}
          </div>
        </>
      )}
      <small>
        {t(
          "Applies to all days. Visit times and intercity transfers stay unchanged.",
          "يسري على كل الأيام دون تغيير مواعيد الزيارات أو الانتقالات بين المدن.",
        )}
      </small>
      <div className="transitActions">
        <button
          className="primary"
          disabled={!valid}
          onClick={() => {
            edit((x) => setTransit(x, setting));
            close();
          }}
        >
          {t("Apply to trip", "تطبيق على الرحلة")}
        </button>
        <button onClick={close}>{t("Cancel", "إلغاء")}</button>
      </div>
    </section>
  );
}
