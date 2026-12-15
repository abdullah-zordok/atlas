import { Sketch } from "./Sketch";
import { TransitPanel, info } from "./TransitPanel";
import { useState } from "react";
import {
  CalendarClock,
  Undo2,
  ArrowRight,
  CheckCircle2,
  LockKeyhole,
} from "lucide-react";
import { type Trip, time, town, total, cost } from "./domain";
import { city } from "./data";
import { minutes } from "./flex";
import { calendar } from "./zones";
import {
  booked,
  reserve,
  unschedule,
  unchanged,
  windowsFor,
} from "./reschedule";
import "./queue.css";
type Props = {
  trip: Trip;
  i: number;
  l: number;
  money: (x: number) => string;
  edit: (fn: (x: Trip) => void) => void;
};
function labels(l: number, trip: Trip) {
  const locale = l ? "ar-EG" : "en-US",
    n = (v: number) => v.toLocaleString(locale, { useGrouping: false });
  const clock = (v: number) =>
    (v === 1440 ? "24:00" : time(v)).replace(/\d/g, (x) => n(+x));
  const t = (a: string, b: string) => (l ? b : a);
  const date = (j: number) =>
    t("Day ", "يوم ") +
    n(j + 1) +
    " · " +
    new Date(calendar(trip.date, j) + "T12:00Z").toLocaleDateString(locale, {
      timeZone: "UTC",
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  return { clock, n, t, date, min: (v: number) => n(v) + t(" min", " د") };
}
export function Queue(props: Props) {
  const { trip, i, l, money, edit } = props,
    f = trip.days[i].flex!,
    c = city(town(trip, i));
  const [active, set] = useState(-1);
  const { clock, n, t, date, min } = labels(l, trip);
  const waiting = f.deferred.filter((k) => !booked(trip, f, k));
  return (
    <section className="queue">
      <div className="qHead">
        <img src={"/" + c.slug + "-sm.webp"} alt="" />
        <div>
          <small>
            {c.name[l]} · {date(i)}
          </small>
          <h3>{t("Deferred visits", "الزيارات المؤجّلة")}</h3>
        </div>
        <b role="status">
          {waiting.length
            ? t("Awaiting a time · ", "بانتظار موعد · ") + n(waiting.length)
            : t("All scheduled", "اكتملت الجدولة")}
        </b>
      </div>
      {f.deferred.map((k) => {
        const o = f.source[k],
          b = booked(trip, f, k),
          s = b?.stop ?? o;
        return (
          <div className="qEntry" key={k}>
            <div className="qLine">
              <div>
                <b>{c.places[o.place].name[l]}</b>
                <small>
                  {min(s.duration)} · <bdi>{money(s.price * trip.party)}</bdi>{" "}
                  {t("for group", "للمجموعة")}
                </small>
              </div>
              {b ? (
                <>
                  <div className="scheduled">
                    <CheckCircle2 size={18} />
                    {date(b.day)} ·{" "}
                    <bdi dir="ltr">
                      {clock(s.start)} – {clock(s.start + s.duration)}
                    </bdi>
                  </div>
                  {unchanged(trip, f, k) ? (
                    <button onClick={() => edit((x) => unschedule(x, i, k))}>
                      <Undo2 size={16} />
                      {t("Undo scheduling", "تراجع عن الجدولة")}
                    </button>
                  ) : (
                    <small>
                      {t("Edited later · Protected", "تعديل لاحق · محمي")}
                    </small>
                  )}
                </>
              ) : (
                <button
                  aria-expanded={active === k}
                  className={active === k ? "" : "primary"}
                  onClick={() => set(active === k ? -1 : k)}
                >
                  <CalendarClock size={17} />
                  {active === k
                    ? t("Close", "إغلاق")
                    : t("Find a time", "اختر موعدًا")}
                </button>
              )}
            </div>
            {!b && active === k && (
              <Chooser {...props} k={k} close={() => set(-1)} />
            )}
          </div>
        );
      })}
    </section>
  );
}
function Chooser({
  trip,
  i,
  k,
  l,
  edit,
  money,
  close,
}: Props & { k: number; close: () => void }) {
  const { clock, t, n, date, min } = labels(l, trip),
    slug = town(trip, i);
  const days = trip.days.flatMap((_, j) =>
    j !== i && town(trip, j) === slug ? [j] : [],
  );
  const [target, select] = useState(
    () => days.find((j) => windowsFor(trip, i, k, j).choices.length) ?? days[0],
  );
  const [manual, setTime] = useState<number>();
  if (!days.length)
    return (
      <p className="qError" role="status">
        {t(
          "No other day in this city. Add a day here or restore the original schedule.",
          "لا يوجد يوم آخر في هذه المدينة. أضف يومًا لها أو استعد الجدول الأصلي.",
        )}
      </p>
    );
  const j = days.includes(target) ? target : days[0],
    d = trip.days[j],
    w = windowsFor(trip, i, k, j);
  const s = trip.days[i].flex!.source[k],
    start = manual ?? w.choices[0] ?? w.rejected ?? -1,
    end = start + s.duration;
  const err = w.reason || (start === -1 ? "none" : w.check(start));
  const legs = start >= 0 && (!err || err === "buffer") ? w.legs(start) : [];
  const blocked = legs.find((g) => g.short);
  const message: Record<string, string> = {
    buffer: t(
      "Not enough time between visits. Try another start or adjust the allowance.",
      "المهلة بين الزيارات غير كافية. غيّر البداية أو عدّل المهلة.",
    ),
    none: t(
      "No opening from 07:00 to 22:00. Try a different day or enter another local time.",
      "لا توجد فسحة بين 07:00 و22:00. اختر يومًا آخر أو أدخل وقتًا محليًا مختلفًا.",
    ),
    clock: t(
      "Time is ambiguous or unavailable. Check clock changes and transfers.",
      "وقت غير متاح أو متكرر. راجع تغيير الساعة والانتقالات.",
    ),
    transfer: t(
      "Outside the arrival and departure window.",
      "الموعد خارج فترة الإقامة بين الوصول والمغادرة.",
    ),
    bounds: t(
      "Choose a time that ends within this day.",
      "اختر موعدًا ينتهي في اليوم نفسه.",
    ),
    packed: t(
      "No continuous time for this visit between existing appointments and transfers. Try another day.",
      "لا توجد فترة متصلة تكفي الزيارة بين المواعيد والانتقالات. اختر يومًا آخر.",
    ),
    full: t(
      "This day already has 48 visits.",
      "اكتمل حد اليوم البالغ ٤٨ زيارة.",
    ),
    busy: t(
      "This overlaps another visit. Choose a free period.",
      "يتعارض الوقت مع زيارة أخرى. اختر فترة متاحة.",
    ),
  };
  const delta = s.price * trip.party;
  const bar = (a: number, b: number) => ({
    left: a / 14.4 + "%",
    width: (b - a) / 14.4 + "%",
  });
  const compare = [
    {
      label: t("Visits that day", "زيارات اليوم"),
      a: min(minutes(d.stops)),
      b: min(minutes(d.stops) + s.duration),
    },
    {
      label: t("Day cost", "تكلفة اليوم"),
      a: money(cost(trip, j)),
      b: money(cost(trip, j) + delta),
    },
    {
      label: t("Trip plan", "تقدير الرحلة"),
      a: money(total(trip)),
      b: money(total(trip) + delta),
    },
  ];
  return (
    <section className="chooser">
      <TransitPanel trip={trip} i={j} l={l} edit={edit} />
      <div className="qFields">
        <label>
          {t("New day", "اليوم الجديد")}
          <select
            value={j}
            onChange={(e) => {
              select(+e.target.value);
              setTime(undefined);
            }}
          >
            {days.map((x) => (
              <option value={x} key={x}>
                {date(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Local start", "البداية المحلية")}
          <input
            dir="ltr"
            type="time"
            value={start < 0 ? "" : time(start)}
            onChange={(e) =>
              setTime(e.target.value ? e.target.valueAsNumber / 60000 : -1)
            }
          />
        </label>
        <small dir="ltr">{w.zone}</small>
      </div>
      <div className="qBody">
        <div>
          <div className="qLegend">
            <span>{t("Busy", "محجوز")}</span>
            <span>{t("Transfer limit", "قيد الانتقال")}</span>
            <span className={blocked ? "unreachable" : ""}>
              {blocked ? t("Too short", "وقت ناقص") : t("Proposed", "مقترح")}
            </span>
          </div>
          <div className="qRail" dir="ltr" aria-hidden="true">
            {w.from > 0 && (
              <i className="blocked" style={bar(0, Math.min(1440, w.from))} />
            )}
            {w.to < 1440 && <i className="blocked" style={bar(w.to, 1440)} />}
            {d.stops.map((o, z) => (
              <i key={z} style={bar(o.start, o.start + o.duration)} />
            ))}
            {(!err || err === "buffer") && (
              <i
                className={err ? "rejected" : "proposed"}
                style={bar(start, end)}
              />
            )}
          </div>
          <div className="ticks" dir="ltr">
            {[0, 360, 720, 1080, 1440].map((x) => (
              <span key={x}>{clock(x)}</span>
            ))}
          </div>
          <div className="busyTimes">
            {(w.from > 0 || w.to < 1440) && (
              <span>
                {t("Stay", "الإقامة")}{" "}
                <bdi dir="ltr">
                  {clock(Math.min(w.from, 1440))} – {clock(w.to)}
                </bdi>
              </span>
            )}
            {d.stops.map((o, p) => (
              <span key={p}>
                {o.fixed && <LockKeyhole size={13} />}{" "}
                {city(slug).places[o.place].name[l]}{" "}
                <bdi dir="ltr">
                  {clock(o.start)} – {clock(o.start + o.duration)}
                </bdi>
              </span>
            ))}
          </div>
          {legs.length > 0 && (
            <div className="neighborList">
              {legs.map((g, z) => (
                <div key={z} className={g.short ? "miss" : "fits"}>
                  <b>
                    {city(slug).places[g.a.place].name[l]}{" "}
                    <ArrowRight size={14} className="flip" />{" "}
                    {city(slug).places[g.b.place].name[l]}
                  </b>
                  <span>
                    {n(Math.round(g.dist * 100) / 100)} {t("km", "كم")} ·{" "}
                    {min(g.required)} {t("needed", "مطلوبة")}
                  </span>
                  <span>{info(l, g)}</span>
                </div>
              ))}
            </div>
          )}
          {!!w.choices.length && (
            <>
              <h4>{t("Suggested starts", "بدايات مقترحة")}</h4>
              <div className="qChoices">
                {w.choices.map((v) => (
                  <button
                    aria-pressed={start === v}
                    key={v}
                    onClick={() => setTime(v)}
                  >
                    {clock(v)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        {err ? (
          <div className="arrivalIssue">
            <p role="alert" className="qError">
              {message[err] ?? t("Choose another day.", "اختر يومًا آخر.")}
            </p>
            {blocked && (
              <>
                <b>
                  {city(slug).places[blocked.a.place].name[l]}{" "}
                  <ArrowRight size={15} className="flip" />{" "}
                  {city(slug).places[blocked.b.place].name[l]}
                </b>
                <Sketch
                  trip={trip}
                  slug={slug}
                  l={l}
                  proposed
                  stops={[blocked.a, blocked.b]}
                  focus={0}
                  short
                />
              </>
            )}
          </div>
        ) : (
          <div className="qCompare">
            <div className="qRange" aria-live="polite">
              <bdi dir="ltr">
                {clock(start)} – {clock(end)}
              </bdi>
              <span>
                <bdi dir="ltr">+{min(s.duration)}</bdi> ·{" "}
                <bdi dir="ltr">+{money(delta)}</bdi>
              </span>
            </div>
            {compare.map((row) => (
              <div className="qDiff" key={row.label}>
                <span>{row.label}</span>
                <bdi>{row.a}</bdi>
                <ArrowRight size={15} className="flip" />
                <bdi>{row.b}</bdi>
              </div>
            ))}
            <small>
              {t(
                "Actual spending stays unchanged.",
                "المنفق الفعلي يبقى كما هو.",
              )}
            </small>
            <button
              className="primary"
              onClick={() => {
                edit((x) => reserve(x, i, k, j, start));
                close();
              }}
            >
              {t("Confirm time", "تأكيد الموعد")}
            </button>
          </div>
        )}
      </div>
      <small>
        {t(
          trip.transit
            ? "Local estimates · No live routing or opening hours"
            : "Local estimates · No opening hours or travel buffers",
          trip.transit
            ? "تقديرات محلية دون ملاحة حية أو ساعات عمل"
            : "تقديرات محلية دون ساعات عمل أو مهلة للتنقّل",
        )}
      </small>
    </section>
  );
}
