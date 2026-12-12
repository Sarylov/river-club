import { identity, paths, roomTopic, validCode } from './transport.js'
// The room creator runs the table. Remote seats only receive a filtered view.
export function viewFor(room, id) {
  const { h } = room
  if (!h) return room
  const { deck, ...visible } = h
  visible.players = h.players.map((p) => {
    if (p.id === id || (h.show && !p.fold)) return p
    const { hand, result, ...seat } = p
    return { ...seat, hand: [] }
  })
  return { ...room, h: visible }
}

// Reject malformed or out-of-range remote fields before rendering a guest table.
export function validView(room, id, heroCount) {
  const nat = (n) => Number.isSafeInteger(n) && n >= 0
  const seat = (p) =>
    p &&
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    p.name.length <= 24 &&
    nat(p.hero) &&
    p.hero < heroCount
  const cards = (a, max) => Array.isArray(a) && a.length <= max && a.every((c) => nat(c) && c < 52)
  if (
    !room ||
    !nat(room.bb) ||
    !nat(room.stack) ||
    !nat(room.size) ||
    room.size > 6 ||
    !Array.isArray(room.seats) ||
    room.seats.length > room.size ||
    !room.seats.every(seat) ||
    !room.seats.some((s) => s.id === id)
  )
    return false
  const h = room.h
  if (h === null) return true
  return (
    !!h &&
    nat(h.num) &&
    nat(h.street) &&
    h.street <= 3 &&
    nat(h.price) &&
    nat(h.step) &&
    cards(h.board, 5) &&
    Array.isArray(h.players) &&
    h.players.length === room.seats.length &&
    (h.done || (nat(h.turn) && h.turn < h.players.length)) &&
    h.players.every(
      (p, i) =>
        seat(p) &&
        room.seats[i].id === p.id &&
        cards(p.hand, 2) &&
        [p.stack, p.bet, p.total, p.gain].every(nat) &&
        typeof p.action === 'string' &&
        (!p.result || (nat(p.result.type) && p.result.type <= 9)),
    )
  )
}

let active = null
export function end() {
  const old = active
  active = null
  old?.stop()
}
export function send(data) {
  active?.send(data)
}
export function pendingMove() {
  return active?.pendingMove() ?? false
}
export function sync(room) {
  active?.sync(room)
}

export async function connect(code, profile, onOpen, onMessage, onDrop, onError) {
  end()
  const host = !code
  if (!host && !validCode(code))
    return onError('Это ссылка старой версии. Попросите ведущего обновить игру и создать новую ссылку.')
  if (!globalThis.crypto?.subtle)
    return onError('Для сетевой игры откройте сайт через HTTPS в обычном браузере.')
  let transport,
    heartbeat,
    latest,
    ready = false,
    joined = false
  const clients = new Map()
  const pending = []
  let actionId = 0
  const session = (active = {
    stop() {
      clearTimeout(deadline)
      clearInterval(heartbeat)
      transport?.close()
      clients.clear()
    },
    send(data) {
      if (host) return
      if (data.type === 'leave') return post('host', data)
      pending.push({ ...data, actionId: ++actionId })
      if (pending.length === 1) post('host', pending[0])
    },
    pendingMove() {
      return pending.some((a) => a.type === 'move')
    },
    sync(room) {
      latest = room
      for (const [key, c] of clients) if (c.joined) update(key)
    },
  })
  const current = () => session === active
  function fail(text) {
    if (current()) {
      end()
      onError(text)
    }
  }
  const deadline = setTimeout(
    () =>
      fail(
        host
          ? 'Не удалось подключиться к сети игры. Попробуйте ещё раз.'
          : 'Комната не отвечает. Проверьте, что у ведущего открыта вкладка с лобби и ссылка актуальна.',
      ),
    16000,
  )
  let me
  const seat = (key) => 'guest-' + key
  async function post(key, data) {
    const c = clients.get(key)
    if (!c || !current()) return
    try {
      const box = await c.channel
      const encrypted = await box.seal(data)
      if (current()) transport.send(key, (host ? '' : me.code) + encrypted)
    } catch {
      if (!host) fail('Не удалось установить защищённое соединение.')
    }
  }
  function update(key) {
    const id = seat(key)
    if (latest?.seats.some((s) => s.id === id && !s.bot))
      post(key, { type: 'state', room: viewFor(latest, id), ack: clients.get(key)?.ack || 0 })
  }
  function hello() {
    post('host', { type: 'join', profile })
  }
  function open() {
    if (!current()) return
    if (!ready) {
      ready = true
      if (host) clearTimeout(deadline)
      onOpen(host ? me.code : seat(me.code))
    }
    if (!host && !joined) hello()
  }
  async function receive(wire) {
    if (!current() || !ready || typeof wire !== 'string' || wire.length > 32000) return
    const key = host ? wire.slice(0, 87) : 'host'
    if (host && !validCode(key)) return
    let c = clients.get(key)
    if (!c) {
      if (!host || clients.size >= 16) return
      c = { channel: me.channel(key, true), last: Date.now(), joined: false }
      clients.set(key, c)
    }
    let msg
    try {
      msg = await (await c.channel).open(host ? wire.slice(87) : wire)
    } catch {
      if (!c.joined && host) clients.delete(key)
      return
    }
    if (!current() || !msg || clients.get(key) !== c) return
    c.last = Date.now()
    if (!host) {
      if (msg.type === 'closed') return fail('Комната закрыта. Попросите новую ссылку у ведущего.')
      if (msg.type === 'state') {
        if (pending.length && msg.ack === pending[0].actionId) {
          pending.shift()
          if (pending.length) post('host', pending[0])
        }
        joined = true
        latest = msg.room
        clearTimeout(deadline)
      }
      if (msg.type === 'state' || msg.type === 'denied') onMessage(code, msg)
      return
    }
    if (msg.type === 'join') {
      if (c.joined) return update(key)
      c.joined = true
      const result = onMessage(seat(key), msg)
      if (result === false || typeof result === 'string') {
        c.joined = false
        post(key, { type: 'denied', reason: result })
      }
    } else if (c.joined) {
      if (msg.type === 'ping') {
        if (msg.rev !== latest?.rev) update(key)
        else post(key, { type: 'pong' })
      } else if (msg.type === 'leave') {
        clients.delete(key)
        onDrop(seat(key))
      } else {
        if (!Number.isSafeInteger(msg.actionId) || msg.actionId <= (c.ack || 0)) return update(key)
        c.ack = msg.actionId
        const before = latest?.rev
        onMessage(seat(key), msg)
        if (latest?.rev === before) update(key)
      }
    } else post(key, { type: 'closed' })
  }
  try {
    me = await identity()
    const topic = await roomTopic(code || me.code)
    if (!current()) return
    if (!host) {
      const channel = await me.channel(code, false)
      if (!current()) return
      clients.set('host', { channel, last: Date.now() })
    }
    transport = paths(topic, host ? null : me.code, open, receive)
  } catch {
    return fail('Не удалось открыть комнату. Проверьте ссылку и обновите браузер.')
  }
  let ticks = 0
  heartbeat = setInterval(() => {
    if (!ready) return
    if (!host && !joined) return hello()
    if (!host && pending.length) post('host', pending[0])
    if (++ticks % 4) return
    if (!host) post('host', { type: 'ping', rev: latest?.rev })
    for (const [key, c] of clients) {
      if (Date.now() - c.last < (host && !c.joined ? 12000 : 75000)) continue
      if (!host) return fail('Потеряна связь с ведущим. Откройте лобби и попробуйте войти снова.')
      clients.delete(key)
      if (c.joined) onDrop(seat(key))
    }
  }, 2000)
}
