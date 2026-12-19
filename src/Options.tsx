import { useState } from "react";
import { town, total, time, type Trip } from "./domain";
import { city } from "./data";
import { words } from "./Sketch";
import { calendar, zones } from "./zones";
import {
  inspectDay,
  propose,
  restore,
  version,
  type Receipt,
  type Task,
  type Choice,
} from "./flow";
import { CalendarExport } from "./CalendarExport";
import type { TodayProps } from "./Today";
type Props = TodayProps & {
  tasks: Task[];
  back?: Receipt;
  commit: (t: Trip, a: Task[], back: Receipt | null) => boolean;
  money: (v: number) => string;
  download: (name: string, data: string) => void;
};
export function Options({
  trip,
  l,
  go,
  tasks,
  back,
  commit,
  money,
  download,
}: Props) {
  const { t, n, clock } = words(l);
  const parts = location.pathname.split("/");
  const i = trip.days[+parts[3]]
      ? +parts[3]
      : back?.id === trip.id && trip.days[back.i]
        ? back.i
        : 0,
    day = trip.days[i],
    slug = town(trip, i);
  const first = day.stops[+parts[4]] ? +parts[4] : 0,
    delay = parts[5] === "35" ? 35 : 0;
  const [now, tick] = useState(Date.now);
  const [elapsed, notify] = useState(false);
  const rows = inspectDay(trip, i, delay, first, now);
  const choices = rows.filter(
    (r) => r.k >= first && !r.stop.fixed && !r.stop.slot,
  );
  const [which, pick] = useState(
    choices.find((r) => r.k > first && r.late)?.k ?? choices[0]?.k ?? -1,
  );
  const [mode, choose] = useState<Choice>("defer");
  const [open, start] = useState(480),
    [close, end] = useState(1200);
  const revision = JSON.stringify([
    version(trip),
    tasks.filter((a) => a.trip === trip.id).map((a) => [a.id, a.link]),
  ]);
  const [expected, accept] = useState(revision);
  const stale = revision !== expected;
  const mine = back?.id === trip.id && back.i === i ? back : undefined;
  const undo = mine && restore(trip, mine);
  const trial = propose(
    trip,
    tasks,
    i,
    first,
    delay,
    which,
    mode,
    open,
    close,
    now,
  );
  const label = (k: number) => city(slug).places[day.stops[k].place].name[l];
  const card = [
    city(slug).name[l] + " · " + calendar(trip.date, i) + " · " + zones[slug],
    ...day.stops.map(
      (v, k) =>
        clock(v.start) + " – " + clock(v.start + v.duration) + "   " + label(k),
    ),
  ];
  const [done, mark] = useState(false);
  const linked = day.stops[which]?.prepId;
  return (
    <section className="tripReview">
      <h1>{t("Adjust the day", "تعديل اليوم")}</h1>
      <bdi>{card[0]}</bdi>
      {mine && (
        <div className="flowPanel">
          <b>{t("Last change", "آخر تعديل")}</b>
          {undo ? (
            <button
              className="undoChoice"
              onClick={() => {
                if (commit(undo, tasks, null)) {
                  mark(false);
                  accept(
                    JSON.stringify([
                      version(undo),
                      tasks
                        .filter((a) => a.trip === trip.id)
                        .map((a) => [a.id, a.link]),
                    ]),
                  );
                }
              }}
            >
              {t("Undo change", "تراجع عن التعديل")}
            </button>
          ) : (
            t(
              "Schedule changed. Undo unavailable.",
              "تغيّر الجدول. التراجع غير متاح.",
            )
          )}
        </div>
      )}
      {stale ? (
        <div role="alert" className="flowPanel">
          {t(
            "Trip changed. Reload before comparing.",
            "تغيّرت الرحلة. أعد التحميل قبل المقارنة.",
          )}
          <button onClick={() => location.reload()}>
            {t("Reload", "تحديث")}
          </button>
        </div>
      ) : done || undo ? (
        <div className="nextVisit">
          <h2>{t("Updated itinerary", "الجدول المحدّث")}</h2>
          {card.slice(1).map((line, k) => (
            <p key={k}>{line}</p>
          ))}
        </div>
      ) : choices.length ? (
        <div className="flowPanel">
          <label>
            {t("Flexible visit", "زيارة مرنة")} · +{n(delay)} {t("min", "د")}
            <select value={which} onChange={(e) => pick(+e.target.value)}>
              {choices.map((r) => (
                <option key={r.k} value={r.k}>
                  {clock(r.stop.start)} · {label(r.k)}
                </option>
              ))}
            </select>
          </label>
          <small>
            {t(
              "Demo opening window for remaining visits · verify with each venue.",
              "ساعات تجريبية للزيارات المتبقية · تحقّق من كل معلم.",
            )}
          </small>
          <div className="flowTimes">
            {[open, close].map((v, k) => (
              <label key={k}>
                {k ? t("Closes", "الإغلاق") : t("Opens", "الفتح")}
                <input
                  type="time"
                  value={isNaN(v) ? "" : time(v)}
                  onChange={(e) =>
                    (k ? end : start)(e.target.valueAsNumber / 60000)
                  }
                />
              </label>
            ))}
          </div>
          <div className="flowActions">
            {(["defer", "skip"] as const).map((m) => (
              <button
                key={m}
                className={m}
                aria-pressed={mode === m}
                onClick={() => choose(m)}
              >
                {m === "defer"
                  ? t("Defer to day’s end", "تأجيل لنهاية اليوم")
                  : t("Skip visit", "تجاوز الزيارة")}
              </button>
            ))}
          </div>
          {trial ? (
            <>
              <div className="compareDay">
                <b>{t("Visit", "الزيارة")}</b>
                <b>{t("Before", "قبل")}</b>
                <b>{t("After", "بعد")}</b>
                {[...trial.order, ...(mode === "skip" ? [which] : [])].map(
                  (k, j) => (
                    <div key={k}>
                      <span>{label(k)}</span>
                      <bdi>{clock(day.stops[k].start)}</bdi>
                      <bdi>
                        {trial.result.days[i].stops[j]
                          ? clock(trial.result.days[i].stops[j].start)
                          : "—"}
                      </bdi>
                    </div>
                  ),
                )}
              </div>
              <b>
                {t("Trip estimate", "تقدير الرحلة")} ·{" "}
                <bdi>
                  {money(total(trip))} → {money(total(trial.result))}
                </bdi>
              </b>
              <small>
                {t(
                  "Expenses and settlements stay unchanged.",
                  "المصروفات والتسويات لا تتغير.",
                )}
              </small>
              {elapsed && <p role="alert">{t("Time has advanced. Check the refreshed times before confirming.", "مرّ وقت أثناء المعاينة. راجع المواعيد المحدّثة قبل التأكيد.")}</p>}
              <button
                className="primary applyChoice"
                onClick={() => {
                  const fresh = propose(
                    trip,
                    tasks,
                    i,
                    first,
                    delay,
                    which,
                    mode,
                    open,
                    close,
                    Date.now(),
                  );
                  if (!fresh || fresh.receipt.after !== trial.receipt.after) {
                    notify(true);
                    tick(Date.now());
                    return;
                  }
                  if (commit(trial.result, tasks, trial.receipt)) {
                    mark(true);
                    accept(
                      JSON.stringify([
                        version(trial.result),
                        tasks
                          .filter((a) => a.trip === trip.id)
                          .map((a) => [a.id, a.link]),
                      ]),
                    );
                  }
                }}
              >
                {t("Apply this option", "اعتماد هذا البديل")}
              </button>
            </>
          ) : (
            <p role="status">
              {mode === "skip" &&
              linked &&
              tasks.some((a) => a.link === linked && a.trip === trip.id)
                ? t(
                    "Relink the preparation task first.",
                    "أعد ربط مهمة التجهيز أولًا.",
                  )
                : t(
                    "No safe change within these hours. Check protected visits, local times, transfers or existing day alternatives.",
                    "لا تغيير آمن ضمن هذه الساعات. راجع المواعيد المحمية والتوقيت والانتقالات وبدائل اليوم السابقة.",
                  )}
            </p>
          )}
        </div>
      ) : (
        <p>{t("No flexible visits.", "لا زيارات مرنة.")}</p>
      )}
      {!!day.stops.length && (
        <button
          className="dayFile"
          onClick={() => download("atlas-day.txt", card.join("\n"))}
        >
          {t("Download current day card", "تنزيل بطاقة اليوم الحالي")}
        </button>
      )}
      <CalendarExport trip={trip} l={l} go={go} download={download} />
    </section>
  );
}
