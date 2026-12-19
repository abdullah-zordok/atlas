import original from "./coarse.json";
import { decodeWorld } from "./world";

// Dev uses the source GeoJSON. Production embeds only the packed outlines
// in the shared map chunk, so the fallback never needs another request.
declare const __ATLAS_OUTLINES__: string;
export default typeof __ATLAS_OUTLINES__ === "undefined"
  ? original
  : decodeWorld(JSON.parse(__ATLAS_OUTLINES__));
