import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: resolve("."), stdio: "inherit" });
if (process.argv.includes("format"))
  run(
    "node_modules/prettier/bin/prettier.cjs",
    "--write",
    ...[
      "src/domain.ts",
      "src/Sketch.tsx",
      "src/transit.ts",
      "src/transit.css",
      "src/TransitPanel.tsx",
      "src/Planner.tsx",
      "src/Queue.tsx",
      "src/reschedule.ts",
      "src/main.tsx",
      "src/queue.css",
      "qa/domain.mjs",
      "qa/round8.mjs",
      "qa/verify-round8.mjs",
    ].map((s) => resolve(s)),
  );
run("--test", "qa/domain.mjs");
run("node_modules/typescript/bin/tsc", "--noEmit");
run("node_modules/vite/bin/vite.js", "build");
run("qa/round8.mjs");
if (!process.argv.includes("quick"))
  for (const file of [
    "round7",
    "round6",
    "round5",
    "round4",
    "round3",
    "smoke",
  ])
    run("qa/" + file + ".mjs");
