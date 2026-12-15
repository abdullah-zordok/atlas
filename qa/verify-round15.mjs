import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: resolve("."), stdio: "inherit" });
if (process.argv.includes("format"))
  run(
    "node_modules/prettier/bin/prettier.cjs",
    "--write",
    ...[
      "src/Ledger.tsx",
      "qa/focus15.mjs",
      "src/agenda.ts",
      "src/CalendarExport.tsx",
      "src/agenda.css",
      "src/main.tsx",
      "qa/domain.mjs",
      "qa/round15.mjs",
      "qa/verify-round15.mjs",
    ].map((s) => resolve(s)),
  );
run("--test", "qa/domain.mjs");
run("node_modules/typescript/bin/tsc", "--noEmit");
run("node_modules/vite/bin/vite.js", "build");
run("qa/focus15.mjs");
run("qa/round15.mjs", process.argv.includes("edge") ? "edge" : "final");
if (!process.argv.includes("quick"))
  for (const file of [
    "round14",
    "round13",
    "round12",
    "round11",
    "round10",
    "round9-plus",
    "round9",
    "round8",
    "round7",
    "round6",
    "round5",
    "round4",
    "round3",
    "smoke",
  ]) {
    const dir = "qa/round15/regression/";
    mkdirSync(resolve(dir, file), { recursive: true });
    const path = resolve(dir, file + ".mjs");
    writeFileSync(
      path,
      readFileSync(resolve("qa", file + ".mjs"), "utf8").replaceAll("qa/", dir),
    );
    run(path);
  }
