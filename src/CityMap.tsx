import { useMemo } from "react";
import {
  geoEquirectangular,
  geoPath,
  geoGraticule10,
  type GeoPermissibleObjects,
} from "d3-geo";
import { outlines as land } from "./outlines";
import { city } from "./data";
import { delta } from "./domain";
import { words } from "./Sketch";

export function MapView({
  slugs,
  active,
  l,
  select,
}: {
  slugs: string[];
  active: string;
  l: number;
  select?: (s: string) => void;
}) {
  const { n, t } = words(l);
  const towns = slugs.map(city);
  const longitudes = towns.map((c) => c.lon).sort((a, b) => a - b);
  let gap = 0,
    start = 0;
  longitudes.forEach((x, i) => {
    const next = longitudes[i + 1] ?? longitudes[0] + 360;
    if (next - x > gap) {
      start = next;
      gap = next - x;
    }
  });
  const mid = start + (360 - gap) / 2;
  const xs = towns.map((c) => delta(mid, c.lon)),
    ys = towns.map((c) => c.lat);
  const south = Math.min(...ys),
    north = Math.max(...ys);
  const scale = Math.min(
    526 / Math.max(10, 360 - gap),
    204 / Math.max(8, north - south),
  );
  const projection = geoEquirectangular()
    .rotate([-mid, 0])
    .center([0, (north + south) / 2])
    .scale((scale * 180) / Math.PI)
    .translate([320, 152])
    .clipExtent([
      [0, 0],
      [640, 304],
    ]);
  const [grid, coast, borders] = useMemo(() => {
    const path = geoPath(projection);
    return [geoGraticule10(), ...land].map(shape => path(shape as GeoPermissibleObjects) || "");
  }, [mid, scale, south, north]);
  const points = towns.map((c, i) => [
    320 + xs[i] * scale,
    152 + ((south + north) / 2 - c.lat) * scale,
  ]);
  const shown: number[][] = [];
  const labels = points.map(([x, y], i) => {
    let px = x,
      py = y;
    for (
      let j = 1;
      j < 24 && shown.some(([a, b]) => Math.hypot(a - px, b - py) < 54);
      j++
    ) {
      px = Math.min(
        607,
        Math.max(33, x + Math.cos(j * 2.4) * 30 * Math.sqrt(j)),
      );
      py = Math.min(
        274,
        Math.max(30, y + Math.sin(j * 2.4) * 30 * Math.sqrt(j)),
      );
    }
    shown.push([px, py]);
    return [px, py];
  });
  return (
    <div className="cityMap" dir="ltr">
      <svg
        viewBox="0 0 640 304"
        role="img"
        aria-label={towns.map((c) => c.name[l]).join(" → ")}
      >
        <path d={grid} fill="none" stroke="#ffffff42" />
        <path d={coast} fill="#e8f4fc" />
        <path
          d={borders}
          fill="none"
          stroke="#98bfd9"
        />
        {points.slice(1).map(([x, y], i) => {
          const [a, b] = points[i],
            d =
              "M" +
              a +
              " " +
              b +
              " Q" +
              (a + x) / 2 +
              " " +
              (Math.min(b, y) - Math.min(60, Math.abs(x - a) / 3)) +
              " " +
              x +
              " " +
              y;
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="white" strokeWidth="5" />
              <path
                d={d}
                fill="none"
                stroke="#c43124"
                strokeWidth="3"
                strokeDasharray="7 4"
              />
            </g>
          );
        })}
        {points.map(([x, y], i) => (
          <g key={i}>
            <line
              x1={x}
              y1={y}
              x2={labels[i][0]}
              y2={labels[i][1]}
              stroke="#091929"
              strokeWidth="1.5"
            />
            <circle cx={x} cy={y} r="4" fill="#c43124" />
          </g>
        ))}
      </svg>
      {labels.map(([x, y], i) => {
        const c = towns[i],
          style = { left: x / 6.4 + "%", top: y / 3.04 + "%" };
        return select ? (
          <button
            key={i}
            className="mapIndex"
            style={style}
            aria-label={t("Show ", "اعرض ") + c.name[l]}
            aria-pressed={active === c.slug}
            onClick={() => select(c.slug)}
          >
            {n(i + 1)}
          </button>
        ) : (
          <span key={i} className="mapIndex" style={style}>
            {n(i + 1)}
          </span>
        );
      })}
    </div>
  );
}
