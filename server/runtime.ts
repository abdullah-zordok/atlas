import { randomBytes,createHash,randomUUID } from 'node:crypto'
import type {IncomingMessage,ServerResponse} from 'node:http'
import postgres from 'postgres'
import {drizzle} from 'drizzle-orm/postgres-js'
import {sql} from 'drizzle-orm'
import {z} from 'zod'
import {project} from './domain.ts'
import {schema, tables} from './config.ts'

const payload=z.object({version:z.string().uuid().nullable(),state:z.unknown().optional()}).strict()
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
const table=(n:string)=>sql`${sql.identifier(schema)}.${sql.identifier(n)}`
const spaces=table('workspaces')
const cap=524288
let pool: ReturnType<typeof postgres>|undefined
class Failure extends Error {code:number;constructor(code:number){super('Request failed');this.code=code}}
function database(){
 const url=process.env.DATABASE_URL
 if(!url)throw new Failure(503)
 const local=['localhost','127.0.0.1'].includes(new URL(url).hostname)
 pool??=postgres(url,{prepare:false,max:1,idle_timeout:10,connect_timeout:5,ssl:local?false:{ca:"-----BEGIN CERTIFICATE-----\nMIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL\nBQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l\ndyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh\nc2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow\nazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD\nYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug\nUm9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW\nQyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q\nDmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2\nGtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi\ncvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4\nO4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt\nNaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX\nuXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt\naUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU\ntVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b\nVW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6\njB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx\nCea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2\nCMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P\no/bKiIz+Fq8=\n-----END CERTIFICATE-----\n",rejectUnauthorized:true},onnotice:()=>{}})
 return drizzle(pool)
}
async function read(req:IncomingMessage & {body?:unknown}){
 if(Number(req.headers['content-length'])>cap)throw new Failure(413)
 let body=req.body
 if(body===undefined){
  const chunks:Buffer[]=[]
  let size=0
  for await(const chunk of req){size+=chunk.length;if(size>cap)throw new Failure(413);chunks.push(chunk)}
  body=Buffer.concat(chunks).toString()
 }
 try{
  if(Buffer.byteLength(JSON.stringify(body))>cap+2&&typeof body!=='string')throw new Failure(413)
  if(typeof body==='string'){if(Buffer.byteLength(body)>cap)throw new Failure(413);body=JSON.parse(body)}
  return payload.parse(body)
 }catch(e){throw e instanceof Failure?e:new Failure(400)}
}
export default async function handler(req:IncomingMessage,res:ServerResponse){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(code:number,value:unknown)=>{res.statusCode=code;res.end(JSON.stringify(value))}
 try{
  const method=req.method||''
  if(!['PUT','GET','DELETE'].includes(method))throw new Failure(405)
  const local=!process.env.VERCEL&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')
  if(req.headers['x-workspace']!=='1'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))throw new Failure(403)
  if(method!=='GET'){
   if(req.headers.origin!==(local?'http://':'https://')+req.headers.host)throw new Failure(403)
   if(!req.headers['content-type']?.startsWith('application/json'))throw new Failure(415)
  }
  const name=local?'labs_guest':'__Host-labs_guest'
  const old=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(name+'='))?.slice(name.length+1)
  const token=old&&/^[a-f0-9]{64}$/.test(old)?old:null
  if(!token&&method==='GET')return send(200,{version:null})
  const body=method==='GET'?null:await read(req)
  if(!token&&body?.version)throw new Failure(409)
  const secret=token??randomBytes(32).toString('hex')
  const owner=hash(schema+':'+secret)
  const db=database()
  if(method!=='GET'){
   const addr=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]
   const key=hash(addr+':'+Math.floor(Date.now()/60000))
   const [rate]=await db.execute(sql`insert into ${table('rate_limits')} as r (bucket) values (${key}) on conflict(bucket) do update set hits=r.hits+1 returning hits`)
   if(Number(rate.hits)>40)throw new Failure(429)
  }
  const data=await db.transaction(async tx=>{
   await tx.execute(sql`select set_config('labs.owner',${owner},true)`)
   const fields=method==="GET"&&req.headers["x-metadata"]==="1"?sql`version`:sql`version,state`
   const [row]=await tx.execute(sql`select ${fields},saved_at,expires_at<=now() expired from ${spaces} where workspace=${owner} for update`)
   if(row?.expired)await tx.execute(sql`delete from ${spaces} where workspace=${owner}`)
   const current=row&&!row.expired?row:null
   if(method==='GET'){
    if(!current)return {version:null}
    await tx.execute(sql`update ${spaces} set expires_at=now()+interval '30 days' where workspace=${owner}`)
    return {version:current.version,state:current.state,savedAt:current.saved_at}
   }
   if((current?.version??null)!==body?.version)throw new Failure(409)
   if(method==='DELETE'){
    await tx.execute(sql`delete from ${spaces} where workspace=${owner}`)
    return {version:null}
   }
   let snapshot:ReturnType<typeof project>
   try{
    snapshot=project(body?.state,current?.state??null)
    const count=tables.reduce((n,k)=>n+(snapshot.tables as Record<string,unknown[]>)[k].length,0)
    if(count>2500||Buffer.byteLength(JSON.stringify(snapshot.state))>cap||Buffer.byteLength(JSON.stringify(snapshot.tables))>2*cap)throw Error()
   }catch{throw new Failure(422)}
   const version=randomUUID(),state=JSON.stringify(snapshot.state)
   const [saved]=await tx.execute(sql`insert into ${spaces} as w(workspace,state,version) values(${owner},${state}::jsonb,${version}::uuid)
    on conflict(workspace) do update set state=excluded.state,version=excluded.version,saved_at=now(),expires_at=now()+interval '30 days'
    where w.version=${body?.version??null}::uuid returning saved_at`)
   if(!saved)throw new Failure(409)
   for(const t of tables){
    const target=table(t)
    if(current)await tx.execute(sql`delete from ${target} where workspace=${owner}`)
    if((snapshot.tables as Record<string,unknown[]>)[t].length)await tx.execute(sql`insert into ${target}(workspace,ordinal,payload)
      select ${owner},i,v from jsonb_array_elements(${JSON.stringify((snapshot.tables as Record<string,unknown[]>)[t])}::jsonb) with ordinality a(v,i)`)
   }
   return {version,state:snapshot.state,savedAt:saved.saved_at}
  })
  if(method!=="GET"||data.version)res.setHeader('Set-Cookie',name+'='+(data.version?secret:'')+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(data.version?2592000:0)+(local?'':'; Secure'))
  send(200,data)
 }catch(e){
  const code=e instanceof Failure?e.code:503
  send(code,{error:code})
 }
}

