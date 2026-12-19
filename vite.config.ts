import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deepStrictEqual } from "node:assert";
import {
  encodeWorld,
  decodeWorld,
  packOutlines,
  unpackOutlines,
} from "./src/world";
import { defineConfig, type Plugin } from "vite";

function packedJSON(path: string) {
  const world = JSON.parse(
    readFileSync(new URL(path, import.meta.url), "utf8"),
  );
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
      const digest = createHash("sha256")
        .update(binary)
        .digest("hex")
        .slice(0, 12);
      outlineName = `assets/outlines-${digest}.bin`;
      const hash = createHash("sha256")
        .update(source)
        .digest("hex")
        .slice(0, 12);
      fileName = `assets/world-${hash}.json`;
      return {
        define: {
          __ATLAS_WORLD__: JSON.stringify("/" + fileName),
          __ATLAS_OUTLINES__: JSON.stringify("/" + outlineName),
        },
      };
    },
    // Only warm assets used by the visible route.
    transformIndexHtml: {
      order: "post",
      handler(_, context) {
        // Discover the font after the critical stylesheet. An earlier
        // preload competes with the application entry on mobile networks.
        const font = Object.keys(context.bundle ?? {}).find((path) =>
          path.startsWith("assets/manrope-latin-wght-normal-"),
        );
        const modules = Object.values(context.bundle ?? {})
          .filter(
            (item) =>
              item.type === "chunk" &&
              ["Globe", "d3-geo", "world"].includes(item.name),
          )
          .map((item) => "/" + item.fileName);
        const planner = Object.values(context.bundle ?? {})
          .filter(
            (item) =>
              item.type === "chunk" &&
              ["Planner", "Multi", "Clock", "Queue", "RepairPanel", "Sketch"].includes(
                item.name,
              ),
          )
          .map((item) => "/" + item.fileName);
        return [
          {
            tag: "script",
            injectTo: "head",
            children: `if(location.pathname==="/" || location.pathname.startsWith("/plan/")){
            const hint=(href,as)=>{
              const link=document.createElement("link");
              link.rel=as?"preload":"modulepreload";
              if(as) link.as=as;
              if(as!=="image") link.crossOrigin="anonymous";
              link.href=href;
              document.head.append(link);
            };
            ${font ? 'hint("/' + font + '","font");' : ''}
            if(location.pathname==="/"){
            try{if(!localStorage.getItem("atlas.v1"))hint("/paris-sm.webp","image")}catch{}
            for(const path of ${JSON.stringify(modules)})hint(path);
            hint("/${outlineName}","fetch");
            }else for(const path of ${JSON.stringify(planner)})hint(path);
          }`,
          },
        ];
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName, source });
      this.emitFile({ type: "asset", fileName: outlineName, source: binary });
    },
  };
}

// Keep the first render independent of the stylesheet round trip.
// Route-specific styles still load with their respective dynamic imports.
function inlineEntryStyles(): Plugin {
  return {
    name: "atlas-inline-entry-styles",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        return html.replace(
          /<link rel="stylesheet"[^>]* href="\/(assets\/index-[\w-]+\.css)"[^>]*>/g,
          (link, path) => {
            const file = bundle?.[path];
            if (file?.type !== "asset" || typeof file.source !== "string" || /<\/style/i.test(file.source)) return link;
            return "<style>" + file.source + "</style>";
          },
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [worldAsset(), inlineEntryStyles()],
  build: {
    rollupOptions: {
      output: {
        // Share the tree-shaken icons instead of fetching tiny icon chunks per view.
        manualChunks: { react: ["react", "react-dom/client", "lucide-react"] },
      },
    },
  },
});
