import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MapPin, ArrowRight } from "lucide-react";
import { city } from "./src/data";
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

// Build the first visit from the same catalogue and icons as the interactive view.
// Inert template contents cannot paint or request the image on any other route.
function firstCity() {
  const c = city("paris");
  const pin = renderToStaticMarkup(createElement(MapPin, { size: 16 }));
  const arrow = renderToStaticMarkup(createElement(ArrowRight, { size: 19 }));
  const text = (value: string) => renderToStaticMarkup(createElement("span", null, value));
  return `<template id="opening">
    <main><section class="hero"><div class="shell stage">
      <div class="map"><div class="globe" dir="ltr"></div></div>
      <article>
        <div class="line"><span class="eyebrow">${pin}${c.country[0]}</span>
          <code dir="ltr">${c.lat.toFixed(4)}°N &nbsp; ${c.lon.toFixed(4)}°E</code></div>
        <h1>${c.name[0]}</h1>
        <div class="landscape opening-cover"></div>
        <p>${text(c.desc[0])}</p>
        <a class="btn primary big opening-link" style="text-decoration:none" href="/destination/${c.slug}">Explore ${c.name[0]}${arrow}</a>
      </article>
    </div></section></main>
  </template><script>if(document.querySelector(".first-city")){const t=document.getElementById("opening");t.replaceWith(t.content)}</script>`;
}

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
              link.crossOrigin="anonymous";
              link.href=href;
              document.head.append(link);
            };
            ${font ? 'hint("/' + font + '","font");' : ''}
            if(location.pathname==="/"){
            for(const path of ${JSON.stringify(modules)})hint(path);
            hint("/${outlineName}","fetch");
            }else for(const path of ${JSON.stringify(planner)})hint(path);
          }`.replace(/\n\s*/g, ""),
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

// Only the generated document needs these rules. Keep the entry CSS and
// the module graph (including their content hashes) independent of them.
const openingCSS = `
/* The empty globe occupies the same line box as its future inline canvas. */
.first-city .globe:empty::before {
  content: "";
  display: inline-block;
  width: 100%;
  aspect-ratio: 1;
}
/* Share a single CSS image across the initial and interactive views. */
.first-city .stage .landscape:is(.opening-cover,:has(img[data-city="paris"])) {
  background-image: url(/paris-sm.webp) !important;
  background-position: center 8%;
}
/* Run the existing 7px entrance once across the static-to-React handoff.
   The root remains mounted while React replaces its initial descendants. */
@property --atlas-reveal {
  syntax: "<number>";
  inherits: true;
  initial-value: 1;
}
@keyframes city-reveal {
  from { --atlas-reveal: 0; }
  to { --atlas-reveal: 1; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  .first-city #root:has(.stage) { animation: city-reveal 0.35s ease-out; }
  .first-city .stage article {
    animation: none;
    opacity: calc(.5 + var(--atlas-reveal) * .5);
    transform: translateY(calc((1 - var(--atlas-reveal)) * 7px));
  }
}
@media (min-width: 701px) {
  .opening-link { width: fit-content; }
}
`;

// Keep the first render independent of the stylesheet round trip.
// Route-specific styles still load with their respective dynamic imports.
function inlineEntryStyles(): Plugin {
  return {
    name: "atlas-inline-entry-styles",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        return html.replace('<div id="root"></div>', () => '<div id="root">' + firstCity() + '</div>').replace(
          /<link rel="stylesheet"[^>]* href="\/(assets\/index-[\w-]+\.css)"[^>]*>/g,
          (link, path) => {
            const file = bundle?.[path];
            if (file?.type !== "asset" || typeof file.source !== "string" || /<\/style/i.test(file.source)) return link;
            return "<style>" + file.source + "</style><style>" + openingCSS + "</style>";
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
