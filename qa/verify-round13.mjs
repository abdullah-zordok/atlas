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
      "src/domain.ts",
      "src/statement.ts",
      "src/TravelerStatement.tsx",
      "src/statement.css",
      "src/Ledger.tsx",
      "src/ledger.ts",
      "src/settlement.css",
      "src/move.css",
      "src/MoveReview.tsx",
      "src/Stays.tsx",
      "src/Multi.tsx",
      "src/stays.css",
      "src/lodging.ts",
      "src/main.tsx",
      "qa/domain.mjs",
      "qa/round13.mjs",
      "qa/verify-round13.mjs",
    ].map((s) => resolve(s)),
  );
run("--test", "qa/domain.mjs");
run("node_modules/typescript/bin/tsc", "--noEmit");
run("node_modules/vite/bin/vite.js", "build");
run("qa/round13.mjs", process.argv.includes("edge") ? "edge" : "final");
if (!process.argv.includes("quick"))
  for (const file of [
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
    const dir = "qa/round13/regression/";
    mkdirSync(resolve(dir, file), { recursive: true });
    const path = resolve(dir, file + ".mjs");
    writeFileSync(
      path,
      readFileSync(resolve("qa", file + ".mjs"), "utf8").replaceAll("qa/", dir),
    );
    run(path);
  }
