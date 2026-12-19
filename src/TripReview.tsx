import { useState } from "react";
import { town, total, type Trip } from "./domain";
import { city } from "./data";
import { inspectDay, transferAlerts } from "./flow";
import { RepairPanel } from "./RepairPanel";
import { words } from "./Sketch";
import "./review.css";

type Props = {
  trip: Trip;
  l: number;
  money: (n: number) => string;
  edit: (fn: (trip: Trip) => void) => void;
  openDay: (day: number, visit?: number) => void;
  budget: () => void;
  transfers: () => void;
};

export function TripReview({
  trip,
  l,
  money,
  edit,
  openDay,
  budget,
  transfers,
}: Props) {
  const { t, n, clock } = words(l);
  const [expanded, expand] = useState(-1);
  const legs = transferAlerts(trip);
  const cost = total(trip);
  const days = trip.days.map((day, i) => ({
    day,
    i,
    alerts: inspectDay(trip, i).filter((r) => r.reasons.length),
  }));
  const count = days.reduce((sum, day) => sum + day.alerts.length, 0);
  const causes = days
    .flatMap((d) => d.alerts)
    .reduce((s, r) => s + r.reasons.length, 0);
  const empty = !days.some((d) => d.day.stops.length);
  return (
    <section className="tripReview">
      <h1>{t("Pre-trip review", "مراجعة الرحلة قبل السفر")}</h1>
      <div className="metrics">
        <div>
          <small>{t("Visits to review", "زيارات تحتاج مراجعة")}</small>
          <strong>{n(count)}</strong>
          <small>
            {t("Reasons", "عدد الأسباب")} · {n(causes)}
          </small>
        </div>
        <div>
          <small>{t("Estimated cost", "التكلفة المقدرة")}</small>
          <strong>{money(cost)}</strong>
        </div>
        <div>
          <small>
            {cost > trip.limit
              ? t("Over budget", "فوق الميزانية")
              : t("Remaining", "المتبقي")}
          </small>
          <strong>{money(Math.abs(trip.limit - cost))}</strong>
        </div>
      </div>
      {legs.map(
        ({ i, info, transferConflict, departureConflict, wrongDay }) => (
          <section className="reviewAlert transferAlert" key={i}>
            <strong>
              {t("Transfer alert", "تنبيه انتقال")} ·{" "}
              {city(town(trip, i - 1)).name[l]} {l ? "←" : "→"}{" "}
              {city(town(trip, i)).name[l]}
            </strong>
            <bdi>
              {info.departDate} · {clock(trip.days[i].transfer!.start)} ·{" "}
              {info.origin}
            </bdi>
            {transferConflict ? (
              <span>
                {t(
                  "Departure precedes arrival in this city",
                  "المغادرة تسبق الوصول لهذه المدينة",
                )}
              </span>
            ) : (
              <span>
                {info.status !== "ok"
                  ? t("Check transfer time", "راجع توقيت الانتقال")
                  : departureConflict
                    ? t(
                        "Visit extends past departure",
                        "زيارة تتجاوز موعد المغادرة",
                      )
                    : wrongDay
                      ? t("Arrival date differs", "تاريخ الوصول مختلف")
                      : t(
                          "Check arrival and first visit",
                          "راجع الوصول وأول زيارة",
                        )}
              </span>
            )}
            <button onClick={transfers}>
              {t("Review transfers", "راجع الانتقالات")}
            </button>
          </section>
        ),
      )}
      {cost > trip.limit && (
        <button onClick={budget}>{t("Review budget", "راجع الميزانية")}</button>
      )}
      {!trip.transit && (
        <p>
          {t(
            "Travel gap estimates are off. Open a day to enable them.",
            "تقديرات الفواصل متوقفة. افتح يومًا لتفعيلها.",
          )}
        </p>
      )}
      {empty ? (
        <p role="status">
          {t("No visits planned yet.", "لم تُضف زيارات بعد.")}{" "}
          <button onClick={() => openDay(0)}>
            {t("Open plan", "افتح الجدول")}
          </button>
        </p>
      ) : (
        count === 0 &&
        legs.length === 0 && (
          <p role="status">
            {t(
              "No detected visit conflicts.",
              "لا توجد تعارضات زيارات مكتشفة.",
            )}
          </p>
        )
      )}
      {days
        .filter(({ alerts, i }) => alerts.length || trip.repairBack?.i === i)
        .map(({ alerts, i }) => (
          <article key={i} className="reviewDay">
            <h2>
              {t("Day", "اليوم")} {n(i + 1)} · {city(town(trip, i)).name[l]}
            </h2>
            {alerts.map(({ stop, k, reasons, arrival, late, wallLimited }) => (
              <div className="reviewAlert" key={k}>
                <strong>
                  {city(town(trip, i)).places[stop.place].name[l]}
                </strong>
                <bdi>
                  {clock(stop.start)} – {clock(stop.start + stop.duration)}
                </bdi>
                {reasons.map((reason) => (
                  <span key={reason}>
                    {
                      {
                        clock: t("Check local time", "راجع التوقيت المحلي"),
                        overlap: t("Overlapping visits", "تداخل الزيارات"),
                        travel: t(
                          "Insufficient travel time",
                          "وقت الانتقال غير كافٍ",
                        ),
                        departure: t("Departure conflict", "تعارض المغادرة"),
                        arrival: t("Arrival conflict", "تعارض الوصول"),
                        end: t("Ends next day", "ينتهي غدًا"),
                      }[reason]
                    }
                  </span>
                ))}
                {wallLimited && (
                  <span>
                    {t(
                      "Clock change · the shorter local gap determines the required transfer.",
                      "تغيّر الساعة · نعتمد الفاصل المحلي الأقصر للتحقق من مهلة الانتقال.",
                    )}
                  </span>
                )}
                {arrival && late > 0 && (
                  <b>
                    {t("Earliest arrival", "أقرب وصول")}{" "}
                    <bdi>{clock(arrival.minutes)}</bdi> · +{n(late)}{" "}
                    {t("min", "د")} · {arrival.zone}
                  </b>
                )}
                <button onClick={() => openDay(i, k)}>
                  {t("Open itinerary day", "افتح يوم الرحلة")}
                </button>
              </div>
            ))}
            {trip.transit && (
              <button
                onClick={() => expand(expanded === i ? -1 : i)}
                aria-expanded={expanded === i}
              >
                {t("Review proposed schedule", "راجع الجدول المقترح")}
              </button>
            )}
            {expanded === i && (
              <RepairPanel
                trip={trip}
                i={i}
                l={l}
                edit={edit}
                begin={() => {}}
                reset={() => {}}
                locate={(k) => openDay(i, k)}
              />
            )}
          </article>
        ))}
    </section>
  );
}
