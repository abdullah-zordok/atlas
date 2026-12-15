import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Download,
  MapPin,
  Plane,
} from "lucide-react";
import { type Trip } from "./domain";
import { agenda, calendarFile, type Entry } from "./agenda";
import { words } from "./Sketch";
import { city } from "./data";
import { calendar, type Endpoint } from "./zones";
import "./agenda.css";

type Props = {
  trip: Trip;
  l: number;
  go: (url: string) => void;
  download: (name: string, data: string) => void;
};
export function CalendarExport({ trip, l, go, download }: Props) {
  const { t, n, clock, locale } = words(l);
  const list = useMemo(() => agenda(trip, l), [trip, l]);
  const [open, setOpen] = useState(false),
    [only, setOnly] = useState(false),
    [consent, allow] = useState("");
  const missed = list.filter((r) => r.issue).length,
    count = list.length - missed;
  const signature = JSON.stringify(
    list.map((e) => [e.uid, e.issue, e.date, e.minutes, e.i, e.k, e.duration]),
  );
  const granted = consent === signature;
  const visible = only && missed ? list.filter((e) => e.issue) : list;
  const text = {
    legacy: t(
      "Original clock · convert first",
      "الساعة القديمة · راجع التحويل أولًا",
    ),
    gap: t("Missing local time", "توقيت محلي مفقود"),
    repeat: t("Repeated local time", "توقيت محلي مكرّر"),
    duration: t("Clock change alters duration", "تغيّر الساعة يؤثر في المدة"),
    unsupported: t("Clock unavailable", "التوقيت غير متاح"),
  };
  const date = (s: string) =>
    new Date(s + "T00:00:00Z").toLocaleDateString(locale, {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const moment = (v: Endpoint) => (
    <span>
      {date(v.date)} · <bdi>{clock(v.minutes)}</bdi>{" "}
      <bdi dir="ltr">
        UTC{v.offset >= 0 ? "+" : "−"}
        {Math.floor(Math.abs(v.offset) / 60)}
        {v.offset % 60
          ? ":" + String(Math.abs(v.offset) % 60).padStart(2, "0")
          : ""}
      </bdi>
    </span>
  );
  function review(e: Entry) {
    const legacy = e.issue === "legacy",
      leg = e.k < 0;
    history.replaceState({ ...history.state, calendarReview: trip.id }, "");
    go((legacy || leg ? "/transfers/" : "/plan/") + trip.id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const timeline = document.querySelectorAll(".timeline")[e.i];
        const target = legacy
          ? document.querySelector(".modeBanner button")
          : leg
            ? document
                .querySelectorAll(".timeBoard .ticket")
                [
                  trip.days.slice(0, e.i).filter((d) => d.transfer).length
                ]?.querySelector(
                  "input:not(:disabled),select:not(:disabled),button",
                )
            : timeline?.querySelectorAll(".event .quick button")[e.k];
        if (target instanceof HTMLElement) {
          if (
            !legacy &&
            !leg &&
            target.getAttribute("aria-expanded") !== "true"
          )
            target.click();
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "center" });
        }
      }),
    );
  }
  return (
    <div className="agenda">
      <button
        className="agendaHead"
        data-trip={trip.id}
        aria-expanded={open}
        onClick={() => {
          allow("");
          setOpen(!open);
          setOnly(false);
        }}
      >
        <CalendarDays size={23} />
        <span>
          {t("Trip calendar", "تقويم الرحلة")} <bdi dir="ltr">.ics</bdi>
          <small>
            {t("Ready", "جاهز للتصدير")} · {n(count)}{" "}
            {missed > 0 &&
              " / " +
                n(list.length) +
                " · " +
                t("Review", "للمراجعة") +
                " " +
                n(missed)}
          </small>
        </span>
        <ChevronDown size={20} />
      </button>
      {open && (
        <div className="agendaBody">
          <p>
            {t(
              "Local times below. The file uses UTC and excludes traveler names, costs and notes.",
              "الأوقات محلية هنا. يستخدم الملف UTC ويستبعد أسماء المسافرين والتكاليف والملاحظات.",
            )}
          </p>
          {!list.length && (
            <button onClick={() => go("/plan/" + trip.id)}>
              {t("Plan a visit first", "أضف زيارة أولًا")}
            </button>
          )}
          {!!missed && (
            <button
              className="agendaFilter"
              aria-pressed={only}
              onClick={() => setOnly(!only)}
            >
              {only
                ? t("Show all", "عرض الكل")
                : t("Needs review only", "اعرض ما يحتاج مراجعة فقط")}{" "}
              · {n(only ? list.length : missed)}
            </button>
          )}
          <div
            className="agendaDays"
            tabIndex={0}
            role="region"
            aria-label={t("Calendar preview", "معاينة التقويم")}
          >
            {trip.days.map((_, i) => {
              const rows = visible
                .filter((e) => e.date === calendar(trip.date, i))
                .sort((a, b) => a.minutes - b.minutes);
              if (!rows.length) return null;
              return (
                <div key={i}>
                  <div className="agendaDate">
                    {t("Day ", "اليوم ")}
                    {n(i + 1)} · {date(calendar(trip.date, i))}
                  </div>
                  {rows.map((e) => (
                    <div className="agendaEvent" key={e.i + "-" + e.k}>
                      {e.k < 0 ? <Plane size={17} /> : <MapPin size={17} />}
                      <div>
                        <b>{e.title}</b>
                        {e.ordinal && (
                          <span className="agendaRepeat">{e.ordinal}</span>
                        )}
                        {e.issue ? (
                          <>
                            <small>
                              {city(e.from).name[l]} · {date(e.date)} ·{" "}
                              <bdi>{clock(e.minutes)}</bdi>
                            </small>
                            <div className="agendaError">
                              {text[e.issue]}
                              {e.ending &&
                                " · " +
                                  t("End", "النهاية") +
                                  " " +
                                  date(
                                    calendar(
                                      e.date,
                                      Math.floor(
                                        (e.minutes + e.duration) / 1440,
                                      ),
                                    ),
                                  ) +
                                  " " +
                                  clock(e.minutes + e.duration)}
                            </div>
                            <button onClick={() => review(e)}>
                              {e.issue === "legacy"
                                ? t("Review conversion", "راجع التحويل")
                                : e.k < 0
                                  ? t("Review transfer", "راجع الانتقال")
                                  : t("Review visit", "راجع الزيارة")}
                            </button>
                          </>
                        ) : e.k < 0 ? (
                          <>
                            <small>
                              {city(e.from).name[l]} · {moment(e.start!)}
                            </small>
                            <small>
                              {city(e.to).name[l]} · {moment(e.end!)}
                            </small>
                          </>
                        ) : (
                          <small>
                            {city(e.to).name[l]} · <bdi>{clock(e.minutes)}</bdi>{" "}
                            {t("to", "إلى")}{" "}
                            {e.end!.date !== e.date && date(e.end!.date) + " "}
                            <bdi>{clock(e.end!.minutes)}</bdi>
                          </small>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          {!!missed && !!count && (
            <label className="agendaAllow">
              <input
                type="checkbox"
                checked={granted}
                onChange={(e) => allow(e.target.checked ? signature : "")}
              />
              <span>
                {t("Export ready only · Skip", "صدّر المحسوم فقط · استبعد")}{" "}
                {n(missed)}
              </span>
            </label>
          )}
          <button
            className="agendaSave"
            disabled={!count || (!!missed && !granted)}
            onClick={() => {
              const file = calendarFile(list, l, granted);
              if (file) download("atlas.ics", file);
            }}
          >
            <Download size={17} />
            {t("Download .ics", "تنزيل ملف التقويم")} · {n(count)}
          </button>
        </div>
      )}
    </div>
  );
}
