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

let peer, server, timeout
const clients = new Map()
function loadPeer() {
  if (window.Peer) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'assets/vendor/peerjs.min.js'
    script.onload = resolve
    script.onerror = reject
    document.head.append(script)
  })
}
export function end() {
  clearTimeout(timeout)
  const old = peer
  peer = null
  server = null
  clients.clear()
  old?.destroy()
}
export function send(data) {
  if (server?.open) server.send(data)
}
export function sync(room) {
  for (const [id, c] of clients)
    if (c.open && room.seats.some((s) => !s.bot && s.id === id))
      c.send({ type: 'state', room: viewFor(room, id) })
}
export async function connect(code, profile, onOpen, onMessage, onDrop, onError) {
  end()
  try {
    await loadPeer()
  } catch {
    return onError('Не удалось загрузить PeerJS')
  }
  const self = (peer = new window.Peer())
  const current = () => peer === self
  const fail = (msg) => {
    if (current()) {
      end()
      onError(msg)
    }
  }
  const message = 'Нет связи с комнатой. Проверьте сеть и ссылку.'
  timeout = setTimeout(() => fail(message), 18000)
  self.on('error', (e) => {
    if (!code && e.type === 'peer-unavailable') return
    fail(message)
  })
  self.on('disconnected', () => {
    if (current() && !self.destroyed) self.reconnect()
  })
  self.on('open', (id) => {
    if (!current()) return
    if (!code) {
      clearTimeout(timeout)
      onOpen(id)
      return
    }
    if (server) return
    const c = (server = self.connect(code, { reliable: true, serialization: 'json' }))
    c.on('open', () => {
      if (current()) {
        onOpen('guest-' + id)
        send({ type: 'join', profile })
      }
    })
    c.on('data', (msg) => {
      if (current()) {
        clearTimeout(timeout)
        onMessage(code, msg)
      }
    })
    c.on('close', () => fail('Ведущий закрыл комнату или связь прервалась.'))
    c.on('error', () => fail(message))
  })
  self.on('connection', (c) => {
    const id = 'guest-' + c.peer
    if (!current() || code || clients.has(id) || clients.size >= 5) {
      c.close()
      return
    }
    clients.set(id, c)
    const drop = () => {
      if (current() && clients.delete(id)) onDrop(id)
    }
    c.on('data', (msg) => {
      if (!current() || clients.get(id) !== c) return
      if (onMessage(id, msg) === false) c.send({ type: 'denied' })
    })
    c.on('close', drop)
    c.on('error', drop)
  })
}
