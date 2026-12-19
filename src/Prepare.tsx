import { useMemo, useState } from "react";
import "./prepare.css";
import { agenda } from "./agenda";
import { due, version, type Task } from "./flow";
import { type Trip, town } from "./domain";
import { zones } from "./zones";
import { words } from "./Sketch";
export function Prepare({
  trip,
  l,
  tasks,
  commit,
  packing,
}: {
  trip: Trip;
  l: number;
  tasks: Task[];
  packing: () => void;
  commit: (x: Trip, a: Task[]) => boolean;
}) {
  const { t, clock } = words(l),
    rows = useMemo(() => agenda(trip, l).filter((r) => r.k >= 0), [trip, l]);
  const [target, set] = useState(""),
    [text, write] = useState(""),
    [error, warn] = useState(""),
    [repair, fix] = useState("");
  const currentVersion = useMemo(() => version(trip), [trip]);
  const [savedVersion, bump] = useState(currentVersion);
  const changed = savedVersion !== currentVersion;
  const zone = zones[town(trip, 0)];
  const list = useMemo(
    () =>
      tasks
        .filter((a) => a.trip === trip.id)
        .map((a) => ({ a, at: due(trip, a, rows) })),
    [trip, tasks, rows],
  );
  const first = list.reduce<(typeof list)[number] | undefined>((next, task) => {
    if (task.a.done) return next;
    if (!next || (task.at?.instant ?? -Infinity) < (next.at?.instant ?? -Infinity))
      return task;
    return next;
  }, undefined);
  const save = (a: Task, x = trip) =>
    commit(x, [...tasks.filter((b) => b.id !== a.id), a]);
  return (
    <section className="tripReview">
      <h1>{t("Prepare for departure", "تجهيزات السفر")}</h1>
      <p>
        {t(
          "Private to this browser. Excluded from files and cloud backups.",
          "خاصة بهذا المتصفح. لا تُدرج في الملفات أو النسخ السحابية.",
        )}
      </p>
      <section className="prepNext" data-testid="prepare-next">
        <div>
          <small>
            {first
              ? t("Next step", "الخطوة التالية")
              : list.length
                ? t("Tasks complete", "اكتملت المهام")
                : t("Start here", "ابدأ من هنا")}
          </small>
          {first ? (
            <>
              <strong>
                <bdi>{first.a.text}</bdi>
              </strong>
              <small>
                {first.at ? (
                  <bdi>
                    {first.at.date} · {clock(first.at.minutes)} ·{" "}
                    {first.at.zone}
                  </bdi>
                ) : (
                  t("Relink this task first", "أعد ربط هذه المهمة أولًا")
                )}
              </small>
              <button
                onClick={() =>
                  document
                    .getElementById("task-" + first.a.id)
                    ?.querySelector<HTMLButtonElement>(
                      first.at ? "button" : ".relink",
                    )
                    ?.focus()
                }
              >
                {t("View task", "اعرض المهمة")}
              </button>
            </>
          ) : (
            <strong>
              {t("Check your packing list", "راجع محتويات الحقيبة")}
            </strong>
          )}
        </div>
        <button className="primary" onClick={packing}>
          {t("Open packing list", "افتح الحقيبة")}
        </button>
      </section>
      {changed && (
        <p role="alert">
          {t(
            "Schedule changed. Choose the visit again.",
            "تغير الجدول. اختر الزيارة مجددًا.",
          )}
          <button
            onClick={() => {
              set("");
              bump(version(trip));
            }}
          >
            {t("Review again", "مراجعة جديدة")}
          </button>
        </p>
      )}
      <form
        className="flowPanel"
        key={repair}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            x = structuredClone(trip),
            r = rows[+target];
          if (target && !r)
            return warn(
              t("Visit removed. Choose another.", "حُذفت الزيارة. اختر أخرى."),
            );
          const link = target
            ? (x.days[r.i].stops[r.k].prepId ??= crypto.randomUUID())
            : undefined;
          const a = {
            trip: x.id,
            id: repair || crypto.randomUUID(),
            done: tasks.find((b) => b.id === repair)?.done ?? false,
            text: text.trim(),
            link,
            before: Number(f.get("minutes")),
            date: String(f.get("date") || ""),
            zone,
          };
          if (!a.text || !due(x, a))
            return warn(
              t(
                "Choose a unique local time and a task.",
                "أدخل مهمة ووقتًا محليًا غير ملتبس.",
              ),
            );
          if (save(a, x)) {
            bump(version(x));
            fix("");
            write("");
            set("");
            warn("");
            e.currentTarget.reset();
          }
        }}
      >
        <label>
          {t("Task", "المهمة")}
          <input
            required
            maxLength={150}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <label>
          {t("Linked visit", "الزيارة المرتبطة")}
          <select value={target} onChange={(e) => set(e.target.value)}>
            <option value="">{t("Independent deadline", "موعد مستقل")}</option>
            {rows.map((r, k) => (
              <option key={k} value={k}>
                {r.date} · {clock(r.minutes)} · {r.title}
              </option>
            ))}
          </select>
        </label>
        {target ? (
          <label>
            {t("Minutes before visit", "الدقائق قبل الزيارة")}
            <input
              name="minutes"
              type="number"
              min="0"
              max="525600"
              required
              defaultValue={tasks.find((a) => a.id === repair)?.before ?? 60}
            />
          </label>
        ) : (
          <label>
            {t("Due", "الموعد")} · {zone}
            <input
              required
              name="date"
              type="datetime-local"
              defaultValue={trip.date + "T08:00"}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={changed} className="primary">
          {repair ? t("Update link", "تحديث الربط") : t("Add task", "أضف مهمة")}
        </button>
        {repair && (
          <button
            type="button"
            onClick={() => {
              fix("");
              write("");
              set("");
            }}
          >
            {t("Cancel", "إلغاء")}
          </button>
        )}
      </form>
      {!list.length && <p>{t("No tasks yet.", "لا توجد مهام بعد.")}</p>}
      {list.map(({ a, at }) => {
        return (
          <div key={a.id} id={"task-" + a.id} className="flowPanel">
            <bdi>{a.text}</bdi>
            {at ? (
              <>
                <small>
                  {
                    rows.find(
                      (r) =>
                        trip.days[r.i].stops[r.k].prepId === a.link && a.link,
                    )?.title
                  }
                </small>
                <bdi>
                  {at.date} · {clock(at.minutes)} · {at.zone}
                </bdi>
              </>
            ) : (
              <strong className="red">
                {t(
                  "Visit missing or time unresolved",
                  "زيارة مفقودة أو توقيت غير محسوم",
                )}
              </strong>
            )}
            <div className="actions">
              <button
                aria-pressed={a.done}
                onClick={() =>
                  commit(
                    trip,
                    tasks.map((b) =>
                      b.id === a.id ? { ...b, done: !b.done } : b,
                    ),
                  )
                }
              >
                {a.done ? t("Completed ✓", "تمت ✓") : t("Mark done", "إنجاز")}
              </button>
              <button
                className="relink"
                onClick={() => {
                  fix(a.id);
                  write(a.text);
                  set("");
                  document
                    .querySelector<HTMLInputElement>(".flowPanel input")
                    ?.focus();
                }}
              >
                {t("Relink", "إعادة ربط")}
              </button>
              <button
                disabled={!!repair}
                onClick={() =>
                  commit(
                    trip,
                    tasks.filter((b) => b.id !== a.id),
                  )
                }
              >
                {t("Delete", "حذف")}
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
