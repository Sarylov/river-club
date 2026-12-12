import test from 'node:test'
import assert from 'node:assert/strict'
import { best, act, deal, botMove, limits, finish, pot, ranks, shuffle } from '../engine.js'
const cards = (s) => s.split(' ').map((c) => 'shcd'.indexOf(c[1]) * 13 + ranks.indexOf(c[0]))
const seats = (...stacks) => stacks.map((stack, id) => ({ id, stack }))
test('10 rankings, wheel, kickers and highlighted cards', () => {
  const cases = [
    '2s 4c 5s 8s Qh',
    '2s 2c 4d 8h Ts',
    '2s 2c 4d 4s Ts',
    '2s 2c 2d 4s Ts',
    'As 2h 3s 4s 5s',
    '2s 4s 6s 8s Ts',
    '4s 4c 4h 2s 2c',
    '2s 2c 2h 2d Ts',
    '5s 6s 7s 8s 9s',
    'Ts Js Qs Ks As',
  ]
  cases.forEach((s, i) => assert.equal(best(cards(s)).type, i))
  assert.ok(best(cards('2c 3c 4c 5c 6h')).value > best(cards(cases[4])).value)
  assert.ok(best(cards('Kd Ks Qs Jh 7d 4c 2h')).value > best(cards('Kd Ks Qs Jh 6d 4c 2h')).value)
  assert.deepEqual(best(cards('Qd Qs Qc 3c 3s 3d 7s')).type, 6)
  assert.deepEqual(best(cards('Ad Jc 2s 8s Ac')).cards, cards('Ad Ac'))
  assert.equal(best(cards('Kd As 4c 6d 7h 8s 9s')).cards.length, 1)
  assert.equal(new Set(shuffle()).size, 52)
})
test('heads up button acts first then big blind first', () => {
  const h = deal(seats(100, 100), 10)
  assert.equal(h.turn, 0)
  assert.equal(act(h, 1, 'call'), false)
  assert.equal(act(h, 0, 'raise', 19), false)
  act(h, 0, 'call')
  act(h, 1, 'call')
  assert.equal(h.street, 1)
  assert.equal(h.turn, 1)
})
test('short all-in does not reopen betting', () => {
  const h = deal(seats(100, 35, 100), 10)
  act(h, 0, 'raise', 30)
  act(h, 1, 'raise', 35)
  act(h, 2, 'call')
  assert.equal(limits(h).raise, false)
  act(h, 0, 'call')
  assert.equal(h.street, 1)
})
test('side pot and unmatched refund', () => {
  const h = deal(seats(100, 200, 300), 10)
  h.board = cards('2c 3c 6s 8h Qs')
  h.players.forEach((p, i) => {
    p.total = p.stack + p.bet
    p.stack = 0
    p.hand = cards(['As Ac', 'Ks Kc', 'Js Jc'][i])
  })
  finish(h)
  assert.deepEqual(
    h.players.map((p) => p.stack),
    [300, 200, 100],
  )
  assert.equal(pot(h), 500)
})
test('split and odd chip to first winner after button', () => {
  const h = deal(seats(100, 100, 100), 10)
  h.board = cards('Tc Jc Qc Kc Ac')
  h.players.forEach((p) => {
    p.stack = 95
    p.total = 5
  })
  h.players[2].fold = true
  finish(h)
  assert.deepEqual(
    h.players.map((p) => p.stack),
    [102, 103, 95],
  )
})
test('1000 randomized hands including small stacks always settle and conserve chips', () => {
  for (let n = 0; n < 1000; n++) {
    const ps = seats(...Array.from({ length: 2 + (n % 5) }, () => 1 + Math.floor(Math.random() * 250)))
    const h = deal(ps, 20, n % ps.length)
    let steps = 0
    while (!h.done) {
      assert.ok(++steps < 200)
      const opts = limits(h)
      const move = opts.raise && Math.random() < 0.18 ? ['raise', opts.max] : botMove(h)
      assert.ok(act(h, h.players[h.turn].id, ...move))
    }
    assert.ok(h.players.every((p) => Number.isSafeInteger(p.stack) && p.stack >= 0))
    assert.equal(
      h.players.reduce((s, p) => s + p.stack, 0),
      ps.reduce((s, p) => s + p.stack, 0),
    )
    assert.equal(
      h.players.reduce((s, p) => s + p.gain, 0),
      pot(h),
    )
  }
})
