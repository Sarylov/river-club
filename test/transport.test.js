import test from 'node:test'
import assert from 'node:assert/strict'
import { identity, roomTopic, validCode } from '../transport.js'

test('each guest has a separate channel and duplicate or late packets are ignored', async () => {
  const host = await identity(),
    first = await identity(),
    second = await identity()
  assert.ok(validCode(host.code))
  assert.ok(!(await roomTopic(host.code)).includes(host.code))
  const send = await host.channel(first.code, true)
  const receive = await first.channel(host.code, false)
  const other = await second.channel(host.code, false)
  const older = await send.seal({ type: 'state', rev: 0 })
  const data = { type: 'state', rev: 1, hand: [12, 7], name: 'Гость' }
  const packet = await send.seal(data)
  await assert.rejects(other.open(packet))
  await assert.rejects(send.open(packet))
  assert.deepEqual(await receive.open(packet), data)
  assert.equal(await receive.open(packet), null)
  assert.equal(await receive.open(older), null)
  const reply = await receive.seal({ type: 'ready' })
  assert.deepEqual(await send.open(reply), { type: 'ready' })
})
