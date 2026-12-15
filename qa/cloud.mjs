import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {fixture} from './fixture.mjs'
import {tables,schema} from '../server/config.ts'
import postgres from 'postgres'
import handler from '../server/handler.mjs'
import {createHash} from 'node:crypto'
if(!process.env.DATABASE_URL||!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname))throw Error('Run against a disposable local database only')
const db=postgres(process.env.DATABASE_URL,{max:1,prepare:false})
const server=createServer(handler).listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
async function call(method='GET',cookie='',body,origin=base){
 const r=await fetch(base+'/api/workspace',{method,headers:{'X-Workspace':'1',origin,cookie,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 const data=await r.json()
 return {status:r.status,data,cookie:r.headers.get('set-cookie')||''}
}
try{
 const state=await fixture()
 assert.equal((await call()).data.version,null)
 assert.equal((await call('PUT','',{version:null,state},'https://other.test')).status,403)
 assert.equal((await call('PUT','',{version:null,state:'x'.repeat(530000)})).status,413)
 assert.equal((await call('PUT','',{version:null,state:null})).status,422)
 const a=await call('PUT','',{version:null,state})
 assert.equal(a.status,200,'initial save: '+a.status)
 assert.match(a.cookie,/HttpOnly.*SameSite=Lax/)
 const cookie=a.cookie.split(';')[0], version=a.data.version
 assert.equal((await call('GET',cookie)).data.version,version)
 const meta=await (await fetch(base+'/api/workspace',{headers:{cookie,'X-Workspace':'1','X-Metadata':'1'}})).json()
 assert.equal(meta.version,version)
 assert.equal(meta.state,undefined)
 const b=await call('PUT','',{version:null,state})
 assert.equal(b.status,200)
 const other=b.cookie.split(';')[0]
 assert.notEqual(cookie,other)
 assert.equal((await call('DELETE',other,{version})).status,409)
 assert.equal((await call('GET',other)).data.version,b.data.version)
 const owner=createHash('sha256').update(schema+':'+cookie.split('=')[1]).digest('hex')
 const table=(n)=>db(schema+'.'+n)
 assert.equal((await db`select * from ${table('workspaces')}`).length,0)
 await db.begin(async sql=>{
  await sql`select set_config('labs.owner',${owner},true)`
  assert.equal((await sql`select * from ${table('workspaces')}`).length,1)
  let rows=0
  for(const t of tables)rows+=(await sql`select ordinal from ${table(t)}`).length
  assert(rows>0)
 })
 const race=await Promise.all([call('PUT',cookie,{version,state}),call('PUT',cookie,{version,state})])
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
 const next=race.find(r=>r.status===200).data.version
 assert.equal((await call('DELETE',cookie,{version:next})).status,200)
 assert.equal((await call('GET',cookie)).data.version,null)
 await db.begin(async sql=>{
  const id=createHash('sha256').update(schema+':'+other.split('=')[1]).digest('hex')
  await sql`select set_config('labs.owner',${id},true)`
  await sql`update ${table('workspaces')} set expires_at=now()-interval '1 day'`
 })
 assert.equal((await call('GET',other)).data.version,null)
 const url=process.env.DATABASE_URL
 delete process.env.DATABASE_URL
 assert.equal((await call('GET',cookie)).status,503)
 process.env.DATABASE_URL=url
 console.log(schema,'PASS API, RLS, projection, stale writes, cross-visitor, deletion, outage')
}finally{server.close();await db.end()}

