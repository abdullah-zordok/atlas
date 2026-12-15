import { preview } from 'vite'
import handler from './handler.mjs'
const server=await preview({preview:{host:'127.0.0.1',port:Number(process.env.PORT||4173),strictPort:true},plugins:[{name:'workspace',configurePreviewServer(s){s.middlewares.use('/api/workspace',handler)}}]})
server.printUrls()
