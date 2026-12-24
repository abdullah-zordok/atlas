# ATLAS credits / مصادر أطلس

Local WebP versions resized from Wikimedia Commons. Each photo remains under its indicated Creative Commons Attribution-ShareAlike license. Display framing varies by screen. No endorsement implied.

- Paris · Yann Caradec · [source](https://commons.wikimedia.org/wiki/File:La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques,_Paris_ao%C3%BBt_2014_(2).jpg) · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- Cairo · Wael El Sisi · [source](https://commons.wikimedia.org/wiki/File:Cairo_From_Tower_(cropped).jpg) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- Tokyo · Morio · [source](https://commons.wikimedia.org/wiki/File:Skyscrapers_of_Shinjuku_2009_January.jpg) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- Sydney · Benh LIEU SONG · [source](https://commons.wikimedia.org/wiki/File:Sydney_Opera_House_and_Harbour_Bridge_Dusk_(2)_2019-06-21.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- New York · Dllu · [source](https://commons.wikimedia.org/wiki/File:View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_(cropped).jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Rio · Rafael Rabello de Barros · [source](https://commons.wikimedia.org/wiki/File:Cidade_Maravilhosa.jpg) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)

Globe outlines derived from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) public domain via Mike Bostock’s world-atlas 2.0.2, countries-50m and countries-110m, projected locally with d3-geo. Place coordinates rounded from English Wikipedia articles listed in qa/sources.py. Relative diagrams do not provide directions. Original copy and compass symbol. Times, visit costs, budget ranges and suggested days are illustrations.

Fonts via Fontsource under SIL OFL 1.1, Manrope by the Manrope Project Authors and Noto Sans Arabic by the Noto Project Authors. Icons by Lucide contributors and Feather by Cole Bemis (ISC and MIT). See local license files.
## Round 2

The itinerary, printable day diagrams and budget distributions are original SVG, HTML and CSS. Day diagrams use the same city coordinates recorded in qa/coordinates.txt. Local equirectangular offsets use the cosine of the reference latitude, and segment lengths use the haversine formula. The city photos and Lucide icons retain their credits above. No tile provider or new remote asset was introduced.
## Round 3 · Additional city guides

Local resized WebP copies retain their original licenses. Crops in the interface vary by viewport. All four photographs are from Wikimedia Commons.

- Dubai · Tim Reckmann · [Dubai Skyline mit Burj Khalifa (cropped)](https://commons.wikimedia.org/wiki/File:Dubai_Skyline_mit_Burj_Khalifa_%28cropped%29.jpg) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- Marrakech · Holger Uwe Schmitt · [Jemaa el-Fnaa at night](https://commons.wikimedia.org/wiki/File:%22Ein_lebendiger_Ort,_der_von_Touristen_und_Einheimischen_gleicherma%C3%9Fen_gesch%C3%A4tzt_wird%22._08.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Rome · FeaturedPics · [Colosseo 2020](https://commons.wikimedia.org/wiki/File:Colosseo_2020.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Lisbon · Shadowgate · [Belem Tower (cropped)](https://commons.wikimedia.org/wiki/File:Belem_Tower_%2833641421694%29_%28cropped%29.jpg) · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)

Coordinates for the four cities and their 16 stops are listed with individual Wikipedia URLs in qa/round3-coordinates.txt. The Dubai Museum coordinate identifies its Al Fahidi Fort site. City-to-city diagrams use the Natural Earth 110m outlines credited above, projected locally. Arcs illustrate visit order only. All city text and transfer examples are original.

## Round 4 · Local clocks

IANA time zone database release 2026b, public domain time zone data, read from the installed Node.js ICU runtime. The numeric table for the ten city zones in src/zone-rules.ts was generated locally by qa/generate-zones.mjs. The interface uses the bundled rules for 1970–2099, with a boundary buffer. Outside the table the browser supplies rules through Intl.DateTimeFormat. No network time service was used. The transfer timeline reuses the existing city photographs and Lucide icons.

## Round 6 · ATLAS identity

The project owner supplied the original folded-map A in public/brand. The header uses mark.svg, the comparison banner uses inverse.svg, and the browser icon is favicon.svg. All three files are used unchanged. Day comparisons reuse the existing local coordinates and Lucide icons.

## Street map

The day route uses [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) 6 (BSD-3-Clause, see maplibre-gl.txt). Tiles, fonts, icons and the Bright style come from the public [OpenFreeMap](https://openfreemap.org/) instance, which allows commercial use without a key ([terms](https://openfreemap.org/tos/), checked 24 December 2026). Attribution stays visible on the map: OpenFreeMap © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL). Shop labels and road shields are removed and place names follow the page language. Lines between stops are straight and are not directions.
