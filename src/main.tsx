import { dated, canRestore, scope } from "./move";
import { hasWeekly, hasPeriods, hasStay, overnight } from "./lodging";
// Preserve the cascade when several views are visited in different orders.
import "./move.css";
import "./stays.css";
import { info } from "./TransitPanel";
import "./queue.css";
import { section } from "./transit";
import React, { useState, useEffect, useRef } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Search,
  Bookmark,
  Globe2,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Printer,
  Download,
  Upload,
  Copy,
  MapPin,
  Compass,
  BriefcaseBusiness,
  Wallet,
  FileText,
  X,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/noto-sans-arabic/index.css";
import "./style.css";
import "./planner.css";
import "./multi.css";
import "./agenda.css";
import "./clock.css";
import "./flex.css";
import "./repair.css";
import "./review.css";
import "./statement.css";
import "./ledger.css";
import "./settlement.css";
import { Sketch } from "./Sketch";
import { example } from "./example";
import { RouteBoundary } from "./RouteBoundary";
import { readyAt } from "./zones";
import { groups, town } from "./domain";
import type {Receipt} from "./flow";
import type { Task } from "./flow";
import { conflicts } from "./route";
import { city, cities, type Destination } from "./data";
import {
  day,
  create,
  cost,
  total,
  next,
  time,
  localDate,
  valid,
  importTrip,
  type Trip,
} from "./domain";
import { canUndoRepair } from "./repair";
import { minimum } from "./ledger.ts";
import { mountCloud } from "../cloud/client.ts";
import { snapshot } from "./snapshot.ts";
import "./reading.css";
import "./composition.css";
import "./actions.css";
import "./access.css";
import "./daily.css";
import "./tripNav.css";
import { CloudDock } from "./CloudDock";

import { useViews } from "./views";
import { clearBags } from "./bagKey";

const flowPages = ["review", "prepare", "packing", "today", "alternatives", "day-load"];

const masthead = document.getElementById("masthead")!;
let replacing = false;
const key = "atlas.v1";
type Store = {
  tasks?:Task[];
  optionBack?:Receipt;
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
  trips: Trip[];
  active: string;
  lang: number;
  selected: string;
  saved: string[];
};
const blank: Store = {
  version: 1,
  trips: [],
  active: "",
  lang: 0,
  selected: "paris",
  saved: [],
};
function load(): Store {
  const raw = localStorage.getItem(key);
  if (!raw) return blank;
  const s = JSON.parse(raw);
  if (
    ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(s.version) ||
    !Array.isArray(s.trips) ||
    !s.trips.every(valid) ||
    new Set(s.trips.map((t: Trip) => t.id)).size !== s.trips.length ||
    ![0, 1].includes(s.lang) ||
    !city(s.selected) ||
    !Array.isArray(s.saved) ||
    !s.saved.every((x: unknown) => typeof x === "string")
  )
    throw Error();
  return s;
}
let initial = blank,
  bad = false;
try {
  initial = load();
} catch {
  bad = true;
}
// Start the actual itinerary cover before the planner and map chunks finish.
const openingTrip = initial.trips.find(x => location.pathname === "/plan/" + x.id);
if (openingTrip && groups(openingTrip).length > 1) {
  const image = new Image();
  image.fetchPriority = "high";
  image.sizes = "(max-width:600px) 94vw, 560px";
  image.srcset = "/" + openingTrip.slug + "-sm.webp 480w, /" + openingTrip.slug + ".webp 1200w";
  image.src = "/" + openingTrip.slug + ".webp";
}
function download(name: string, data: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], {
      type: name.endsWith(".ics")
        ? "text/calendar;charset=utf-8"
        : name.endsWith("json")
          ? "application/json"
          : name.endsWith("csv")
            ? "text/csv;charset=utf-8"
            : "text/plain;charset=utf-8",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function Photo({ c, small = false, preview = false }: {
  c: Destination;
  small?: boolean;
  preview?: boolean;
}) {
  const [fail, set] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const [near, reveal] = useState(!small || !("IntersectionObserver" in window));
  useEffect(() => {
    if (near || !img.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) reveal(true);
    }, { rootMargin: "160px" });
    observer.observe(img.current);
    return () => observer.disconnect();
  }, [near]);
  return fail && small ? (
    <MapPin size={25} />
  ) : fail ? (
    <button onClick={() => set(false)}>↻ {c.name.join(" · ")}</button>
  ) : (
    <img
      fetchPriority={preview ? "high" : undefined}
      data-city={c.slug}
      onLoad={preview ? (e) => { e.currentTarget.dataset.ready = "true"; } : undefined}
      alt={c.name[document.documentElement.lang === "ar" ? 1 : 0]}
      ref={img}
      src={near ? "/" + c.slug + (small ? "-sm" : "") + ".webp" : undefined}
      srcSet={
        small
          ? undefined
          : "/" + c.slug + "-sm.webp 480w, /" + c.slug + ".webp 1200w"
      }
      sizes="(max-width:600px) 95vw, 560px"
      onError={() => set(true)}
    />
  );
}
function App() {
  const [s, save] = useState(initial),
    [path, route] = useState(location.pathname),
    [problem, warn] = useState(bad),
    [msg, tell] = useState(""),
    [importNote, setImportNote] = useState<"invalid" | "large" | "success" | "reading" | null>(null),
    [which, pick] = useState(0),
    [q, search] = useState(""),
    [filters, filter] = useState(["", "", ""]);
  const dialog = useRef<HTMLDialogElement>(null);
  const l = s.lang,
    a = !!l,
    t = (en: string, ar: string) => (a ? ar : en),
    locale = a ? "ar-EG" : "en-US";
  document.documentElement.lang = a ? "ar" : "en";
  document.documentElement.dir = a ? "rtl" : "ltr";
  const n = (x: number) => x.toLocaleString(locale),
    D = (i: number) => t("Day ", "اليوم ") + n(i + 1);
  const update = (p: Partial<Store>) => save((old) => ({ ...old, ...p }));
  const synced = useRef<Store | null>(null);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key !== key || bad || replacing) return;
      try {
        const fresh = load();
        synced.current = fresh;
        save(fresh);
      } catch {
        warn(true);
      }
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  useEffect(() => {
    if (replacing || synced.current === s) return;
    if (!bad)
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            ...s,
            version: s.trips.some((x) => x.book?.settlements?.length)
              ? 11
              : s.trips.some(hasWeekly)
                ? 10
                : s.trips.some(hasPeriods)
                  ? 9
                  : s.trips.some(hasStay)
                    ? 8
                    : s.trips.some(
                          (x) => x.transit || x.priorTransit !== undefined,
                        )
                      ? 7
                      : s.trips.some((x) => x.days.some((d) => d.flex?.queueId))
                        ? 6
                        : s.trips.some((x) => x.days.some((d) => d.flex))
                          ? 5
                          : s.trips.some((x) => x.book)
                            ? 4
                            : s.trips.some((x) => x.clock)
                              ? 3
                              : s.version,
          }),
        );
      } catch {
        warn(true);
      }
  }, [s]);
  const afterOpen = useRef<(() => void) | undefined>(undefined);
  const calendarReturn = useRef<string | undefined>(undefined);
  useEffect(() => {
    // The permanent HTML home link works before React and for modified clicks.
    const brand = masthead.querySelector("a")!;
    brand.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      go("/");
      return false;
    };
    window.onpopstate = (event) => {
      calendarReturn.current = event.state?.calendarReview;
      go(location.pathname);
    };
    return () => { brand.onclick = window.onpopstate = null; };
  }, []);
  function onReady() {
    window.scrollTo(0, 0);
    const calendarButton = document.querySelector<HTMLButtonElement>(".agendaHead");
    if (calendarButton && calendarReturn.current === calendarButton.dataset.trip) {
      calendarButton.focus();
      calendarButton.scrollIntoView({ block: "nearest" });
    } else document.querySelector("main")?.focus({ preventScroll: true });
    calendarReturn.current = undefined;
    document.title =
      "ATLAS · " + (document.querySelector("h1")?.textContent || "Explore");
    const focus = afterOpen.current;
    afterOpen.current = undefined;
    focus?.();
  }
  function go(url: string, ready?: () => void) {
    afterOpen.current = ready;
    setImportNote(null);
    if (location.pathname !== url) history.pushState({}, "", url);
    route(url);
    pick(0);
    tell("");
  }
  const [, page, id] = path.split("/"),
    home = !page,
    guide = page === "destination" && !!city(id);
  const list = React.useMemo(
    () =>
      cities.filter(
        (c) =>
          [...c.name, ...c.country]
            .join(" ")
            .toLowerCase()
            .includes(q.trim().toLowerCase()) &&
          [c.type, c.days, c.level].every(
            (v, i) => !filters[i] || +filters[i] === v,
          ),
      ),
    [q, filters],
  );
  const selected = city(s.selected);
  const c = guide
    ? city(id)
    : home && !list.includes(selected)
      ? list[0] || selected
      : selected;
  const tr =
    page === "plan" || page === "transfers" || (flowPages.includes(page) && !!id)
      ? s.trips.find((x) => x.id === id)
      : guide
        ? s.trips.find(
            (x) => x.id === s.active && groups(x).some((g) => g.slug === id),
          ) || s.trips.find((x) => groups(x).some((g) => g.slug === id))
        : s.trips.find((x) => x.id === s.active) || s.trips[0];
  const trip = tr || create(c.slug),
    dest = city(trip.slug),
    idx =
      guide && town(trip, which) !== c.slug
        ? groups(trip).find((g) => g.slug === c.slug)!.first
        : Math.min(which, trip.days.length - 1);
  const multi = groups(trip).length > 1;
  const {
    pending, failed, Globe, Timeline, RouteBook, Leg, ClockBoard, MoveReview,
    Queue, Distribution, Ledger, Lodging, CalendarExport, Prepare, TripReview,
    Today, Options, MapView, Packing, DayLoad, TripShortcuts,
  } = useViews(
    home || tr ? page : "missing",
    multi,
    page === "plan" && dated(trip),
    page === "summary" && trip.days.some(d => d.flex?.applied),
  );
  const pathName = (x: Trip) =>
    groups(x)
      .map((g) => city(g.slug).name[l])
      .join(a ? " ← " : " → ");
  useEffect(() => {
    if ((page === "plan" || page === "transfers" || (flowPages.includes(page) && !!id)) && tr && s.active !== tr.id)
      update({ active: tr.id });
  }, [path, tr?.id]);
  const title = (x: Trip) =>
    x.name.trim() ||
    (groups(x).length > 1
      ? t("Multi-city trip", "رحلة متعددة المدن")
      : city(x.slug).name[l]);
  const money = (x: number, currency = trip.currency) =>
    x.toLocaleString(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });
  const date = () =>
    new Date(trip.date + "T12:00").toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const dayDate = (i: number) =>
    new Date(
      localDate(i, new Date(trip.date + "T12:00")) + "T12:00",
    ).toLocaleDateString(locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  function put(x: Trip) {
    if (x.repairBack && !canUndoRepair(x)) delete x.repairBack;
    if (x.moveBack && !canRestore(x)) delete x.moveBack;
    if (!valid(x)) {
      tell(
        t(
          "Check dates and entries (48 stops per day maximum).",
          "راجع التواريخ والقيم. الحد ٤٨ محطة في اليوم.",
        ),
      );
      return false;
    }
    update({
      active: x.id,
      trips: [x, ...s.trips.filter((y) => y.id !== x.id)],
    });
    tell("");
    return true;
  }
  function edit(fn: (x: Trip) => void) {
    const x = structuredClone(trip);
    fn(x);
    // A second tab can save before its storage event reaches this tab.
    if (!bad && trip.repairBack?.after !== x.repairBack?.after) {
      try {
        const latest = load();
        if (JSON.stringify(latest.trips) !== JSON.stringify(s.trips)) {
          synced.current = latest;
          save(latest);
          tell(
            t(
              "Trips changed in another tab. Check the schedule again.",
              "تغيّرت الرحلات في تبويب آخر. راجع الجدول مجددًا.",
            ),
          );
          return;
        }
      } catch {
        warn(true);
        return;
      }
    }
    put(x);
  }
  function commitFlow(x:Trip,tasks=s.tasks??[],back?:Receipt|null){
    try{
      const current=load()
      if (bad || replacing || !valid(x) || JSON.stringify(current.trips)!==JSON.stringify(s.trips) || JSON.stringify(current.tasks)!==JSON.stringify(s.tasks)) throw Error()
      const next={...s,optionBack:back===undefined?s.optionBack:back??undefined,tasks,trips:s.trips.map(v=>v.id===x.id?x:v)}
      localStorage.setItem(key,JSON.stringify(next))
      synced.current=next
      save(next)
      tell("")
      return true
    }catch{
      window.scrollTo(0,0)
      tell(t("Could not save. Check storage or reload the latest version.","تعذّر الحفظ. راجع التخزين أو أعد تحميل أحدث نسخة."))
      return false
    }
  }
  function open(d: Destination) {
    const navigate = () => {
      update({ selected: d.slug });
      go("/destination/" + d.slug);
    };
    if (
      home &&
      d === c &&
      document.startViewTransition &&
      !matchMedia("(prefers-reduced-motion:reduce)").matches
    )
      document.startViewTransition(() => flushSync(navigate));
    else navigate();
  }
  const plan = (x: Trip) => {
    update({ active: x.id, selected: x.slug });
    go("/plan/" + x.id);
  };
  const arrow = <ArrowRight size={19} className="flip" />;
  const empty = t(
    "No trips yet. Add a place from a city guide or create a trip.",
    "لا توجد رحلات بعد. أضف مكانًا من دليل مدينة أو أنشئ رحلة.",
  );
  const nav = [
    ["/", t("Explore", "استكشف"), Compass],
    ["/trips", t("My trips", "رحلاتي"), BriefcaseBusiness],
    ["/budget", t("Budget", "الميزانية"), Wallet],
    ["/summary", t("Summary", "الملخص"), FileText],
    ["/review", t("Review", "المراجعة"), FileText],
  ] as const;
  const fields = [
    [
      t("Trip style", "نوع الرحلة"),
      t("Culture", "ثقافة"),
      t("City life", "حياة المدينة"),
      t("Coast", "ساحل"),
    ],
    [
      t("Duration", "المدة"),
      ...[2, 3, 4, 5].map((x) => n(x) + t(" days", " أيام")),
    ],
    [
      t("Spend", "الإنفاق"),
      t("Low", "منخفض"),
      t("Medium", "متوسط"),
      t("High", "مرتفع"),
    ],
  ];
  const samples = t(
    "Editable examples · Local times · No live prices",
    "أمثلة قابلة للتعديل · أوقات محلية · الأسعار تقديرية",
  );
  function number(
    label: string,
    v: number,
    change: (v: number) => void,
    min = 0,
    max = 99999999,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          min={min}
          max={max}
          value={v}
          onFocus={(e) => e.target.select()}
          onChange={(e) =>
            change(Math.min(max, Math.max(min, Math.floor(+e.target.value))))
          }
        />
      </label>
    );
  }
  const [partyDraft, setPartyDraft] = useState<string | null>(null);
  useEffect(() => setPartyDraft(null), [trip.id, path]);
  const party =
    minimum(trip.book) > 1 ? (
      <label>
        {t("Travelers", "المسافرون")}
        <input
          type="number"
          min={minimum(trip.book)}
          max={50}
          value={partyDraft ?? trip.party}
          onFocus={(e) => e.target.select()}
          onBlur={() => setPartyDraft(null)}
          onChange={(e) => {
            const value = Math.min(50, Math.floor(+e.target.value));
            if (value < minimum(trip.book)) {
              setPartyDraft(e.target.value);
              tell(
                t(
                  "This traveler is linked to an expense or settlement. Keep their place in the group.",
                  "المسافر مرتبط بمصروف أو تسوية مسجّلة. أبقِه ضمن المجموعة.",
                ),
              );
            } else {
              setPartyDraft(null);
              edit((x) => (x.party = value));
            }
          }}
        />
      </label>
    ) : (
      number(
        t("Travelers", "المسافرون"),
        trip.party,
        (v) => edit((x) => (x.party = v)),
        1,
        50,
      )
    );
  const daySelect = (v: number, on: (i: number) => void, label: string) => (
    <label>
      {label}
      <select value={v} onChange={(e) => on(+e.target.value)}>
        {trip.days.map((_, i) => (
          <option
            key={i}
            value={i}
            hidden={town(trip, i) !== c.slug}
            disabled={town(trip, i) !== c.slug}
          >
            {D(i)}
          </option>
        ))}
      </select>
    </label>
  );
  const importer = (
    <>
    <label className="btn upload">
      <Upload size={17} />
      {importNote === "reading" ? t("Reading…", "جارٍ القراءة…") : t("Import JSON", "استيراد JSON")}
      <input
        type="file"
        accept=".json"
        disabled={importNote === "reading"}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 1000000) return setImportNote("large");
          const field = e.currentTarget;
          setImportNote("reading");
          try {
            const x = importTrip(await file.text());
            if (!field.isConnected) return;
            if (!put(x)) return setImportNote("invalid");
            plan(x);
            setImportNote("success");
          } catch {
            if (field.isConnected) setImportNote("invalid");
          }
        }}
      />
    </label>
    {(importNote === "invalid" || importNote === "large") && (
      <div className="importFeedback" role="alert">
        {importNote === "large"
          ? t("File too large. Choose a trip file up to 1 MB.", "الملف كبير. اختر ملف رحلة لا يتجاوز ميغابايت واحدة.")
          : t("Invalid trip. Try a JSON file exported from ATLAS.", "ملف الرحلة غير صالح. اختر ملف JSON مُصدّرًا من أطلس.")}
      </div>
    )}
    </>
  );
  const addTrip = (
    <button className="primary" onClick={() => dialog.current?.showModal()}>
      <Plus size={19} />
      {t("New trip", "رحلة جديدة")}
    </button>
  );
  const totalBar = (
    <div className={total(trip) > 99999 ? "bar longTotal" : "bar"}>
      <div>
        <small>
          {page === "budget"
            ? t("Planned total", "الإجمالي المخطط")
            : t("Trip total", "إجمالي الرحلة")}
        </small>
        <strong>
          <bdi>{money(total(trip))}</bdi>
        </strong>
      </div>
      {party}
      {page !== "budget" && (
        <button onClick={() => go("/budget")}>{nav[2][1]}</button>
      )}
      {page !== "summary" && (
        <button className="primary" onClick={() => go("/summary")}>
          {t("Summary & export", "الملخص والتصدير")}
          {arrow}
        </button>
      )}
    </div>
  );
  const reset = () => {
    if (
      confirm(
        t(
          "Remove all local trips and saved places?",
          "حذف جميع الرحلات والأماكن المحفوظة محليًا؟",
        ),
      )
    ) {
      try { clearBags(); } catch { warn(true); return; }
      bad = false;
      warn(false);
      save({ ...blank, lang: l });
      search("");
      filter(["", "", ""]);
      go("/");
    }
  };
  return (
    <>
      {createPortal(
        <>
          <nav>
            {nav.map(([url, label, Icon], i) => {
              const active = path === url ||
                (i === 0 && guide) ||
                (i === 1 && (page === "plan" || page === "transfers")) || (i === 4 && flowPages.includes(page));
              return (
              <button
                key={url}
                className={active ? "active" : ""}
                aria-current={active ? "page" : undefined}
                onClick={() => go(url)}
              >
                <Icon size={17} />
                {label}
              </button>
              );
            })}
          </nav>
          <CloudDock label={t("Cloud save", "الحفظ السحابي")} />
          <button className="lang" onClick={() => update({ lang: 1 - l })}>
            <Globe2 size={17} />
            {t("العربية", "English")}
          </button>
          {addTrip}
        </>,
        masthead,
      )}
      <main tabIndex={-1}>
        {problem && (
          <aside role="alert">
            {t(
              "Storage unavailable or damaged. Changes are temporary.",
              "التخزين تالف أو غير متاح. التغييرات مؤقتة.",
            )}
            <button onClick={reset}>{t("Reset", "إعادة ضبط")}</button>
          </aside>
        )}
        {msg && <aside role="status">{msg}</aside>}
        {importNote === "success" && (
          <aside className="importFeedback" role="status">
            {t("Trip imported as a new copy.", "تم استيراد الرحلة كنسخة جديدة.")}
            <button onClick={() => setImportNote(null)}>{t("Dismiss", "إغلاق")}</button>
          </aside>
        )}
        <RouteBoundary key={path} ready={onReady} l={l} pending={pending} failed={failed}>
        {home ? (
          <>
            <section className="hero">
              <div className="shell stage">
                <div className="map">
                  {Globe ? <Globe
                    select={(d) => update({ selected: d.slug })}
                    c={c}
                    list={list}
                    open={open}
                    l={l}
                  /> : <div className="globe" dir="ltr" role="status" aria-label={t("Loading map","تحميل الخريطة")} />}
                </div>
                {list.length ? (
                  <article>
                    <div className="line">
                      <span className="eyebrow">
                        <MapPin size={16} />
                        {c.country[l]}
                      </span>
                      <code dir="ltr">
                        {Math.abs(c.lat).toFixed(4)}°{c.lat > 0 ? "N" : "S"}{" "}
                        &nbsp; {Math.abs(c.lon).toFixed(4)}°
                        {c.lon > 0 ? "E" : "W"}
                      </code>
                    </div>
                    <h1
                      aria-live="polite"
                      style={{ viewTransitionName: "city" }}
                      className={c.name[l].length > 9 ? "long" : ""}
                    >
                      {c.name[l]}
                    </h1>
                    <div
                      className="landscape"
                      style={{ backgroundImage: "url(/" + c.slug + "-sm.webp)" }}
                    >
                      <Photo key={c.slug} c={c} preview />
                      <div className="pager">
                        {[-1, 1].map((dir) => (
                          <button
                            key={dir}
                            aria-label={
                              dir < 0
                                ? t("Previous", "السابقة")
                                : t("Next", "التالية")
                            }
                            disabled={list.length === 1}
                            onClick={() =>
                              update({
                                selected:
                                  list[
                                    (list.indexOf(c) + dir + list.length) %
                                      list.length
                                  ].slug,
                              })
                            }
                          >
                            {dir < 0 ? (
                              <ChevronLeft className="flip" />
                            ) : (
                              <ChevronRight className="flip" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p>{c.desc[l]}</p>
                    <button className="primary big" onClick={() => open(c)}>
                      {t("Explore ", "استكشف ")}
                      {c.name[l]}
                      {arrow}
                    </button>
                  </article>
                ) : (
                  <article>
                    <h1 className="long">{t("No matches", "لا نتائج")}</h1>
                    <button
                      onClick={() => {
                        search("");
                        filter(["", "", ""]);
                      }}
                    >
                      {t("Clear filters", "مسح الفلاتر")}
                    </button>
                  </article>
                )}
              </div>
            </section>
            <section className="shell directory">
              <div className="line">
                <h2>
                  {t("Destinations", "الوجهات")} <sup>{n(list.length)}</sup>
                </h2>
                <div className="filters">
                  <label className="search">
                    <Search size={18} />
                    <input
                      value={q}
                      type="search"
                      aria-label={t("Search", "بحث")}
                      placeholder={t(
                        "Find a destination",
                        "ابحث عن مدينة أو دولة",
                      )}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  {fields.map((f, i) => (
                    <select
                      key={i}
                      aria-label={f[0]}
                      value={filters[i]}
                      onChange={(e) =>
                        filter(
                          filters.map((v, k) => (i === k ? e.target.value : v)),
                        )
                      }
                    >
                      {f.map((x, j) => (
                        <option key={j} value={j ? j - 1 + [0, 2, 1][i] : ""}>
                          {x}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>
              <div className="strip">
                {list.map((d) => (
                  <button
                    key={d.slug}
                    aria-pressed={d === c}
                    className={d === c ? "chosen" : ""}
                    onClick={() =>
                      d === c ? open(d) : update({ selected: d.slug })
                    }
                  >
                    <Photo c={d} small />
                    <span>
                      {d.name[l]}
                      <small>{d.country[l]}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="shell inner">
            <button
              className="back"
              onClick={() =>
                page === "plan" || guide || !tr ? go("/") : plan(tr)
              }
            >
              <ArrowLeft className="flip" size={17} />
              {page === "plan" || guide || !tr
                ? nav[0][1]
                : t("Itinerary", "الجدول")}
            </button>
            {guide ? (
              <>
                <div className="intro guideCover">
                  <div>
                    <span className="eyebrow">
                      <MapPin size={15} />
                      {c.country[l]} · {t("City guide", "دليل المدينة")}
                    </span>
                    <h1 style={{ viewTransitionName: "city" }}>{c.name[l]}</h1>
                    <code dir="ltr">
                      {Math.abs(c.lat).toFixed(3)}°{c.lat >= 0 ? "N" : "S"} ·{" "}
                      {Math.abs(c.lon).toFixed(3)}°{c.lon >= 0 ? "E" : "W"}
                    </code>
                  </div>
                  <Photo c={c} />
                </div>
                <p className="guideText">{c.desc[l]}</p>
                <div className="line addDock">
                  <h2>{t("Places to visit", "أماكن للزيارة")}</h2>
                  {daySelect(idx, pick, t("Add to", "أضف إلى"))}
                  {tr && (
                    <button className="primary" onClick={() => plan(tr)}>
                      {t("View itinerary", "عرض الجدول")} (
                      {n(tr.days.flatMap((d) => d.stops).length)}){arrow}
                    </button>
                  )}
                </div>
                <p>
                  {samples} · {title(trip)} · {t("per person", "للفرد")}
                </p>
                <div className="places">
                  {c.places.map((p, i) => {
                    const code = c.slug + i,
                      liked = s.saved.includes(code),
                      added = trip.days[idx].stops.some((o) => o.place === i);
                    return (
                      <div key={i} className="place">
                        <span className="num">{n(i + 1)}</span>
                        <div>
                          <b>{p.name[l]}</b>
                          <small>
                            {p.tag[l]} · {n(p.time)} {t("min", "د")} ·{" "}
                            <bdi>{money(p.price)}</bdi>
                          </small>
                          <code dir="ltr">
                            {p.lat}°, {p.lon}°
                          </code>
                        </div>
                        <button
                          aria-label={t("Save ", "حفظ ") + p.name[l]}
                          aria-pressed={liked}
                          onClick={() =>
                            update({
                              saved: liked
                                ? s.saved.filter((y) => y !== code)
                                : [...s.saved, code],
                            })
                          }
                        >
                          <Bookmark
                            size={18}
                            fill={liked ? "currentColor" : "none"}
                          />
                        </button>
                        <button
                          disabled={added}
                          onClick={() =>
                            edit((x) => {
                              const d = x.days[idx];
                              d.stops.push({
                                place: i,
                                start: Math.min(
                                  1439,
                                  Math.max(next(d), readyAt(x, idx)),
                                ),
                                duration: p.time,
                                price: p.price,
                              });
                            })
                          }
                        >
                          {added ? t("Added", "مضاف") : t("+ Add", "+ أضف")}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <PointMap c={c} l={l} />
              </>
            ) : page === "trips" ? (
              <>
                <div className="line">
                  <h1>{nav[1][1]}</h1>
                  {importer}
                </div>
                <div className="tryTrip">
                  <img src="/marrakech-sm.webp" alt="" />
                  <div>
                    <small>
                      {t("Sample itinerary · 4 cities", "جدول تجريبي · ٤ مدن")}
                    </small>
                    <b>{t("Marrakech to Dubai", "من مراكش إلى دبي")}</b>
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      const x = example();
                      put(x);
                      plan(x);
                    }}
                  >
                    {t("Try sample trip", "جرّب الرحلة")}
                    {arrow}
                  </button>
                </div>
                {!s.trips.length && <p>{empty}</p>}
                {s.trips.map((x) => (
                  <div className="line row tripRow" key={x.id}>
                    <Photo small c={city(x.slug)} />
                    <div>
                      <b>{title(x)}</b>
                      <small>
                        {pathName(x)} · <bdi>{x.date}</bdi> ·{" "}
                        <bdi>{money(total(x), x.currency)}</bdi>
                      </small>
                    </div>
                    <button onClick={() => plan(x)}>{t("Open", "فتح")}</button>
                    <button
                      aria-label={t("Duplicate", "نسخ")}
                      onClick={() => {
                        const y = structuredClone(x);
                        y.id = crypto.randomUUID();
                        y.name = title(x).slice(0, 72) + t(" copy", " نسخة");
                        put(y);
                      }}
                    >
                      <Copy size={18} />
                    </button>
                    <button
                      aria-label={t("Delete", "حذف")}
                      onClick={() => {
                        if (confirm(t("Delete trip and packing list?", "حذف الرحلة وحقيبتها؟"))) {
                          try { clearBags(x.id); } catch { warn(true); return; }
                          update({
                            optionBack:s.optionBack?.id===x.id?undefined:s.optionBack,
                            tasks:s.tasks?.filter(a=>a.trip!==x.id),
                            trips: s.trips.filter((y) => y !== x),
                            active: s.active === x.id ? "" : s.active,
                          });
                        }
                      }}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
                <h2>{t("Saved places", "الأماكن المحفوظة")}</h2>
                {!s.saved.length && (
                  <p>
                    {t(
                      "Use the bookmark in a guide to save places.",
                      "استخدم علامة الحفظ في الدليل لحفظ الأماكن.",
                    )}
                  </p>
                )}
                {cities.map((d) =>
                  d.places.map(
                    (p, i) =>
                      s.saved.includes(d.slug + i) && (
                        <button key={i} onClick={() => open(d)}>
                          {p.name[l]} · {d.name[l]}
                        </button>
                      ),
                  ),
                )}
              </>
            ) : !tr ||
              !["plan", "budget", "summary", "transfers", ...flowPages].includes(page) ? (
              <>
                <h1>
                  {nav.find(([u]) => u === path)?.[1] ||
                    t("Trip unavailable", "الرحلة غير متاحة")}
                </h1>
                <p>
                  {tr
                    ? t("Open your trip list.", "افتح قائمة الرحلات.")
                    : empty}
                </p>
                <button onClick={() => go("/trips")}>{nav[1][1]}</button>{" "}
                {importer}
              </>
            ) : flowPages.includes(page) ? <>
            <div className="flowNav">
            {flowPages.map((url,i)=><button key={url} aria-current={page===url?"page":undefined} onClick={()=>go("/"+url+"/"+trip.id)}>{[t("Review","المراجعة"),t("Prepare","التجهيز"),t("Packing","الحقيبة"),t("Today","اليوم"),t("Options","البدائل"),t("Day load","الازدحام")][i]}</button>)}
            </div>
            {page==="day-load" ? (
              <DayLoad key={trip.id} trip={trip} l={l} commit={commitFlow}
                openDay={i=>go("/plan/"+trip.id,()=>document.querySelectorAll<HTMLElement>(".timeline")[i]?.focus())}
              />
            ) : page==="packing"?<Packing trip={trip} key={trip.id} l={l}/>:page==="alternatives"?<Options key={path} trip={trip} tasks={s.tasks??[]} back={s.optionBack} l={l} go={go} money={money} download={download} commit={commitFlow}/>:page==="today"?<Today key={trip.id} trip={trip} l={l} go={go}/>:page==="prepare"?<Prepare packing={()=>go("/packing/"+trip.id)} key={trip.id} trip={trip} tasks={s.tasks??[]} commit={commitFlow} l={l}/>: (
              <TripReview transfers={()=>go("/transfers/"+trip.id)} key={trip.id} trip={trip} l={l} money={money} edit={edit} openDay={(day, visit) => {
                go("/plan/" + trip.id, () => {
                  const timeline = document.querySelectorAll<HTMLElement>(".timeline")[day];
                  const target = visit === undefined ? timeline : timeline?.querySelectorAll<HTMLButtonElement>(".event .quick button")[visit];
                  target?.scrollIntoView({ block: "center" });
                  target?.focus({ preventScroll: true });
                });
                pick(day);
              }} budget={() => go("/budget")} />
            )}</> : page === "transfers" ? (
              <ClockBoard
                key={trip.id}
                trip={trip}
                l={l}
                money={money}
                edit={edit}
                summary={() => go("/summary")}
              />
            ) : (
              <>
                {(!multi || page !== "plan") && (
                  <div
                    className={
                      multi && page === "summary"
                        ? "journey compactSummary"
                        : "journey"
                    }
                  >
                    <div>
                      <span className="eyebrow">
                        {multi ? pathName(trip) : dest.name[l]} · {date()} ·{" "}
                        {n(trip.party)}{" "}
                        {t(
                          trip.party === 1 ? "traveler" : "travelers",
                          "مسافر",
                        )}
                      </span>
                      <h1>
                        {page === "plan"
                          ? title(trip)
                          : page === "budget"
                            ? nav[2][1]
                            : nav[3][1] + " · " + title(trip)}
                      </h1>
                      <small>{samples}</small>
                    </div>
                    {(!multi || page !== "summary") && <Photo c={dest} />}
                  </div>
                )}
                {page === "plan" && <TripShortcuts trip={trip} l={l} go={go} date={dayDate} />}
                {page === "plan" && (
                  <RouteBook
                    MapView={MapView}
                    key={trip.id}
                    onTimes={() => go("/transfers/" + trip.id)}
                    trip={trip}
                    l={l}
                    title={title(trip)}
                    edit={edit}
                    money={money}
                    date={dayDate}
                  />
                )}
                {page === "summary" && multi && (
                  <RouteBook
                    MapView={MapView}
                    trip={trip}
                    title={title(trip)}
                    edit={edit}
                    money={money}
                    date={dayDate}
                    l={l}
                    readOnly
                  />
                )}
                {page === "summary" ? (
                  <>
                    <div className="actions">
                      <button
                        className="primary"
                        onClick={() => window.print()}
                      >
                        <Printer size={18} />
                        {t("Print / PDF", "طباعة / PDF")}
                      </button>
                      <button
                        onClick={() =>
                          download(
                            "atlas.json",
                            JSON.stringify(
                              {
                                version: trip.book?.settlements?.length
                                  ? 11
                                  : hasWeekly(trip)
                                    ? 10
                                    : hasPeriods(trip)
                                      ? 9
                                      : hasStay(trip)
                                        ? 8
                                        : trip.transit ||
                                            trip.priorTransit !== undefined
                                          ? 7
                                          : trip.days.some(
                                                (d) => d.flex?.queueId,
                                              )
                                            ? 6
                                            : trip.days.some((d) => d.flex)
                                              ? 5
                                              : trip.book
                                                ? 4
                                                : 3,
                                trip: {
                                  ...trip,
                                  moveBack: undefined,
                                  repairBack: undefined,
                                  clock: trip.clock ?? "legacy",
                                },
                              },
                              (key,value)=>key==="prepId"?undefined:value,
                              hasStay(trip) ||
                                trip.book ||
                                trip.days.some((d) => d.flex)
                                ? 0
                                : 2,
                            ),
                          )
                        }
                      >
                        <Download size={18} />
                        {t("Export JSON", "تصدير JSON")}
                      </button>
                      <button
                        onClick={() =>
                          download(
                            "places.txt",
                            [
                              ...groups(trip).flatMap((g) => [
                                city(g.slug).name[l],
                                ...trip.days
                                  .slice(g.first, g.first + g.count)
                                  .flatMap((d) =>
                                    d.stops.map(
                                      (o) =>
                                        city(g.slug).places[o.place].name[l],
                                    ),
                                  ),
                              ]),
                            ].join("\n"),
                          )
                        }
                      >
                        {t("Download places only", "تنزيل الأماكن فقط")}
                      </button>
                      {importer}
                    </div>
                    <CalendarExport
                      key={trip.id}
                      trip={trip}
                      l={l}
                      go={go}
                      download={download}
                    />
                    <Distribution trip={trip} l={l} money={money} />
                    <Lodging
                      key={"paper-stay-" + trip.id}
                      trip={trip}
                      l={l}
                      money={money}
                    />
                    {trip.days.map((d, i) => (
                      <section className="row printDay" key={i}>
                        {d.transfer && (
                          <Leg trip={trip} i={i} money={money} l={l} />
                        )}
                        {!d.stops.length && (
                          <small>{t("No visits", "لا زيارات")}</small>
                        )}
                        {!!d.stops.length && (
                          <Sketch
                            trip={trip}
                            slug={town(trip, i)}
                            l={l}
                            stops={d.stops}
                          />
                        )}
                        <h2>
                          {multi && city(town(trip, i)).name[l] + " · "}
                          {D(i)} · {dayDate(i)}
                        </h2>
                        {d.flex?.applied && (
                          <Queue
                            trip={trip}
                            i={i}
                            l={l}
                            money={money}
                            edit={edit}
                          />
                        )}
                        {d.stops.map((o, k) => (
                          <p key={k}>
                            <b>{n(k + 1)}. </b>
                            <bdi>
                              {time(o.start).replace(/\d/g, (v) => n(+v))} –{" "}
                              {time(o.start + o.duration).replace(/\d/g, (v) =>
                                n(+v),
                              )}
                            </bdi>{" "}
                            · {city(town(trip, i)).places[o.place].name[l]} ·{" "}
                            <bdi>{money(o.price * trip.party)}</bdi> ·{" "}
                            {n(o.duration)} {t("min", "د")}{" "}
                            {o.fixed && t(" · Fixed", " · مثبّت")}{" "}
                            {o.start + o.duration >= 1440 &&
                              t("Next day", "اليوم التالي")}{" "}
                            {conflicts(trip, i, k) && t("Overlap", "تداخل")}
                            {trip.transit && k > 0 && (
                              <small>
                                {t("From previous visit", "من الزيارة السابقة")}{" "}
                                · {info(l, section(trip, i, d.stops[k - 1], o))}
                              </small>
                            )}
                          </p>
                        ))}
                        <small>
                          {t("Lodging", "الإقامة")} {money(overnight(trip, i))}{" "}
                          · {t("Transport", "النقل")} {money(d.transport)} ·{" "}
                          {d.label || t("Other", "أخرى")} {money(d.extra)}
                        </small>
                        <b>{money(cost(trip, i))}</b>
                      </section>
                    ))}
                    <h2>
                      {t("Planned total", "الإجمالي المخطط")} ·{" "}
                      <bdi>{money(total(trip))}</bdi>
                    </h2>
                    {trip.book && (
                      <Ledger
                        key={"paper-ledger-" + trip.id}
                        trip={trip}
                        l={l}
                      />
                    )}
                  </>
                ) : page === "budget" ? (
                  <>
                    {totalBar}
                    <Lodging
                      key={"edit-stay-" + trip.id}
                      download={download}
                      trip={trip}
                      l={l}
                      money={money}
                      edit={edit}
                    />
                    <Ledger
                      key={"edit-ledger-" + trip.id}
                      changeLanguage={() => update({ lang: 1 - l })}
                      download={download}
                      trip={trip}
                      l={l}
                      edit={edit}
                    />
                    <h2>{t("Planned costs", "تفاصيل التقدير")}</h2>
                    <Distribution trip={trip} l={l} money={money} />
                    <div className="actions row">
                      {number(
                        t("Budget limit", "حد الميزانية"),
                        trip.limit,
                        (v) => edit((x) => (x.limit = v)),
                      )}
                    </div>
                    {trip.days.map((d, i) => (
                      <section key={i} className="row budgetDay">
                        {d.transfer && (
                          <Leg
                            trip={trip}
                            i={i}
                            money={money}
                            l={l}
                            edit={edit}
                          />
                        )}
                        <h2>
                          {multi && city(town(trip, i)).name[l] + " · "}
                          {D(i)} · {money(cost(trip, i))}
                        </h2>
                        <div className="actions">
                          {number(
                            t("Shared transport", "نقل مشترك"),
                            d.transport,
                            (v) => edit((x) => (x.days[i].transport = v)),
                          )}
                          <label>
                            {t("Custom item", "بند مخصص")}
                            <input
                              maxLength={80}
                              value={d.label}
                              onChange={(e) =>
                                edit((x) => (x.days[i].label = e.target.value))
                              }
                            />
                          </label>
                          {number(
                            t("Shared amount", "مبلغ مشترك"),
                            d.extra,
                            (v) => edit((x) => (x.days[i].extra = v)),
                          )}
                          {d.stops.map((o, k) => (
                            <React.Fragment key={k}>
                              {number(
                                city(town(trip, i)).places[o.place].name[l] +
                                  t(" / person", " للفرد"),
                                o.price,
                                (v) =>
                                  edit((x) => (x.days[i].stops[k].price = v)),
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </section>
                    ))}
                  </>
                ) : (
                  <>
                    {totalBar}
                    <details className="settings">
                      <summary>
                        {t(
                          "Edit trip dates, name & days",
                          "تعديل التاريخ والاسم والأيام",
                        )}
                      </summary>
                      <div className="actions row">
                        <label>
                          {t("Nickname only", "اسم مستعار فقط")}
                          <input
                            maxLength={80}
                            value={trip.name}
                            placeholder={dest.name[l]}
                            onChange={(e) =>
                              edit((x) => (x.name = e.target.value))
                            }
                          />
                        </label>
                        {!dated(trip) && (
                          <label>
                            {t("Start date", "تاريخ البدء")}
                            <input
                              type="date"
                              min="1000-01-01"
                              max="9999-01-01"
                              value={trip.date}
                              onChange={(e) =>
                                edit((x) => (x.date = e.target.value))
                              }
                            />
                          </label>
                        )}
                        {!multi && (
                          <>
                            <button
                              disabled={trip.days.length >= 30}
                              onClick={() => edit((x) => x.days.push(day()))}
                            >
                              {t("+ Day", "+ يوم")}
                            </button>
                            <button
                              disabled={trip.days.length === 1}
                              onClick={() => {
                                const d = trip.days.at(-1)!;
                                if (
                                  d.stops.length ||
                                  d.transport ||
                                  d.extra ||
                                  d.label
                                ) {
                                  tell(
                                    t(
                                      "Move stops and clear shared items on the last day first.",
                                      "انقل المحطات وامسح البنود المشتركة من اليوم الأخير أولًا.",
                                    ),
                                  );
                                  return;
                                }
                                edit((x) => x.days.pop());
                              }}
                            >
                              {t("Remove last day", "حذف آخر يوم")}
                            </button>
                          </>
                        )}
                      </div>
                      {dated(trip) && (
                        <MoveReview
                          key={scope(trip)}
                          {...{ trip, l, money, edit }}
                        />
                      )}
                    </details>
                    {trip.days.map((d, i) => (
                      <React.Fragment key={trip.id + town(trip, i) + i}>
                        {multi && (i === 0 || d.transfer) && (
                          <div
                            id={"city-" + town(trip, i)}
                            className="cityHeading"
                          >
                            {d.transfer && (
                              <Leg
                                trip={trip}
                                i={i}
                                money={money}
                                l={l}
                                edit={edit}
                              />
                            )}
                            <h2>{city(town(trip, i)).name[l]}</h2>
                          </div>
                        )}
                        <Timeline
                          trip={trip}
                          l={l}
                          i={i}
                          money={money}
                          date={dayDate(i)}
                          edit={edit}
                          add={() => {
                            open(city(town(trip, i)));
                            pick(i);
                          }}
                        />
                      </React.Fragment>
                    ))}
                  </>
                )}
              </>
            )}
          </section>
        )}
        </RouteBoundary>
      </main>
      <footer className="shell">
        <a href="/ASSETS.md" target="_blank" rel="noreferrer">
          {t("Photo & map credits", "مصادر الصور والخرائط")}
        </a>
        <button onClick={reset}>{t("Reset demo", "إعادة ضبط التجربة")}</button>
      </footer>
      <dialog ref={dialog}>
        <form
          key={c.slug}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              x = create(String(data.get("city")));
            x.name = String(data.get("name")).trim();
            x.party = Number(data.get("party"));
            x.days = Array.from({ length: Number(data.get("days")) }, day);
            x.date = String(data.get("date"));
            x.currency = String(data.get("currency"));
            if (put(x)) {
              dialog.current?.close();
              e.currentTarget.reset();
              plan(x);
            }
          }}
        >
          <div className="line">
            <h2>{t("New trip", "رحلة جديدة")}</h2>
            <button
              type="button"
              aria-label={t("Close", "إغلاق")}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label>
            {t(
              "Trip nickname · avoid personal data",
              "اسم مستعار للرحلة دون بيانات شخصية",
            )}
            <input name="name" maxLength={80} />
          </label>
          <label>
            {t("Destination", "الوجهة")}
            <select name="city" defaultValue={c.slug}>
              {cities.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name[l]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Start date", "تاريخ البدء")}
            <input
              name="date"
              type="date"
              required
              min="1000-01-01"
              max="9999-01-01"
              defaultValue={localDate()}
            />
          </label>
          <div className="actions">
            <label>
              {t("Travelers", "المسافرون")}
              <input
                name="party"
                type="number"
                required
                min="1"
                max="50"
                defaultValue="1"
              />
            </label>
            <label>
              {t("Days", "الأيام")}
              <input
                name="days"
                type="number"
                required
                min="1"
                max="30"
                defaultValue="2"
              />
            </label>
            <label>
              {t("Currency", "العملة")}
              <select name="currency">
                <option>USD</option>
                <option>SAR</option>
                <option>EUR</option>
              </select>
            </label>
          </div>
          <p>
            {t(
              "Sample amounts only. No currency conversion.",
              "المبالغ أمثلة فقط دون تحويل عملات.",
            )}
          </p>
          <button className="primary">
            {t("Create trip", "أنشئ الرحلة")}
            {arrow}
          </button>
        </form>
      </dialog>
    </>
  );
}
function PointMap({ c, l }: { c: Destination; l: number }) {
  const xs = c.places.map((p) => p.lon),
    ys = c.places.map((p) => p.lat);
  const scale = (v: number, arr: number[]) =>
    (v - Math.min(...arr)) / (Math.max(...arr) - Math.min(...arr));
  return (
    <figure>
      <figcaption>
        {l
          ? "مواقع تقريبية · ليست للملاحة"
          : "Relative locations · Not for navigation"}
      </figcaption>
      <div className="points" dir="ltr">
        {c.places.map((p, i) => (
          <span
            key={i}
            title={p.name[l]}
            style={{
              left: 8 + 84 * scale(p.lon, xs) + "%",
              top: 12 + 76 * (1 - scale(p.lat, ys)) + "%",
            }}
          >
            {(i + 1).toLocaleString(l ? "ar-EG" : "en-US")}
          </span>
        ))}
      </div>
    </figure>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

function replaceWorkspace(value: Store | null) {
  if (value) localStorage.setItem(key, JSON.stringify(value));
  else { clearBags(); localStorage.removeItem(key); }
  replacing = true;
  if (!value || /^\/(plan|transfers)\//.test(location.pathname)) {
    history.replaceState(null, "", value?.active ? "/plan/" + value.active : "/");
  }
}

mountCloud({
  capture: () => snapshot(load()),
  restore: (state) => replaceWorkspace(snapshot(state)),
  reset: () => replaceWorkspace(null),
  summary: (state) => {
    const row = state.summary?.find((v: { tripId: string }) => v.tripId === state.active);
    const ar = document.documentElement.lang === "ar";
    if (!row) return ar ? "لا رحلات" : "No trips";
    const money = new Intl.NumberFormat(ar ? "ar" : "en", { style: "currency", currency: row.currency });
    return (ar ? "المخطط " : "Planned ") + money.format(row.planned) +
      (ar ? " · المنفق " : " · Spent ") + money.format(row.spentCents / 100);
  },
});
