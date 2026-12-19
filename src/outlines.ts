import type { GeoPermissibleObjects } from "d3-geo";

declare const __ATLAS_OUTLINES__: string;
export let outlines: GeoPermissibleObjects[];
let request: Promise<void> | undefined;

// Start the immutable geometry alongside the map module, once per session.
// Development and failed requests use the original GeoJSON.
async function read() {
  if (typeof __ATLAS_OUTLINES__ !== "undefined") {
    try {
      const [response, codec] = await Promise.all([
        fetch(__ATLAS_OUTLINES__),
        import("./world"),
      ]);
      if (!response.ok) throw new Error("Map unavailable");
      const bytes = new Uint8Array(await response.arrayBuffer());
      outlines = codec.decodeWorld(
        codec.unpackOutlines(bytes),
      ) as GeoPermissibleObjects[];
      return;
    } catch {
      // Continue with the independent fallback below.
    }
  }
  outlines = (await import("./coarse.json")).default as GeoPermissibleObjects[];
}

export function withMap<T>(screen: Promise<T>) {
  return Promise.all([screen, (request ??= read())]).then(([view]) => view);
}
