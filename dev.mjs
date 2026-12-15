import {createServer} from 'vite'
import {createServer as probe} from 'node:net'
const host='127.0.0.1'
const port=await new Promise((resolve,reject)=>{
 const server=probe()
 server.once('error',error=>error.code==='EACCES'?resolve(14713):reject(error))
 server.listen(4713,host,()=>server.close(()=>resolve(4713)))
})
if(port!==4713)console.log('Windows reserved TCP 4713. Using 14713 instead.')
const server=await createServer({server:{host,port,strictPort:true}})
await server.listen()
server.printUrls()
