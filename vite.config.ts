import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deepStrictEqual } from "node:assert";
import { encodeWorld, decodeWorld, packOutlines, unpackOutlines } from "./src/world";
import { defineConfig, type Plugin } from "vite";

function packedJSON(path: string) {
  const world = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const packed = encodeWorld(world);
  // Fail the build rather than silently losing detail if the source changes.
  deepStrictEqual(decodeWorld(packed), world);
  return packed;
}

function worldAsset(): Plugin {
  let source: string, fileName: string;
  let binary: Uint8Array, outlineName: string;
  return {
    name: "atlas-world",
    apply: "build",
    config() {
      source = JSON.stringify(packedJSON("./public/world.json"));
      const outlines = packedJSON("./src/coarse.json");
      binary = packOutlines(outlines);
      deepStrictEqual(unpackOutlines(binary), outlines);
      const digest = createHash("sha256").update(binary).digest("hex").slice(0, 12);
      outlineName = `assets/outlines-${digest}.bin`;
      const hash = createHash("sha256").update(source).digest("hex").slice(0, 12);
      fileName = `assets/world-${hash}.json`;
      return {
        define: {
          __ATLAS_WORLD__: JSON.stringify("/" + fileName),
          __ATLAS_OUTLINES__: JSON.stringify("/" + outlineName),
        },
      };
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName, source });
      this.emitFile({ type: "asset", fileName: outlineName, source: binary });
    },
  };
}

export default defineConfig({
  plugins: [worldAsset()],
  build: {
    rollupOptions: {
      output: {
        // Share the tree-shaken icons instead of fetching tiny icon chunks per view.
        manualChunks: { react: ["react", "react-dom/client", "lucide-react"] },
      },
    },
  },
});
