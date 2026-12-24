import { byMode, needed, Sketch, words } from "./Sketch";
import {
  applyFlex,
  undoFlex,
  current,
  proposal,
  minutes,
  tickets,
  retained,
} from "./flex";
import "./flex.css";
import { RepairPanel } from "./RepairPanel";
import { applyRepair, canUndoRepair, repairKey, repairPlan, undoRepair } from "./repair";
import { TransitPanel, info } from "./TransitPanel";
import { section } from "./transit";
import { Queue } from "./Queue";
import { booked, discardCopy, unchanged } from "./reschedule";
import { useRef, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Car,
  Footprints,
  TrainFront,
  Trash2,
  LockKeyhole,
  Route,
  Undo2,
  Clock3,
  TriangleAlert,
  MapPin,
  ChevronDown,
  Plus,
} from "lucide-react";
import { isEstimate, town } from "./domain";
import { city } from "./data";
import { type Trip, type Stop, cost, move, time } from "./domain";
import {
  conflicts,
  project,
  lengthOf,
  schedule,
  suggest,
} from "./route";
type Props = { trip: Trip; l: number; money: (x: number) => string };
type DayProps = Props & {
  i: number;
  date: string;
  edit: (f: (x: Trip) => void) => void;
  add: () => void;
};
const travelIcon = { walk: Footprints, ride: TrainFront, drive: Car };

// The warning under a leg that is too short, with the smallest change that
// solves it: this visit moves later, and later ones only as far as they must.
function LegFix({
  trip,
  l,
  i,
  k,
  edit,
  begin,
}: Pick<DayProps, "trip" | "l" | "i" | "edit"> & {
  k: number;
  begin: () => void;
}) {
  const { t, n, clock } = words(l);
  const [done, finish] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const stops = trip.days[i].stops,
    names = city(town(trip, i)).places,
    name = (j: number) => names[stops[j].place].name[l];
  const min = (v: number) => n(v) + t(" min", " د");
  const back = trip.repairBack;
  const refocus = () => requestAnimationFrame(() => box.current?.focus());
  if (done && back?.after === done && canUndoRepair(trip))
    return (
      <div className="legFix done" role="status" tabIndex={-1} ref={box}>
        <p>
          <b>
            {name(k)} · <bdi>{clock(stops[k].start)}</bdi>
          </b>
          {t("Moved later to allow for travel.", "تأخّر الموعد ليكفي الانتقال.")}
        </p>
        <button
          onClick={() => {
            begin();
            edit((x) => undoRepair(x, done));
            refocus();
          }}
        >
          <Undo2 size={16} />
          {t("Undo", "تراجع")}
        </button>
      </div>
    );
  const leg = section(trip, i, stops[k - 1], stops[k]);
  if (!trip.transit || !leg.short || leg.uncertain) return null;
  const plan = repairPlan(trip, i, k);
  const others =
    plan.state === "ready"
      ? plan.delays.filter((v, j) => v && j !== k).length
      : 0;
  return (
    <div className="legFix" tabIndex={-1} ref={box}>
      <TriangleAlert size={19} aria-hidden />
      <p>
        <b>{t("Not enough time to get there", "الوقت لا يكفي للوصول")}</b>
        {t("You need ", "تحتاج إلى ") +
          (isEstimate(trip.transit.mode) ? t("about ", "نحو ") : "") +
          min(leg.required) +
          (leg.available < 0
            ? t(", but the visits overlap by ", "، والزيارتان متداخلتان بمقدار ") +
              min(-leg.available)
            : t(" and have ", " والمتاح ") + min(leg.available)) +
          "."}
        {plan.state === "blocked" &&
          " " +
            (plan.reason === "fixed" || plan.reason === "linked"
              ? plan.index === k
                ? t(
                    "This visit has a fixed time. Start or shorten the previous one earlier.",
                    "موعد هذه الزيارة مثبّت. قدّم الزيارة السابقة أو قصّر مدتها.",
                  )
                : t("Moving it would run into the fixed visit: ", "تأخيرها يتعارض مع زيارة مثبّتة: ") +
                  name(plan.index) +
                  t(
                    ". Shorten a visit or move one to another day.",
                    ". قصّر زيارة أو انقلها إلى يوم آخر.",
                  )
              : t(
                  "There is no room later in this day. Shorten a visit or move one to another day.",
                  "لا متسع لاحقًا في هذا اليوم. قصّر زيارة أو انقلها إلى يوم آخر.",
                ))}
        {others > 0 &&
          " " +
            t("Later visits that also move: ", "زيارات لاحقة ستتأخر أيضًا: ") +
            n(others) +
            "."}
      </p>
      {plan.state === "ready" && (
        <button
          className="primary"
          onClick={() => {
            begin();
            const expected = repairKey(trip, i);
            edit((x) => {
              if (applyRepair(x, i, expected, k)) finish(x.repairBack!.after);
            });
            refocus();
          }}
        >
          <Clock3 size={16} />
          {t("Move to ", "انقلها إلى ")}
          <bdi>{clock(plan.after[k].start)}</bdi>
        </button>
      )}
    </div>
  );
}

export function Timeline({ trip, l, money, i, date, edit, add }: DayProps) {
  const { t, n, distance, clock } = words(l),
    d = trip.days[i],
    places = city(town(trip, i)).places;
  const [preview, show] = useState(false),
    [undo, remember] = useState<{ old: Stop[]; after: string } | null>(null);
  const [focus, highlight] = useState<number>();
  const [editing, expand] = useState(-1);
  const result = preview ? suggest(town(trip, i), d.stops) : null;
  const canUndo = undo && JSON.stringify(d.stops) === undo.after;
  const route = result?.stops || d.stops;
  function replace(stops: Stop[]) {
    remember({ old: d.stops, after: JSON.stringify(stops) });
    edit((x) => (x.days[i].stops = stops));
    show(false);
    expand(-1);
  }
  const day = (j: number) => t("Day ", "اليوم ") + n(j + 1);
  return (
    <section className="timeline" tabIndex={-1}>
      <div className="dayHead">
        <h2>
          {day(i)} <span>{date}</span>
        </h2>
        <bdi>{money(cost(trip, i))}</bdi>
        <button onClick={add}>
          <Plus size={16} />
          {t("Add place", "أضف مكانًا")}
        </button>
      </div>
      <TransitPanel trip={trip} i={i} l={l} edit={edit} />
      <RepairPanel
        trip={trip}
        i={i}
        l={l}
        edit={edit}
        begin={() => {
          show(false);
          expand(-1);
        }}
        reset={() => remember(null)}
        locate={(k) => {
          expand(k);
          requestAnimationFrame(() => {
            const b = document
              .querySelectorAll(".timeline")
              [i]?.querySelectorAll<HTMLButtonElement>(".event .quick button")[
              k
            ];
            b?.scrollIntoView({ block: "center" });
            b?.focus({ preventScroll: true });
          });
        }}
      />
      {d.flex?.applied && (
        <Queue trip={trip} i={i} l={l} money={money} edit={edit} />
      )}
      <Alternatives
        key={d.flex?.mode + ":" + d.flex?.limit + ":" + d.flex?.applied}
        trip={trip}
        l={l}
        money={money}
        i={i}
        date={date}
        edit={edit}
        add={() => {
          show(false);
          expand(-1);
          remember(null);
        }}
      />
      {!d.stops.length ? (
        <p className="vacant">
          <MapPin size={18} />
          {t(
            "No stops yet. Choose a place to start this day.",
            "لم تختر محطات بعد. أضف مكانًا لبدء اليوم.",
          )}
        </p>
      ) : (
        <div className="dayBody">
          <div>
            {d.stops.map((o, k) => {
              const change = (f: (s: Stop) => void) => {
                show(false);
                edit((x) => f(x.days[i].stops[k]));
              };
              const shift = (j: number) => {
                const order = d.stops.slice();
                [order[k], order[j]] = [order[j], order[k]];
                replace(schedule(d.stops, order));
              };
              const last = d.stops[k - 1],
                leg = last ? section(trip, i, last, o) : undefined;
              const LegIcon = leg?.by ? travelIcon[leg.by] : Route;
              return (
                <div className="event" key={k}>
                  {leg && (
                    <button
                      className={
                        "legInfo " +
                        (trip.transit
                          ? leg.short || leg.uncertain
                            ? "miss"
                            : "fits"
                          : "")
                      }
                      aria-pressed={focus === k - 1 && !preview}
                      onClick={(e) => {
                        show(false);
                        highlight(k - 1);
                        const map = e.currentTarget
                          .closest(".dayBody")
                          ?.querySelector(".routePanel");
                        if (
                          map &&
                          map.getBoundingClientRect().top >
                            window.innerHeight - 145
                        )
                          requestAnimationFrame(() =>
                            map.scrollIntoView({
                              block: "center",
                              behavior: "instant",
                            }),
                          );
                      }}
                    >
                      <LegIcon size={16} />
                      <span>
                        {distance(leg.dist)}
                        {trip.transit && (
                          <>
                            {" "}
                            · {needed(l, leg)}
                          </>
                        )}
                      </span>
                      {trip.transit ? (
                        <b>{info(l, leg)}</b>
                      ) : leg.available >= 0 ? (
                        <b>
                          {n(leg.available)} {t("min available", "د متاحة")}
                        </b>
                      ) : null}
                    </button>
                  )}
                  {leg && (
                    <LegFix
                      {...{ trip, l, i, k, edit }}
                      begin={() => {
                        show(false);
                        expand(-1);
                        remember(null);
                      }}
                    />
                  )}
                  <div className="eventBody">
                    <span className="marker">{n(k + 1)}</span>
                    <div className="eventInfo">
                      <div className="visitTime">
                        <span className="hours">
                          <Clock3 size={16} aria-hidden />
                          <bdi>
                            <strong>{clock(o.start)}</strong> – {clock(o.start + o.duration)}
                          </bdi>
                          {o.fixed && <LockKeyhole size={15} aria-hidden />}
                        </span>
                        {conflicts(trip, i, k) && (
                          <small className="red">
                            <TriangleAlert size={15} aria-hidden />
                            {t("Time conflict", "تعارض زمني")}
                          </small>
                        )}
                      </div>
                      <b>{places[o.place].name[l]}</b>
                      <small>
                        {n(o.duration)} {t("min", "د")} ·{" "}
                        <bdi>{money(o.price * trip.party)}</bdi>
                        {o.fixed && t(" · Fixed", " · مثبّت")}
                        {o.slot && t(" · Rescheduled", " · معاد الجدولة")}
                      </small>
                      {o.start + o.duration >= 1440 && (
                        <small className="red">
                          {t("Ends next day", "ينتهي في اليوم التالي")}
                        </small>
                      )}
                    </div>
                    <div className="quick">
                      <label>
                        {t("Move to", "انقل إلى")}
                        <select
                          value={i}
                          disabled={
                            o.fixed ||
                            !trip.days.some(
                              (_, j) =>
                                j !== i &&
                                (!o.slot ||
                                  trip.days[j].flex?.queueId !== o.slot.id) &&
                                town(trip, i) === town(trip, j),
                            )
                          }
                          onChange={(e) => {
                            edit((x) => move(x, i, k, +e.target.value));
                            show(false);
                            expand(-1);
                          }}
                        >
                          {trip.days.map((d, j) => (
                            <option
                              hidden={town(trip, i) !== town(trip, j)}
                              disabled={
                                i !== j &&
                                ((o.slot && d.flex?.queueId === o.slot.id) ||
                                  d.stops.length >= 48 ||
                                  town(trip, i) !== town(trip, j))
                              }
                              key={j}
                              value={j}
                            >
                              {day(j)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        aria-expanded={editing === k}
                        onClick={() => expand(editing === k ? -1 : k)}
                      >
                        {t("Edit", "تعديل")}
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  </div>
                  {editing === k && (
                    <div className="editor actions">
                      <label>
                        {t("Start", "البداية")}
                        <input
                          type="time"
                          disabled={o.fixed}
                          value={time(o.start)}
                          onChange={(e) => {
                            if (e.target.value)
                              change(
                                (s) =>
                                  (s.start = e.target.valueAsNumber / 60000),
                              );
                          }}
                        />
                      </label>
                      <label>
                        {t("Minutes", "الدقائق")}
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          value={o.duration}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            change(
                              (s) =>
                                (s.duration = Math.min(
                                  1440,
                                  Math.max(1, Math.floor(+e.target.value)),
                                )),
                            )
                          }
                        />
                      </label>
                      <label className="lock">
                        <input
                          type="checkbox"
                          checked={!!o.fixed}
                          onChange={(e) =>
                            change((s) => (s.fixed = e.target.checked))
                          }
                        />
                        {t("Fix time", "تثبيت الموعد")}
                      </label>
                      <div className="actions">
                        {[-1, 1].map((step) => (
                          <button
                            key={step}
                            disabled={
                              o.fixed ||
                              !d.stops[k + step] ||
                              d.stops[k + step].fixed
                            }
                            aria-label={
                              step < 0 ? t("Up", "أعلى") : t("Down", "أسفل")
                            }
                            onClick={() => shift(k + step)}
                          >
                            {step < 0 ? (
                              <ArrowUp size={16} />
                            ) : (
                              <ArrowDown size={16} />
                            )}
                          </button>
                        ))}
                        <button
                          disabled={o.fixed}
                          aria-label={t("Remove", "إزالة")}
                          onClick={() =>
                            replace(d.stops.filter((_, j) => k !== j))
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="routePanel">
            <Sketch
              street
              trip={trip}
              stops={route}
              slug={town(trip, i)}
              l={l}
              focus={preview ? undefined : focus}
              short={
                focus !== undefined &&
                !!route[focus + 1] &&
                !!section(trip, i, route[focus], route[focus + 1]).short
              }
              proposed={result?.changed}
            />
            {!preview && focus !== undefined && route[focus + 1] && (
              <div className="mapKey">
                {places[route[focus].place].name[l]} ·{" "}
                {places[route[focus + 1].place].name[l]} ·{" "}
                {distance(
                  section(trip, i, route[focus], route[focus + 1]).dist,
                )}
                {trip.transit && isEstimate(trip.transit.mode) && (
                  <small>
                    {byMode(
                      l,
                      section(trip, i, route[focus], route[focus + 1]).dist,
                    )}
                  </small>
                )}
              </div>
            )}
            {d.stops.length >= 3 && !preview && (
              <button onClick={() => show(true)}>
                <Route size={17} />
                {t("Suggest shorter route", "اقترح مسارًا أقصر")}
              </button>
            )}
            {result && (
              <div className="comparison" role="status">
                {result.changed ? (
                  <>
                    <b>
                      {t("Save ", "توفير ")}
                      {distance(result.before - result.after)}
                    </b>
                    <small>
                      {t("Before", "قبل")} {distance(result.before)} ·{" "}
                      {t("After", "بعد")} {distance(result.after)}
                    </small>
                    {trip.transit &&
                      route.some(
                        (o, k) =>
                          k && section(trip, i, route[k - 1], o).short > 0,
                      ) && (
                        <p className="red">
                          {t(
                            "This order leaves too little travel time.",
                            "المهلة غير كافية في هذا الترتيب.",
                          )}
                        </p>
                      )}
                    <ol>
                      {route.map((s, j) => (
                        <li key={j}>
                          <bdi>{clock(s.start)}</bdi> ·{" "}
                          {places[s.place].name[l]}{" "}
                          {s.fixed && t("(fixed)", "(مثبّت)")}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <p>
                    {result.blocked
                      ? t(
                          "Shorter orders conflict with the schedule.",
                          "الترتيبات الأقصر تتعارض مع المواعيد.",
                        )
                      : t(
                          "No shorter order found with this start and fixed times.",
                          "لم نجد ترتيبًا أقصر مع نقطة البداية والمواعيد المثبّتة.",
                        )}
                  </p>
                )}
                <div className="actions">
                  {result.changed && (
                    <button className="primary" onClick={() => replace(route)}>
                      {t("Apply order", "اعتماد الترتيب")}
                    </button>
                  )}
                  <button onClick={() => show(false)}>
                    {t("Close", "إغلاق")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {canUndo && !preview && (
        <button
          className="undo"
          onClick={() => {
            edit((x) => (x.days[i].stops = undo.old));
            remember(null);
            expand(-1);
          }}
        >
          <Undo2 size={16} />
          {t("Undo change", "تراجع عن التغيير")}
        </button>
      )}
    </section>
  );
}

function Alternatives({ trip, l, money, i, date, edit, add: reset }: DayProps) {
  const { t, n, clock } = words(l);
  const d = trip.days[i],
    saved = d.flex,
    slug = town(trip, i),
    place = (s: Stop) => city(slug).places[s.place].name[l];
  const [visible, setVisible] = useState(!!saved);
  const [mode, setMode] = useState<"time" | "cost">(saved?.mode ?? "time");
  const base = cost(trip, i) - tickets(d.stops, trip.party);
  const initial = (kind: typeof mode) => {
    const source = saved?.source ?? d.stops;
    return String(
      (kind === "cost" ? base : 0) +
        source.reduce(
          (a, s) =>
            a +
            (s.fixed || s.slot
              ? kind === "time"
                ? s.duration
                : s.price * trip.party
              : 0),
          0,
        ) +
        Math.floor(
          source
            .filter((s) => !s.fixed && !s.slot)
            .reduce(
              (a, s) =>
                a + (kind === "time" ? s.duration : s.price * trip.party),
              0,
            ) * 0.7,
        ),
    );
  };
  const [limit, setLimit] = useState(
    saved ? String(saved.limit) : initial("time"),
  );
  const cap = limit === "" ? NaN : Number(limit);
  const stale = saved && !current(saved, d.stops);
  const result = visible
    ? proposal(trip, i, mode, cap)
    : { error: "empty" as const, flex: undefined, floor: undefined };
  const f = saved?.applied || stale ? saved : result.flex;
  const after = f ? retained(f) : [],
    before = f?.source ?? [];
  const duration = (v: number) => n(v) + t(" min", " د");
  const unit = (v: number) => (mode === "cost" ? money(v) : duration(v));
  const [confirm, setConfirm] = useState(false);
  const same = saved && saved.mode === mode && saved.limit === cap;
  function save(apply: boolean) {
    reset();
    edit((x) => applyFlex(x, i, mode, cap, apply));
  }
  return (
    <div className="flexDay">
      <button
        aria-expanded={visible}
        className="toggleFlex"
        onClick={() => setVisible(!visible)}
      >
        <Clock3 size={17} />
        {stale
          ? t("Previous alternative", "البديل السابق")
          : saved?.applied
            ? t("Alternative applied", "طُبّق البديل")
            : saved
              ? t("Saved alternative", "البديل المحفوظ")
              : t("Plan a lighter day", "بدائل مرنة لليوم")}
        <ChevronDown size={16} />
      </button>
      {visible && (
        <section className="flexPanel">
          <div className="flexBanner">
            <img src="/brand/inverse.svg" alt="" width="30" height="30" />
            <div>
              <b>
                {city(slug).name[l]} · {date}
              </b>
              <small>{t("Day alternatives", "بدائل اليوم")}</small>
            </div>
            {saved && (same || stale) && (
              <span>
                {stale
                  ? t("Archived", "نسخة سابقة")
                  : saved.applied
                    ? t("Applied", "مطبّق")
                    : t("Saved", "محفوظ")}{" "}
                ·{" "}
                {saved.mode === "cost"
                  ? money(saved.limit)
                  : duration(saved.limit)}
              </span>
            )}
          </div>
          {!saved?.applied && !stale && (
            <div className="flexControls">
              {(["time", "cost"] as const).map((k) => (
                <button
                  key={k}
                  className={mode === k ? "chosen" : ""}
                  aria-pressed={mode === k}
                  onClick={() => {
                    setMode(k);
                    setLimit(initial(k));
                  }}
                >
                  {k === "time"
                    ? t("Less time", "وقت أقل")
                    : t("Lower cost", "تكلفة أقل")}
                </button>
              ))}
              <label>
                {mode === "time"
                  ? t("Visit minutes", "دقائق الزيارات")
                  : t("Day limit", "حد اليوم") + " · " + trip.currency}
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={limit}
                  onChange={(ev) => setLimit(ev.target.value)}
                />
              </label>
            </div>
          )}
          <p>
            {mode === "time"
              ? t(
                  "Visit durations only. Times and transfers stay in place.",
                  "مجموع مدد الزيارات فقط. تبقى الأوقات والانتقالات كما هي.",
                )
              : t(
                  "Includes the whole group, room, transport and extras. Recorded expenses stay separate.",
                  "يشمل المجموعة والإقامة والنقل والإضافات. المصاريف الفعلية منفصلة.",
                )}
          </p>
          {saved?.applied &&
            saved.mode === "cost" &&
            base + tickets(after, trip.party) > saved.limit && (
              <p role="alert" className="red">
                {t(
                  "Updated costs exceed the applied limit. Restore the original to compare again.",
                  "التكاليف الجديدة تتجاوز السقف المطبّق. استعد الأصل للمقارنة مجددًا.",
                )}
              </p>
            )}
          {stale && (
            <p className="red" role="alert">
              {t(
                "The schedule changed. This snapshot is read-only to protect later edits.",
                "تغيّر الجدول. هذه نسخة للعرض فقط لحماية تعديلاتك اللاحقة.",
              )}
            </p>
          )}
          {!f ? (
            <p className="flexNote" role="status">
              {result.error === "fixed"
                ? t(
                    "Fixed and rescheduled visits plus required costs set a minimum of ",
                    "الحد الأدنى مع الزيارات المثبّتة والمعاد جدولتها والتكاليف اللازمة ",
                  ) + unit(result.floor!)
                : result.error === "fits"
                  ? t(
                      "Already within the limit. Try a smaller number.",
                      "الجدول ضمن الحد. جرّب رقمًا أصغر.",
                    )
                  : result.error === "empty"
                    ? t(
                        "Add visits to compare this day.",
                        "أضف زيارات لمقارنة اليوم.",
                      )
                    : result.error === "conflict"
                      ? t(
                          "Resolve conflicting visits or transfer times before applying this limit.",
                          "عالج تعارض الزيارات أو توقيت الانتقال قبل تطبيق هذا الحد.",
                        )
                      : t(
                          "Enter a whole number of zero or more.",
                          "أدخل عددًا صحيحًا من الصفر فأكثر.",
                        )}
            </p>
          ) : (
            <>
              <div className="compareDays">
                {[before, after].map((arr, j) => (
                  <section key={j}>
                    <h3>
                      {j ? t("Alternative", "البديل") : t("Original", "الأصل")}
                    </h3>
                    <div className="flexTotals">
                      <bdi>{duration(minutes(arr))}</bdi>
                      <bdi>{money(base + tickets(arr, trip.party))}</bdi>
                    </div>
                    <Sketch
                      trip={trip}
                      l={l}
                      slug={slug}
                      stops={arr}
                      proposed={!!j}
                    />
                    {arr.map((s, k) => (
                      <div
                        key={k}
                        className={
                          "visitLine" +
                          (!j && f.deferred.includes(k) ? " postpone" : "")
                        }
                      >
                        <b>{n(k + 1)}</b>
                        <span>
                          {place(s)}{" "}
                          {s.fixed && (
                            <LockKeyhole
                              size={14}
                              aria-label={t("Fixed", "مثبّت")}
                            />
                          )}
                        </span>
                        <small>
                          <bdi>{clock(s.start)}</bdi> · {duration(s.duration)} ·{" "}
                          <bdi>{money(s.price * trip.party)}</bdi>
                        </small>
                      </div>
                    ))}
                    {!arr.length && (
                      <p>{t("No visits left", "لا زيارات متبقية")}</p>
                    )}
                  </section>
                ))}
              </div>
              <div className="flexNote" role="status">
                <b>
                  {t("Time freed", "وقت متاح")} ·{" "}
                  {duration(minutes(before) - minutes(after))}
                </b>
                <b>
                  {t("Day savings", "توفير اليوم")} ·{" "}
                  <bdi>
                    {money(
                      tickets(before, trip.party) - tickets(after, trip.party),
                    )}
                  </bdi>
                </b>
                <span>
                  {t("Removed from this day", "خارج جدول هذا اليوم")} ·{" "}
                  {f.deferred.map((k) => place(before[k])).join(" / ")}
                </span>
              </div>
              <small>
                {t(
                  "Fewest deferrals first. Times are local. Maps show straight lines only.",
                  "أقل عدد من التأجيلات أولًا. الأوقات محلية والمخططات بخطوط مستقيمة فقط.",
                )}
              </small>
              {saved?.applied &&
                saved.deferred.some((k) => booked(trip, saved, k)) &&
                !stale && (
                  <small>
                    {t(
                      "Restoring also returns rescheduled visits to this day.",
                      "الاستعادة تعيد أيضًا الزيارات المنقولة إلى هذا اليوم.",
                    )}
                  </small>
                )}
              {!stale && (
                <div className="flexButtons">
                  {saved?.applied ? (
                    saved.deferred.some((k) => !unchanged(trip, saved, k)) ? (
                      <p role="status">
                        {t(
                          "A rescheduled visit changed. Restore is blocked to protect your edits.",
                          "تغيّرت زيارة أُعيدت جدولتها. أُوقف الاسترجاع لحماية تعديلاتك.",
                        )}
                      </p>
                    ) : (
                      <button
                        className="primary"
                        onClick={() => {
                          reset();
                          edit((x) => undoFlex(x, i));
                        }}
                      >
                        <Undo2 size={16} />
                        {t("Restore original", "استعادة الأصل")}
                      </button>
                    )
                  ) : (
                    <>
                      <button className="primary" onClick={() => save(true)}>
                        {t("Apply alternative", "تطبيق البديل")}
                      </button>
                      <button disabled={!!same} onClick={() => save(false)}>
                        {same
                          ? t("Saved", "محفوظ")
                          : saved
                            ? t("Replace saved", "استبدال المحفوظ")
                            : t("Save alternative", "حفظ البديل")}
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {saved && !saved.applied && !same && !stale && (
            <button
              onClick={() => {
                setMode(saved.mode);
                setLimit(String(saved.limit));
              }}
            >
              {t("Show saved", "عرض المحفوظ")}
            </button>
          )}
          {saved && (stale || !saved.applied) && (
            <div className="flexButtons">
              <button
                className="red"
                onClick={() =>
                  confirm ? edit((x) => discardCopy(x, i)) : setConfirm(true)
                }
              >
                {confirm
                  ? t(
                      "Confirm removing saved copy",
                      "تأكيد حذف النسخة المحفوظة",
                    )
                  : t("Remove saved copy", "حذف النسخة المحفوظة")}
              </button>
              {confirm && (
                <button onClick={() => setConfirm(false)}>
                  {t("Cancel", "إلغاء")}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
