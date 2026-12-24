import { useState, useRef } from "react";
import { Clock3, Undo2 } from "lucide-react";
import { isEstimate, town, type Trip } from "./domain";
import { city } from "./data";
import { travelName, words } from "./Sketch";
import { section } from "./transit";
import {
  applyRepair,
  canUndoRepair,
  repairPlan,
  repairKey,
  undoRepair,
} from "./repair";
import "./repair.css";

type Props = {
  trip: Trip;
  i: number;
  l: number;
  edit: (f: (x: Trip) => void) => void;
  begin: () => void;
  reset: () => void;
  locate: (k: number) => void;
};
export function RepairPanel({ trip, i, l, edit, begin, reset, locate }: Props) {
  const [review, set] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const { t, n, clock } = words(l);
  const stops = trip.days[i].stops,
    slug = town(trip, i),
    places = city(slug).places;
  const key = repairKey(trip, i);
  const back =
    trip.repairBack?.i === i && canUndoRepair(trip) ? trip.repairBack : null;
  const plan = review === key ? repairPlan(trip, i) : null;
  // Travel checks are on for new trips, so stay quiet until a gap needs repair.
  if (!review && !back && repairPlan(trip, i).state === "none") return null;
  const focus = () => {
    const previous = document.activeElement;
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== previous) return;
      const el = root.current;
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest" });
    });
  };
  const open = () => {
    begin();
    set(key);
    focus();
  };
  const close = () => {
    set(undefined);
    focus();
  };
  const min = (v: number) => n(v) + t(" min", " د");
  const end = (v: number) => clock(v) + (v >= 1440 ? " +1" : "");
  const comparison = (before: string, after: string) => (
    <span className="repairPair">
      <bdi>{before}</bdi>
      <span>{t("→", "←")}</span>
      <bdi>{after}</bdi>
    </span>
  );
  const message = {
    fixed: t(
      "This time is fixed. Review it manually.",
      "الموعد مثبّت. راجعه يدويًا.",
    ),
    linked: t(
      "This visit is linked to a rescheduled slot.",
      "الزيارة مرتبطة بموعد إعادة جدولة محمي.",
    ),
    clock: t(
      "No unambiguous local time fits. Check the city clock and transfers.",
      "لا يوجد توقيت محلي صالح ومحدد. راجع ساعة المدينة والانتقالات.",
    ),
    arrival: t(
      "No room after arrival. Check the transfer.",
      "لا توجد فسحة بعد الوصول. راجع الانتقال.",
    ),
    departure: t(
      "This visit would finish after departure.",
      "ستنتهي الزيارة بعد المغادرة.",
    ),
    end: t(
      "This visit would run past midnight.",
      "ستمتد الزيارة لما بعد منتصف الليل.",
    ),
  };
  return (
    <div
      ref={root}
      tabIndex={-1}
      className="repair"
      onKeyDown={(e) => {
        if (review && e.key === "Escape") close();
      }}
    >
      {!review ? (
        <div className="repairActions">
          {back ? (
            <>
              <b>{t("Visit times updated", "حُدّثت المواعيد")}</b>
              <button
                onClick={() => {
                  begin();
                  reset();
                  edit((x) => undoRepair(x, back.after));
                  focus();
                }}
              >
                <Undo2 size={16} />
                {t("Undo delays", "تراجع عن التأخير")}
              </button>
            </>
          ) : (
            <>
              <b>{t("Keep visit order", "بنفس ترتيب الزيارات")}</b>
              <button onClick={open}>
                {t("Preview gap repair", "معاينة إصلاح الفواصل")}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="repairReview">
          <div
            className="repairTitle"
            style={{
              backgroundImage:
                "linear-gradient(90deg,#082d49ed,#082d49b3),url(/" +
                slug +
                "-sm.webp)",
            }}
          >
            <b>
              <Clock3 size={19} />
              {t("Travel gaps", "فواصل الانتقال")} · {city(slug).name[l]}
            </b>
            {plan?.state === "ready" && (
              <div className="repairStats">
                <span>
                  {t("Total delay", "مجموع التأخير")}{" "}
                  <strong>{min(plan.total)}</strong>
                </span>
                <span>
                  {t("Day ends", "نهاية اليوم")}{" "}
                  <strong>
                    {comparison(end(plan.beforeEnd), end(plan.afterEnd))}
                  </strong>
                </span>
              </div>
            )}
          </div>
          {!plan ? (
            <p role="alert">
              {t(
                "The schedule changed. Preview again.",
                "تغيّر الجدول. أعد المعاينة.",
              )}
            </p>
          ) : plan.state === "none" ? (
            <p>{t("No delays needed.", "لا حاجة لتأخير الزيارات.")}</p>
          ) : plan.state === "blocked" ? (
            <p role="alert">
              <b>
                {n(plan.index + 1)} · {places[stops[plan.index].place].name[l]}
              </b>
              <br />
              {message[plan.reason]}{" "}
              {plan.at !== undefined &&
                (plan.reason === "fixed" || plan.reason === "linked") && (
                  <span className="repairConflict">
                    <span>
                      {t("Scheduled", "الموعد الحالي")}
                      <bdi>{clock(stops[plan.index].start)}</bdi>
                    </span>
                    <span>
                      {t("Earliest start", "أقرب بداية")}
                      <bdi>{clock(plan.at)}</bdi>
                    </span>
                    <span>
                      {t("Short by", "النقص")}
                      <bdi>{min(plan.at - stops[plan.index].start)}</bdi>
                    </span>
                  </span>
                )}
              {t("Nothing changed.", "لم يتغيّر أي موعد.")}
            </p>
          ) : (
            <>
              <div className="repairLine repairLabels">
                <span>{t("Visit", "الزيارة")}</span>
                <span>{t("Before", "قبل")}</span>
                <span>{t("After", "بعد")}</span>
                <span>{t("Δ min", "الفرق د")}</span>
              </div>
              {plan.after.map((s, k) => (
                <div className="repairLine" key={k}>
                  <span>
                    {n(k + 1)} · {places[s.place].name[l]}
                    {k > 0 && (
                      <small>
                        {t("Gap", "الفاصل")}{" "}
                        {comparison(
                          n(section(trip, i, stops[k - 1], stops[k]).available),
                          min(section(trip, i, plan.after[k - 1], s).available),
                        )}
                      </small>
                    )}
                  </span>
                  <bdi>{clock(stops[k].start)}</bdi>
                  <bdi>{clock(s.start)}</bdi>
                  <bdi dir="ltr">
                    {plan.delays[k] ? "+" + n(plan.delays[k]) : "—"}
                  </bdi>
                </div>
              ))}
              <p>
                {trip.transit && isEstimate(trip.transit.mode)
                  ? trip.transit.mode === "auto"
                    ? t(
                        "Estimated on foot or by public transport",
                        "تقدير سيرًا أو بالمواصلات العامة",
                      )
                    : t("Estimated ", "تقدير الانتقال ") +
                      travelName(l, trip.transit.mode as "walk")
                  : trip.transit?.mode === "speed"
                  ? t("Straight-line estimate at ", "تقدير بخط مستقيم بسرعة ") +
                    n(trip.transit.value) +
                    t(" km/h", " كم/س")
                  : t("Fixed gap of ", "فاصل ثابت ") +
                    min(trip.transit!.value)}{" "}
                ·{" "}
                {t(
                  "Local times, no live routing. Order and durations stay the same.",
                  "بالتوقيت المحلي دون ملاحة حية. الترتيب والمدد ثابتة.",
                )}
              </p>
            </>
          )}
          <div className="repairActions">
            <button onClick={close}>{t("Cancel", "إلغاء")}</button>
            {!plan ? (
              <button onClick={open}>
                {t("Review again", "أعد المعاينة")}
              </button>
            ) : plan.state === "blocked" ? (
              <button
                onClick={() => {
                  set(undefined);
                  locate(plan.index);
                }}
              >
                {t("Review visit", "راجع الزيارة")}
              </button>
            ) : (
              plan.state === "ready" && (
                <button
                  onClick={() => {
                    begin();
                    reset();
                    edit((x) => applyRepair(x, i, review));
                    close();
                  }}
                >
                  {t("Apply delays", "تطبيق التأخير")}
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
