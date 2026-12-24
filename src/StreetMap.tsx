/// <reference types="vite/client" />
import { useEffect, useRef } from "react";
import {
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Place } from "./data";

setWorkerUrl(worker);

export type StreetProps = {
  places: Place[];
  stops: number[];
  focus?: number;
  short: boolean;
  l: number;
};
type Props = StreetProps & { ready: () => void; fail: () => void };

// OpenFreeMap: no key, commercial use allowed, attribution comes with the tiles.
const styleURL = "https://tiles.openfreemap.org/styles/bright";
let request: Promise<StyleSpecification> | undefined;
function loadStyle() {
  return (request ??= fetch(styleURL)
    .then((response) => {
      if (!response.ok) throw new Error("Map style unavailable");
      return response.json();
    })
    .catch((error) => {
      request = undefined;
      throw error;
    }));
}
// Label the map in the page language. Shops, road numbers and the name of the
// city itself only compete with the numbered stops.
function localize(source: StyleSpecification, l: number) {
  const style = structuredClone(source);
  style.layers = style.layers.filter(
    (layer) => !/^poi_r|shield|^label_city/.test(layer.id) && layer.type !== "raster",
  );
  for (const layer of style.layers)
    if (
      layer.type === "symbol" &&
      JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name:latin")
    )
      layer.layout!["text-field"] = [
        "coalesce",
        ["get", l ? "name:ar" : "name:en"],
        ["get", l ? "name" : "name:latin"],
        ["get", "name"],
      ];
  return style;
}
const line = (coordinates: number[][]) =>
  ({
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates },
  }) as const;

export function StreetMap(props: Props) {
  const box = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    sync = useRef<(fit: boolean) => void>(undefined);
  latest.current = props;
  const { places, l, stops, focus, short } = props;

  useEffect(() => {
    let map: MapLibre | undefined,
      ended = false,
      shown = false;
    const markers: Marker[] = [];
    const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const point = (i: number): [number, number] => [
      places[i].lon,
      places[i].lat,
    ];
    const number = (v: number) => v.toLocaleString(l ? "ar-EG" : "en-US");
    const bounds = () =>
      latest.current.stops.reduce(
        (b, i) => b.extend(point(i)),
        new LngLatBounds(),
      );
    // Leave room for the zoom buttons and the attribution line.
    const view = {
      padding: { top: 44, bottom: 50, left: l ? 66 : 44, right: l ? 44 : 66 },
      maxZoom: 15,
    };
    function stop() {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      map?.remove();
    }
    function fail() {
      if (ended) return;
      stop();
      latest.current.fail();
    }
    const timer = setTimeout(fail, 15000);

    function pins() {
      markers.splice(0).forEach((m) => m.remove());
      const { stops } = latest.current;
      const groups: { x: number; y: number; at: number[] }[] = [];
      stops.forEach((place, k) => {
        const { x, y } = map!.project(point(place));
        const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < 30);
        if (near) near.at.push(k);
        else groups.push({ x, y, at: [k] });
      });
      for (const { at } of groups) {
        const el = document.createElement("div");
        el.className = "streetPin" + (at[0] ? "" : " first");
        el.textContent =
          at.length > 3
            ? number(at[0] + 1) + " +" + number(at.length - 1)
            : at.map((k) => number(k + 1)).join("·");
        el.title = at
          .map((k) => number(k + 1) + " " + places[stops[k]].name[l])
          .join(" · ");
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", el.title);
        markers.push(
          new Marker({ element: el }).setLngLat(point(stops[at[0]])).addTo(map!),
        );
      }
    }
    function update(fit: boolean) {
      if (ended || !shown) return;
      const { stops, focus, short } = latest.current;
      const data = (id: string) => map!.getSource(id) as GeoJSONSource;
      data("route").setData(line(stops.map(point)));
      data("others").setData({
        type: "MultiPoint",
        coordinates: places.flatMap((_, i) =>
          stops.includes(i) ? [] : [point(i)],
        ),
      });
      const leg =
        focus !== undefined && stops[focus + 1] !== undefined
          ? [point(stops[focus]), point(stops[focus + 1])]
          : [];
      data("leg").setData(line(leg));
      map!.setPaintProperty("leg", "line-color", short ? "#bf3525" : "#00766f");
      if (fit) map!.fitBounds(bounds(), { ...view, animate: !calm });
      pins();
    }
    sync.current = update;

    loadStyle()
      .then((source) => {
        if (ended) return;
        map = new MapLibre({
          container: box.current!,
          style: localize(source, l),
          bounds: bounds(),
          fitBoundsOptions: view,
          // One finger and the wheel keep scrolling the page.
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          attributionControl: { compact: false },
          locale: {
            "Map.Title": l ? "خريطة الشوارع" : "Street map",
            "NavigationControl.ZoomIn": l ? "تكبير" : "Zoom in",
            "NavigationControl.ZoomOut": l ? "تصغير" : "Zoom out",
            "CooperativeGesturesHandler.WindowsHelpText": l
              ? "اضغط Ctrl مع التمرير لتكبير الخريطة"
              : "Use Ctrl + scroll to zoom the map",
            "CooperativeGesturesHandler.MacHelpText": l
              ? "اضغط ⌘ مع التمرير لتكبير الخريطة"
              : "Use ⌘ + scroll to zoom the map",
            "CooperativeGesturesHandler.MobileHelpText": l
              ? "استخدم إصبعين لتحريك الخريطة"
              : "Use two fingers to move the map",
          },
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(
          new NavigationControl({ showCompass: false }),
          l ? "top-left" : "top-right",
        );
        // The "load" check below decides; a listener keeps misses off the console.
        map.on("error", () => {});
        map.on("webglcontextlost", fail);
        map.on("zoomend", () => shown && !ended && pins());
        map.once("load", () => {
          if (ended) return;
          // Failed tiles also finish loading. Blank paper is not a street map.
          if (
            !map!.querySourceFeatures("openmaptiles", {
              sourceLayer: "transportation",
            }).length
          )
            return fail();
          clearTimeout(timer);
          const empty = { type: "geojson", data: line([]) } as const;
          map!.addSource("route", empty);
          map!.addSource("leg", empty);
          map!.addSource("others", empty);
          map!.addLayer({
            id: "others",
            type: "circle",
            source: "others",
            paint: {
              "circle-radius": 6,
              "circle-color": "#f6fafc",
              "circle-stroke-color": "#587b94",
              "circle-stroke-width": 2,
            },
          });
          const round = { "line-cap": "round", "line-join": "round" } as const;
          map!.addLayer({
            id: "route-edge",
            type: "line",
            source: "route",
            layout: round,
            paint: { "line-color": "#ffffff", "line-width": 7 },
          });
          map!.addLayer({
            id: "route",
            type: "line",
            source: "route",
            paint: {
              "line-color": "#004e93",
              "line-width": 3.5,
              "line-dasharray": [2.2, 1.4],
            },
          });
          map!.addLayer({
            id: "leg",
            type: "line",
            source: "leg",
            layout: round,
            paint: { "line-color": "#00766f", "line-width": 7 },
          });
          shown = true;
          update(false);
          latest.current.ready();
        });
      })
      .catch(fail);
    return stop;
  }, [places, l]);

  const order = stops.join();
  const drawn = useRef(order);
  useEffect(() => {
    sync.current?.(drawn.current !== order);
    drawn.current = order;
  }, [order, focus, short]);

  return <div className="streetCanvas" dir="ltr" ref={box} />;
}
