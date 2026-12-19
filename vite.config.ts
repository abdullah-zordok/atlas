import { transformSync } from "esbuild";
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
  </template><script>{const t=document.querySelector(".first-city #opening");if(t)t.replaceWith(t.content)}</script>`;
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
          .map((item) => item.fileName.replace(/^assets\//, ""));
        const planner = Object.values(context.bundle ?? {})
          .filter(
            (item) =>
              item.type === "chunk" &&
              ["Planner", "Multi", "Clock", "Queue", "RepairPanel", "Sketch"].includes(
                item.name,
              ),
          )
          .map((item) => item.fileName.replace(/^assets\//, ""));
        return [
          {
            tag: "script",
            injectTo: "head",
            // Only home can paint independently of the trip stylesheets.
            children: transformSync(`{
            const home=location.pathname==="/";
            if(!home) for(const sheet of document.querySelectorAll("link.trip"))sheet.media="all";
            if(home || location.pathname.startsWith("/plan/")){
            const hint=(href,as)=>{
              const link=document.createElement("link");
              link.rel=as?"preload":"modulepreload";
              if(as) link.as=as;
              if(as!=="image") link.crossOrigin="";
              link.href=as==="image"?href:"/assets/"+href;
              document.head.append(link);
            };
            ${font ? 'hint("' + font.replace(/^assets\//, "") + '","font");' : ''}
            if(home){
            for(const path of ${JSON.stringify(modules)})hint(path);
            hint("${outlineName.replace(/^assets\//, "")}","fetch");
            if(document.querySelector(".first-city")) hint("/paris-sm.webp","image");
            }else for(const path of ${JSON.stringify(planner)})hint(path);
          }}`, { minify: true }).code,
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

// Work on the final document only. The entry module graph and its hashes
// stay unchanged. Keep the trip-only blocks at their original positions
// in the cascade, including when a view is reached from a direct link.
function inlineEntryStyles(): Plugin {
  return {
    name: "atlas-inline-entry-styles",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const page = bundle["index.html"];
        if (page?.type !== "asset" || typeof page.source !== "string") return;

        const asset = (name: string, ext: string, source: string | Buffer) => {
          const hash = createHash("sha256").update(source).digest("hex").slice(0, 12);
          const fileName = `assets/${name}-${hash}.${ext}`;
          this.emitFile({ type: "asset", fileName, source });
          return "/" + fileName;
        };
        // A non-matching sheet does not block home. On direct trip visits
        // the head script switches media to all before the first frame.
        const sheet = (name: string, css: string) =>
          `<link rel="stylesheet" href="${asset(name, "css", css)}" class="trip" blocking="render" media="print" onload="this.media='all'">`;

        page.source = page.source.replace('<div id="root"></div>', () =>
          '<div id="root">' + firstCity() + '</div>',
        ).replace(
          /<link rel="stylesheet"[^>]* href="\/(assets\/index-[\w-]+\.css)"[^>]*>/g,
          (link, path) => {
            const file = bundle[path];
            if (file?.type !== "asset" || typeof file.source !== "string" || /<\/style/i.test(file.source)) return link;
            // Let the existing unicode-range fetch small font subsets on demand.
            const css = file.source.replace(/data:font\/woff2;base64,([\w+/=]+)/g,
              (_, data) => asset("subset", "woff2", Buffer.from(data, "base64")),
            );
            const fonts = css.indexOf("@font-face");
            const itinerary = css.indexOf(".journey,");
            const strip = css.indexOf("@media(min-width:1171px){.strip");
            const repair = css.indexOf(".repair{");
            const reading = css.indexOf("@media screen{:root{--secondary-text:");
            if (!css.startsWith(".moveReview{") || !(0 < fonts && fonts < itinerary && itinerary < strip && strip < repair && repair < reading))
              throw new Error("Review entry CSS boundaries before splitting trip styles");
            const opening = transformSync(openingCSS, { loader: "css", minifyWhitespace: true }).code;
            return sheet("planning", css.slice(0, fonts))
              + "<style>" + css.slice(fonts, itinerary) + "</style>"
              + sheet("itinerary", css.slice(itinerary, strip))
              + "<style>" + css.slice(strip, repair) + "</style>"
              + sheet("accounts", css.slice(repair, reading))
              + "<style>" + css.slice(reading) + opening + "</style>";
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
