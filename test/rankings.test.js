import test from 'node:test'
import assert from 'node:assert/strict'
import { best } from '../engine.js'

// All C(52,5) hands. Keep the 4 royal flushes separate from the other 36 straight flushes.
test('all 2,598,960 five-card combinations yield the expected category counts and 7,462 distinct values', () => {
  const counts = Array(10).fill(0)
  const values = new Set()
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let d = c + 1; d < 51; d++)
          for (let e = d + 1; e < 52; e++) {
            const result = best([a, b, c, d, e])
            counts[result.type]++
            values.add(result.value)
          }
  assert.deepEqual(counts, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4])
  assert.equal(values.size, 7462)
})
