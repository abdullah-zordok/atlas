// The source uses hundredths of a degree. Restart deltas at each ring so
// shapes remain independent and runs of small integers compress well.
type World = [
  {
    type: "FeatureCollection";
    features: [{
      type: "Feature";
      properties: Record<string, never>;
      geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
    }];
  },
  { type: "MultiLineString"; coordinates: number[][][] },
];
type Packed = [number[][][], number[][]];

export function encodeWorld([land, borders]: World): Packed {
  function encode(points: number[][]) {
    let x = 0, y = 0;
    const line: number[] = [];
    for (const [lon, lat] of points) {
      const a = Math.round(lon * 100), b = Math.round(lat * 100);
      line.push(a - x, b - y);
      x = a;
      y = b;
    }
    return line;
  }
  return [
    land.features[0].geometry.coordinates.map(polygon => polygon.map(encode)),
    borders.coordinates.map(encode),
  ];
}

export function decodeWorld([land, borders]: Packed): World {
  function decode(line: number[]) {
    let x = 0, y = 0;
    const points: number[][] = [];
    for (let i = 0; i < line.length; i += 2) {
      x += line[i];
      y += line[i + 1];
      points.push([x / 100, y / 100]);
    }
    return points;
  }
  return [
    {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        properties: {},
        geometry: {
          type: "MultiPolygon",
          coordinates: land.map(polygon => polygon.map(decode)),
        },
      }],
    },
    { type: "MultiLineString", coordinates: borders.map(decode) },
  ];
}
