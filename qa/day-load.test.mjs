import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixture.mjs";
import {valid,total} from "../src/domain.ts";
import {inspectDay} from "../src/flow.ts";
import {loadFor, balanceDay, applyPreview, undoMove,readLimit} from "../src/dayLoad.ts";
function tripSample(){
 const t=fixture().trips[0]
 t.transit={mode:"fixed",value:20}
 t.days[0].stops=[
 {place:0,start:540,duration:120,price:40,fixed:true},
 {place:1,start:690,duration:180,price:37},
 {place:2,start:900,duration:90,price:15}]
 t.days.splice(1,0,{city:"paris",transport:0,extra:0,label:"",stops:[{place:3,start:600,duration:60,price:18,fixed:true}]})
 return t
}

test("minutes from stored durations only, leg counted exactly once",()=>{
 const t=tripSample()
 assert(valid(t))
 assert.deepEqual(loadFor(t,0),{count:3,visits:390,travel:0,gaps:40,total:430})
 assert.equal(loadFor(t,2).travel,360)
 assert.equal(loadFor(t,1).travel,0)
 delete t.transit
 assert.equal(loadFor(t,0).total,390)
 t.days[0].transport=1000
 assert.equal(loadFor(t,0).total,390)
})
test("same city, fixed stops and costs stay, moved once, round-trip undo",()=>{
 const t=tripSample(),snapshot=structuredClone(t)
 const {proposal}=balanceDay(t,0,360)
 assert.equal(proposal.to,1)
 assert.equal(proposal.original.place,1)
 assert.deepEqual(snapshot,t)
 const {trip,undo}=applyPreview(t,proposal)
 assert.equal(loadFor(trip,0).total,230)
 assert.equal(loadFor(trip,1).total,260)
 assert.deepEqual(trip.days[1].stops[0],snapshot.days[1].stops[0])
 assert.equal(trip.days.flatMap(d=>d.stops).length,5)
 assert(valid(trip))
 assert.equal(total(t),total(trip))
 assert.deepEqual(trip.book,t.book)
 assert.deepEqual(trip.days[2],snapshot.days[2])
 assert.deepEqual(undoMove(trip,undo),snapshot)
 assert.equal(applyPreview(trip,proposal),undefined)
 const edited=structuredClone(trip)
 edited.book.entries[0].label="new"
 assert.equal(undoMove(edited,undo),undefined)
})
test("both neighbours, limit and previous-day departure protected",()=>{
 const t=tripSample()
 t.days[1].stops[0].start=630
 t.days[1].stops.push({place:2,start:880,duration:60,price:0,fixed:true})
 t.days[0].stops[2].fixed=true
 t.days[2].transfer.duration=600
 t.days[2].transfer.start=950
 assert(valid(t))
 const {proposal}=balanceDay(t,0,360)
 assert(proposal)
 assert(proposal.proposed.start+180<=610)
 assert(inspectDay(proposal.result,1).every(r=>!r.reasons.length))
 t.days[2].transfer.duration=1020
 t.days[2].transfer.start=420
 assert(!balanceDay(t,0,360).proposal)
})
test("arrival bounds, legacy time, no matching city, no unprotected visit",()=>{
 const t=tripSample()
 assert.equal(balanceDay(t,2,300).reason,"city")
 t.days[0].stops[1].prepId="linked"
 t.days[0].stops[2].fixed=true
 assert.equal(balanceDay(t,0,360).reason,"locked")
 t.days[0].stops=[]
 assert.equal(balanceDay(t,0,360).reason,"empty")
 t.clock="legacy"
 assert.equal(balanceDay(t,1,30).reason,"clock")
 const x=tripSample()
 x.days.push({city:"dubai",stops:x.days[0].stops,extra:0,label:"",transport:0})
 x.days[2].transfer={start:480,duration:60,price:10}
 x.days[2].stops=[]
 x.days[3].stops[0].fixed=false
 x.days[3].stops[1].fixed=true
 const move=balanceDay(x,3,360).proposal
 assert(move && move.proposed.start>=660)
})
test("limit parsing, capacity, no duplicate place, rescheduled or alternative days",()=>{
 assert.equal(readLimit("٣٦٠"),360)
 for(const s of ["", "0","1441","1.5",null])assert.equal(readLimit(s),null)
 const t=tripSample()
 assert.equal(balanceDay(t,0,120).reason,"capacity")
 t.days[1].stops[0].place=1
 t.days[0].stops[2].slot={id:"x",k:1,start:900,date:t.date}
 assert(!balanceDay(t,0,360).proposal)
 t.days[0].flex={applied:true}
 assert.equal(balanceDay(t,0,360).reason,"locked")
})
