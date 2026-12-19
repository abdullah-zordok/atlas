import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Undo2, CalendarDays } from "lucide-react";
import { groups, town, type Trip } from "./domain";
import { city } from "./data";
import { words } from "./Sketch";
import { calendar } from "./zones";
import {
  balanceDay,
  loadFor,
  defaultLimit,
  applyPreview,
  undoMove,
  readLimit,
} from "./dayLoad";
import "./dayLoad.css";

const key = "atlas.dayLimit.v1";
function preference() {
  try {
    return localStorage.getItem(key);
  } catch {
    return "";
  }
}

export function DayLoad({
  trip,
  l,
  commit,
  openDay,
}: {
  trip: Trip;
  l: number;
  commit: (x: Trip) => boolean;
  openDay: (i: number) => void;
}) {
  const { n, t, clock, locale } = words(l);
  const [stored, setStored] = useState(preference);
  const limit = readLimit(stored) ?? defaultLimit;
  const [input, setInput] = useState(String(limit));
  const [note, setNote] = useState<
    "saved" | "error" | "stale" | "applied" | "undone"
  >();
  const [receipt, setReceipt] = useState<{ previous: Trip; after: string }>();
  const [selection, select] = useState<number>();
  const [reviewed, review] = useState(() => JSON.stringify(trip));
  const rows = useMemo(() => trip.days.map((_, i) => loadFor(trip, i)), [trip]);
  const max = rows.reduce(
    (k, row, i) => (row.total > rows[k].total ? i : k),
    0,
  );
  const index = selection !== undefined && rows[selection] ? selection : max;
  const current = JSON.stringify(trip);
  const stale = reviewed !== current;
  const result = useMemo(
    () => balanceDay(trip, index, limit),
    [trip, index, limit],
  );
  const proposal = result.proposal;
  const peak = Math.max(limit, ...rows.map((r) => r.total));
  const count = rows.filter((row) => row.total > limit).length;
  const minutes = (m: number) => n(m) + t(" min", " د");
  const day = (i: number) => t("Day ", "اليوم ") + n(i + 1);
  const date = (i: number) =>
    new Date(calendar(trip.date, i) + "T12:00Z").toLocaleDateString(locale, {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
    });
  const cityName = (i: number) => city(town(trip, i)).name[l];
  const dirty = readLimit(input) !== limit;
  const active = receipt && undoMove(trip, receipt);
  const errors = {
    empty: t(
      "There are no visits to move on this day.",
      "لا توجد زيارات لنقلها في هذا اليوم.",
    ),
    light: t(
      "Within your limit. Select a day over the limit to review a move.",
      "هذا اليوم ضمن الحد. اختر يومًا يتجاوزه لمراجعة اقتراح النقل.",
    ),
    clock: t(
      "Review time zones before moving a visit.",
      "راجع المناطق الزمنية أولًا قبل نقل الزيارة.",
    ),
    locked: t(
      "This day has a saved alternative or only fixed, linked or rescheduled visits.",
      "لهذا اليوم بديل محفوظ أو أن زياراته مثبتة أو مرتبطة بمهمة أو بإعادة جدولة.",
    ),
    city: t(
      "There is no other day in this city.",
      "لا يوجد يوم آخر في المدينة نفسها.",
    ),
    capacity: t(
      "No lighter day has enough room within your limit. Days with saved alternatives are protected.",
      "لا يتّسع يوم أخف للزيارة ضمن حدّك. نحمي الأيام ذات البدائل المحفوظة.",
    ),
    schedule: t(
      "No safe opening found. Check transfers, fixed times, repeated places and clock changes.",
      "لم نجد فترة آمنة. راجع الانتقالات والمواعيد الثابتة وتكرار المكان وتغيّر الساعة.",
    ),
  };
  function refresh() {
    const raw = preference();
    setStored(raw);
    setInput(String(readLimit(raw) ?? defaultLimit));
    select(undefined);
    review(current);
    setNote(undefined);
  }
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === key || !e.key) setNote("stale");
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function apply() {
    if (!proposal || dirty || stale || preference() !== stored)
      return setNote("stale");
    const change = applyPreview(trip, proposal);
    if (!change || !commit(change.trip)) return setNote("error");
    setReceipt(change.undo);
    setNote("applied");
    select(index);
    review(change.undo.after);
  }
  const detail = (i: number) => day(i) + " · " + cityName(i);
  return (
    <section className="tripReview dayLoad" data-testid="day-load">
      <header className="loadTop">
        <div>
          <small>
            <CalendarDays size={17} />
            {trip.name || groups(trip).map(g=>city(g.slug).name[l]).join(l?" ← ":" → ")} · {date(0)} – {date(rows.length - 1)}
          </small>
          <h1>{t("Day load", "ازدحام الأيام")}</h1>
          <p>
            {t("Days over your limit", "الأيام فوق حدّك")}{" "}
            <strong>
              {n(count)} {t("of", "من")} {n(rows.length)}
            </strong>
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = readLimit(input);
            if (!value) return;
            if (preference() !== stored) return setNote("stale");
            try {
              localStorage.setItem(key, String(value));
              setStored(String(value));
              setInput(String(value));
              setNote("saved");
              select(undefined);
            } catch {
              setNote("error");
            }
          }}
        >
          <label htmlFor="load-limit">
            {t("Daily limit in minutes", "الحد اليومي بالدقائق")}
          </label>
          <div>
            <input
              id="load-limit"
              inputMode="numeric"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (note === "saved") setNote(undefined);
              }}
              aria-invalid={!readLimit(input)}
            />
            <button disabled={!readLimit(input)}>
              {t("Save limit", "حفظ الحد")}
            </button>
          </div>
          <small>
            {!readLimit(input)
              ? t("Enter 1–1440 minutes", "أدخل من ١ إلى ١٤٤٠ دقيقة")
              : dirty
                ? t("Save to recalculate", "احفظ لإعادة الحساب")
                : note === "saved"
                  ? t("Saved on this device", "حُفظ على هذا الجهاز")
                  : t("Personal · On this device", "حدّ شخصي على هذا الجهاز")}
          </small>
        </form>
      </header>
      {(note === "error" || note === "stale" || stale) && (
        <div className="loadMessage" role="alert">
          {note === "error"
            ? t(
                "Could not save. Check storage and trip changes.",
                "تعذّر الحفظ. راجع مساحة التخزين وتغييرات الرحلة.",
              )
            : t(
                "Trip or limit changed. Review the new figures first.",
                "تغيّرت الرحلة أو الحدّ. راجع الأرقام الجديدة أولًا.",
              )}
          <button onClick={refresh}>
            {t("Refresh review", "حدّث المراجعة")}
          </button>
        </div>
      )}
      {receipt && (
        <div role="status" className="loadMessage">
          {active
            ? t(
                "Visit moved. Other appointments and costs are unchanged.",
                "نُقلت الزيارة. بقيت المواعيد الأخرى والتكاليف كما هي.",
              )
            : t(
                "Trip changed. Undo is no longer safe.",
                "تغيّرت الرحلة. لم يعد التراجع آمنًا.",
              )}
          <button
            disabled={!active}
            onClick={() => {
              if (active && commit(active)) {
                setReceipt(undefined);
                review(JSON.stringify(active));
                select(undefined);
                setNote("undone");
              } else setNote("error");
            }}
          >
            <Undo2 size={16} />
            {t("Undo move", "تراجع عن النقل")}
          </button>
        </div>
      )}
      {note === "undone" && (
        <p role="status">
          {t("Original schedule restored.", "استُعيد الجدول السابق.")}
        </p>
      )}
      <div className="loadGrid">
        <div>
          <div className="loadLegend">
            <span>{t("Visits", "الزيارات")}</span>
            <span>{t("Travel", "التنقل")}</span>
            <span>
              {t("Limit", "الحد")} {minutes(limit)}
            </span>
          </div>
          <div
            className="loadDays"
            role="group"
            aria-label={t("Choose a day", "اختر يومًا")}
          >
            {rows.map((r, i) => (
              <button
                key={i}
                aria-pressed={index === i}
                data-day={i + 1}
                onClick={() => select(i)}
              >
                <span>
                  <b>{detail(i)}</b>
                  <bdi>{minutes(r.total)}</bdi>
                </span>
                <span className="loadBar" aria-hidden>
                  <i style={{ width: (r.visits / peak) * 100 + "%" }} />
                  <i
                    style={{ width: ((r.travel + r.gaps) / peak) * 100 + "%" }}
                  />
                  <em
                    style={{
                      insetInlineStart:
                        Math.min(99.4, (100 * limit) / peak) + "%",
                    }}
                  />
                </span>
                <span>
                  <small>
                    {date(i)} · {t("Visits ", "زيارات ")}
                    {n(r.count)}
                  </small>
                  <small className={r.total > limit ? "red" : ""}>
                    {r.total > limit
                      ? t("Over by ", "تجاوز ") + minutes(r.total - limit)
                      : t("Below limit ", "دون الحد ") + minutes(limit - r.total)}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="loadDetail">
          <div className="loadTitle">
            <h2>{detail(index)}</h2>
            <button onClick={() => openDay(index)}>
              {t("Itinerary", "الجدول")}
              <ArrowRight size={16} className="flip" />
            </button>
          </div>
          <div className="loadStats">
            <span>
              {t("Visits", "الزيارات")}
              <b>{minutes(rows[index].visits)}</b>
            </span>
            <span>
              {t("Between cities", "بين المدن")}
              <b>{minutes(rows[index].travel)}</b>
            </span>
            <span>
              {t("Local gaps", "مهلة التنقل")}
              <b>
                {trip.transit
                  ? minutes(rows[index].gaps)
                  : t("Not set", "غير محددة")}
              </b>
            </span>
          </div>
          {!stale &&
            note !== "stale" &&
            (proposal ? (
              <div className="loadProposal" data-testid="load-proposal">
                <small>{t("Suggested move", "نقل مقترح")}</small>
                <h3>
                  {
                    city(town(trip, index)).places[proposal.original.place]
                      .name[l]
                  }
                </h3>
                <p>
                  {day(index)} · <bdi>{clock(proposal.original.start)}</bdi>{" "}
                  {l ? "←" : "→"} {day(proposal.to)} ·{" "}
                  <bdi>{clock(proposal.proposed.start)}</bdi>
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>{t("Day", "اليوم")}</th>
                      <th>{t("Before", "قبل")}</th>
                      <th>{t("After", "بعد")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[index, proposal.to].map((i) => (
                      <tr key={i}>
                        <th>{date(i)}</th>
                        <td>{minutes(rows[i].total)}</td>
                        <td>{minutes(loadFor(proposal.result, i).total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <small>
                  {t(
                    "Same city and duration. Fixed and linked visits stay in place.",
                    "المدينة والمدة كما هما. تبقى الزيارات الثابتة والمرتبطة في مواعيدها.",
                  )}
                </small>
                <button
                  data-testid="apply-load"
                  className="primary"
                  disabled={dirty}
                  onClick={apply}
                >
                  {t("Confirm move", "تأكيد النقل")}
                </button>
              </div>
            ) : (
              <p className="loadBlock" role="status">
                {errors[result.reason]}
              </p>
            ))}
        </div>
      </div>
      <small>
        {t(
          "Scheduled visit minutes plus configured local gaps and each intercity transfer once on its arrival day. No waiting time. Suggestions use 07:00–22:00 local time and do not verify opening hours.",
          "نجمع مدد الزيارات ومهل التنقل المحددة وكل انتقال بين مدينتين مرة واحدة في يوم الوصول، دون وقت الانتظار. نبحث عن مواعيد من ٧ صباحًا إلى ١٠ مساءً بالتوقيت المحلي دون التحقق من ساعات العمل.",
        )}
      </small>
    </section>
  );
}
