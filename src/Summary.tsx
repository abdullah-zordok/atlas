import type { ReactNode } from "react";
import { Download, Printer } from "lucide-react";
import { CalendarExport } from "./CalendarExport";
import { Distribution, Ledger, Lodging } from "./BudgetPanels";
import { city } from "./data";
import { cost, groups, time, total, town, type Trip } from "./domain";
import { hasWeekly, hasPeriods, hasStay, overnight } from "./lodging";
import { conflicts } from "./route";
import { Sketch, words, segmentInfo } from "./Sketch";
import { section } from "./transit";

type Props = Parameters<typeof CalendarExport>[0] & {
  money: (value: number) => string;
  dayDate: (i: number) => string;
  D: (i: number) => string;
  edit: (change: (trip: Trip) => void) => void;
  importer: ReactNode;
  multi: boolean;
  // Keep these conditional chunks under the route loader's control.
  Leg: typeof import("./Clock").Leg;
  Queue: typeof import("./Queue").Queue;
};

export function Summary({
  trip, l, go, download, money, dayDate, D, edit, importer, multi, Leg, Queue,
}: Props) {
  const { n, t } = words(l);
  return (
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
              street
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
                  · {segmentInfo(l, section(trip, i, d.stops[k - 1], o))}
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
  );
}
