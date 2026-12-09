import test from 'node:test'
import assert from 'node:assert/strict'
import {clear,move,furniture} from '../src/movement.js'
import {missions} from '../src/missions.js'
test('mission selection follows the requested order',()=>{
 assert.deepEqual(missions.map(m=>m.label),['화재','소화기','지진','홍수'])
 assert.equal(new Set(missions.map(m=>m.id)).size,4)
})
test('diagonal movement has the same speed as straight movement',()=>{
 const a={x:0,z:0},b={x:0,z:0};move(a,0,1,.02);move(b,1,1,.02)
 assert.ok(Math.abs(a.z-Math.hypot(b.x,b.z))<1e-8)
})
test('all four room boundaries stop the student',()=>{
 for(const [dx,dz] of [[1,0],[-1,0],[0,-1],[0,1]]){
 const p={x:0,z:-1.7}
 for(let i=0;i<400;i++)move(p,dx,dz,.04)
 assert.ok(clear(p.x,p.z));assert.equal(move(p,dx,dz,.04),false)
 }
})
test('desk, chair, lectern and shelf collisions stop a moving student',()=>{
 for(const o of furniture){
 const sign=Math.sign(o.x),p={x:o.x-sign*(o.w/2+.5),z:o.z}
 assert.ok(clear(p.x,p.z))
 for(let i=0;i<20;i++)move(p,sign,0,.035)
 assert.ok(clear(p.x,p.z));assert.equal(move(p,sign,0,.035),false)
 }
})
test('the student can cross the cleared space in front of the desks',()=>{
 for(const z of [-1.5,-.1,.55]){
   const p={x:-5,z}
   for(let i=0;i<94;i++)assert.ok(move(p,1,0,.04))
   assert.ok(p.x>5)
 }
})
