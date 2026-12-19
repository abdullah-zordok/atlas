import { useEffect, useState } from "react";
import {
  Check,
  Minus,
  Plus,
  Trash2,
  Undo2,
  BriefcaseBusiness,
} from "lucide-react";
import { city } from "./data";
import type { Trip } from "./domain";
import { words } from "./Sketch";
import {
  labels,
  maxItems,
  quantity,
  readBag,
  revised,
  suggest,
  type Bag,
  type Basic,
  type Item,
} from "./packing";
import { bagKey } from "./bagKey";
import "./packing.css";

function load(key: string, fallback: Bag) {
  try {
    const raw = localStorage.getItem(key);
    return { raw, bag: raw === null ? fallback : readBag(raw) };
  } catch {
    return null;
  }
}

function Counter({
  item,
  label,
  change,
  l,
}: {
  item: Item;
  label: string;
  change: (qty: number) => void;
  l: number;
}) {
  const { t, n } = words(l);
  const [draft, set] = useState<string>();
  useEffect(() => set(undefined), [item.qty]);
  const invalid = draft !== undefined && quantity(draft) === null;
  return (
    <div>
      <div className="bagCount">
        <button
          aria-label={t("Decrease ", "تقليل ") + label}
          disabled={item.qty === 1}
          onClick={() => change(item.qty - 1)}
        >
          <Minus size={15} />
        </button>
        <input
          aria-label={t("Quantity of ", "كمية ") + label}
          value={draft ?? n(item.qty).replace(/[٬,]/g, "")}
          inputMode="numeric"
          aria-invalid={invalid}
          onFocus={(e) => e.target.select()}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") set(undefined);
            if (e.key === "Enter" && !invalid) e.currentTarget.blur();
          }}
          onBlur={() => {
            if (draft === undefined || invalid) return;
            const qty = quantity(draft)!;
            set(undefined);
            if (qty !== item.qty) change(qty);
          }}
        />
        <button
          aria-label={t("Increase ", "زيادة ") + label}
          disabled={item.qty >= 9999}
          onClick={() => change(item.qty + 1)}
        >
          <Plus size={15} />
        </button>
      </div>
      {invalid && <small role="alert">{t("Use 1–9999", "أدخل ١–٩٩٩٩")}</small>}
    </div>
  );
}

export function Packing({ trip, l }: { trip: Trip; l: number }) {
  const { t, n } = words(l);
  const key = bagKey(trip.id);
  const next = suggest(trip);
  const [state, setState] = useState(() => load(key, next));
  const [undo, remember] = useState<Bag>();
  const [issue, warn] = useState<"save" | "stale">();
  const [left, filter] = useState(false);
  const [name, write] = useState("");
  const [amount, count] = useState("1");
  const [invalid, reject] = useState(false);
  const [preview, show] = useState(false);
  const [notice, report] = useState<"added" | "updated" | "undo" | "removed">();
  function refresh() {
    setState(load(key, next));
    remember(undefined);
    warn(undefined);
    report(undefined);
    show(false);
  }
  useEffect(() => {
    if (state?.raw === null) {
      try {
        if (localStorage.getItem(key) !== null) return warn("stale");
        const raw = JSON.stringify(state.bag);
        localStorage.setItem(key, raw);
        setState({ bag: state.bag, raw });
      } catch {
        warn("save");
      }
    }
  }, [key, state]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || !e.key) warn("stale");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);
  if (!state)
    return (
      <section className="tripReview">
        <h1>{t("Packing list", "حقيبة السفر")}</h1>
        <p role="alert">
          {t(
            "This list could not be read. Check browser storage. Nothing was overwritten.",
            "تعذّرت قراءة الحقيبة. تحقّق من تخزين المتصفح. لم نكتب فوق بياناتك.",
          )}
        </p>
        <button onClick={refresh}>{t("Try again", "حاول مجددًا")}</button>
      </section>
    );
  const { bag, raw } = state;
  const proposal = revised(bag, next);
  const done = bag.items.filter((x) => x.done).length;
  const visible = bag.items.filter((x) => !left || !x.done);
  const title = (item: Item) => item.name ?? labels[item.id as Basic][l];
  const changes =
    proposal?.items.filter((item, i) => item.qty !== bag.items[i].qty) ?? [];
  function save(value: Bag, message?: typeof notice) {
    try {
      if (localStorage.getItem(key) !== raw) {
        warn("stale");
        return false;
      }
      const data = JSON.stringify(value);
      localStorage.setItem(key, data);
      remember(message === "undo" ? undefined : bag);
      setState({ raw: data, bag: value });
      warn(undefined);
      report(message);
      show(false);
      return true;
    } catch {
      warn("save");
      return false;
    }
  }
  function edit(id: string, patch: Partial<Item>) {
    save({
      ...bag,
      items: bag.items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });
  }
  const route = next.cities
    .map((id) => city(id).name[l])
    .join(l ? " ← " : " → ");
  const stats = (b: Bag) =>
    [
      t(b.days === 1 ? "1 day" : b.days + " days", "الأيام " + n(b.days)),
      t(
        b.party === 1 ? "1 traveler" : b.party + " travelers",
        "المسافرون " + n(b.party),
      ),
      t(
        b.cities.length === 1 ? "1 city" : b.cities.length + " cities",
        "المدن " + n(b.cities.length),
      ),
    ].join(" · ");
  return (
    <section className="tripReview packing" data-testid="packing-list">
      <div className="bagHero">
        <div>
          <strong>
            <BriefcaseBusiness size={17} />
            {t("Packing list", "حقيبة السفر")}
          </strong>
          <h1>{route}</h1>
          <div>{stats(next)}</div>
          <div
            className="bagProgress"
            role="status"
            data-testid="packing-progress"
          >
            <progress
              value={done}
              max={bag.items.length}
              aria-label={t("Packed", "تم تجهيزها")}
            />
            <b>
              {l
                ? "تم تجهيز " + n(done) + " من " + n(bag.items.length)
                : n(done) + " / " + n(bag.items.length) + " packed"}
            </b>
          </div>
        </div>
        <img src={"/" + next.cities[0] + "-sm.webp"} alt="" />
      </div>
      {issue && (
        <div role="alert" className="bagNotice">
          {issue === "save"
            ? t(
                "Couldn’t save. Check browser storage and try again.",
                "تعذّر الحفظ. تحقّق من مساحة التخزين ثم حاول مجددًا.",
              )
            : t(
                "List changed in another tab. Read the latest list before editing.",
                "تغيّرت الحقيبة في تبويب آخر. اقرأ أحدث نسخة قبل التعديل.",
              )}
          {issue === "stale" && (
            <button onClick={refresh}>{t("Read latest", "عرض الأحدث")}</button>
          )}
        </div>
      )}
      {proposal && (
        <section className="bagNotice" data-testid="packing-changes">
          <strong>{t("Your trip changed", "تغيّرت تفاصيل الرحلة")}</strong>
          <small>
            {t("List based on ", "أساس القائمة الحالية · ")}
            {stats(bag)}
          </small>
          {preview && (
            <>
              {changes.map((x) => (
                <div key={x.id}>
                  {title(x)} · {t("from ", "من ")}
                  {n(bag.items.find((i) => i.id === x.id)!.qty)}{" "}
                  {t("to", "إلى")} {n(x.qty)}
                </div>
              ))}
              <small>
                {!changes.length &&
                  t("No quantity changes. ", "لا تغيير في الكميات. ")}
                {t(
                  "Personal items, edited quantities and checkmarks stay as they are.",
                  "تبقى الأغراض الخاصة والكميات اليدوية وعلامات الإنجاز كما هي.",
                )}
              </small>
              <button
                className="primary"
                onClick={() => save(proposal, "updated")}
              >
                {t("Apply update", "اعتمد التحديث")}
              </button>
            </>
          )}
          <button aria-expanded={preview} onClick={() => show(!preview)}>
            {preview
              ? t("Cancel", "إلغاء")
              : t("Review quantities", "راجع الكميات")}
          </button>
        </section>
      )}
      <div className="bagLayout">
        <div className="bagAside">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qty = quantity(amount);
              if (!qty || !name.trim()) return reject(true);
              if (bag.items.length >= maxItems) return;
              const item = {
                id: "custom-" + crypto.randomUUID(),
                name: name.trim(),
                qty,
                done: false,
              };
              if (save({ ...bag, items: [item, ...bag.items] }, "added")) {
                reject(false);
                write("");
                count("1");
              }
            }}
          >
            <label>
              {t("Personal item", "غرض خاص")}
              <input
                name="item"
                value={name}
                maxLength={80}
                onChange={(e) => write(e.target.value)}
                placeholder={t("e.g. Camera", "مثال، كاميرا")}
              />
            </label>
            <label>
              {t("Quantity", "الكمية")}
              <input
                name="quantity"
                value={amount}
                onChange={(e) => count(e.target.value)}
                inputMode="numeric"
              />
            </label>
            <button className="primary" disabled={bag.items.length >= maxItems}>
              <Plus size={17} />
              {t("Add item", "أضف غرضًا")}
            </button>
            {invalid && (
              <small role="alert">
                {t(
                  "Enter a name and a quantity from 1 to 9999.",
                  "اكتب اسمًا وكمية من ١ إلى ٩٩٩٩.",
                )}
              </small>
            )}
            {bag.items.length >= maxItems && (
              <small>
                {t("100 personal items reached.", "وصلت لحد ١٠٠ غرض خاص.")}
              </small>
            )}
          </form>
          <small>
            {t(
              "Suggested quantities. Saved on this browser only, outside exports and cloud backups.",
              "الكميات مقترحة. تُحفظ الحقيبة في هذا المتصفح فقط، خارج التصدير والنسخ السحابية.",
            )}
          </small>
        </div>
        <div className="bagItems">
          <div className="bagTools">
            <button aria-pressed={left} onClick={() => filter(!left)}>
              {left && <Check size={15} />}
              {t("Remaining", "المتبقي")} · {n(bag.items.length - done)}
            </button>
            <button disabled={!undo} onClick={() => undo && save(undo, "undo")}>
              <Undo2 size={16} />
              {t("Undo", "تراجع")}
            </button>
          </div>
          {notice && (
            <small role="status">
              {
                {
                  added: t("Item added", "أُضيف الغرض"),
                  updated: t("List updated", "حُدّثت الحقيبة"),
                  undo: t("Change undone", "أُلغي التعديل"),
                  removed: t("Item removed", "حُذف الغرض"),
                }[notice]
              }
            </small>
          )}
          {!visible.length && (
            <p role="status">
              {t(
                "All packed. Turn off Remaining to see every item.",
                "الحقيبة جاهزة. ألغِ فلتر المتبقي لعرض كل الأغراض.",
              )}
            </p>
          )}
          {visible.map((item) => (
            <div
              key={item.id}
              className="bagRow"
              data-item={item.name ? "custom" : item.id}
            >
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => edit(item.id, { done: !item.done })}
                />
                <span>
                  <bdi>{title(item)}</bdi>
                  <small>
                    {item.name
                      ? t("Personal", "خاص")
                      : item.manual
                        ? t("Edited", "كمية يدوية")
                        : item.id === "stays"
                          ? t("Per city", "لكل مدينة")
                          : ["shirts", "socks"].includes(item.id)
                            ? t("Per day per person", "للفرد يوميًا")
                            : t("Per traveler", "لكل مسافر")}
                  </small>
                </span>
              </label>
              <Counter
                item={item}
                label={title(item)}
                change={(qty) => edit(item.id, { qty, manual: true })}
                l={l}
              />
              {item.name && (
                <button
                  className="bagDelete"
                  aria-label={t("Remove ", "حذف ") + item.name}
                  onClick={() =>
                    save(
                      {
                        ...bag,
                        items: bag.items.filter((x) => x.id !== item.id),
                      },
                      "removed",
                    )
                  }
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
