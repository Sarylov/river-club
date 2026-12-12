import test from 'node:test'
import assert from 'node:assert/strict'
import {viewFor} from '../network.js'
import {deal,act} from '../engine.js'
test('guest receives only own hole cards, never the deck or folded cards',()=>{
  const seats=[0,1,2].map(id=>({id,stack:100}))
  const h=deal(seats,10)
  const view=()=>viewFor({h,seats},1).h
  assert.ok(!('deck' in view()))
  assert.deepEqual(view().players.map(p=>p.hand.length),[0,2,0])
  act(h,0,'fold')
  act(h,1,'raise',100)
  act(h,2,'call')
  assert.deepEqual(view().players.map(p=>p.hand.length),[0,2,2])
  assert.equal(h.players[0].hand.length,2)
})
