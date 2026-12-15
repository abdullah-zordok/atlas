import React, { useState } from "react";
import { Plane, TriangleAlert, Undo2, Globe2, ArrowRight } from "lucide-react";
import { city } from "./data";
import { time, fitArrival, groups, type Transfer, type Trip } from "./domain";
import { calendar, issues } from "./zones";
import "./clock.css";
import { rules } from "./zone-rules";
type Edit = (f: (x: Trip) => void) => void;
type Base = { trip: Trip; l: number; money: (v: number) => string };
function strings(l: number) {
  const t = (en: string, ar: string) => (l ? ar : en);
  const locale = l ? "ar-EG" : "en-US";
  const n = (v: number) => v.toLocaleString(locale);
  const clock = (v: number) => time(v).replace(/\d/g, (d) => n(+d));
  const date = (s: string) =>
    new Date(s + "T12:00:00Z").toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const duration = (v: number) =>
    [
      v >= 60 ? n(Math.floor(v / 60)) + t(" hr", " س") : "",
      v % 60 ? n(v % 60) + t(" min", " د") : "",
    ]
      .filter(Boolean)
      .join(" ");
  return { t, n, clock, date, duration };
}
function offset(v: number) {
  const seconds = Math.round(Math.abs(v) * 60);
  return (
    (v < 0 ? "−" : "+") +
    [
      Math.floor(seconds / 3600),
      Math.floor(seconds / 60) % 60,
      ...(seconds % 60 ? [seconds % 60] : []),
    ]
      .map((x) => String(x).padStart(2, "0"))
      .join(":")
  );
}
export function TransferFields({
  leg,
  modern = false,
  l,
  currency,
  change,
}: {
  leg: Transfer;
  modern?: boolean;
  l: number;
  currency: string;
  change: (v: Transfer) => void;
}) {
  const { t } = strings(l);
  return (
    <div className="transferFields">
      {modern && (
        <label>
          {t("Departure date", "تاريخ المغادرة")}
          <select
            value={leg.previous ? "prior" : "same"}
            onChange={(e) =>
              change({
                ...leg,
                previous: e.target.value === "prior",
                occurrence: undefined,
              })
            }
          >
            <option value="same">{t("Planned day", "اليوم المحدد")}</option>
            <option value="prior">{t("Day before", "اليوم السابق")}</option>
          </select>
        </label>
      )}
      <label>
        {t("Depart", "المغادرة")}
        <input
          type="time"
          value={time(leg.start)}
          onChange={(e) => {
            if (e.target.value)
              change({
                ...leg,
                occurrence: undefined,
                start: e.target.valueAsNumber / 60000,
              });
          }}
        />
      </label>
      <label>
        {t("Minutes", "الدقائق")}
        <input
          type="number"
          value={leg.duration}
          min={1}
          max={1440}
          onFocus={(e) => e.target.select()}
          onChange={(e) =>
            change({
              ...leg,
              duration: Math.max(
                1,
                Math.min(1440, Math.floor(+e.target.value)),
              ),
            })
          }
        />
      </label>
      <label>
        {t("Shared", "مشترك")} · {currency}
        <input
          type="number"
          min="0"
          max="99999999"
          value={leg.price}
          onFocus={(e) => e.target.select()}
          onChange={(e) =>
            change({
              ...leg,
              price: Math.max(
                0,
                Math.min(99999999, Math.floor(+e.target.value)),
              ),
            })
          }
        />
      </label>
    </div>
  );
}
export function Leg({
  trip,
  i,
  l,
  money,
  edit,
  preview = false,
}: { i: number; edit?: Edit; preview?: boolean } & Base) {
  const { t, n, clock, date, duration } = strings(l);
  const d = trip.days[i],
    leg = d.transfer!,
    detail = issues(trip, i);
  const { info, wrongDay, departureConflict, visitConflict, fixedConflict } =
    detail;
  const { from, to, modern, departure, arrival, dayChange } = info;
  const valid = info.arrivalMinute !== null;
  const fit =
    valid && !wrongDay && !detail.uncertainVisit && visitConflict
      ? fitArrival(d, info.arrivalMinute!)
      : null;
  const source = city(from),
    dest = city(to);
  const endDate =
    arrival?.date ?? (valid ? calendar(info.departDate, dayChange) : null);
  const diff = departure && arrival ? arrival.offset - departure.offset : null;
  const first = d.stops.slice().sort((a, b) => a.start - b.start)[0];
  const update = (v: Transfer) => edit?.((x) => (x.days[i].transfer = v));
  return (
    <section className="leg ticket">
      <div className="ticketTop">
        <span>
          <Plane size={17} />
          {t("Day ", "اليوم ")}
          {n(i + 1)} ·{" "}
          {modern
            ? t("Local time", "التوقيت المحلي")
            : t("Original clock · no conversion", "الساعة الأصلية دون تحويل")}
        </span>
        <bdi>{money(leg.price)}</bdi>
      </div>
      {preview && (
        <div className="oldTime">
          <b>{t("Original schedule", "الموعد الأصلي")}</b> ·{" "}
          <bdi dir="ltr">
            {clock(leg.start)} → {clock(leg.start + leg.duration)}
          </bdi>{" "}
          · {date(info.scheduled)}{" "}
          {leg.start + leg.duration >= 1440 && t("(+1 day)", "(+١ يوم)")}
        </div>
      )}
      <div className="flight">
        <div className="terminal">
          <span className="terminalCity">
            <img alt="" src={"/" + from + "-sm.webp"} />
            <span>
              <small>{t("Departure", "المغادرة")}</small>
              <b>{source.name[l]}</b>
            </span>
          </span>
          <strong dir="ltr">{clock(leg.start)}</strong>
          <span>{date(info.departDate)}</span>
          {modern && (
            <code dir="ltr">
              {info.origin}
              {departure && " · UTC" + offset(departure.offset)}
            </code>
          )}
        </div>
        <div className="elapsed">
          <b>{duration(leg.duration)}</b>
          <div>
            <Plane size={21} />
          </div>
          {diff !== null && (
            <span>
              {diff === 0 ? (
                t("Same offset", "نفس التوقيت")
              ) : (
                <>
                  {t("Clock change", "فرق الساعة")}{" "}
                  <bdi dir="ltr">{offset(diff)}</bdi>
                </>
              )}
            </span>
          )}
        </div>
        <div className="terminal">
          <span className="terminalCity">
            <img alt="" src={"/" + to + "-sm.webp"} />
            <span>
              <small>{t("Arrival", "الوصول")}</small>
              <b>{dest.name[l]}</b>
            </span>
          </span>
          <strong dir="ltr">
            {valid ? clock(arrival?.minutes ?? info.arrivalMinute!) : "—"}
          </strong>
          <span>
            {endDate
              ? date(endDate)
              : t("Awaiting a valid departure", "بانتظار مغادرة صالحة")}
          </span>
          {modern && (
            <code dir="ltr">
              {info.destination}
              {arrival && " · UTC" + offset(arrival.offset)}
            </code>
          )}
          {dayChange !== 0 && (
            <b className="dayDelta">
              {dayChange === 1
                ? t("Next day", "اليوم التالي")
                : dayChange === -1
                  ? t("Previous day", "اليوم السابق")
                  : t("Two days later", "بعد يومين")}
            </b>
          )}
        </div>
      </div>
      {modern && info.choices.length > 1 && (
        <div className="fold">
          <b>
            {t(
              "This departure time occurs twice.",
              "يتكرر وقت المغادرة مرتين.",
            )}
          </b>
          {edit ? (
            <div className="actions">
              {info.choices.map((option, j) => (
                <button
                  key={j}
                  aria-pressed={option.instant === departure?.instant}
                  onClick={() => update({ ...leg, occurrence: option.instant })}
                >
                  {j ? t("Second", "الثانية") : t("First", "الأولى")}{" "}
                  <bdi dir="ltr">UTC{offset(option.offset)}</bdi>
                </button>
              ))}
            </div>
          ) : (
            <span>
              {departure
                ? t(
                    "Selected offset shown above.",
                    "الإزاحة المختارة مبيّنة أعلاه.",
                  )
                : t(
                    "Select an occurrence in the itinerary.",
                    "اختر إحدى المرتين في الجدول.",
                  )}
            </span>
          )}
        </div>
      )}
      {detail.any && (
        <div className="issue" role="status">
          <TriangleAlert size={18} />
          <div>
            {info.status === "gap" && (
              <div>
                {t(
                  "This local time does not exist. Edit the departure time.",
                  "هذا الوقت المحلي غير موجود. عدّل ساعة المغادرة.",
                )}
              </div>
            )}
            {info.status === "repeat" && (
              <div>
                {t(
                  "Choose the first or second departure.",
                  "حدّد المغادرة الأولى أو الثانية.",
                )}
              </div>
            )}
            {info.status === "unsupported" && (
              <div>
                {t(
                  "Time zone data unavailable on this device.",
                  "بيانات المناطق الزمنية غير متاحة على الجهاز.",
                )}
              </div>
            )}
            {wrongDay && (
              <div>
                {t(
                  "Arrival is outside the planned date",
                  "الوصول خارج التاريخ المخطط",
                )}{" "}
                · {date(info.scheduled)}.{" "}
                {t("Review the departure date.", "راجع تاريخ المغادرة.")}
              </div>
            )}
            {detail.transferConflict && (
              <div>
                {t(
                  "The previous transfer arrives after this departure.",
                  "يصل الانتقال السابق بعد موعد هذه المغادرة.",
                )}
              </div>
            )}
            {detail.uncertainVisit && (
              <div>
                {t(
                  "The first visit falls in a skipped or repeated hour. Review its time.",
                  "تقع أول زيارة في ساعة مفقودة أو مكررة. راجع موعدها.",
                )}
              </div>
            )}
            {departureConflict && (
              <div>
                {t(
                  "A visit in the origin city ends after departure.",
                  "تنتهي زيارة في مدينة الانطلاق بعد المغادرة.",
                )}
              </div>
            )}
            {visitConflict && first && (
              <div>
                {t("Arrival overlaps", "يتعارض الوصول مع")}{" "}
                {dest.places[first.place].name[l]} ·{" "}
                <bdi>{clock(first.start)}</bdi>
              </div>
            )}
            {visitConflict && !fit && !wrongDay && !detail.uncertainVisit && (
              <div>
                {fixedConflict || d.stops.some((o) => o.fixed)
                  ? t(
                      "Fixed appointments will not move.",
                      "لن تتحرك المواعيد المثبّتة.",
                    )
                  : t(
                      "Insufficient time in this day.",
                      "لا يوجد وقت كافٍ في هذا اليوم.",
                    )}
              </div>
            )}
          </div>
          {edit && fit && (
            <button onClick={() => edit((x) => (x.days[i].stops = fit))}>
              {t("Start after arrival", "ابدأ بعد الوصول")}
            </button>
          )}
        </div>
      )}
      {edit && (
        <details>
          <summary>{t("Edit transfer", "تعديل الانتقال")}</summary>
          <TransferFields
            modern={modern}
            currency={trip.currency}
            l={l}
            leg={leg}
            change={update}
          />
          <small>
            {modern
              ? t(
                  "Use the departure city clock. Duration is elapsed time.",
                  "اضبط ساعة مدينة المغادرة. المدة هي الزمن الفعلي المنقضي.",
                )
              : t(
                  "Original clock uses the first day of the destination without conversion.",
                  "الساعة الأصلية تستخدم أول يوم في الوجهة دون تحويل.",
                )}
          </small>
        </details>
      )}
    </section>
  );
}

export function ClockBoard({
  trip,
  l,
  money,
  edit,
  summary,
}: Base & { edit: Edit; summary: () => void }) {
  const [preview, show] = useState(false);
  const { t, n } = strings(l);
  const legs = groups(trip).slice(1);
  const legacy = !trip.clock || trip.clock === "legacy";
  const current: Trip = preview ? { ...trip, clock: "converted" } : trip;
  const bad = legs.filter((g) => issues(current, g.first).any);
  return (
    <section className="timeBoard">
      <div className="line boardTitle">
        <div>
          <span className="eyebrow">
            <Globe2 size={16} />
            {t("Journey planner", "مخطط الرحلة")}
          </span>
          <h1>{t("Transfer times", "أوقات الانتقال")}</h1>
        </div>
        <label>
          {t("Trip start", "بداية الرحلة")}
          <input
            type="date"
            min="1000-01-01"
            max="9999-01-01"
            value={trip.date}
            disabled={preview}
            onChange={(e) => {
              if (e.target.value) edit((x) => (x.date = e.target.value));
            }}
          />
        </label>
      </div>
      <div className="modeBanner">
        <div>
          <b>
            {preview
              ? t(
                  "Preview only · no changes saved",
                  "معاينة فقط · لم تُحفظ تغييرات",
                )
              : legacy
                ? t("Original clock", "الساعة الأصلية")
                : t("Local clocks in each city", "التوقيت المحلي لكل مدينة")}
          </b>
          <small>
            {legacy
              ? t(
                  "Read departure on the origin clock and recalculate arrival. Visits and costs stay unchanged.",
                  "يُقرأ وقت المغادرة بتوقيت مدينة الانطلاق ويُعاد حساب الوصول دون تغيير الزيارات أو التكاليف.",
                )
              : t(
                  "Sample times · Each city shows its own local date and time.",
                  "أوقات تجريبية · لكل مدينة تاريخها ووقتها المحليان.",
                )}
          </small>
        </div>
        {legacy ? (
          preview ? (
            <div className="actions">
              <button
                className="primary"
                onClick={() => {
                  edit((x) => (x.clock = "converted"));
                  show(false);
                }}
              >
                {t("Use local clocks", "اعتماد التوقيت المحلي")}
              </button>
              <button onClick={() => show(false)}>
                {t("Cancel", "إلغاء")}
              </button>
            </div>
          ) : (
            <button className="primary" onClick={() => show(true)}>
              {t("Preview conversion", "معاينة التحويل")}
            </button>
          )
        ) : (
          trip.clock === "converted" && (
            <button onClick={() => edit((x) => (x.clock = "legacy"))}>
              <Undo2 size={16} />
              {t("Undo conversion", "تراجع عن التحويل")}
            </button>
          )
        )}
      </div>
      <div className="timeStats">
        <b>
          {n(legs.length)}{" "}
          {t(
            legs.length === 1 ? "transfer" : "transfers",
            legs.length === 1
              ? "انتقال"
              : legs.length === 2
                ? "انتقالان"
                : "انتقالات",
          )}
        </b>
        <span className={bad.length ? "red" : ""}>
          {bad.length
            ? t("Review required", "تحتاج مراجعة") + " · " + n(bad.length)
            : t("No transfer conflicts", "لا تعارض في الانتقالات")}
        </span>
      </div>
      {legs.map((g) => (
        <Leg
          key={g.slug}
          trip={current}
          i={g.first}
          l={l}
          money={money}
          edit={preview ? undefined : edit}
          preview={preview}
        />
      ))}
      <small className="zoneNote">
        {t("Local rules", "القواعد المحلية")} ·{" "}
        <bdi>IANA {rules.version} · 1970–2099</bdi> ·{" "}
        {t(
          "Browser data outside these years",
          "بيانات المتصفح خارج هذه السنوات",
        )}
      </small>
      {!preview && (
        <button className="primary" onClick={summary}>
          {t("Summary & export", "الملخص والتصدير")}
          <ArrowRight size={16} className="flip" />
        </button>
      )}
    </section>
  );
}
