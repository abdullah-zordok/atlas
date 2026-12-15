import { useState, useRef } from "react";
import {
  CalendarDays,
  Undo2,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";
import { city } from "./data";
import { words } from "./Sketch";
import { connectionIssue, type Trip } from "./domain";
import { calendar } from "./zones";
import { lodgingTotal } from "./lodging";
import {
  reviewMove,
  canRestore,
  restoreMove,
  scope,
  commitMove,
  validStart,
  offset,
  counts,
} from "./move";
import "./move.css";
type Props = {
  trip: Trip;
  l: number;
  money: (v: number) => string;
  edit: (f: (x: Trip) => void) => void;
};
export function MoveReview({ trip, l, money, edit }: Props) {
  const { t, n, locale } = words(l);
  const [date, setDate] = useState(trip.date);
  const input = useRef<HTMLInputElement>(null);
  const fmt = (s: string) =>
    new Date(s + "T12:00Z").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const keep = reviewMove(trip, date, false),
    move = reviewMove(trip, date, true);
  const pending = date !== trip.date,
    delta = offset(trip.date, date),
    before = lodgingTotal(trip);
  const cancel = () => {
    setDate(trip.date);
    input.current?.focus();
  };
  const bump = (v: number) => calendar(validStart(date) ? date : trip.date, v);
  const apply = (shift: boolean) => {
    edit((x) => commitMove(x, date, shift, scope(trip)));
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLInputElement>(".moveReview input")
        ?.focus({ preventScroll: true }),
    );
  };
  const options = [
    t("Keep dates", "تثبيت التواريخ"),
    t("Shift with trip", "النقل مع الرحلة"),
  ];
  const variants = [keep.trip, move.trip].map((x) => x && counts(x));
  const wide = [trip, keep.trip, move.trip].some(
    (x) => x && lodgingTotal(x) > 99999,
  );
  const src = (v: ReturnType<typeof counts>["rows"][number]) =>
    v.override
      ? t("Manual", "يدوي")
      : v.weekly
        ? t("Weekly", "أسبوعي")
        : t("Base", "أساسي");
  return (
    <section
      className={"moveReview" + (wide ? " moveWide" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
    >
      <div className="moveTop">
        <div>
          <b>
            <CalendarDays size={19} />
            {t("Review lodging", "مراجعة المبيت")}
          </b>
          <small>
            {t("Current start", "البداية الحالية")} · {fmt(trip.date)}
          </small>
        </div>
        <bdi>{money(before)}</bdi>
      </div>
      <div className="moveDates">
        <label>
          {t("Start date", "تاريخ البدء")}
          <input
            type="date"
            min="1000-01-01"
            max="9999-01-01"
            ref={input}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {[-7, 7].map((i) => (
          <button
            key={i}
            disabled={!validStart(bump(i))}
            onClick={() => setDate(bump(i))}
          >
            {i < 0 ? (
              <>
                <ChevronLeft className="flip" size={15} />
                {t("Earlier week", "قبل أسبوع")}
              </>
            ) : (
              <>
                {t("Later week", "بعد أسبوع")}
                <ChevronRight className="flip" size={15} />
              </>
            )}
          </button>
        ))}
      </div>
      {!pending && canRestore(trip) && (
        <div className="moveUndo">
          <span role="status">
            {t("Moved from ", "نُقلت من ")}
            {fmt(trip.moveBack!.date)}
          </span>
          <button onClick={() => edit(restoreMove)}>
            <Undo2 size={16} />
            {t("Undo date change", "تراجع عن تغيير التاريخ")}
          </button>
        </div>
      )}
      {!pending ? (
        <small>
          {t(
            "Compare both prices before saving a new start date.",
            "قارن تكلفة المبيت قبل حفظ التاريخ الجديد.",
          )}
        </small>
      ) : (
        <>
          {!keep.trip ? (
            <p role="alert">
              {t(
                "Choose a valid date from 1000-01-01 through 9999-01-01.",
                "اختر تاريخًا صالحًا بين 1000-01-01 و9999-01-01.",
              )}
            </p>
          ) : (
            <>
              <div className="moveLine" aria-live="polite">
                <b>
                  {fmt(date)} – {fmt(calendar(date, trip.days.length - 1))}
                </b>
                <span>
                  {delta > 0 ? "+" : ""}
                  {n(delta)}{" "}
                  {t(
                    Math.abs(delta) === 1 ? "day" : "days",
                    Math.abs(delta) > 2 && Math.abs(delta) <= 10
                      ? "أيام"
                      : Math.abs(delta) > 10
                        ? "يومًا"
                        : "يوم",
                  )}
                </span>
              </div>
              <div className="moveChoices">
                {[keep, move].map((o, k) => {
                  const x = o.trip;
                  if (!x)
                    return (
                      <div key={k} className="moveBlock" role="alert">
                        <h3>{options[k]}</h3>
                        {o.error === "collision" ? (
                          <>
                            <b>
                              {city(o.slug).name[l]} · {fmt(o.date)}
                            </b>
                            <p>
                              {t(
                                "A stored manual price already exists. Choose another date to avoid replacing it.",
                                "سعر يدوي محفوظ لهذه الليلة. اختر موعدًا آخر لتجنّب استبداله.",
                              )}
                            </p>
                          </>
                        ) : (
                          t(
                            "The shifted rule exceeds the supported dates.",
                            "الفترة المنقولة تتجاوز التواريخ المتاحة.",
                          )
                        )}
                      </div>
                    );
                  const c = variants[k]!,
                    sum = lodgingTotal(x),
                    diff = sum - before;
                  return (
                    <div
                      key={k}
                      className="moveChoice"
                      data-mode={k ? "shift" : "keep"}
                    >
                      <h3>{options[k]}</h3>
                      <bdi className="moveSum">{money(sum)}</bdi>
                      <span className={diff > 0 ? "moveUp" : "moveDiff"}>
                        {diff ? (
                          <bdi>
                            {diff > 0 ? "+" : ""}
                            {money(diff)}
                          </bdi>
                        ) : (
                          t("No change", "دون فرق")
                        )}
                      </span>
                      <dl>
                        {[
                          [t("Manual", "يدوي"), c.manual],
                          [t("Weekly", "أسبوعي"), c.weekly],
                          [t("Inactive nights", "ليالٍ معلّقة"), c.off.length],
                          [t("Inactive rules", "قواعد معلّقة"), c.paused.length],
                        ].map(([label, num]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{n(+num)}</dd>
                          </div>
                        ))}
                      </dl>
                      <button className="primary" onClick={() => apply(!!k)}>
                        <Check size={16} />
                        {k
                          ? t("Apply shift", "اعتماد النقل")
                          : t("Apply fixed dates", "اعتماد التثبيت")}
                      </button>
                    </div>
                  );
                })}
              </div>
              {variants.some((c) => c && (c.off.length || c.paused.length)) && (
                <details className="moveInactive">
                  <summary>{t("Inactive prices", "الأسعار المعلّقة")}</summary>
                  {variants.map(
                    (c, k) =>
                      c &&
                      c.off.length + c.paused.length > 0 && (
                        <div key={k}>
                          <b>{options[k]}</b>
                          {c.off.map((v) => (
                            <p key={v.slug + v.date}>
                              <span>
                                {city(v.slug).name[l]} · {fmt(v.date)}
                              </span>
                              <span>
                                <bdi>{money(v.rate)}</bdi> × {n(v.rooms)}
                              </span>
                            </p>
                          ))}
                          {c.paused.map((w) => (
                            <p key={w.slug}>
                              <span>
                                {city(w.slug).name[l]} · {fmt(w.first)} –{" "}
                                {fmt(w.last)}
                              </span>
                              <span>
                                <bdi>{money(w.rate)}</bdi> × {n(w.rooms)}
                              </span>
                            </p>
                          ))}
                        </div>
                      ),
                  )}
                </details>
              )}
              <small>
                {t(
                  "Keep dates retains the original calendar prices. Shifting moves active manual nights and weekly ranges. Weekdays stay the same. Manual rates win. Inactive manual dates stay put.",
                  "التثبيت يبقي الأسعار في تواريخها. النقل يحرّك الليالي اليدوية السارية وفترات القواعد مع بقاء أيام الأسبوع. الأولوية لليدوي، والتواريخ اليدوية المعلّقة لا تتحرك.",
                )}
              </small>
              {keep.trip.days.some((_, i) =>
                connectionIssue(keep.trip!, i),
              ) && (
                <p role="alert">
                  {t(
                    "Check transfer times on these dates.",
                    "راجع تعارضات الانتقالات في هذه التواريخ.",
                  )}
                </p>
              )}
              {move.trip && (
                <details className="moveCompare">
                  <summary>
                    {t("Compare night by night", "مقارنة كل ليلة")}
                  </summary>
                  <div>
                    <b>{t("Night", "الليلة")}</b>
                    <b>{options[0]}</b>
                    <b>{options[1]}</b>
                  </div>
                  {variants[0]!.rows.map((v, i) => (
                    <div key={v.date}>
                      <span>
                        {city(v.slug).name[l]}
                        <small>{fmt(v.date)}</small>
                      </span>
                      {[v, variants[1]!.rows[i]].map((p, j) => (
                        <span key={j}>
                          <bdi>{money(p.amount)}</bdi>
                          <small>{src(p)}</small>
                        </span>
                      ))}
                    </div>
                  ))}
                </details>
              )}
            </>
          )}
          <button className="moveCancel" onClick={cancel}>
            {t("Cancel", "إلغاء")}
          </button>
        </>
      )}
    </section>
  );
}
