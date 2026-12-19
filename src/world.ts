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

// Map outlines share the same geometry as the detailed asset. Use signed
// varints for the small deltas instead of parsing thousands of decimal tokens.
export function packOutlines([land, borders]: Packed) {
  const bytes: number[] = [];
  function put(n: number) {
    while (n >= 128) {
      bytes.push((n & 127) | 128);
      n >>>= 7;
    }
    bytes.push(n);
  }
  function lines(rows: number[][]) {
    put(rows.length);
    for (const row of rows) {
      put(row.length);
      for (const x of row) put((x << 1) ^ (x >> 31));
    }
  }
  put(land.length);
  land.forEach(lines);
  lines(borders);
  return Uint8Array.from(bytes);
}

export function unpackOutlines(bytes: Uint8Array): Packed {
  let cursor = 0;
  function get() {
    let result = 0;
    for (let shift = 0; shift <= 28 && cursor < bytes.length; shift += 7) {
      const byte = bytes[cursor++];
      result |= (byte & 127) << shift;
      if (byte < 128 && result >= 0 && result <= 100000) return result;
    }
    throw new Error("Invalid map outline");
  }
  function lines() {
    const count = get();
    const result: number[][] = [];
    for (let i=0; i<count; i++) {
      const size = get(), row = new Array<number>(size);
      for (let j=0; j<size; j++) {
        const n = get();
        row[j] = (n >>> 1) ^ -(n & 1);
      }
      result.push(row);
    }
    return result;
  }
  return [Array.from({ length: get() }, lines), lines()];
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
