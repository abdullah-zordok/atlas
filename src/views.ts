import { withMap } from "./outlines";
import { useLayoutEffect, useReducer, useState } from "react";

// Start independent chunks together. Keep already opened screens synchronous
// on back/forward and don't mount a partial page while focus targets are missing.
function chunk<T>(load: () => Promise<T>) {
  let request: Promise<void> | undefined;
  let module: T | undefined;
  return {
    get module() { return module; },
    load: () => request ??= load().then(value => { module = value; }),
  };
}

const globe = chunk(() => withMap(import("./Globe")));
const planner = chunk(() => import("./Planner"));
const route = chunk(() => import("./Multi"));
const map = chunk(() => withMap(import("./CityMap")));
const clock = chunk(() => import("./Clock"));
const move = chunk(() => import("./MoveReview"));
const queue = chunk(() => import("./Queue"));
const budget = chunk(() => import("./BudgetPanels"));
const calendar = chunk(() => import("./CalendarExport"));
const review = chunk(() => import("./TripReview"));
const prepare = chunk(() => import("./Prepare"));
// Warm the first screen before React commits the header and view.
if (location.pathname === "/") void globe.load().catch(() => {});
const dayLoad = chunk(() => import("./DayLoadView"));
const packing = chunk(() => import("./Packing.tsx"));
const today = chunk(() => import("./Today"));
const options = chunk(() => import("./Options"));

type Chunk = ReturnType<typeof chunk<unknown>>;
const screens = new Map<string, Chunk[]>([
  ["review", [review]],
  ["today", [today]],
  ["alternatives", [options]],
  ["prepare", [prepare]],
  ["packing", [packing]],
  ["day-load", [dayLoad]],
  ["plan", [planner, route, clock]],
  ["transfers", [clock]],
  ["budget", [budget]],
  ["summary", [budget, calendar]],
]);

function unavailable(): never {
  throw new Error("Missing view");
}

export function useViews(page: string, multi: boolean, dated: boolean, queued: boolean) {
  const [errorPage, setErrorPage] = useState<string>();
  const [, update] = useReducer(n => n + 1, 0);
  const parts = [...(screens.get(page) ?? [])];
  if (multi && ["summary", "budget"].includes(page)) parts.push(clock);
  if (multi && page === "summary") parts.push(route, map);
  if (dated && page === "plan") parts.push(move);
  if (queued && page === "summary") parts.push(queue);
  // Loading a map after adding a second city must not remount the editor
  // and discard its undo. Summary waits for the map before allowing print.
  const pending = parts.some(part => !part.module);
  if (!page) parts.push(globe);
  if (multi && page === "plan") parts.push(map);
  const loading = parts.some(part => !part.module);
  useLayoutEffect(() => {
    if (!loading) return;
    let active = true;
    const required = parts.filter(part => page !== "plan" || part !== map);
    if (page === "plan" && multi) {
      map.load().then(() => { if (active) update(); }, () => { if (active) setErrorPage(page); });
    }
    Promise.all(required.map(part => part.load())).then(
      () => { if (active) update(); },
      () => { if (active) setErrorPage(page); },
    );
    return () => { active = false; };
  }, [page, multi, dated, queued, loading]);

  return {
    pending, failed: errorPage === page,
    Globe: globe.module?.Globe,
    Timeline: planner.module?.Timeline ?? unavailable,
    MapView: map.module?.MapView,
    RouteBook: route.module?.RouteBook ?? unavailable,
    Leg: clock.module?.Leg ?? unavailable,
    ClockBoard: clock.module?.ClockBoard ?? unavailable,
    MoveReview: move.module?.MoveReview ?? unavailable,
    Queue: queue.module?.Queue ?? unavailable,
    Distribution: budget.module?.Distribution ?? unavailable,
    Ledger: budget.module?.Ledger ?? unavailable,
    Lodging: budget.module?.Lodging ?? unavailable,
    CalendarExport: calendar.module?.CalendarExport ?? unavailable,
    TripShortcuts: route.module?.TripShortcuts ?? unavailable,
    DayLoad: dayLoad.module?.DayLoad ?? unavailable,
    Packing: packing.module?.Packing ?? unavailable,
    Prepare: prepare.module?.Prepare ?? unavailable,
    TripReview: review.module?.TripReview ?? unavailable,
    Today: today.module?.Today ?? unavailable,
    Options: options.module?.Options ?? unavailable,
  };
}
