import React, { useEffect, useRef, useState } from "react";
import {
  geoOrthographic,
  geoPath,
  geoGraticule10,
  geoDistance,
  type GeoPermissibleObjects,
} from "d3-geo";
import { cities, type Destination } from "./data";
import { delta } from "./domain";
import { MapPin } from "lucide-react";
import { outlines as coarse } from "./outlines";
import { decodeWorld } from "./world";

declare const __ATLAS_WORLD__: string;
const packed = typeof __ATLAS_WORLD__ !== "undefined" && __ATLAS_WORLD__;
let loading: Promise<GeoPermissibleObjects[]> | undefined;

function loadWorld() {
  return loading ??= fetch(packed || "/world.json")
    .then(response => {
      if (!response.ok) throw new Error("Map unavailable");
      return response.json();
    })
    .then(data => packed ? decodeWorld(data) : data)
    .catch(error => {
      loading = undefined;
      throw error;
    });
}

const grid = geoGraticule10();
let detailed: GeoPermissibleObjects[] | undefined;
const target = (c: Destination): [number, number] => [
  c.lon - 12,
  matchMedia("(max-width:700px)").matches ? c.lat + 31 : c.lat * 0.62,
];
export function Globe({
  c,
  list,
  open,
  l,
  select,
}: {
  c: Destination;
  list: Destination[];
  open: (c: Destination) => void;
  l: number;
  select: (c: Destination) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pos = useRef(target(c)),
    drag = useRef(0);
  const [fallback, show] = useState(false);
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d");
    if (!ctx) {
      show(true);
      return;
    }
    const projection = geoOrthographic()
      .scale(600)
      .translate([600, 600])
      .precision(0.5);
    const path = geoPath(projection, ctx);
    let frame = 0,
      finished = false,
      alive = true;
    const pins = el.parentElement!.querySelectorAll("button");
    function draw(
      center: [number, number],
      full: boolean,
      rect: DOMRect,
      bounds: DOMRect,
    ) {
      pos.current = center;
      projection.rotate([-center[0], -center[1]]);
      const g = ctx!,
        world = full && detailed ? detailed : coarse;
      g.clearRect(0, 0, 1200, 1200);
      g.beginPath();
      path(grid);
      g.strokeStyle = "#ffffff49";
      g.lineWidth = 1.1;
      g.stroke();
      g.beginPath();
      path(world[0] as GeoPermissibleObjects);
      g.fillStyle = "#f6fafc";
      g.fill();
      g.beginPath();
      path(world[1] as GeoPermissibleObjects);
      g.strokeStyle = "#91b4ce";
      g.lineWidth = 1.2;
      g.stroke();
      const occupied: { x: number; y: number }[] = [];
      [c, ...cities.filter((d) => d !== c)].forEach((d) => {
        const i = cities.indexOf(d);
        const ll: [number, number] = [d.lon, d.lat],
          pin = pins[i],
          xy = projection(ll)!;
        const x = rect.left + (rect.width * xy[0]) / 1200,
          y = rect.top + (rect.height * xy[1]) / 1200;
        const cut =
          x < 48 ||
          x > innerWidth - 48 ||
          y < bounds.top + 36 ||
          y > bounds.bottom - 32;
        pin.hidden =
          !list.includes(d) ||
          geoDistance(ll, center) > 1.36 ||
          cut ||
          occupied.some(
            (p) => Math.abs(x - p.x) < 87 && Math.abs(y - p.y) < 58,
          );
        if (!pin.hidden) occupied.push({ x, y });
        pin.style.left = xy[0] / 12 + "%";
        pin.style.top = xy[1] / 12 + "%";
      });
    }
    const rect = el.getBoundingClientRect(),
      bounds = el.closest(".hero")!.getBoundingClientRect();
    const start = pos.current,
      end = target(c),
      diff = delta(start[0], end[0]);
    const begin = performance.now();
    function animate(now: number) {
      const f =
        matchMedia("(prefers-reduced-motion:reduce)").matches ||
        (!diff && start[1] === end[1])
          ? 1
          : 1 - Math.pow(1 - Math.min(1, (now - begin) / 600), 3);
      finished = f === 1;
      draw(
        finished
          ? end
          : [start[0] + diff * f, start[1] + (end[1] - start[1]) * f],
        finished,
        rect,
        bounds,
      );
      if (!finished) frame = requestAnimationFrame(animate);
    }
    function resize() {
      cancelAnimationFrame(frame);
      finished = true;
      draw(
        target(c),
        true,
        el.getBoundingClientRect(),
        el.closest(".hero")!.getBoundingClientRect(),
      );
    }
    animate(begin);
    window.addEventListener("resize", resize);
    if (!detailed)
      loadWorld()
        .then((data) => {
          if (Array.isArray(data) && data.length === 2) {
            detailed = data;
            if (alive && finished) resize();
          }
        })
        .catch(() => {
          /* Bundled outlines remain usable offline. */
        });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [c, list, l]);
  const projection = geoOrthographic()
    .translate([600, 600])
    .scale(600)
    .rotate([-target(c)[0], -target(c)[1]]);
  return (
    <div className="globe" dir="ltr">
      <canvas
        ref={canvas}
        width="1200"
        height="1200"
        onPointerDown={(e) => {
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          const dx = e.clientX - drag.current;
          if (Math.abs(dx) > 40 && list.length > 1)
            select(
              list[
                (list.indexOf(c) + (dx < 0 ? 1 : -1) + list.length) %
                  list.length
              ],
            );
        }}
      />
      {fallback && (
        <svg aria-hidden viewBox="0 0 1200 1200">
          <path
            fill="#f6fafc"
            d={geoPath(projection)(coarse[0] as GeoPermissibleObjects) || ""}
          />
        </svg>
      )}
      {cities.map((d) => (
        <button
          hidden={!fallback || c !== d || !list.includes(d)}
          style={
            fallback
              ? {
                  left: projection([d.lon, d.lat])![0] / 12 + "%",
                  top: projection([d.lon, d.lat])![1] / 12 + "%",
                }
              : undefined
          }
          key={d.slug}
          aria-label={d.name[l]}
          className={"pin " + (c === d ? "selected" : "")}
          aria-pressed={c === d}
          onClick={() => (c === d ? open(d) : select(d))}
        >
          <MapPin fill="#c43124" color="white" size={c === d ? 43 : 29} />
          <span>{d.name[l]}</span>
        </button>
      ))}
    </div>
  );
}
