import {build} from 'esbuild'
await build({entryPoints:['server/runtime.ts'],outfile:'server/handler.mjs',bundle:true,platform:'node',format:'esm',target:'node22',packages:'external'})
