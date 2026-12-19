import { total, type Trip } from "./domain";
import { words } from "./Sketch";
import { breakdown } from "./route";
export { default as Ledger } from "./Ledger.tsx";
export { Lodging } from "./Stays.tsx";

type Props = { trip: Trip; l: number; money: (x: number) => string };
export function Distribution({ trip, l, money }: Props) {
  const { t, locale } = words(l),
    sum = total(trip),
    parts = breakdown(trip);
  const labels = [
    t("Lodging", "الإقامة"),
    t("Activities", "الأنشطة"),
    t("Transport", "النقل"),
    t("Other", "أخرى"),
  ];
  const share = (sum / trip.party).toLocaleString(locale, {
    style: "currency",
    currency: trip.currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
  return (
    <section className="distribution">
      <div className="metrics">
        {[
          [t("Per traveler", "تكلفة الفرد"), share],
          [t("Budget limit", "حد الميزانية"), money(trip.limit)],
          [t("Remaining", "المتبقي"), money(trip.limit - sum)],
        ].map(([label, value], i) => (
          <div key={i}>
            <small>{label}</small>
            <bdi className={i === 2 && sum > trip.limit ? "red" : ""}>
              {value}
            </bdi>
          </div>
        ))}
      </div>
      <div className="segments" aria-hidden>
        {parts.map((x, i) => (
          <span
            key={i}
            className={"tone" + i}
            style={{ width: sum ? (100 * x) / sum + "%" : 0 }}
          />
        ))}
      </div>
      <div className="legend">
        {parts.map((x, i) => (
          <div key={i}>
            <span className={"tone" + i} />
            {labels[i]} <bdi>{money(x)}</bdi>
          </div>
        ))}
      </div>
    </section>
  );
}
