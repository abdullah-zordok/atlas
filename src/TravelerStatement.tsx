import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Download, ReceiptText, X, Undo2 } from "lucide-react";
import { ledgerKey, type Book } from "./ledger";
import { statement, statementFile } from "./statement";
import "./statement.css";

type Props = {
  book: Book;
  party: number;
  id: number;
  l: number;
  code: string;
  person: (id: number) => string;
  download: (name: string, data: string) => void;
  changeLanguage: () => void;
  close: () => void;
};
export default function TravelerStatement({
  book,
  party,
  id,
  l,
  code,
  person,
  download,
  changeLanguage,
  close,
}: Props) {
  const t = (en: string, ar: string) => (l ? ar : en);
  const locale = l ? "ar-EG" : "en-US";
  const format = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
  });
  const money = (v: number, signed = false) => (
    <bdi className="entryMoney">
      {signed && v > 0 ? "+" : ""}
      {format.format(v / 100)}
    </bdi>
  );
  const s = statement(book, party, id),
    name = person(id);
  const key = ledgerKey(book, party);
  const dialog = useRef<HTMLDialogElement>(null);
  const openingY = useRef(window.scrollY);
  const [source, jump] = useState<{
    target: string;
    top: number;
    key: string;
  } | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const last = useRef<typeof source>(null);
  const [initial] = useState(key);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (!source) {
      el.showModal();
      if (last.current) {
        const { target, top, key: saved } = last.current;
        if (saved === key)
          Array.from(el.querySelectorAll<HTMLButtonElement>("[data-target]"))
            .find((btn) => btn.dataset.target === target)
            ?.focus({ preventScroll: true });
        el.scrollTop = top;
        window.scrollTo(0, openingY.current);
        last.current = null;
      }
      return () => el.close();
    }
    last.current = source;
    const node =
      source.key === key
        ? document.querySelector<HTMLElement>(source.target)
        : null;
    node?.classList.add("sourceMarked");
    node?.scrollIntoView({ block: "center" });
    back.current?.focus({ preventScroll: true });
    return () => node?.classList.remove("sourceMarked");
  }, [source, source ? key : null]);
  const link = (target: string, title: string) => (
    <button
      className="visitEntry"
      aria-label={t("View source", "عرض المصدر") + " · " + title}
      data-target={target}
      onClick={() => jump({ target, top: dialog.current!.scrollTop, key })}
    >
      {t("Source", "المصدر")}
      <ArrowUpRight size={15} />
    </button>
  );
  const amount = (v: number) => (
    <b className={v > 0 ? "gain" : v < 0 ? "loss" : "neutral"}>
      {money(v, true)}
    </b>
  );
  return (
    <>
      {source && (
        <div className="sourceReturn">
          <button className="primary" ref={back} onClick={() => jump(null)}>
            <Undo2 size={17} />
            {t("Back to statement", "العودة إلى الكشف")}
          </button>
          {source.key !== key && (
            <small role="status">{t("Ledger updated", "تغيّر الدفتر")}</small>
          )}
        </div>
      )}
      <dialog
        className={
          "statement" +
          (Math.max(s.paid, s.share, s.sent, s.received) > 9999999
            ? " highTotals"
            : "")
        }
        ref={dialog}
        aria-labelledby="statementName"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div className="statementHead">
          <div>
            <ReceiptText size={19} />
            <span>
              {t("Traveler statement", "كشف المسافر")}
              <small className="readerName">
                {id + 1} · <bdi>{name}</bdi>
              </small>
            </span>
          </div>
          <button onClick={changeLanguage}>{t("العربية", "English")}</button>
          <button
            className="endRead"
            onClick={close}
            aria-label={t("Close statement", "إغلاق الكشف")}
          >
            <X size={17} />
          </button>
        </div>
        <div className="readerBody">
          <div className="statementHero">
            <h2 id="statementName">
              <span>{id + 1}</span>
              <bdi>{name}</bdi>
            </h2>
            <div aria-live="polite">
              <small>
                {s.net < 0
                  ? t("Owes", "عليه")
                  : s.net > 0
                    ? t("Gets back", "له")
                    : t("Even", "متوازن")}
              </small>
              {money(Math.abs(s.net))}
            </div>
          </div>
          {initial !== key && (
            <div role="status" className="changedLedger">
              {t(
                "Updated to reflect the latest ledger.",
                "حُدّث الكشف وفق آخر تغييرات الدفتر.",
              )}
            </div>
          )}
          <div className="formula">
            {(
              [
                [t("Paid", "المدفوع"), s.paid, "+"],
                [t("Share", "الحصة"), s.share, "−"],
                [t("Sent", "المرسل"), s.sent, "+"],
                [t("Received", "المستلم"), s.received, "−"],
              ] as const
            ).map(([label, v, op]) => (
              <div key={label}>
                <small>
                  {op} {label}
                </small>
                {money(v)}
              </div>
            ))}
          </div>
          <div className="netLine">
            <b>{t("Net balance", "صافي الرصيد")}</b>
            {amount(s.net)}
          </div>
          <div className="readerTools">
            <small>
              {t("Only this traveler’s entries · ", "حركات هذا المسافر فقط · ")}
              {code}
            </small>
            <button
              onClick={() =>
                download(
                  "atlas-statement-" + (id + 1) + ".txt",
                  "\uFEFF" + statementFile(s, name, code, l),
                )
              }
            >
              <Download size={16} />
              {t("Save TXT", "حفظ TXT")}
            </button>
          </div>
          <h3>
            {t("Receipts", "الفواتير")} · {s.bills.length}
          </h3>
          {!s.bills.length && (
            <p>
              {t(
                "No receipts for this traveler.",
                "لا توجد فواتير مرتبطة بهذا المسافر.",
              )}
            </p>
          )}
          {s.bills.map((v) => (
            <div className="statementRow billRow" key={v.index}>
              <div>
                <bdi>{v.label}</bdi>
                <small>
                  {t("Paid ", "دفع ")}
                  {money(v.paid)} ·{" "}
                  {v.participant ? (
                    <>
                      {t("Share ", "حصته ")}
                      {money(v.share)}
                    </>
                  ) : (
                    t("Not in split", "خارج التقسيم")
                  )}
                </small>
              </div>
              {amount(v.effect)}
              {link('[data-bill="' + v.index + '"]', v.label)}
            </div>
          ))}
          <h3>
            {t("Settlements", "التسويات")} · {s.records.length}
          </h3>
          {!s.records.length && (
            <p>
              {t(
                "No settlements for this traveler.",
                "لا توجد تسويات مرتبطة بهذا المسافر.",
              )}
            </p>
          )}
          {s.records.map((v, i) => (
            <div
              className={"statementRow noteRow" + (v.voided ? " excluded" : "")}
              key={v.id}
            >
              <div>
                <b>
                  {v.voided && (
                    <span className="excludedFlag">
                      {t("Reversed", "ملغاة")}
                    </span>
                  )}
                  {v.outgoing
                    ? t("Sent to ", "أرسل إلى ")
                    : t("Received from ", "استلم من ")}
                  <bdi>{person(v.other)}</bdi>
                </b>
                <small>
                  {v.voided ? (
                    <>
                      {t("Excluded", "مستبعدة")} · <s>{money(v.amount)}</s>{" "}
                      ·{" "}
                    </>
                  ) : null}
                  {new Date(v.at).toLocaleString(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </small>
              </div>
              {amount(v.effect)}
              {link(
                '[data-record="' + v.id + '"]',
                (v.voided ? t("Reversed", "ملغاة") : t("Settlement", "تسوية")) +
                  " · " +
                  person(v.other) +
                  " · " +
                  String(i + 1),
              )}
            </div>
          ))}
          <small className="readerFoot">
            {t(
              "Recorded outside ATLAS · No money moves",
              "سجل محلي لما سُدّد خارجيًا · لا يتم تحويل أموال",
            )}
          </small>
        </div>
      </dialog>
    </>
  );
}
