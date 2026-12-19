import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { encodeWorld, decodeWorld } from "../src/world.ts";

for (const file of ["src/coarse.json", "public/world.json"]) {
  test(`${file} preserves every ring and coordinate at reduced wire size`, () => {
    const source = readFileSync(new URL("../" + file, import.meta.url));
    const world = JSON.parse(source.toString());
    const packed = JSON.stringify(encodeWorld(world));
    assert.deepEqual(decodeWorld(JSON.parse(packed)), world);
    assert.ok(gzipSync(packed).length < gzipSync(source).length);
  });
}
