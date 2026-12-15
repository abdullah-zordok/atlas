import {execFileSync} from "node:child_process"
import {resolve} from "node:path"
const run=(...args)=>execFileSync(process.execPath,args,{cwd:resolve("."),stdio:"inherit"})
run("node_modules/prettier/bin/prettier.cjs","--write",...["src/domain.ts","src/flex.ts","src/Planner.tsx","src/Globe.tsx","src/main.tsx","src/flex.css","qa/domain.mjs","qa/round6.mjs"].map(s=>resolve(s)))
run("--test","qa/domain.mjs")
run("node_modules/typescript/bin/tsc","--noEmit")
run("node_modules/vite/bin/vite.js","build")
run("qa/round6.mjs")
if(!process.argv.includes('quick'))for(const file of ["round5","round4","round3","smoke"])run("qa/"+file+".mjs")
