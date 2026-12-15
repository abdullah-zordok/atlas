import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: resolve("."), stdio: "inherit" });
run("node_modules/typescript/bin/tsc", "--noEmit");
run("node_modules/vite/bin/vite.js", "build");
run("qa/round5.mjs");
run("qa/round4.mjs");
run("qa/round3.mjs");
run("qa/smoke.mjs");
