import { balances, type Book } from "./ledger.ts";
export function statement(book: Book, party: number, id: number) {
  if (!Number.isInteger(id) || id < 0 || id >= party)
    throw RangeError("Traveler");
  const b = balances(book, party);
  const bills = book.entries.flatMap((e, index) => {
    const part = e.shares.find(([who]) => who === id);
    if (e.payer !== id && !part) return [];
    const paid = e.payer === id ? e.cents : 0,
      share = part?.[1] ?? 0;
    return [
      {
        index,
        label: e.label,
        paid,
        share,
        participant: !!part,
        effect: paid - share,
      },
    ];
  });
  const records = (book.settlements ?? []).flatMap((s) => {
    if (id !== s.from && id !== s.to) return [];
    const outgoing = id === s.from;
    return [
      {
        id: s.id,
        other: outgoing ? s.to : s.from,
        outgoing,
        at: s.at,
        amount: s.amount,
        voided: !!s.voided,
        effect: s.voided ? 0 : outgoing ? s.amount : -s.amount,
      },
    ];
  });
  return {
    bills,
    records,
    ...b.people[id],
    sent: b.sent[id],
    received: b.received[id],
    net: b.net[id],
  };
}
export type Statement = ReturnType<typeof statement>;
const text = (s: string) =>
  s.replace(/[\u0000-\u001f\u2028-\u202e\u2066-\u2069]/g, " ");
export function statementFile(
  s: Statement,
  name: string,
  currency: string,
  l: number,
) {
  const t = (en: string, ar: string) => (l ? ar : en);
  const money = (v: number) => (v / 100).toFixed(2);
  const effect = (v: number) => (v > 0 ? "+" : "") + money(v);
  return [
    "ATLAS · " +
      t("Traveler statement", "كشف المسافر") +
      " · " +
      text(name) +
      " · " +
      currency,
    t(
      "Paid − Share + Sent − Received = Net",
      "المدفوع − الحصة + المرسل − المستلم = الصافي",
    ),
    [
      money(s.paid),
      "−",
      money(s.share),
      "+",
      money(s.sent),
      "−",
      money(s.received),
      "=",
      money(s.net),
    ].join(" "),
    s.net === 0
      ? t("Even", "متوازن")
      : s.net > 0
        ? t("Gets back", "له")
        : t("Owes", "عليه"),
    "",
    t("Receipts | Paid | Share | Effect", "الفواتير | المدفوع | الحصة | الأثر"),
    ...s.bills.map((v) =>
      [text(v.label), money(v.paid), money(v.share), effect(v.effect)].join(
        " | ",
      ),
    ),
    "",
    t(
      "Settlements | Party | Amount | Effect | Recorded (UTC)",
      "التسويات | الطرف | المبلغ | الأثر | التسجيل (UTC)",
    ),
    ...s.records.map((v) =>
      [
        (v.voided ? t("Reversed · ", "ملغاة · ") : "") +
          (v.outgoing ? t("Sent", "أرسل") : t("Received", "استلم")),
        "#" + (v.other + 1),
        money(v.amount),
        effect(v.effect),
        new Date(v.at).toISOString(),
      ].join(" | "),
    ),
    "",
    t(
      "Local demo records only. No transfers.",
      "سجلات تجريبية محلية فقط دون تحويل أموال.",
    ),
  ].join("\r\n");
}
