// Card IDs are suit * 13 + rank - 2. A hand is ranked lexicographically in base 15.
export const ranks = '23456789TJQKA'
export const names = [
  'Старшая карта',
  'Пара',
  'Две пары',
  'Тройка',
  'Стрит',
  'Флеш',
  'Фулл-хаус',
  'Каре',
  'Стрит-флеш',
  'Роял-флеш',
]
export const streets = ['Префлоп', 'Флоп', 'Тёрн', 'Ривер']
export const rank = (c) => (c % 13) + 2
export const suit = (c) => Math.floor(c / 13)
const desc = (a, b) => b - a

function score(cards) {
  const values = cards.map(rank).sort(desc)
  const groups = [...new Set(values)]
    .map((v) => [v, values.filter((n) => n === v).length])
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const [first, second] = groups.map((g) => g[1])
  const flush = cards.length === 5 && cards.every((c) => suit(c) === suit(cards[0]))
  const wheel = values.join(',') === '14,5,4,3,2'
  const straight = groups.length === 5 && (values[0] - values[4] === 4 || wheel)
  const type =
    straight && flush
      ? values[4] === 10
        ? 9
        : 8
      : first === 4
        ? 7
        : first === 3 && second === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : first === 3
                ? 3
                : second === 2
                  ? 2
                  : first === 2
                    ? 1
                    : 0
  const key = straight ? [wheel ? 5 : values[0]] : groups.map((g) => g[0])
  let value = type
  for (let n = 0; n < 5; n++) value = value * 15 + (key[n] || 0)
  return {
    type,
    value,
    cards: cards.filter((c) =>
      type === 0
        ? rank(c) === values[0]
        : [1, 2, 3, 7].includes(type)
          ? groups.some(([r, count]) => r === rank(c) && count > 1)
          : true,
    ),
  }
}

export function best(cards) {
  if (cards.length <= 5) return score(cards)
  let result
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j <= (cards.length === 6 ? i + 1 : 6); j++) {
      const current = score(cards.filter((_, k) => k !== i && (cards.length === 6 || k !== j)))
      if (!result || current.value > result.value) result = current
    }
  }
  return result
}

export function shuffle() {
  const cards = Array.from({ length: 52 }, (_, i) => i)
  const buf = new Uint32Array(1)
  for (let i = 51; i > 0; i--) {
    const limit = 2 ** 32 - (2 ** 32 % (i + 1))
    do {
      crypto.getRandomValues(buf)
    } while (buf[0] >= limit)
    const j = buf[0] % (i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export const pot = (h) => h.players.reduce((n, p) => n + p.total, 0)
const active = (p) => !p.fold && p.stack > 0
const live = (h) => h.players.filter((p) => !p.fold)
function next(h, from, ok) {
  const n = h.players.length
  for (let i = 1; i <= n; i++) if (ok(h.players[(from + i) % n])) return (from + i) % n
  return -1
}
function pay(p, n) {
  const amount = Math.min(n, p.stack)
  p.stack -= amount
  p.total += amount
  p.bet += amount
}
export function deal(seats, bb = 50, button = 0, num = 1, intro = false) {
  const players = seats.map(({ id, name, hero, bot, stack }) => ({
    id,
    name,
    hero,
    bot,
    stack,
    bet: 0,
    total: 0,
    fold: !stack,
    at: null,
    hand: [],
    action: '',
    gain: 0,
  }))
  const h = {
    players,
    bb,
    button,
    num,
    intro,
    deck: shuffle(),
    board: [],
    street: 0,
    price: bb,
    step: bb,
    turn: -1,
    done: false,
  }
  if (players.filter(active).length < 2) throw Error('Нужно два игрока с фишками')
  if (!active(players[button])) h.button = next(h, button, active)
  if (intro) {
    // Solo tutorial only. A♥ Q♣ facing A♠ 7♥ K♦. All players have called.
    const demo = [25, 36, 12, 18, 50]
    h.deck = h.deck.filter((c) => !demo.includes(c))
    players[0].hand = demo.slice(0, 2)
    h.board = demo.slice(2)
    h.street = 1
    h.price = 0
    for (const p of players) (pay(p, bb), (p.bet = 0))
  }
  for (const p of players) if (!p.fold && !p.hand.length) p.hand = [h.deck.pop(), h.deck.pop()]
  if (intro) h.turn = 0
  else {
    const sb = live(h).length === 2 ? h.button : next(h, h.button, active)
    const big = next(h, sb, active)
    pay(players[sb], bb / 2)
    pay(players[big], bb)
    advance(h, big)
  }
  return h
}

export function limits(h) {
  const p = h.players[h.turn]
  if (!p || h.done) return null
  const max = p.stack + p.bet
  const min = Math.min(max, h.price + h.step)
  const call = Math.min(h.price - p.bet, p.stack)
  const raise =
    max > h.price &&
    (p.at === null || h.price - p.at >= h.step) &&
    h.players.some((q) => q !== p && active(q) && q.bet + q.stack > h.price)
  return { min, max, call, raise }
}
export function act(h, id, kind, to) {
  const p = h.players[h.turn],
    opts = limits(h)
  if (!opts || p.id !== id || !['fold', 'call', 'raise'].includes(kind)) return false
  if (kind === 'raise') {
    if (!opts.raise || !Number.isSafeInteger(to) || to < opts.min || to > opts.max) return false
    p.action = h.price ? 'Рейз' : 'Ставка'
    pay(p, to - p.bet)
    h.step = Math.max(h.step, to - h.price)
    h.price = to
  } else if (kind === 'fold') {
    p.fold = true
    p.action = 'Пас'
  } else {
    pay(p, opts.call)
    p.action = opts.call ? 'Колл' : 'Чек'
  }
  if (!p.stack) p.action = 'Олл-ин'
  p.at = h.price
  h.last = { id, action: p.action, amount: p.bet }
  advance(h, h.turn)
  return true
}

function advance(h, from) {
  h.turn = -1
  if (live(h).length === 1) return finish(h)
  const count = h.players.filter(active).length
  h.turn = next(h, from, (p) => active(p) && (p.bet < h.price || (count > 1 && p.at === null)))
  if (h.turn >= 0) return
  if (h.street === 3) return finish(h)
  h.street++
  h.price = 0
  h.step = h.bb
  for (const p of h.players) {
    p.bet = 0
    p.at = null
    if (active(p)) p.action = ''
  }
  h.deck.pop()
  const n = h.street === 1 ? 3 : 1
  for (let i = 0; i < n; i++) h.board.push(h.deck.pop())
  advance(h, h.button)
}

// Each contribution level creates a separate pot. Odd chips go clockwise after the button.
export function finish(h) {
  h.done = true
  h.turn = -1
  const contenders = live(h)
  const ps = h.players
  h.show = contenders.length > 1
  for (const p of contenders) p.result = best([...p.hand, ...h.board])
  const levels = [...new Set(ps.map((p) => p.total))].filter(Boolean).sort((a, b) => a - b)
  let previous = 0
  for (const level of levels) {
    const participants = ps.filter((p) => p.total >= level)
    const amount = (level - previous) * participants.length
    previous = level
    const eligible = participants.filter((p) => !p.fold)
    if (participants.length === 1 || eligible.length === 0) {
      for (const p of participants) {
        p.stack += amount / participants.length
        p.total -= amount / participants.length
      }
      continue
    }
    const high = Math.max(...eligible.map((p) => p.result.value))
    const winners = eligible.filter((p) => p.result.value === high)
    const order = ps
      .slice(h.button + 1)
      .concat(ps.slice(0, h.button + 1))
      .filter((p) => winners.includes(p))
    order.forEach((p, i) => {
      const part = Math.floor(amount / order.length) + (i < amount % order.length ? 1 : 0)
      p.stack += part
      p.gain += part
    })
  }
  return h
}

// The bot sees only its own cards, the board and public bets.
export function botMove(h) {
  const p = h.players[h.turn],
    [a, b] = p.hand,
    opt = limits(h)
  const pre =
    rank(a) === rank(b)
      ? 0.55 + rank(a) / 35
      : (rank(a) + rank(b)) / 36 + (suit(a) === suit(b) ? 0.1 : 0)
  const post = best([...p.hand, ...h.board])
  const strength = h.street ? Math.min(0.95, 0.14 + post.type * 0.19 + pre * 0.25) : pre
  const risk = opt.call / (pot(h) + opt.call)
  if (opt.call && Math.random() > 0.13 && risk * 1.35 > strength + Math.random() * 0.16) return ['fold']
  if (opt.raise && Math.random() < (strength ** 2 * 0.55 + 0.035) * (h.price > h.bb ? 0.4 : 1)) {
    return ['raise', Math.min(opt.max, Math.max(opt.min, h.price + Math.floor(pot(h) * 0.55)))]
  }
  return ['call']
}
