import { Fragment, useLayoutEffect, useRef, useState } from "react";
import {
  CalendarRange,
  Download,
  Moon,
  Pencil,
  ChevronDown,
  Undo2,
  BedDouble,
  ArrowRight,
  Check,
} from "lucide-react";
import { groups, total, type Trip } from "./domain";
import { city } from "./data";
import { words } from "./Sketch";
import {
  weekday,
  setWeekly,
  matches,
  type Weekly,
  affordable,
  cityTotal,
  dropInactive,
  inactive,
  setSpan,
  spans,
  applyStay,
  undoStay,
  nights,
  lodgingTotal,
  roomRate,
  validRate,
} from "./lodging";
import "./stays.css";

type Props = {
  trip: Trip;
  l: number;
  money: (v: number) => string;
  download?: (name: string, data: string) => void;
  edit?: (f: (x: Trip) => void) => void;
};
const hues = ["#005b9f", "#007c75", "#ad392d", "#3b6082", "#007592"];
function copy(l: number, trip: Trip) {
  const { n, t, locale } = words(l);
  const count = (v: number) =>
    l
      ? v === 1
        ? "ليلة واحدة"
        : v === 2
          ? "ليلتان"
          : n(v) + (v <= 10 ? " ليالٍ" : " ليلة")
      : n(v) + (v === 1 ? " night" : " nights");
  const rooms = (v: number) =>
    l
      ? v === 1
        ? "غرفة واحدة"
        : v === 2
          ? "غرفتان"
          : n(v) + (v <= 10 ? " غرف" : " غرفة")
      : n(v) + (v === 1 ? " room" : " rooms");
  const fmt = (s: string, year = false) =>
    new Date(s + "T12:00Z").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    });
  const per = (sum: number) =>
    (sum / trip.party).toLocaleString(locale, {
      style: "currency",
      currency: trip.currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    });
  return { t, n, count, rooms, fmt, per };
}
export function Lodging({ trip, l, money, edit, download }: Props) {
  const { t, count, rooms, fmt, per } = copy(l, trip);
  const [active, setActive] = useState<string | null | undefined>();
  const [expanded, expand] = useState(false);
  const [range, selectRange] = useState<{
    slug: string;
    first: string;
    last: string;
  }>();
  const [weekly, openWeek] = useState<string>();
  const paused = inactive(trip);
  const rows = groups(trip),
    list = nights(trip),
    sum = lodgingTotal(trip);
  const general = { rate: trip.room, rooms: trip.stay?.rooms ?? 1 };
  const trigger = useRef<HTMLButtonElement | null>(null);
  const show = (slug: string | null, button: HTMLButtonElement) => {
    trigger.current = button;
    openWeek(undefined);
    selectRange(undefined);
    setActive(slug);
  };
  const close = () => {
    openWeek(undefined);
    selectRange(undefined);
    setActive(undefined);
  };
  useLayoutEffect(() => {
    if (active !== undefined || weekly || range || !trigger.current) return;
    (trigger.current.isConnected
      ? trigger.current
      : document.querySelector<HTMLButtonElement>(".rangeTools button")
    )?.focus({ preventScroll: true });
    trigger.current = null;
  }, [active, range, weekly]);
  const openRange = (
    button: HTMLButtonElement,
    slug = list[0].slug,
    first = list[0].date,
    last = first,
  ) => {
    trigger.current = button;
    setActive(undefined);
    openWeek(undefined);
    selectRange({ slug, first, last });
    requestAnimationFrame(() =>
      document
        .querySelector(".rangeEditor")
        ?.scrollIntoView({ block: "start" }),
    );
  };
  const color = (slug: string) =>
    hues[rows.findIndex((r) => r.slug === slug) % hues.length];
  return (
    <section
      className={"stays" + (!edit ? " staysPaper" : "")}
      aria-label={t("Lodging by city", "الإقامة حسب المدينة")}
    >
      <div className="stayHead">
        <div>
          <h2>
            <BedDouble size={24} />
            {t("Lodging by city", "الإقامة حسب المدينة")}
          </h2>
          <small>
            {count(list.length)} · {fmt(trip.date, true)}
            {list.length > 0 && <> – {fmt(list.at(-1)!.end, true)}</>}
          </small>
        </div>
        <div>
          <bdi>{money(sum)}</bdi>
          <small>
            <bdi>{per(sum)}</bdi> {t("per traveler", "للفرد")}
          </small>
        </div>
      </div>
      {list.length ? (
        <>
          <div className="nightSwitch">
            <b>
              <Moon size={16} />
              {t("Night calendar", "تقويم الليالي")}
            </b>
            {edit && (
              <button
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                {expanded
                  ? t("Hide dates", "إخفاء التواريخ")
                  : t("Show dates", "عرض التواريخ")}
                <ChevronDown size={15} />
              </button>
            )}
          </div>
          <div className="stayRibbon" aria-hidden>
            {rows.map(({ slug }) => (
              <i
                key={slug}
                style={{
                  background: color(slug),
                  flex: list.filter((x) => x.slug === slug).length || "0 0 0",
                }}
              />
            ))}
          </div>
          <ol className={"nightStrip" + (expanded || !edit ? " expanded" : "")}>
            {list.map((v) => (
              <li
                className={
                  v.override ? "specialNight" : v.weekly ? "weeklyNight" : ""
                }
                key={v.date}
                style={{ borderColor: color(v.slug) }}
              >
                <time dateTime={v.date}>{fmt(v.date)}</time>
                <b>{city(v.slug).name[l]}</b>
                <bdi>{money(v.amount)}</bdi>
                {v.weekly && !v.override && (
                  <strong>{t("Weekly", "أسبوعي")}</strong>
                )}
                {v.override && <strong>{t("Special", "استثناء")}</strong>}
              </li>
            ))}
          </ol>
          <p className="nightRule">
            {t(
              "Each night uses the city listed for that date, even during overnight travel. The last day adds no night.",
              "تُحسب الليلة لمدينة تاريخها في الجدول حتى عند السفر ليلًا. لا مبيت بعد اليوم الأخير.",
            )}
          </p>
        </>
      ) : (
        <p className="nightRule">
          {t(
            "One day only. No overnight stay is included.",
            "رحلة ليوم واحد. لا توجد تكلفة مبيت.",
          )}
        </p>
      )}
      {edit && (!!list.length || !!trip.stay?.weekly?.length) && (
        <div className="rangeTools">
          <button
            className="primary"
            disabled={!list.length}
            onClick={(e) => openRange(e.currentTarget)}
          >
            <CalendarRange size={18} />
            {t("Set night range", "تخصيص فترة")}
          </button>
          <button
            className="weeklyOpen"
            onClick={(e) => {
              trigger.current = e.currentTarget;
              setActive(undefined);
              selectRange(undefined);
              openWeek(trip.stay?.weekly?.[0]?.slug ?? list[0].slug);
              requestAnimationFrame(() =>
                document
                  .querySelector(".weeklyEditor")
                  ?.scrollIntoView({ block: "start" }),
              );
            }}
          >
            {t("Weekly rate", "سعر أسبوعي")}
          </button>
          <button
            onClick={() => {
              const csv = [
                l
                  ? [
                      "الليلة",
                      "المدينة",
                      "الغرف",
                      "سعر الغرفة",
                      "الإجمالي",
                      "العملة",
                      "المصدر",
                    ]
                  : [
                      "Night",
                      "City",
                      "Rooms",
                      "Room rate",
                      "Total",
                      "Currency",
                      "Source",
                    ],
                ...list.map((v) => {
                  const r = v.override ?? v.weekly ?? roomRate(trip, v.slug);
                  return [
                    v.date,
                    city(v.slug).name[l],
                    r.rooms,
                    r.rate,
                    v.amount,
                    trip.currency,
                    v.override
                      ? t("Range", "فترة")
                      : v.weekly
                        ? t("Weekly", "أسبوعي")
                        : trip.stay?.cities.some((c) => c.slug === v.slug)
                          ? t("City", "مدينة")
                          : t("Default", "عام"),
                  ];
                }),
              ]
                .map((row) => row.join(","))
                .join("\r\n");
              download?.("atlas-nights.csv", "\uFEFF" + csv);
            }}
          >
            <Download size={16} />
            {t("Nights CSV", "كشف CSV")}
          </button>
        </div>
      )}
      {edit && weekly && (
        <WeeklyEditor
          key={weekly}
          slug={weekly}
          switchCity={openWeek}
          {...{ trip, l, money, edit, close }}
        />
      )}
      {!weekly &&
        trip.stay?.weekly?.map((rule) => (
          <div className="weekSaved" key={rule.slug}>
            <b>
              {city(rule.slug).name[l]} ·{" "}
              {rule.days.map((d) => dayLabel(d, l)).join(" / ")}
            </b>
            <span>
              {fmt(rule.first, true)} – {fmt(rule.last, true)}
            </span>
            <span>
              <bdi>{money(rule.rate)}</bdi> × {rooms(rule.rooms)} ·{" "}
              {count(
                list.filter((v) => v.weekly?.slug === rule.slug && !v.override)
                  .length,
              )}
            </span>
            {!list.some((v) => v.weekly?.slug === rule.slug && !v.override) && (
              <small>
                {t(
                  "Inactive until a matching night is available.",
                  "معلّق حتى تتوفر ليلة مطابقة.",
                )}
              </small>
            )}
          </div>
        ))}
      {edit && range && (
        <RangeEditor
          key={JSON.stringify(range)}
          {...{ trip, l, money, edit, range, close }}
        />
      )}
      {edit && paused.length > 0 && (
        <details className="paused">
          <summary>
            {t("Inactive nights", "ليالٍ معلّقة")} · {paused.length}
          </summary>
          <p>
            {t(
              "Excluded until both city and date match again.",
              "خارج الحساب حتى تتطابق المدينة والتاريخ مجددًا.",
            )}
          </p>
          {paused.map((p) => (
            <div key={p.slug + p.date}>
              {city(p.slug).name[l]} · {fmt(p.date, true)} ·{" "}
              <bdi>{money(p.rate)}</bdi> × {rooms(p.rooms)}
            </div>
          ))}
          <button
            onClick={() => {
              close();
              edit(dropInactive);
            }}
          >
            {t("Clear inactive nights", "مسح الليالي المعلّقة")}
          </button>
        </details>
      )}
      <div className="stayDefault">
        <span>
          {t("Trip default", "القيمة العامة")} ·{" "}
          <bdi>{money(general.rate)}</bdi> × {rooms(general.rooms)}
        </span>
        {edit && (
          <button onClick={(e) => show(null, e.currentTarget)}>
            {t("Edit default", "تعديل القيمة العامة")}
          </button>
        )}
      </div>
      {edit && active !== undefined && (
        <StayEditor
          key={active ?? "base"}
          trip={trip}
          money={money}
          l={l}
          edit={edit}
          slug={active}
          close={close}
        />
      )}
      {edit && trip.priorStay && !weekly && !range && active === undefined && (
        <div className="stayUndo">
          <span role="status">
            {t("Last lodging change", "آخر تعديل للإقامة")}
          </span>
          <button onClick={() => edit(undoStay)}>
            <Undo2 size={15} />
            {t("Undo lodging", "تراجع عن الإقامة")}
          </button>
        </div>
      )}
      {!!list.length && (
        <div className="stayRows">
          {rows.map(({ slug }) => {
            const c = city(slug),
              r = roomRate(trip, slug),
              custom = trip.stay?.cities.some((x) => x.slug === slug),
              dates = list.filter((x) => x.slug === slug);
            return (
              <Fragment key={slug}>
                <div
                  key={slug}
                  className={
                    "stayRow" +
                    (slug === active ? " isEditing" : "") +
                    (cityTotal(trip, slug) > 99999 ? " largeStay" : "")
                  }
                >
                  <img alt="" src={"/" + slug + "-sm.webp"} />
                  <div className="stayCity">
                    <b>
                      <i style={{ background: color(slug) }} />
                      {c.name[l]}
                    </b>
                    <small>
                      {count(dates.length)}
                      {dates.length > 0 && (
                        <>
                          {" "}
                          · {fmt(dates[0].date)} – {fmt(dates.at(-1)!.end)}
                        </>
                      )}
                    </small>
                  </div>
                  <div className="stayRate">
                    <span>
                      <bdi>{money(r.rate)}</bdi> × {rooms(r.rooms)}
                    </span>
                    <small className={custom ? "overridden" : ""}>
                      {custom
                        ? t("Custom rate", "سعر مخصّص")
                        : t("Trip default", "القيمة العامة")}
                    </small>
                  </div>
                  <bdi className="stayAmount">
                    {money(cityTotal(trip, slug))}
                  </bdi>
                  {edit && (
                    <button
                      aria-label={
                        t("Edit lodging for ", "تعديل إقامة ") + c.name[l]
                      }
                      onClick={(e) => {
                        show(slug, e.currentTarget);
                        requestAnimationFrame(() =>
                          document
                            .querySelector(".stayEditor")
                            ?.scrollIntoView({ block: "nearest" }),
                        );
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                </div>
                {dates.some((v) => v.override || v.weekly) && (
                  <Split
                    {...{ trip, slug, money, l }}
                    onEdit={
                      edit
                        ? (btn, a, b) => openRange(btn, slug, a, b)
                        : undefined
                    }
                  />
                )}
              </Fragment>
            );
          })}
        </div>
      )}
      <small className="stayFoot">
        {t(
          "Sample costs only · No bookings or live rates",
          "تكاليف تجريبية فقط · دون حجوزات أو أسعار حية",
        )}
      </small>
    </section>
  );
}
function StayEditor({
  trip,
  l,
  money,
  edit,
  slug,
  close,
}: Props & { slug: string | null; close: () => void }) {
  const { t, count, per } = copy(l, trip);
  const initial = slug
    ? roomRate(trip, slug)
    : { rate: trip.room, rooms: trip.stay?.rooms ?? 1 };
  const [rate, setPrice] = useState(String(initial.rate)),
    [rooms, setRooms] = useState(String(initial.rooms)),
    [reset, useDefault] = useState(false);
  const values = { rate: +rate, rooms: +rooms };
  const ok = reset || (rate !== "" && rooms !== "" && validRate(values));
  const next = { ...trip };
  if (ok) applyStay(next, slug, reset ? null : values);
  const before = total(trip),
    after = total(next),
    delta = after - before;
  const affected = nights(trip).filter(
    (v) =>
      !v.override &&
      !v.weekly &&
      (slug
        ? v.slug === slug
        : !trip.stay?.cities.some((x) => x.slug === v.slug)),
  ).length;
  const sign = delta > 0 ? "+" : "";
  const diff = (v: number, group = false) => (
    <bdi>
      {sign}
      {group ? money(v) : per(v)}
    </bdi>
  );
  const isCustom = slug && trip.stay?.cities.some((x) => x.slug === slug);
  return (
    <form
      className="stayEditor"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        edit?.((x) => applyStay(x, slug, reset ? null : values));
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="stayTitle">
        <h3>
          {slug ? city(slug).name[l] : t("Trip default", "القيمة العامة")}
        </h3>
        <span>
          {count(affected)} · {t("Preview", "معاينة")}
        </span>
      </div>
      {slug && (
        <div className="stayContext">
          <img src={"/" + slug + "-sm.webp"} alt="" />
          <div>
            <small>{t("Stay subtotal", "تكلفة إقامة المدينة")}</small>
            <span>
              <bdi>{money(cityTotal(trip, slug))}</bdi>
              {ok && (
                <>
                  <ArrowRight className="flip" size={16} />
                  <bdi>{money(cityTotal(next, slug))}</bdi>
                </>
              )}
            </span>
          </div>
        </div>
      )}
      <div className="stayFields">
        <label>
          {t("Room per night", "الغرفة لليلة")} · {trip.currency}
          <input
            autoFocus
            name="rate"
            dir="ltr"
            type="number"
            min="0"
            max="99999999"
            disabled={reset}
            value={reset ? trip.room : rate}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label>
          {t("Rooms", "عدد الغرف")}
          <input
            name="rooms"
            dir="ltr"
            type="number"
            min="1"
            max="50"
            disabled={reset}
            value={reset ? (trip.stay?.rooms ?? 1) : rooms}
            onChange={(e) => setRooms(e.target.value)}
          />
        </label>
      </div>
      {isCustom && (
        <label className="inheritStay">
          <input
            type="checkbox"
            checked={reset}
            onChange={(e) => useDefault(e.target.checked)}
          />
          {t("Use trip default", "العودة للقيمة العامة")}
        </label>
      )}
      {!slug && (
        <small>
          {t(
            "Applies only to cities using the default.",
            "يسري على المدن التي تستخدم القيمة العامة فقط.",
          )}
        </small>
      )}
      {trip.stay?.periods?.length ? (
        <small>
          {t(
            "Night ranges keep their own rates.",
            "تحتفظ الفترات المخصّصة بأسعارها.",
          )}
        </small>
      ) : null}
      {!affected && (
        <small>
          {t(
            "No nights affected in this itinerary.",
            "لا توجد ليالٍ متأثرة في الجدول الحالي.",
          )}
        </small>
      )}
      {ok ? (
        <div aria-live="polite" className="stayPreview">
          {[
            [
              t("Trip plan", "تقدير الرحلة"),
              money(before),
              money(after),
              diff(delta, true),
            ],
            [
              t("Per traveler", "نصيب الفرد"),
              per(before),
              per(after),
              diff(delta),
            ],
          ].map(([label, a, b, change], k) => (
            <div key={k}>
              <b>{label}</b>
              <span>
                <bdi>{a}</bdi>
                <ArrowRight className="flip" size={16} />
                <bdi>{b}</bdi>
              </span>
              <em>
                {t("Change", "الفرق")} {change}
              </em>
            </div>
          ))}
        </div>
      ) : (
        <p role="alert">
          {t(
            "Use whole numbers. Room price 0–99,999,999 and rooms 1–50.",
            "استخدم أعدادًا صحيحة. سعر الغرفة من ٠ إلى ٩٩٬٩٩٩٬٩٩٩ وعدد الغرف من ١ إلى ٥٠.",
          )}
        </p>
      )}
      {ok &&
        delta !== 0 &&
        ((100 * before) % trip.party !== 0 ||
          (100 * after) % trip.party !== 0) && (
          <small>
            {t(
              "Individual amounts and changes are rounded separately.",
              "تُقرّب حصة الفرد ومقدار التغيير كلٌّ على حدة.",
            )}
          </small>
        )}
      <div className="stayActions">
        <button disabled={!ok} className="primary">
          <Check size={17} />
          {t("Apply lodging", "اعتماد الإقامة")}
        </button>
        <button type="button" onClick={close}>
          {t("Cancel", "إلغاء")}
        </button>
      </div>
    </form>
  );
}

function Split({
  trip,
  slug,
  l,
  money,
  onEdit,
}: Props & {
  slug: string;
  onEdit?: (button: HTMLButtonElement, a: string, b: string) => void;
}) {
  const { fmt, t, rooms, count } = copy(l, trip);
  return (
    <div className="splitRows">
      {spans(trip, slug).map((s) => (
        <div
          key={s.first}
          className={s.custom ? "splitSpecial" : s.weekly ? "splitWeekly" : ""}
        >
          <div>
            <b>
              {fmt(s.first, s.first.slice(0, 4) !== s.last.slice(0, 4))}
              {s.last !== s.first &&
                " – " + fmt(s.last, s.first.slice(0, 4) !== s.last.slice(0, 4))}
            </b>
            <small>
              {count(s.count)} ·{" "}
              {s.custom
                ? t("Special", "استثناء")
                : s.weekly
                  ? t("Weekly", "أسبوعي")
                  : t("Base", "أساسي")}
            </small>
          </div>
          <span>
            <bdi>{money(s.rate)}</bdi> × {rooms(s.rooms)}
          </span>
          <strong>
            <bdi>{money(s.amount)}</bdi>
          </strong>
          {onEdit && (
            <button
              aria-label={
                t("Edit nights from ", "تعديل الليالي من ") + fmt(s.first, true)
              }
              onClick={(e) => onEdit(e.currentTarget, s.first, s.last)}
            >
              <Pencil size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
function RangeEditor({
  trip,
  l,
  money,
  edit,
  range,
  close,
}: Props & {
  range: { slug: string; first: string; last: string };
  close: () => void;
}) {
  const { t, fmt, count, per } = copy(l, trip);
  const all = nights(trip);
  const [slug, setSlug] = useState(range.slug),
    [first, setFirst] = useState(range.first),
    [last, setLast] = useState(range.last);
  const initial =
    all.find((v) => v.date === range.first)?.override ??
    all.find((v) => v.date === range.first)?.weekly ??
    roomRate(trip, range.slug);
  const [price, setPrice] = useState(String(initial.rate)),
    [rooms, setRooms] = useState(String(initial.rooms)),
    [reset, setReset] = useState(false);
  const dates = all.filter((v) => v.slug === slug);
  const selected = dates.filter((v) => v.date >= first && v.date <= last);
  const overlaps = selected.filter((v) => v.override).length;
  const base = roomRate(trip, slug);
  const values = { rate: +price, rooms: +rooms };
  const valid = reset || !!(price && rooms && validRate(values));
  const next = { ...trip };
  const update = (x: Trip) =>
    setSpan(x, slug, first, last, reset ? null : values);
  const changed = valid && update(next);
  const full =
    !reset &&
    (trip.stay?.periods?.length ?? 0) + selected.length - overlaps > 366;
  const before = total(trip),
    after = total(next),
    diff = after - before;
  const subtotal = selected.reduce((s, v) => s + v.amount, 0);
  const cap = affordable(
    trip.limit,
    before - subtotal,
    selected.length,
    +rooms,
  );
  const choices = (v: typeof dates) =>
    v.map((n) => (
      <option key={n.date} value={n.date}>
        {dayLabel(weekday(n.date), l)} · {fmt(n.date, true)}
      </option>
    ));
  return (
    <form
      className="stayEditor rangeEditor"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) {
          edit?.(update);
          close();
        }
      }}
    >
      <div className="stayTitle">
        <h3>{t("Night range", "فترة المبيت")}</h3>
        <span>
          {count(selected.length)} · {t("Preview", "معاينة")}
        </span>
      </div>
      <div className="rangeDates">
        <label>
          {t("City", "المدينة")}
          <select
            autoFocus
            name="city"
            value={slug}
            onChange={(e) => {
              const s = e.target.value,
                v = all.find((d) => d.slug === s)!,
                r = v.override ?? v.weekly ?? roomRate(trip, s);
              setSlug(s);
              setFirst(v.date);
              setLast(v.date);
              setPrice(String(r.rate));
              setRooms(String(r.rooms));
              setReset(false);
            }}
          >
            {[...new Set(all.map((v) => v.slug))].map((s) => (
              <option key={s} value={s}>
                {city(s).name[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("First night", "أول ليلة")}
          <select
            name="first"
            value={first}
            onChange={(e) => {
              const v = e.target.value;
              setFirst(v);
              if (v > last) setLast(v);
              setReset(false);
            }}
          >
            {choices(dates)}
          </select>
        </label>
        <label>
          {t("Last night", "آخر ليلة")}
          <select
            name="last"
            value={last}
            onChange={(e) => {
              setLast(e.target.value);
              setReset(false);
            }}
          >
            {choices(dates.filter((v) => v.date >= first))}
          </select>
        </label>
      </div>
      <div className="stayFields">
        <label>
          {t("Room per night", "الغرفة لليلة")} · {trip.currency}
          <input
            name="rate"
            dir="ltr"
            type="number"
            min={0}
            max={99999999}
            disabled={reset}
            value={reset ? base.rate : price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label>
          {t("Rooms", "عدد الغرف")}
          <input
            name="rooms"
            dir="ltr"
            type="number"
            min={1}
            max={50}
            disabled={reset}
            value={reset ? base.rooms : rooms}
            onChange={(e) => setRooms(e.target.value)}
          />
        </label>
      </div>
      {selected.some((v) => v.weekly) && (
        <small>
          {t(
            "Manual dates take priority. Removing them restores the weekly rate on matching nights.",
            "للتخصيص اليدوي الأولوية. إزالته تعيد السعر الأسبوعي لليالي المطابقة.",
          )}
        </small>
      )}
      {overlaps > 0 && (
        <div className="overlap">
          <span>
            {t(
              "Existing special nights in this selection",
              "الليالي المخصّصة ضمن الفترة",
            )}{" "}
            · {overlaps}
          </span>
          <label className="inheritStay">
            <input
              type="checkbox"
              checked={reset}
              onChange={(e) => setReset(e.target.checked)}
            />
            {t("Remove overrides in selection", "إزالة تخصيص الليالي المحددة")}
          </label>
        </div>
      )}
      {!valid || full ? (
        <p role="alert">
          {full
            ? t(
                "Clear inactive nights first (366 stored nights maximum).",
                "امسح الليالي المعلّقة أولًا. الحد ٣٦٦ ليلة محفوظة.",
              )
            : t(
                "Whole numbers only. Price 0–99,999,999 and rooms 1–50.",
                "أدخل سعرًا صحيحًا من ٠ إلى ٩٩٬٩٩٩٬٩٩٩ ومن ١ إلى ٥٠ غرفة.",
              )}
        </p>
      ) : (
        <>
          <div className="rangeImpact" aria-live="polite">
            <div>
              <small>{t("Selected nights", "الليالي المحددة")}</small>
              <bdi>{money(subtotal)}</bdi>{" "}
              <ArrowRight size={15} className="flip" />{" "}
              <bdi>{money(subtotal + diff)}</bdi>
            </div>
            <div>
              <small>{t("Trip change", "فرق الرحلة")}</small>
              <bdi>
                {diff > 0 ? "+" : ""}
                {money(diff)}
              </bdi>
            </div>
            <div>
              <small>{t("Per person change", "الفرق للفرد")}</small>
              <bdi>
                {diff > 0 ? "+" : ""}
                {per(diff)}
              </bdi>
            </div>
          </div>
          <div className="rangeLimit">
            <span>
              {t("Trip plan", "تقدير الرحلة")} <bdi>{money(after)}</bdi> ·{" "}
              <b className={after > trip.limit ? "overLimit" : ""}>
                {after > trip.limit
                  ? t("Over by ", "تجاوز ")
                  : t("Left ", "متبقٍ ")}
                <bdi>{money(Math.abs(trip.limit - after))}</bdi>
              </b>
            </span>
            {!reset &&
              (cap === null ? (
                <small>
                  {t(
                    "Other costs already exceed the limit.",
                    "باقي التكاليف تتجاوز الميزانية وحدها.",
                  )}
                </small>
              ) : (
                <button type="button" onClick={() => setPrice(String(cap))}>
                  {t("Use max per room", "استخدام الحد للغرفة")} ·{" "}
                  <bdi>{money(cap)}</bdi>
                </button>
              ))}
          </div>
          <div>
            <b>
              {city(slug).name[l]} · {t("Nightly breakdown", "توزيع الليالي")}
            </b>
            <Split trip={next} l={l} money={money} slug={slug} />
          </div>
        </>
      )}
      <div className="stayActions">
        <button className="primary" disabled={!changed}>
          <Check size={17} />
          {reset
            ? t("Remove range", "إزالة الفترة")
            : t("Apply range", "اعتماد الفترة")}
        </button>
        <button type="button" onClick={close}>
          {t("Cancel", "إلغاء")}
        </button>
      </div>
    </form>
  );
}

const dayLabel = (d: number, l: number) =>
  (l
    ? ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])[d];
function WeeklyEditor({
  trip,
  slug,
  l,
  money,
  edit,
  close,
  switchCity,
}: Props & {
  slug: string;
  close: () => void;
  switchCity: (slug: string) => void;
}) {
  const { t, n, fmt, count, per } = copy(l, trip),
    list = nights(trip),
    dates = list.filter((v) => v.slug === slug);
  const old = trip.stay?.weekly?.find((w) => w.slug === slug);
  const rate = old ?? roomRate(trip, slug);
  const [first, start] = useState(old?.first ?? dates[0]?.date),
    [last, end] = useState(old?.last ?? dates.at(-1)!.date);
  const [days, pick] = useState<number[]>(old?.days ?? []),
    [price, setPrice] = useState(String(rate.rate)),
    [rooms, setRooms] = useState(String(rate.rooms)),
    [remove, setRemove] = useState(false);
  const draft: Weekly = {
    first,
    last,
    days,
    rate: +price,
    rooms: +rooms,
    slug,
  };
  const subset = dates.filter((v) => matches(draft, v.date)),
    protectedCount = subset.filter((v) => v.override).length;
  const valid = !!price && !!rooms && validRate(draft);
  const next = { ...trip };
  const apply = (x: Trip) => setWeekly(x, slug, remove ? null : draft);
  const changed =
    (remove || (valid && days.length > 0 && !!subset.length)) && apply(next);
  const delta = total(next) - total(trip),
    rows = nights(next).filter((v) => v.slug === slug);
  const [focusDate, focusNight] = useState("");
  const selected =
    rows.find((v) => v.date === focusDate) ??
    rows.find((v) => v.weekly && !v.override) ??
    rows[0];
  const source = (v: typeof selected) =>
    v.override
      ? t("Manual", "يدوي")
      : v.weekly
        ? t("Weekly", "أسبوعي")
        : t("Base", "أساسي");
  const wide = rows.some((v) => v.amount > 999999);
  const noMatch = days.length > 0 && !subset.length;
  const opts = (a: string[]) =>
    [...new Set(a)].sort().map((v) => (
      <option key={v} value={v}>
        {fmt(v, true)}
      </option>
    ));
  return (
    <form
      className="stayEditor weeklyEditor"
      noValidate
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) {
          edit?.(apply);
          close();
        }
      }}
    >
      <div className="stayTitle">
        <h3>{t("Weekly rate", "سعر أسبوعي")}</h3>
        <span>{t("One rule per city", "قاعدة واحدة لكل مدينة")}</span>
      </div>
      <div className="rangeDates">
        <label>
          {t("City", "المدينة")}
          <select
            name="city"
            autoFocus
            value={slug}
            onChange={(e) => switchCity(e.target.value)}
          >
            {[
              ...new Set([
                ...list.map((v) => v.slug),
                ...(trip.stay?.weekly ?? []).map((w) => w.slug),
              ]),
            ].map((s) => (
              <option key={s} value={s}>
                {city(s).name[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("First night", "أول ليلة")}
          <select
            name="first"
            disabled={remove}
            value={first}
            onChange={(e) => {
              start(e.target.value);
              if (
                last < e.target.value ||
                Date.parse(last) - Date.parse(e.target.value) > 28 * 86400000
              )
                end(e.target.value);
            }}
          >
            {opts([...dates.map((v) => v.date), first])}
          </select>
        </label>
        <label>
          {t("Last night", "آخر ليلة")}
          <select
            name="last"
            disabled={remove}
            value={last}
            onChange={(e) => end(e.target.value)}
          >
            {opts(
              [...dates.map((v) => v.date), last, first].filter(
                (v) =>
                  v >= first &&
                  Date.parse(v) - Date.parse(first) <= 28 * 86400000,
              ),
            )}
          </select>
        </label>
      </div>
      <div className="stayFields">
        <label>
          {t("Room per night", "الغرفة لليلة")} · {trip.currency}
          <input
            name="rate"
            dir="ltr"
            type="number"
            min={0}
            max={99999999}
            disabled={remove}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label>
          {t("Rooms", "عدد الغرف")}
          <input
            name="rooms"
            dir="ltr"
            type="number"
            min={1}
            max={50}
            disabled={remove}
            value={rooms}
            onChange={(e) => setRooms(e.target.value)}
          />
        </label>
      </div>
      <div
        className="weekDays"
        role="group"
        aria-label={t("Repeat on", "أيام التكرار")}
      >
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <button
            type="button"
            disabled={remove}
            key={d}
            data-day={d}
            aria-pressed={days.includes(d)}
            onClick={() =>
              pick(
                days.includes(d) ? days.filter((v) => v !== d) : [...days, d],
              )
            }
          >
            {dayLabel(d, l)}
          </button>
        ))}
      </div>
      {!remove &&
        (!valid ? (
          <p role="alert">
            {t(
              "Whole numbers only. Rate 0–99,999,999 and rooms 1–50.",
              "استخدم أعدادًا صحيحة. السعر من ٠ إلى ٩٩٬٩٩٩٬٩٩٩ والغرف من ١ إلى ٥٠.",
            )}
          </p>
        ) : !days.length ? (
          <small>{t("Choose the days to repeat.", "اختر أيام التكرار.")}</small>
        ) : noMatch ? (
          <p role="alert">
            {t(
              "No matching nights in this city and date range.",
              "لا توجد ليالٍ مطابقة في المدينة والفترة المحددتين.",
            )}
          </p>
        ) : null)}
      <div className="weekKey">
        <b>
          {city(slug).name[l]} · {t("Preview", "معاينة")}
        </b>
        <span>
          {t("Weekly", "أسبوعي")} ·{" "}
          {n(rows.filter((v) => v.weekly && !v.override).length)}
        </span>
        <span>
          {t("Manual", "يدوي")} · {n(rows.filter((v) => v.override).length)}
        </span>
      </div>
      <div className={"weekGrid" + (wide ? " weekWide" : "")}>
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <small key={d} aria-hidden>
            {l ? ["ح", "ن", "ث", "ر", "خ", "ج", "س"][d] : dayLabel(d, l)}
          </small>
        ))}
        {rows.map((v, i) => (
          <button
            type="button"
            aria-pressed={selected?.date === v.date}
            onClick={() => focusNight(v.date)}
            aria-label={
              fmt(v.date, true) + " · " + source(v) + " · " + money(v.amount)
            }
            key={v.date}
            className={v.override ? "manual" : v.weekly ? "recurs" : ""}
            style={!i ? { gridColumnStart: weekday(v.date) + 1 } : undefined}
            title={fmt(v.date, true) + " · " + money(v.amount)}
          >
            <span>{n(Number(v.date.slice(-2)))}</span>
            <bdi>{money(v.amount)}</bdi>
          </button>
        ))}
      </div>
      {selected && (
        <div className="nightRead" aria-live="polite">
          <span>
            {dayLabel(weekday(selected.date), l)} · {fmt(selected.date, true)} ·{" "}
            {source(selected)}
          </span>
          <bdi>{money(selected.amount)}</bdi>
        </div>
      )}
      {protectedCount > 0 && !remove && (
        <small>
          {t("Manual prices kept", "احتفظنا بالتسعير اليدوي")} ·{" "}
          {count(protectedCount)}
        </small>
      )}
      <div
        className={
          "rangeImpact weekImpact" +
          (Math.abs(delta) > 99999 ||
          lodgingTotal(next) > 99999 ||
          lodgingTotal(trip) > 99999
            ? " weekBig"
            : "")
        }
        aria-live="polite"
      >
        <div>
          <small>{t("Lodging", "الإقامة")}</small>
          <bdi>{money(lodgingTotal(trip))}</bdi>{" "}
          <ArrowRight size={15} className="flip" />{" "}
          <bdi>{money(lodgingTotal(next))}</bdi>
        </div>
        <div>
          <small>{t("Trip change", "فرق الرحلة")}</small>
          <bdi>
            {delta > 0 ? "+" : ""}
            {money(delta)}
          </bdi>
        </div>
        <div>
          <small>{t("Change per person", "فرق الفرد")}</small>
          <bdi>
            {delta > 0 ? "+" : ""}
            {per(delta)}
          </bdi>
        </div>
      </div>
      {old && (
        <label className="inheritStay">
          <input
            type="checkbox"
            checked={remove}
            onChange={(e) => setRemove(e.target.checked)}
          />
          {t("Remove this weekly rate", "إزالة السعر الأسبوعي")}
        </label>
      )}
      <div className="stayActions">
        <button className="primary" disabled={!changed}>
          <Check size={16} />
          {remove
            ? t("Remove rule", "حذف القاعدة")
            : t("Apply weekly rate", "اعتماد السعر الأسبوعي")}
        </button>
        <button type="button" onClick={close}>
          {t("Cancel", "إلغاء")}
        </button>
      </div>
    </form>
  );
}
