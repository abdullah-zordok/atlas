import { useState, useEffect, useRef } from "react";
import {
  Plus,
  ReceiptText,
  Users,
  Pencil,
  Trash2,
  Undo2,
  ArrowRight,
  X,
} from "lucide-react";
import { total, type Trip } from "./domain";
import {
  balances,
  ledgerKey,
  recordSettlement,
  reverseSettlement,
  maxSettlements,
  type TransferNote,
  blankBook,
  cents,
  minimum,
  split,
  maxEntries,
  type Book,
  type Expense,
} from "./ledger.ts";
import TravelerStatement from "./TravelerStatement";
import "./ledger.css";
import "./settlement.css";
export default function Ledger({
  changeLanguage,
  download,
  trip,
  l,
  edit,
}: {
  trip: Trip;
  l: number;
  changeLanguage?: () => void;
  download?: (name: string, data: string) => void;
  edit?: (fn: (x: Trip) => void) => void;
}) {
  const t = (en: string, ar: string) => (l ? ar : en);
  const book = trip.book ?? blankBook();
  const { entries, aliases } = book;
  const [reader, read] = useState<number | null>(null);
  useEffect(() => {
    if (reader !== null && reader >= trip.party) read(null);
  }, [reader, trip.party]);
  const origin = useRef<HTMLButtonElement | null>(null);
  const { people, spent, net, sent, received } = balances(book, trip.party);
  const planned = total(trip) * 100;
  const currency = new Intl.NumberFormat(l ? "ar-SA" : "en-US", {
    style: "currency",
    currency: trip.currency,
  });
  const cash = (v: number) => (
    <bdi className="cash">{currency.format(v / 100)}</bdi>
  );
  const person = (i: number) =>
    aliases[i]?.trim() || t("Traveler ", "مسافر ") + (i + 1);
  const ids = people.map((_, i) => i);
  const [dialog, setDialog] = useState<number | null>(null);
  const [previous, setUndo] = useState<{ before: Book; after: string }>();
  const undo =
    previous?.after === JSON.stringify(book) ? previous.before : undefined;
  function commit(next: Book) {
    setUndo({ before: book, after: JSON.stringify(next) });
    edit?.((x) => (x.book = next));
    setDialog(null);
  }
  const tag = (i: number) => (
    <span className="who">
      <i>{i + 1}</i>
      <bdi>{person(i)}</bdi>
    </span>
  );
  return (
    <section className="ledger">
      <div className="bookHead">
        <h2>
          <ReceiptText />
          {t("Expense ledger", "دفتر المصاريف")}
        </h2>
        {edit && (
          <div>
            <button onClick={() => setDialog(-2)}>
              <Users size={17} />
              {t("Names", "الأسماء")}
            </button>
            <button
              className="primary"
              disabled={entries.length >= maxEntries}
              onClick={() => setDialog(-1)}
            >
              <Plus size={18} />
              {t("Add expense", "أضف مصروفًا")}
            </button>
          </div>
        )}
      </div>
      <div
        className={
          Math.max(spent, planned) > 999999999 ? "spending wide" : "spending"
        }
      >
        <div>
          <span>{t("Spent", "المنفق فعليًا")}</span>
          <strong>{cash(spent)}</strong>
        </div>
        <div>
          <span>{t("Planned", "المخطط")}</span>
          <strong>{cash(planned)}</strong>
        </div>
        <div>
          <span>
            {spent > planned
              ? t("Over plan", "فوق التقدير")
              : t("Left in plan", "المتبقي من التقدير")}
          </span>
          <strong>{cash(Math.abs(planned - spent))}</strong>
        </div>
        <meter
          aria-label={t("Spent against plan", "الإنفاق من التقدير")}
          min={0}
          max={planned || 1}
          value={Math.min(spent, planned || 1)}
        />
        <small>
          {t(
            "Recorded expenses only. Planned costs are separate.",
            "المنفق يشمل السجلات فقط. التقديرات منفصلة.",
          )}
        </small>
      </div>
      {entries.length >= maxEntries && (
        <p>{t("Ledger full (300 entries).", "اكتمل الدفتر عند ٣٠٠ مصروف.")}</p>
      )}
      {undo && (
        <div className="undoBook" role="status">
          {minimum(undo) > trip.party
            ? t(
                "Restore the traveler count to undo.",
                "أعد عدد المسافرين للتراجع.",
              )
            : t("Ledger updated", "تم تحديث الدفتر")}
          <button
            disabled={minimum(undo) > trip.party}
            onClick={() => {
              edit?.((x) => (x.book = undo));
              setUndo(undefined);
            }}
          >
            <Undo2 size={16} />
            {t("Undo", "تراجع")}
          </button>
        </div>
      )}
      {(!!entries.length || !!book.settlements?.length) && (
        <SettlementPanel
          {...{ trip, book, l, t, tag, cash }}
          commit={
            edit
              ? (next) => {
                  setUndo(undefined);
                  edit((x) => (x.book = next));
                }
              : undefined
          }
        />
      )}
      {!entries.length && !book.settlements?.length ? (
        <p className="noSpend">
          {t(
            "No expenses yet. Add a receipt and choose who shared it.",
            "لم تسجّل أي مصروف بعد. أضف مبلغ الفاتورة واختر المشاركين.",
          )}
        </p>
      ) : (
        <div className="books">
          <div>
            <h3>{t("Group balances", "أرصدة المجموعة")}</h3>
            {people.map(({ paid, share }, i) => (
              <div className="account" key={i}>
                <div>
                  {tag(i)}
                  <b className={net[i] < 0 ? "red" : "teal"}>
                    {net[i] === 0 ? (
                      t("Even", "متوازن")
                    ) : (
                      <>
                        {net[i] < 0
                          ? t("Owes ", "عليه ")
                          : t("Gets back ", "له ")}
                        {cash(Math.abs(net[i]))}
                      </>
                    )}
                  </b>
                </div>
                <small>
                  {t("Paid ", "دفع ")}
                  {cash(paid)} · {t("Share ", "نصيبه ")}
                  {cash(share)}
                </small>
                {edit && (
                  <div className="accountLine">
                    <small>
                      {!!sent[i] && (
                        <>
                          {t("Sent ", "أرسل ")}
                          {cash(sent[i])}{" "}
                        </>
                      )}
                      {!!received[i] && (
                        <>
                          {t("Received ", "استلم ")}
                          {cash(received[i])}
                        </>
                      )}
                    </small>
                    <button
                      aria-label={
                        t("Statement for ", "كشف ") +
                        person(i) +
                        " · " +
                        (i + 1)
                      }
                      onClick={(e) => {
                        origin.current = e.currentTarget;
                        read(i);
                      }}
                    >
                      <ReceiptText size={15} />
                      {t("View statement", "عرض الكشف")}
                    </button>
                  </div>
                )}
                <div className="portion">
                  <i style={{ width: (share / (spent || 1)) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </div>
          <div>
            <h3>
              {t("Expenses", "المصاريف")} · {entries.length}
            </h3>
            {!entries.length && (
              <p>
                {t(
                  "No receipts left. Recorded settlements still affect balances.",
                  "لا توجد فواتير. ما زالت التسويات المسجّلة تؤثر في الأرصدة.",
                )}
              </p>
            )}
            {entries.map((e, i) => (
              <article className="receipt" key={i} data-bill={i} tabIndex={-1}>
                <div>
                  <bdi>{e.label}</bdi>
                  {cash(e.cents)}
                </div>
                <small>
                  {t("Paid by ", "الدافع ")}
                  {tag(e.payer)} ·{" "}
                  {e.equal
                    ? t("Equal split", "بالتساوي")
                    : t("Custom amounts", "حصص محددة")}
                </small>
                <small className="receiptShares">
                  {e.shares.map(([id, v]) => (
                    <span key={id}>
                      <bdi>
                        {id + 1} · {person(id)}
                      </bdi>{" "}
                      {cash(v)}{" "}
                    </span>
                  ))}
                </small>
                {edit && (
                  <div className="tools">
                    <button onClick={() => setDialog(i)}>
                      <Pencil size={15} />
                      {t("Edit", "تعديل")}
                    </button>
                    <button
                      className="red"
                      onClick={() =>
                        commit({
                          ...book,
                          entries: entries.filter((_, k) => k !== i),
                        })
                      }
                    >
                      <Trash2 size={15} />
                      {t("Delete", "حذف")}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
      {edit &&
        download &&
        changeLanguage &&
        reader !== null &&
        reader < trip.party && (
          <TravelerStatement
            {...{
              book,
              party: trip.party,
              id: reader,
              l,
              person,
              changeLanguage,
              download,
              code: trip.currency,
            }}
            close={() => {
              read(null);
              requestAnimationFrame(() => {
                if (document.activeElement === document.body)
                  origin.current?.focus({ preventScroll: true });
              });
            }}
          />
        )}
      {edit && dialog !== null && (
        <Editor
          key={ledgerKey(book, trip.party)}
          {...{
            ids,
            book,
            person,
            t,
            cash,
            commit,
            index: dialog,
            code: trip.currency,
            close: () => setDialog(null),
          }}
        />
      )}
    </section>
  );
}
function Editor({
  ids,
  book,
  person,
  t,
  cash,
  commit,
  index,
  code,
  close,
}: {
  ids: number[];
  book: Book;
  person: (i: number) => string;
  t: (en: string, ar: string) => string;
  cash: (v: number) => React.ReactNode;
  commit: (b: Book) => void;
  index: number;
  code: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const e = book.entries[index],
    names = index === -2;
  const [aliases, setAliases] = useState(ids.map((i) => book.aliases[i] || ""));
  const [label, setLabel] = useState(e?.label || "");
  const [amount, setAmount] = useState(e ? (e.cents / 100).toFixed(2) : "");
  const [payer, setPayer] = useState(e?.payer ?? 0);
  const [equal, setEqual] = useState(e?.equal ?? true);
  const [members, setMembers] = useState(e ? e.shares.map(([i]) => i) : ids);
  const [values, setValues] = useState(
    ids.map((i) =>
      ((e?.shares.find(([k]) => k === i)?.[1] || 0) / 100).toFixed(2),
    ),
  );
  const sum = cents(amount);
  const shares: [number, number][] = equal
    ? split(Math.max(0, sum), members)
    : members.map((i) => [i, cents(values[i])]);
  const left = sum - shares.reduce((s, [, v]) => s + Math.max(0, v), 0);
  const error = !label.trim()
    ? t("Enter a description.", "اكتب وصف المصروف.")
    : sum <= 0
      ? t(
          "Use a positive amount up to 99,999,999.99 with at most two decimal places.",
          "أدخل مبلغًا موجبًا حتى 99,999,999.99 بمنزلتين عشريتين كحد أقصى.",
        )
      : !members.length
        ? t("Select a participant.", "اختر مشاركًا.")
        : !equal && shares.some(([, v]) => v <= 0)
          ? t(
              "Enter a positive share for each participant.",
              "أدخل حصة موجبة لكل مشارك.",
            )
          : left
            ? t("Shares must match the amount.", "يجب أن تساوي الحصص المبلغ.")
            : null;
  const [attempt, setAttempt] = useState(false);
  return (
    <dialog
      className="expenseForm"
      aria-labelledby="entryTitle"
      ref={ref}
      onCancel={close}
    >
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (names) {
            commit({
              ...book,
              aliases: [...aliases, ...book.aliases.slice(ids.length)],
            });
            return;
          }
          if (error) {
            setAttempt(true);
            return;
          }
          const entries = [...book.entries];
          const next: Expense = {
            label: label.trim(),
            cents: sum,
            payer,
            equal,
            shares,
          };
          if (e) entries[index] = next;
          else entries.unshift(next);
          commit({ ...book, entries });
        }}
      >
        <div className="bookHead">
          <h2 id="entryTitle">
            {names
              ? t("Traveler names", "أسماء المسافرين")
              : e
                ? t("Edit expense", "تعديل المصروف")
                : t("Add expense", "إضافة مصروف")}
          </h2>
          <button
            type="button"
            aria-label={t("Cancel", "إلغاء")}
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        {names ? (
          <>
            <small>
              {t(
                "Optional aliases · Saved in this trip and its exports",
                "أسماء مستعارة اختيارية تُحفظ في الرحلة وملفات التصدير",
              )}
            </small>
            {ids.map((i) => (
              <label key={i}>
                {t("Traveler ", "المسافر ")}
                {i + 1}
                <input
                  maxLength={24}
                  value={aliases[i]}
                  onChange={(ev) =>
                    setAliases(
                      aliases.map((s, k) => (k === i ? ev.target.value : s)),
                    )
                  }
                />
              </label>
            ))}
          </>
        ) : (
          <>
            <label>
              {t("Description", "الوصف")}
              <input
                maxLength={60}
                value={label}
                onChange={(ev) => setLabel(ev.target.value)}
              />
            </label>
            <div className="amountFields">
              <label>
                {t("Amount", "المبلغ")} · {code}
                <input
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(ev) => setAmount(ev.target.value)}
                />
              </label>
              <label>
                {t("Paid by", "الدافع")}
                <select
                  value={payer}
                  onChange={(ev) => setPayer(+ev.target.value)}
                >
                  {ids.map((i) => (
                    <option value={i} key={i}>
                      {i + 1} · {person(i)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="amountFields">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={equal === v}
                  className={equal === v ? "chosen" : ""}
                  onClick={() => setEqual(v)}
                >
                  {v
                    ? t("Equal split", "بالتساوي")
                    : t("Custom amounts", "حصص محددة")}
                </button>
              ))}
            </div>
            <fieldset>
              <legend>{t("Shared by", "المشاركون")}</legend>
              {ids.map((i) => (
                <div className="member" key={i}>
                  <label>
                    <input
                      type="checkbox"
                      checked={members.includes(i)}
                      onChange={() =>
                        setMembers(
                          ids.filter((k) =>
                            k === i
                              ? !members.includes(k)
                              : members.includes(k),
                          ),
                        )
                      }
                    />
                    {i + 1} · {person(i)}
                  </label>
                  {members.includes(i) &&
                    (equal ? (
                      cash(shares.find(([k]) => k === i)![1])
                    ) : (
                      <input
                        dir="ltr"
                        aria-label={t("Share ", "حصة ") + (i + 1)}
                        inputMode="decimal"
                        onFocus={(ev) => ev.target.select()}
                        value={values[i]}
                        onChange={(ev) =>
                          setValues(
                            values.map((v, k) =>
                              k === i ? ev.target.value : v,
                            ),
                          )
                        }
                      />
                    ))}
                </div>
              ))}
            </fieldset>
            <small aria-live="polite">
              {equal
                ? t(
                    "Extra cents go to the lowest participant numbers first.",
                    "تُوزّع أجزاء العملة المتبقية بدءًا من أصغر رقم مشارك.",
                  )
                : sum > 0 && (
                    <>
                      {left < 0
                        ? t("Excess ", "زيادة ")
                        : t("Unallocated ", "غير موزّع ")}
                      {cash(Math.abs(left))}
                    </>
                  )}
            </small>
          </>
        )}
        {attempt && error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        <button className="primary">
          {names
            ? t("Save names", "حفظ الأسماء")
            : t("Save expense", "حفظ المصروف")}
        </button>
      </form>
    </dialog>
  );
}

type SettlementProps = {
  trip: Trip;
  book: Book;
  l: number;
  t: (en: string, ar: string) => string;
  tag: (i: number) => React.ReactNode;
  cash: (v: number) => React.ReactNode;
  commit?: (next: Book) => void;
};
function SettlementPanel({
  trip,
  book,
  l,
  t,
  tag,
  cash,
  commit,
}: SettlementProps) {
  const key = ledgerKey(book, trip.party);
  const { net, transfers, remaining, recorded } = balances(book, trip.party);
  const history = (book.settlements ?? []).slice().reverse(),
    latest = history.find((s) => !s.voided);
  const [draft, setDraft] = useState<{
    key: string;
    proposal: TransferNote;
    id: string;
  } | null>(null);
  const [raw, fill] = useState(""),
    [armed, arm] = useState(""),
    [notice, notify] = useState<"saved" | "stale" | "reversed" | null>(null);
  const origin = useRef<HTMLButtonElement | null>(null),
    panel = useRef<HTMLElement>(null),
    locked = useRef(false);
  const focus = () => {
    const previous = document.activeElement;
    requestAnimationFrame(() => {
      // Do not steal focus from a control the traveler has already moved to.
      if (
        document.activeElement !== document.body &&
        document.activeElement !== previous
      )
        return;
      (origin.current?.isConnected ? origin.current : panel.current)?.focus({
        preventScroll: true,
      });
    });
  };
  const close = () => {
    setDraft(null);
    arm("");
    focus();
  };
  const stale = draft && draft.key !== key;
  const amount = cents(raw, true),
    proposal = draft?.proposal;
  const [ack, acceptRepeat] = useState(false);
  const repeats = !!(
    latest &&
    proposal &&
    latest.from === proposal.from &&
    latest.to === proposal.to &&
    latest.amount === amount
  );
  const ok = !stale && proposal && amount > 0 && amount <= proposal.amount;
  const report = (next: Book | null, mode: "saved" | "reversed") => {
    if (locked.current) return;
    locked.current = true;
    if (next) commit?.(next);
    notify(next ? mode : "stale");
    close();
  };
  const status = (v: number) =>
    v === 0 ? (
      t("Even", "متوازن")
    ) : (
      <>
        {v < 0 ? t("Owes ", "عليه ") : t("Gets back ", "له ")}
        {cash(Math.abs(v))}
      </>
    );
  const pair = (p: TransferNote) => (
    <div className="pair">
      {tag(p.from)}
      <ArrowRight className="flip" size={17} aria-label={t("to", "إلى")} />
      {tag(p.to)}
      {cash(p.amount)}
    </div>
  );
  return (
    <section
      className="reconcile"
      ref={panel}
      tabIndex={-1}
      aria-label={t("Settlements", "التسويات")}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="reconcileTop">
        <div>
          <h3>{t("Group settlement", "تسوية المجموعة")}</h3>
          <small>
            {t(
              "Local demo · Record amounts settled elsewhere. No money moves.",
              "تجربة محلية · سجّل ما سُدّد خارج التطبيق. لا تُحوّل أي أموال.",
            )}
          </small>
        </div>
        <div>
          <small>{t("Recorded", "المسجّل")}</small>
          {cash(recorded)}
        </div>
        <div className="outstanding">
          <small>{t("Currently owed", "المتبقي حاليًا")}</small>
          {cash(remaining)}
        </div>
      </div>
      {notice && (
        <p role="status" className="recordStatus">
          {notice === "saved"
            ? t(
                "Settlement recorded. Spending is unchanged.",
                "سُجّلت التسوية دون تغيير الإنفاق.",
              )
            : notice === "reversed"
              ? t("Last settlement reversed.", "أُلغيت آخر تسوية.")
              : t(
                  "Balance changed. Check the latest suggestion.",
                  "تغيّر الرصيد. راجع الاقتراح الحالي.",
                )}
        </p>
      )}
      {draft && proposal && (
        <form
          className="settleForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (ok && (!repeats || ack))
              report(
                recordSettlement(
                  book,
                  trip.party,
                  proposal,
                  amount,
                  draft.key,
                  draft.id,
                  Date.now(),
                ),
                "saved",
              );
          }}
        >
          {pair(proposal)}
          {stale ? (
            <p role="alert">
              {t(
                "The ledger changed. Close this preview and check the new balance.",
                "تغيّر الدفتر. أغلق المعاينة وراجع الرصيد الجديد.",
              )}
            </p>
          ) : (
            <>
              <div className="settleAmount">
                <label>
                  {t("Already settled", "المبلغ المسدّد")} · {trip.currency}
                  <input
                    dir="ltr"
                    inputMode="decimal"
                    maxLength={20}
                    autoFocus
                    placeholder="0.00"
                    value={raw}
                    onChange={(e) => {
                      acceptRepeat(false);
                      fill(e.target.value);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    acceptRepeat(false);
                    fill((proposal.amount / 100).toFixed(2));
                  }}
                >
                  {t("Full amount", "كامل المبلغ")}
                </button>
              </div>
              {raw && !ok && (
                <p role="alert">
                  {amount > proposal.amount
                    ? t(
                        "Amount exceeds the suggestion.",
                        "المبلغ أكبر من الاقتراح.",
                      )
                    : t(
                        "Enter a positive amount with up to two decimals.",
                        "أدخل مبلغًا موجبًا بمنزلتين عشريتين كحد أقصى.",
                      )}
                </p>
              )}
              <div aria-live="polite" className="balancePreview">
                {[proposal.from, proposal.to].map((id, k) => (
                  <div key={id}>
                    {tag(id)}
                    <div>
                      <small>{t("Before", "قبل")}</small>
                      <b>{status(net[id])}</b>
                    </div>
                    <div>
                      <small>{t("After", "بعد")}</small>
                      <b>
                        {ok ? status(net[id] + (k ? -amount : amount)) : "—"}
                      </b>
                    </div>
                  </div>
                ))}
              </div>
              {ok && (
                <div className="pairLeft">
                  <div>
                    {t(
                      "This pair after recording",
                      "المتبقي بينهما بعد التسجيل",
                    )}{" "}
                    {cash(proposal.amount - amount)}
                  </div>
                  <div>
                    {t("Group after recording", "متبقي المجموعة بعد التسجيل")}{" "}
                    {cash(remaining - amount)}
                  </div>
                </div>
              )}
            </>
          )}
          {repeats && ok && (
            <label className="repeatAck">
              <input
                type="checkbox"
                checked={ack}
                onChange={(e) => acceptRepeat(e.target.checked)}
              />
              {t(
                "Same as the last record. This is a separate settlement.",
                "يطابق آخر سجل. أؤكد أنها تسوية أخرى مستقلة.",
              )}
            </label>
          )}
          <div className="recordActions">
            <button className="primary" disabled={!ok || (repeats && !ack)}>
              {t("Save record", "تسجيل التسوية")}
            </button>
            <button type="button" onClick={close}>
              {t("Cancel", "إلغاء")}
            </button>
          </div>
        </form>
      )}
      <div className="settleGrid">
        <div className="settle">
          <h3>{t("Suggested settlement", "تسوية مقترحة")}</h3>
          {!transfers.length && (
            <p>{t("All balances are even.", "الأرصدة متساوية.")}</p>
          )}
          {history.length >= maxSettlements && (
            <p>{t("Record limit reached.", "اكتمل سجل التسويات.")}</p>
          )}
          {transfers.map((p) => (
            <article key={p.from + "-" + p.to}>
              {pair(p)}
              {commit && (
                <button
                  aria-label={
                    t("Record settlement", "تسجيل سداد") +
                    " · " +
                    (p.from + 1) +
                    t(" to ", " إلى ") +
                    (p.to + 1)
                  }
                  disabled={!!draft || history.length >= maxSettlements}
                  onClick={(e) => {
                    locked.current = false;
                    origin.current = e.currentTarget;
                    arm("");
                    notify(null);
                    acceptRepeat(false);
                    fill("");
                    setDraft({ key, proposal: p, id: crypto.randomUUID() });
                    requestAnimationFrame(() =>
                      panel.current?.scrollIntoView({ block: "start" }),
                    );
                  }}
                >
                  {t("Record settlement", "تسجيل سداد")}
                </button>
              )}
            </article>
          ))}
        </div>
        <div className="recordLog">
          <h3>{t("Settlement history", "سجل التسويات")}</h3>
          {!history.length && (
            <p>
              {t(
                "Your records will appear here, separate from receipts.",
                "ستظهر التسويات هنا منفصلة عن المصروفات.",
              )}
            </p>
          )}
          {!!history.length && (
            <small>
              {t(
                "Editing a receipt recalculates balances and keeps these records.",
                "تعديل المصروف يعيد حساب الأرصدة ويُبقي هذه السجلات.",
              )}
            </small>
          )}
          {history.map((p) => (
            <article
              key={p.id}
              data-record={p.id}
              tabIndex={-1}
              className={p.voided ? "voided" : ""}
            >
              {pair(p)}
              <small>
                {new Date(p.at).toLocaleString(l ? "ar-EG" : "en-US", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                · {p.voided ? t("Reversed", "ملغاة") : t("Recorded", "مسجّلة")}
              </small>
              {commit &&
                p === latest &&
                (armed === key ? (
                  <div className="recordActions">
                    <button
                      onClick={() =>
                        report(
                          reverseSettlement(book, trip.party, p.id, armed),
                          "reversed",
                        )
                      }
                    >
                      {t("Confirm reversal", "تأكيد التراجع")}
                    </button>
                    <button onClick={close}>{t("Cancel", "إلغاء")}</button>
                  </div>
                ) : (
                  <button
                    disabled={!!draft}
                    onClick={(e) => {
                      origin.current = e.currentTarget;
                      locked.current = false;
                      notify(null);
                      arm(key);
                    }}
                  >
                    <Undo2 size={16} />
                    {t("Undo settlement", "تراجع عن التسوية")}
                  </button>
                ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
