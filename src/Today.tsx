import { useState, useEffect } from "react";
import { Sketch, words } from "./Sketch";
import { inspectDay, today } from "./flow";
import { city } from "./data";
import { town, type Trip } from "./domain";
import { calendar } from "./zones";
export type TodayProps = { trip: Trip; l: number; go: (url: string) => void };
export function Today({ trip, l, go }: TodayProps) {
  const { clock, n, t } = words(l);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const [index, select] = useState<number>();
  const { i, local, date, first, live } = today(trip, now, index);
  const [delay, test] = useState(0);
  const rows = inspectDay(trip, i, delay, first, now),
    next = rows[first];
  const place = city(town(trip, i));
  const name = (k: number) => place.places[rows[k].stop.place].name[l];
  const threat = rows.find(
    (r) =>
      r.k >= first &&
      (r.reasons.length || ((r.stop.fixed || r.stop.slot) && r.late)),
  );
  const fixed = rows.find(
    (r) => r.k >= first && (r.stop.fixed || r.stop.slot) && r.late,
  );
  return (
    <section className="tripReview">
      <label>
        {t("Itinerary day", "يوم الرحلة")}
        <select
          value={i}
          onChange={(e) => {
            select(+e.target.value);
            test(0);
          }}
        >
          {trip.days.map((_, j) => (
            <option key={j} value={j}>
              {calendar(trip.date, j)} · {city(town(trip, j)).name[l]}
            </option>
          ))}
        </select>
      </label>
      <div className="nextVisit todayHero">
        <img alt="" src={"/" + place.slug + "-sm.webp"} />
        <div>
          <small>
            {live
              ? t("Local time", "الوقت المحلي") + " " + clock(local.minutes)
              : t("Scheduled day preview", "معاينة يوم الرحلة")}{" "}
            · <bdi>{local.zone}</bdi>
          </small>
          <h1>
            {next ? (
              <>
                {name(first)} · <bdi>{clock(next.stop.start)}</bdi>
              </>
            ) : (
              t("No more visits", "لا زيارات متبقية")
            )}
          </h1>
          {next && (
            <>
              <button
                className="delay"
                aria-pressed={!!delay}
                onClick={() => test(delay ? 0 : 35)}
              >
                {delay
                  ? t("Clear 35 min delay", "إلغاء تجربة التأخير")
                  : t("Try a 35 min delay", "جرّب تأخير ٣٥ دقيقة")}
              </button>
              <p role="status">
                {threat
                  ? t("First at risk", "أول موعد مهدد") + " · " + name(threat.k)
                  : t("No threatened appointments", "لا مواعيد مهددة")}
                {fixed && (
                  <>
                    <br />
                    {t("Protected", "موعد محمي")} · {name(fixed.k)} (+
                    {n(fixed.late)} {t("min", "د")})
                  </>
                )}
              </p>
              <button
                className="tryOptions"
                onClick={() =>
                  go(
                    "/alternatives/" +
                      trip.id +
                      "/" +
                      i +
                      "/" +
                      first +
                      "/" +
                      delay,
                  )
                }
              >
                {t("Compare options", "قارن البدائل")}
              </button>
              <small>
                {t(
                  "Preview only · local schedule",
                  "محاكاة فقط · بتوقيت المدينة",
                )}
              </small>
            </>
          )}
        </div>
      </div>
      {!!rows.length && (
        <div className="flowGrid">
          <ol className="stopsList">
            {rows.map((r) => (
              <li key={r.k} className={r.k === first ? "nextLine" : ""}>
                <bdi>
                  {clock(r.stop.start)} –{" "}
                  {clock(r.stop.start + r.stop.duration)}
                </bdi>
                <b>
                  {n(r.k + 1)} · {name(r.k)}{" "}
                  {(r.stop.fixed || r.stop.slot) && t("· Protected", "· محمي")}
                </b>
                {r.margin !== undefined && (
                  <small>
                    {t("Transfer", "الانتقال")} {n(r.required)} {t("min", "د")}{" "}
                    · {t("Margin", "الهامش")} <bdi>{n(r.margin)}</bdi>{" "}
                    {t("min", "د")}
                  </small>
                )}
                {r.wallLimited && (
                  <small>
                    {t(
                      "Clock change · shorter local gap used",
                      "تغيّر الساعة · اعتُمد الفاصل المحلي الأقصر",
                    )}
                  </small>
                )}
                {!r.arrival ? (
                  <span className="red">{t("Check time", "راجع الوقت")}</span>
                ) : (
                  r.late > 0 && (
                    <span className="red">
                      {t("Possible arrival", "وصول محتمل")}{" "}
                      <bdi>
                        {r.arrival.date !== date ? r.arrival.date + " " : ""}
                        {clock(r.arrival.minutes)}
                      </bdi>{" "}
                      (+{n(r.late)} {t("min", "د")})
                    </span>
                  )
                )}
              </li>
            ))}
          </ol>
          <div className="routePanel">
            <Sketch
              trip={trip}
              slug={place.slug}
              stops={trip.days[i].stops}
              focus={first > 0 ? first - 1 : first === 0 ? 0 : undefined}
              short={(rows[first > 0 ? first : 1]?.margin ?? 0) < 0}
              l={l}
            />
          </div>
        </div>
      )}
      <button onClick={() => go("/plan/" + trip.id)}>
        {t("Edit itinerary", "تعديل الجدول")}
      </button>
    </section>
  );
}
