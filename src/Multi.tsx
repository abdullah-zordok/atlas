import { clearStayCity } from "./lodging";
import { TransferFields } from "./Clock";
import React, { useRef, useState } from "react";
import {
  geoEquirectangular,
  geoPath,
  geoGraticule10,
  type GeoPermissibleObjects,
} from "d3-geo";
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  Plus,
  MapPin,
  Undo2,
  TriangleAlert,
  CalendarDays,
  Check,
  X,
} from "lucide-react";
import land from "./coarse.json";
import { cities, city } from "./data";
import {
  type Trip,
  type Transfer,
  appendCity,
  day,
  groups,
  town,
  create,
  connectionIssue,
  removable,
  shiftCity,
  time,
  delta,
} from "./domain";
type Edit = (change: (x: Trip) => void) => void;
type Base = { trip: Trip; l: number; money: (v: number) => string };
function strings(l: number) {
  const t = (en: string, ar: string) => (l ? ar : en);
  const n = (v: number) => v.toLocaleString(l ? "ar-EG" : "en-US");
  const clock = (v: number) => time(v).replace(/\d/g, (x) => n(+x));
  return { t, n, clock };
}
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
function MapView({
  slugs,
  active,
  l,
  select,
}: {
  slugs: string[];
  active: string;
  l: number;
  select?: (s: string) => void;
}) {
  const { n, t } = strings(l);
  const towns = slugs.map(city);
  const longitudes = towns.map((c) => c.lon).sort((a, b) => a - b);
  let gap = 0,
    start = 0;
  longitudes.forEach((x, i) => {
    const next = longitudes[i + 1] ?? longitudes[0] + 360;
    if (next - x > gap) {
      start = next;
      gap = next - x;
    }
  });
  const mid = start + (360 - gap) / 2;
  const xs = towns.map((c) => delta(mid, c.lon)),
    ys = towns.map((c) => c.lat);
  const south = Math.min(...ys),
    north = Math.max(...ys);
  const scale = Math.min(
    526 / Math.max(10, 360 - gap),
    204 / Math.max(8, north - south),
  );
  const projection = geoEquirectangular()
    .rotate([-mid, 0])
    .center([0, (north + south) / 2])
    .scale((scale * 180) / Math.PI)
    .translate([320, 152])
    .clipExtent([
      [0, 0],
      [640, 304],
    ]);
  const path = geoPath(projection);
  const points = towns.map((c, i) => [
    320 + xs[i] * scale,
    152 + ((south + north) / 2 - c.lat) * scale,
  ]);
  const shown: number[][] = [];
  const labels = points.map(([x, y], i) => {
    let px = x,
      py = y;
    for (
      let j = 1;
      j < 24 && shown.some(([a, b]) => Math.hypot(a - px, b - py) < 54);
      j++
    ) {
      px = Math.min(
        607,
        Math.max(33, x + Math.cos(j * 2.4) * 30 * Math.sqrt(j)),
      );
      py = Math.min(
        274,
        Math.max(30, y + Math.sin(j * 2.4) * 30 * Math.sqrt(j)),
      );
    }
    shown.push([px, py]);
    return [px, py];
  });
  return (
    <div className="cityMap" dir="ltr">
      <svg
        viewBox="0 0 640 304"
        role="img"
        aria-label={towns.map((c) => c.name[l]).join(" → ")}
      >
        <path d={path(geoGraticule10()) || ""} fill="none" stroke="#ffffff42" />
        <path d={path(land[0] as GeoPermissibleObjects) || ""} fill="#e8f4fc" />
        <path
          d={path(land[1] as GeoPermissibleObjects) || ""}
          fill="none"
          stroke="#98bfd9"
        />
        {points.slice(1).map(([x, y], i) => {
          const [a, b] = points[i],
            d =
              "M" +
              a +
              " " +
              b +
              " Q" +
              (a + x) / 2 +
              " " +
              (Math.min(b, y) - Math.min(60, Math.abs(x - a) / 3)) +
              " " +
              x +
              " " +
              y;
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="white" strokeWidth="5" />
              <path
                d={d}
                fill="none"
                stroke="#c43124"
                strokeWidth="3"
                strokeDasharray="7 4"
              />
            </g>
          );
        })}
        {points.map(([x, y], i) => (
          <g key={i}>
            <line
              x1={x}
              y1={y}
              x2={labels[i][0]}
              y2={labels[i][1]}
              stroke="#091929"
              strokeWidth="1.5"
            />
            <circle cx={x} cy={y} r="4" fill="#c43124" />
          </g>
        ))}
      </svg>
      {labels.map(([x, y], i) => {
        const c = towns[i],
          style = { left: x / 6.4 + "%", top: y / 3.04 + "%" };
        return select ? (
          <button
            key={i}
            className="mapIndex"
            style={style}
            aria-label={t("Show ", "اعرض ") + c.name[l]}
            aria-pressed={active === c.slug}
            onClick={() => select(c.slug)}
          >
            {n(i + 1)}
          </button>
        ) : (
          <span key={i} className="mapIndex" style={style}>
            {n(i + 1)}
          </span>
        );
      })}
    </div>
  );
}
export function RouteBook({
  trip,
  l,
  money,
  title,
  edit,
  date,
  readOnly = false,
  onTimes,
}: Base & {
  title: string;
  edit: Edit;
  date: (i: number) => string;
  readOnly?: boolean;
  onTimes?: () => void;
}) {
  const route = groups(trip),
    multi = route.length > 1;
  const [selected, choose] = useState(route[0].slug),
    [undo, remember] = useState<{
      days: Trip["days"];
      slug: string;
      signature: string;
    } | null>(null);
  const [leg, setLeg] = useState<Transfer>({
    start: 420,
    duration: 120,
    price: 100,
  });
  const modal = useRef<HTMLDialogElement>(null);
  const active = route.find((g) => g.slug === selected) || route[0],
    c = city(active.slug),
    k = route.indexOf(active);
  const chain = useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const list = chain.current;
    const current = list?.querySelector<HTMLButtonElement>("button[aria-pressed=true]");
    if (!list || !current) return;
    const marker = current.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (marker.top < bounds.top || marker.bottom > bounds.bottom) {
      list.scrollTop += marker.top - bounds.top - (bounds.height - marker.height) / 2;
    }
  }, [active.slug, k, route.length]);
  const available = cities.filter((c) => !route.some((g) => g.slug === c.slug));
  const { t, n } = strings(l);
  const conflicts = trip.days.filter((d, i) => connectionIssue(trip, i)).length;
  const last = active.first + active.count - 1;
  const dates = (first: number, count: number) =>
    date(first) + (count > 1 ? " – " + date(first + count - 1) : "");
  const add = (
    <button
      className="primary addCity"
      disabled={!available.length || trip.days.length === 30}
      onClick={() => modal.current?.showModal()}
    >
      <Plus size={16} />
      {t("Add city", "أضف مدينة")}
    </button>
  );
  function reorder(to: number) {
    if (
      !confirm(
        t(
          "The days and visits move together, including fixed appointments. Dates change. Transfer times and costs stay in their slots. Review all connections afterwards. Continue?",
          "تنتقل الأيام والزيارات مع المدينة بما فيها المواعيد المثبّتة وتتغير التواريخ. تبقى أوقات الانتقالات وتكاليفها في مواضعها. راجع التعارضات بعد الترتيب. هل تريد المتابعة؟",
        ),
      )
    )
      return;
    edit((x) => {
      shiftCity(x, k, to);
      remember({
        days: trip.days,
        slug: trip.slug,
        signature: JSON.stringify(x.days),
      });
    });
  }
  return (
    <section className={"book " + (readOnly ? "paperBook" : "")}>
      {!readOnly && (
        <div className="bookTop">
          <div>
            {multi ? (
              <>
                <span className="eyebrow">
                  {n(route.length)} {t("cities", "مدن")} · {n(trip.days.length)}{" "}
                  {t("days", "أيام")} · {trip.currency}
                </span>
                <h1>{title}</h1>
              </>
            ) : (
              <b>{t("Continue your route", "أكمل مسار رحلتك")}</b>
            )}
          </div>
          {add}
        </div>
      )}
      {multi && (
        <>
          <div className="atlasBoard">
            <MapView
              slugs={route.map((g) => g.slug)}
              active={active.slug}
              select={readOnly ? undefined : choose}
              l={l}
            />
            <div className="cityPoster">
              <img src={"/" + c.slug + ".webp"} alt={c.name[l]} />
              <div>
                <span>
                  <MapPin size={16} />
                  {c.country[l]}
                </span>
                <h2>{c.name[l]}</h2>
                <span>
                  <CalendarDays size={15} />
                  {dates(active.first, active.count)}
                </span>
              </div>
            </div>
          </div>
          <div className="chain" ref={chain} role="group" aria-label={t("Route cities", "مدن المسار")}
            onKeyDown={(e) => {
              if (readOnly || e.altKey || e.ctrlKey || e.metaKey) return;
              const buttons = e.currentTarget.querySelectorAll("button");
              const i = Array.from(buttons).indexOf(e.target as HTMLButtonElement);
              const next = ({ Home: 0, End: buttons.length - 1,
                ArrowLeft: i + (l ? 1 : -1), ArrowRight: i + (l ? -1 : 1),
                ArrowUp: i - 2, ArrowDown: i + 2 } as Record<string, number>)[e.key];
              if (i < 0 || !buttons[next]) return;
              e.preventDefault();
              buttons[next].focus();
              choose(route[next].slug);
            }}>
            {route.map((g, j) => {
              const content = (
                <>
                  <span>{n(j + 1)}</span>
                  <img className="routeThumb" src={"/" + g.slug + "-sm.webp"} alt="" />
                  <div>
                    <b>{city(g.slug).name[l]}</b>
                    <small>
                      {t("Day ", "اليوم ")}
                      {n(g.first + 1)}
                      {g.count > 1 && "–" + n(g.first + g.count)}
                    </small>
                  </div>
                </>
              );
              return readOnly ? (
                <div key={g.slug}>{content}</div>
              ) : (
                <button
                  key={g.slug}
                  aria-pressed={g === active}
                  onClick={() => choose(g.slug)}
                >
                  {content}
                </button>
              );
            })}
          </div>
          {!readOnly && (
            <>
              <div className="management">
                <button
                  onClick={() =>
                    document
                      .getElementById("city-" + c.slug)
                      ?.scrollIntoView({ block: "start" })
                  }
                >
                  {t("Go to ", "انتقل إلى ")}
                  {c.name[l]}
                  <ArrowDown size={16} />
                </button>
                <button
                  aria-label={t("Move city earlier", "تقديم المدينة")}
                  disabled={!k}
                  onClick={() => reorder(k - 1)}
                >
                  <ArrowLeft className="flip" size={17} />
                </button>
                <button
                  aria-label={t("Move city later", "تأخير المدينة")}
                  disabled={k === route.length - 1}
                  onClick={() => reorder(k + 1)}
                >
                  <ArrowRight className="flip" size={17} />
                </button>
                <span className="stayLabel">
                  {t("Stay in ", "الإقامة في ")}
                  {c.name[l]}
                </span>
                <div className="counter">
                  <button
                    aria-label={t("Remove day", "حذف يوم")}
                    disabled={active.count === 1 || !removable(trip.days[last])}
                    onClick={() => edit((x) => x.days.splice(last, 1))}
                  >
                    −
                  </button>
                  <span>
                    {n(active.count)}{" "}
                    {t(
                      active.count === 1 ? "day" : "days",
                      active.count === 1 ? "يوم" : "أيام",
                    )}
                  </span>
                  <button
                    aria-label={t("Add day", "إضافة يوم")}
                    disabled={trip.days.length === 30}
                    onClick={() =>
                      edit((x) =>
                        x.days.splice(last + 1, 0, { ...day(), city: c.slug }),
                      )
                    }
                  >
                    +
                  </button>
                </div>
                {active.count === 1 && removable(trip.days[last]) && (
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          t(
                            "Remove this empty city and one transfer?",
                            "إزالة المدينة الفارغة وانتقال واحد؟",
                          ),
                        )
                      ) {
                        edit((x) => {
                          clearStayCity(x, c.slug);
                          x.days.splice(last, 1);
                          x.slug = x.days[0].city ?? x.slug;
                          delete x.days[0].transfer;
                        });
                        choose(route[k ? 0 : 1].slug);
                      }
                    }}
                  >
                    {t("Remove city", "إزالة المدينة")}
                  </button>
                )}
              </div>
              {undo && JSON.stringify(trip.days) === undo.signature && (
                <button
                  onClick={() => {
                    edit((x) => {
                      x.slug = undo.slug;
                      x.days = undo.days;
                    });
                    remember(null);
                  }}
                >
                  <Undo2 size={16} />
                  {t("Undo reorder", "تراجع عن ترتيب المدن")}
                </button>
              )}
            </>
          )}
          {onTimes && (
            <div className="timesLink">
              <button onClick={onTimes}>
                <CalendarDays size={17} />
                {t("Transfer times", "أوقات الانتقال")}
              </button>
              <small>
                {trip.clock === "iana" || trip.clock === "converted"
                  ? t("Local clocks in each city", "التوقيت المحلي لكل مدينة")
                  : t(
                      "Original clock · Preview conversion",
                      "الساعة الأصلية · معاينة التحويل",
                    )}
              </small>
            </div>
          )}
          <div className="connection">
            <span>
              {t(
                "Illustrative route · Sample transfers · No live navigation",
                "مسار توضيحي · انتقالات تجريبية · دون ملاحة حية",
              )}
            </span>
            {conflicts ? (
              <b className="red">
                <TriangleAlert size={15} />
                {readOnly ? (
                  t("Transfer conflicts", "تعارضات الانتقال")
                ) : (
                  <button
                    className="warningLink"
                    onClick={() =>
                      document
                        .querySelector(".leg:has(.issue)")
                        ?.scrollIntoView({ block: "center" })
                    }
                  >
                    {t("Review transfer conflicts", "راجع تعارضات الانتقال")}
                  </button>
                )}{" "}
                · {n(conflicts)}
              </b>
            ) : (
              <b>
                <Check size={16} />
                {t("No transfer conflicts", "لا تعارض في الانتقالات")}
              </b>
            )}
          </div>
        </>
      )}
      {!readOnly && (
        <dialog ref={modal}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget),
                slug = String(data.get("destination"));
              edit((x) => appendCity(x, slug, Number(data.get("stay")), leg));
              choose(slug);
              modal.current?.close();
              e.currentTarget.reset();
              setLeg({ start: 420, duration: 120, price: 100 });
            }}
          >
            <div className="line">
              <h2>{t("Add city", "أضف مدينة")}</h2>
              <button
                type="button"
                aria-label={t("Close", "إغلاق")}
                onClick={() => modal.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              {t("Next city", "المدينة التالية")}
              <select name="destination">
                {available.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {v.name[l]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Days here", "أيام الإقامة")}
              <input
                type="number"
                required
                min={1}
                max={30 - trip.days.length}
                name="stay"
                defaultValue={Math.min(2, 30 - trip.days.length)}
              />
            </label>
            <b>
              {t("Transfer from ", "انتقال من ")}
              {city(route.at(-1)!.slug).name[l]}
            </b>
            <TransferFields
              modern={trip.clock === "iana" || trip.clock === "converted"}
              l={l}
              currency={trip.currency}
              leg={leg}
              change={setLeg}
            />
            <small>
              {trip.clock === "iana" || trip.clock === "converted"
                ? t(
                    "Departure uses the origin city clock. Duration is elapsed time. Sample cost shared by the group.",
                    "المغادرة بتوقيت مدينة الانطلاق. المدة زمن فعلي والتكلفة التجريبية مشتركة.",
                  )
                : t(
                    "Shared example cost. Times use the arrival day without time zone conversion.",
                    "تكلفة مشتركة تجريبية. الأوقات وفق يوم الوصول دون تحويل المناطق الزمنية.",
                  )}
            </small>
            <button className="primary">
              {t("Add to route", "أضف للمسار")}
            </button>
          </form>
        </dialog>
      )}
    </section>
  );
}
