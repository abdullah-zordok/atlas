import { useEffect, useRef, useState, type ReactNode } from "react";
import type { StreetProps } from "./StreetMap";

type View = typeof import("./StreetMap").StreetMap;

// The diagram is always there. The street map covers it once its tiles are in,
// and only while it is near the screen: browsers allow few live WebGL views.
export function StreetFrame({
  children,
  ...props
}: StreetProps & { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, approach] = useState(false);
  const [view, load] = useState<{ Map: View }>();
  const [state, set] = useState<"wait" | "ready" | "failed">("wait");
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        approach(entry.isIntersecting);
        if (!entry.isIntersecting)
          set((old) => (old === "ready" ? "wait" : old));
      },
      { rootMargin: "250px" },
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!near || view || state === "failed") return;
    let live = true;
    import("./StreetMap").then(
      (module) => live && load({ Map: module.StreetMap }),
      () => live && set("failed"),
    );
    return () => {
      live = false;
    };
  }, [near, view, state]);
  const t = (en: string, ar: string) => (props.l ? ar : en);
  return (
    <>
      <div className="streetFrame" data-map={state} ref={box}>
        {children}
        {near && view && state !== "failed" && (
          <view.Map
            {...props}
            ready={() => set("ready")}
            fail={() => set("failed")}
          />
        )}
        {near && state === "wait" && (
          <span className="streetNote" role="status">
            {t("Loading street map…", "جارٍ تحميل خريطة الشوارع…")}
          </span>
        )}
      </div>
      {state === "failed" && (
        <div className="streetFailed" role="status">
          {t(
            "Street map unavailable. Showing the simple diagram.",
            "خريطة الشوارع غير متاحة. نعرض المخطط المبسّط.",
          )}
          <button onClick={() => set("wait")}>{t("Try again", "أعد المحاولة")}</button>
        </div>
      )}
    </>
  );
}
