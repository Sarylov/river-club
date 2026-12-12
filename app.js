import { names, streets, act, deal, botMove, limits, best, pot } from './engine.js'
import { cast, face, icon, chips, card, money, escapeText as esc, sound, unlock } from './art.js'
import * as net from './network.js?rooms=4'
const $ = (s) => document.querySelector(s)
const modal = $('#modal')
const read = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('rc-' + k)) ?? fallback
  } catch {
    return fallback
  }
}
const save = (k, v) => {
  try {
    localStorage.setItem('rc-' + k, JSON.stringify(v))
  } catch {}
}
let profile = read('profile', { hero: 0, name: '' })
let hints = read('hints', true),
  volume = read('volume', 0.55),
  muted = read('muted', false)
let id = 'me',
  mode = 'solo',
  link = '',
  timer,
  speechTimer,
  toastTimer,
  selection,
  notice = ''
const play = (k) => sound(k, muted ? 0 : volume)
const clean = (p) => ({
  hero: Number.isInteger(p?.hero) && cast[p.hero] ? p.hero : 0,
  name: typeof p?.name === 'string' ? p.name.trim().slice(0, 14) : '',
})
const person = (p, key) => ({
  id: key,
  hero: p.hero,
  name: p.name || cast[p.hero].short,
  bot: false,
  ready: false,
})
function makeBot(seats) {
  const counts = cast.map((_, i) => seats.filter((s) => s.hero === i).length)
  const hero = counts.indexOf(Math.min(...counts))
  let number = 1
  while (seats.some((s) => s.id === 'bot' + number)) number++
  const duplicate = seats.some((s) => s.hero === hero)
  return {
    id: 'bot' + number,
    hero,
    name: cast[hero].short + (duplicate ? ' ' + number : ''),
    bot: true,
    ready: true,
  }
}
function local() {
  const seats = [person(profile, 'me')]
  for (let i = 0; i < 3; i++) seats.push(makeBot(seats))
  return { seats, size: 4, bb: 50, stack: 2000, speed: 950, h: null, rev: 0 }
}
let room = local()
const self = () => room.seats.find((s) => s.id === id)
const host = () => mode !== 'guest'
const btn = (a, t, c = '') => '<button class="' + c + '" data-do="' + a + '">' + t + '</button>'
const modalTitle = (t) =>
  '<div class="title"><h2>' + t + '</h2>' + btn('close', icon('x'), 'close') + '</div>'
function dialog(content, key) {
  modal.dataset.key = key
  modal.innerHTML = content
  if (!modal.open) modal.showModal()
}
function toast(message) {
  $('#toast').textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 3200)
}
function render() {
  const h = room.h
  $('#room').innerHTML =
    icon('group') + '<span>Комната</span> <b>' + room.seats.length + '/' + room.size + '</b>'
  $('#sound').innerHTML = icon(muted || !volume ? 'mute' : 'sound')
  $('#sound').setAttribute('aria-pressed', String(!muted && volume > 0))
  $('#settings').innerHTML = icon('settings')
  $('#stats').innerHTML =
    chips +
    '<span>Блайнды</span> ' +
    room.bb / 2 +
    ' / ' +
    room.bb +
    (h ? '<i></i><span>Раздача</span> #' + h.num : '')
  $('#hints').innerHTML = icon('bulb') + 'Подсказки <i class="toggle"></i>'
  $('#hints').setAttribute('aria-pressed', String(hints))
  $('#book').innerHTML = icon('book') + 'Комбинации'
  const stage = $('#stage')
  const ps = h?.players || room.seats
  const idx = Math.max(
    0,
    ps.findIndex((p) => p.id === id),
  )
  const seats = ps.slice(idx).concat(ps.slice(0, idx))
  const positions = [
    [],
    ['me'],
    ['me', 'top'],
    ['me', 'left', 'right'],
    ['me', 'left', 'top', 'right'],
    ['me', 'left', 'tl', 'tr', 'right'],
    ['me', 'left', 'tl', 'top', 'tr', 'right'],
  ][seats.length]
  let html = '<div class="felt"></div>'
  const mine = seats[0]
  const combo = mine?.hand?.length && !mine.fold ? best([...mine.hand, ...h.board]) : null
  const show = (c) => card(c, hints && combo?.cards.includes(c))
  if (h) {
    html +=
      '<div class="middle"><div class="pot">' +
      chips +
      'Банк <strong>' +
      money(pot(h)) +
      '</strong></div>' +
      '<div class="board">' +
      Array.from({ length: 5 }, (_, i) => show(h.board[i])).join('') +
      '</div>' +
      '<div class="street">' +
      (h.done ? (h.show ? 'Вскрытие' : 'Итог') : streets[h.street]) +
      '</div></div>'
  }
  seats.forEach((p, i) => {
    const me = i === 0,
      pos = positions[i],
      turn = h?.players[h.turn] === p
    const reveal = !me && p.hand?.length && h.show && !p.fold
    const label = h
      ? p.fold
        ? p.hand.length || p.stack
          ? 'Пас'
          : 'Вне игры'
        : p.gain
          ? '+' + money(p.gain)
          : p.action
      : ''
    html +=
      '<div class="seat ' +
      pos +
      (turn ? ' turn' : '') +
      (p.fold ? ' folded' : '') +
      (p.gain ? ' won' : '') +
      '">' +
      (me
        ? btn('profile', face(p.hero), 'portrait')
        : '<div class="portrait">' + face(p.hero) + '</div>') +
      (me
        ? '<button data-do="profile" title="Персонаж и никнейм" class="plate">'
        : '<div class="plate">') +
      '<div class="nickname"><span>' +
      esc(p.name) +
      '</span>' +
      (me ? icon('edit') : '') +
      '</div><div class="stack">' +
      chips +
      money(p.stack ?? room.stack) +
      '</div>' +
      (me ? '</button>' : '</div>') +
      (h && h.players[h.button] === p ? '<b class="dealer">D</b>' : '') +
      (h && !me && !p.fold
        ? '<div class="pocket ' +
          (reveal ? 'visible' : '') +
          '">' +
          (reveal ? p.hand.map((c) => card(c)).join('') : '<i></i><i></i>') +
          '</div>'
        : '') +
      (label && !me ? '<div class="tag">' + esc(label) + '</div>' : '') +
      (h && !h.done && p.bet ? '<div class="bet">' + chips + money(p.bet) + '</div>' : '') +
      (h?.say?.id === p.id ? '<div class="bubble">' + esc(h.say.text) + '</div>' : '') +
      '</div>'
  })
  if (h) {
    html +=
      '<div class="hand ' +
      (mine.fold ? 'folded' : '') +
      '">' +
      mine.hand.map(show).join('') +
      (combo && hints ? '<div class="combo">' + names[combo.type] + '</div>' : '') +
      '</div>'
    if (h.intro && !h.done)
      html += '<button class="intro" data-do="skip">Учебная раздача <b>Пропустить »</b></button>'
  }
  stage.className = 'count' + ps.length
  stage.innerHTML = html
  const controls = $('#controls')
  if (!h) controls.innerHTML = btn('room', icon('group') + ' В комнату', 'gold')
  else if (h.done) {
    const winners = ps.filter((p) => p.gain)
    const end = ps.filter((p) => p.stack > 0).length < 2 || (mode === 'solo' && !mine.stack)
    const title = winners.map((p) => esc(p.name) + ' +' + money(p.gain)).join(', ')
    controls.innerHTML =
      '<div class="outcome">' +
      (end ? (mine.stack ? 'Победа за столом! ' : 'Вы выбыли. ') : '') +
      title +
      '<small>' +
      (h.show ? winners.map((p) => names[p.result.type]).join(' / ') : 'Все сбросили карты') +
      '</small></div>' +
      (host()
        ? btn(end ? 'restart' : 'next', end ? 'Играть снова' : 'Дальше ' + icon('play'), 'gold')
        : '<small>Ждём ведущего</small>')
  } else if (!host() && net.pendingMove()) {
    controls.innerHTML = '<div class="wait"><i></i> Передаём ход…</div>'
  } else if (ps[h.turn].id === id) {
    const { call, raise } = limits(h)
    controls.innerHTML =
      btn('fold', icon('x') + 'Пас', 'pink') +
      btn(
        'call',
        icon('check') + (call ? (call === mine.stack ? 'Олл-ин ' : 'Колл ') + money(call) : 'Чек'),
        'green',
      ) +
      (raise ? btn('raise', icon('up') + (h.price ? 'Рейз' : 'Ставка'), 'gold') : '')
  } else controls.innerHTML = '<div class="wait"><i></i> Ходит ' + esc(ps[h.turn].name) + '</div>'
}
function publish() {
  room.rev++
  render()
  if (mode === 'host') net.sync(room)
  if (modal.open && modal.dataset.key === 'lobby') lobby()
  clearTimeout(timer)
  const h = room.h,
    p = h?.players[h.turn]
  if (p?.bot) timer = setTimeout(() => move(p.id, ...botMove(h)), room.speed)
}
function start(next = false, intro = false) {
  if (!host() || room.seats.length < 2) return
  const prev = room.h
  const ps = room.seats.map((s) => ({
    ...s,
    stack: next ? prev.players.find((p) => p.id === s.id).stack : room.stack,
  }))
  room.h = deal(
    ps,
    room.bb,
    next ? (prev.button + 1) % ps.length : intro ? 3 : 0,
    next ? prev.num + 1 : 1,
    intro,
  )
  modal.close()
  play('deal')
  publish()
}
function speak(h, p, index) {
  h.say = { id: p.id, text: cast[p.hero].lines[index] }
  clearTimeout(speechTimer)
  speechTimer = setTimeout(() => {
    if (room.h === h) {
      delete h.say
      document.querySelector('.bubble')?.remove()
      if (mode === 'host') net.sync(room)
    }
  }, 2700)
}
function audioFor(h) {
  const k = h.last?.action
  play(k === 'Олл-ин' ? 'all' : k === 'Пас' ? 'fold' : k === 'Чек' ? 'check' : 'chip')
  if (h.done) setTimeout(() => play(h.players.find((p) => p.id === id)?.gain ? 'win' : 'loss'), 300)
  else if (h.players[h.turn].id === id) setTimeout(() => play('turn'), 200)
}
function move(who, kind, to) {
  if (!host()) {
    if (net.pendingMove()) return
    net.send({ type: 'move', kind, to, rev: room.rev })
    render()
    return
  }
  const h = room.h
  if (!h || !act(h, who, kind, to)) return
  const p = h.players.find((p) => p.id === who)
  if (h.last.action === 'Олл-ин' && (!h.say || !p.bot)) speak(h, p, 2)
  else if (h.done && !h.say)
    speak(
      h,
      h.players.find((p) => p.gain),
      3,
    )
  else if (!h.say && (kind === 'raise' || kind === 'fold')) speak(h, p, kind === 'fold' ? 0 : 1)
  audioFor(h)
  publish()
}

function raiseMenu() {
  const h = room.h,
    { min, max } = limits(h)
  dialog(
    modalTitle(h.price ? 'Рейз до' : 'Размер ставки') +
      '<output id="amount"></output><input type="range" id="amountRange" min="' +
      min +
      '" max="' +
      max +
      '" value="' +
      min +
      '">' +
      '<div class="row presets">' +
      [
        ['min', 'Мин.'],
        ['half', '½ банка'],
        ['pot', 'Банк'],
        ['all', 'Олл-ин'],
      ]
        .map(([key, t]) => btn(key, t))
        .join('') +
      '</div>' +
      btn('confirm', icon('up') + 'Сделать ставку', 'gold full'),
    'raise',
  )
  $('#amountRange').oninput = () => ($('#amount').innerHTML = chips + money($('#amountRange').value))
  $('#amountRange').oninput()
}
function profileMenu(join = false) {
  selection = profile.hero
  dialog(
    modalTitle(join ? 'Войти в комнату' : 'Ваш персонаж') +
      '<div class="heroes">' +
      cast
        .map((c, i) =>
          btn('pick-' + i, face(i) + '<span>' + c.name + '</span>', i === selection ? 'chosen' : ''),
        )
        .join('') +
      '</div>' +
      '<label>Никнейм<input id="nickname" maxlength="14" placeholder="' +
      cast[selection].short +
      '" value="' +
      esc(profile.name) +
      '"></label>' +
      btn(join ? 'join' : 'save', join ? 'Присоединиться' : 'Сохранить', 'green full'),
    join ? 'join' : 'profile',
  )
}
const codes = [
  'A♠  K♠  Q♠  J♠  10♠',
  '9♥  8♥  7♥  6♥  5♥',
  'K♠  K♥  K♦  K♣  2♥',
  'A♣  A♥  A♠  5♠  5♦',
  'A♦  J♦  9♦  6♦  2♦',
  '9♦  8♣  7♠  6♠  5♦',
  '7♥  7♣  7♠  4♥  2♣',
  'Q♠  Q♥  6♣  6♦  3♠',
  'J♠  J♦  9♣  7♥  3♣',
  'A♥  J♣  8♦  5♣  2♠',
]
function book() {
  dialog(
    modalTitle('Комбинации') +
      '<p>От сильной к слабой. Играют лучшие пять из семи карт. При равенстве учитываются кикеры.</p>' +
      names
        .slice()
        .reverse()
        .map(
          (n, i) =>
            '<div class="line">' +
            n +
            '<span class="example">' +
            codes[i].replace(/\S+[♥♦]/g, '<b>$&</b>') +
            '</span></div>',
        )
        .join('') +
      '<p>Подсказки отмечают карты готовой комбинации золотой рамкой. Для старшей карты отмечается только она.</p>',
    'book',
  )
}
function settings() {
  dialog(
    modalTitle('Настройки') +
      btn(
        'profile',
        face(profile.hero) + esc(self()?.name || cast[profile.hero].short) + icon('edit'),
        'profile full',
      ) +
      '<label>Громкость<input id="volume" type="range" min="0" max="100" value="' +
      (muted ? 0 : volume * 100) +
      '"></label>' +
      (host()
        ? '<label>Скорость ботов' +
          select('speed', [1500, 950, 450], room.speed, ['Спокойно', 'Обычно', 'Быстро']) +
          '</label>'
        : '') +
      '<div class="row">' +
      btn('hints', 'Подсказки · ' + (hints ? 'Вкл' : 'Выкл')) +
      btn('book', 'Комбинации') +
      '</div>' +
      (host()
        ? btn('askRestart', 'Начать заново', 'pink full')
        : btn('exit', 'Покинуть комнату', 'pink full')) +
      '<p>Игра на условные фишки. Все реплики вымышлены.</p>',
    'settings',
  )
  $('#volume').oninput = (e) => {
    volume = e.target.value / 100
    muted = false
    save('muted', false)
    save('volume', volume)
    render()
  }
  $('#volume').onchange = () => play('chip')
  if ($('#speed'))
    $('#speed').onchange = (e) => {
      room.speed = Number(e.target.value)
    }
}
function select(key, opts, current, titles) {
  return (
    '<select id="' +
    key +
    '">' +
    opts
      .map(
        (x, i) =>
          '<option value="' +
          x +
          '" ' +
          (current === x ? 'selected' : '') +
          '>' +
          (titles?.[i] ?? x) +
          '</option>',
      )
      .join('') +
    '</select>'
  )
}
function roomMenu() {
  if (!room.h) return lobby()
  dialog(
    modalTitle('Комната') +
      roster(false) +
      (host()
        ? '<p>Открытие лобби завершит текущую партию и сбросит стеки. В лобби можно добавить ботов, изменить ставки и пригласить друзей.</p>' +
          btn('lobby', 'Открыть лобби', 'gold full')
        : btn('exit', 'Покинуть комнату', 'pink full')) +
      btn('profile', 'Персонаж и никнейм', 'full'),
    'room',
  )
}
function roster(edit) {
  return room.seats
    .map(
      (s, i) =>
        '<div class="line player">' +
        face(s.hero) +
        '<div>' +
        esc(s.name) +
        '<small>' +
        (s.bot ? 'Бот' : s.id === id ? 'Вы' : i ? 'Игрок' : 'Ведущий') +
        '</small></div>' +
        (edit
          ? '<span class="' +
            (s.ready ? 'ok' : '') +
            '">' +
            (s.ready ? 'Готов' : 'Ждёт') +
            '</span>' +
            (s.bot && host() ? btn('remove-' + i, icon('x'), 'close') : '')
          : '<span>' + money(room.h.players[i].stack) + '</span>') +
        '</div>',
    )
    .join('')
}
function lobby() {
  const ready = room.seats.length > 1 && room.seats.every((s) => s.ready)
  const free = room.seats.length < room.size
  dialog(
    modalTitle('Лобби · ' + room.seats.length + '/' + room.size) +
      (host()
        ? '<div class="row options"><label>Мест' +
          select(
            'size',
            [2, 3, 4, 5, 6].filter((n) => n >= room.seats.filter((s) => !s.bot).length),
            room.size,
          ) +
          '</label>' +
          '<label>Блайнды' +
          select('bb', [10, 20, 50, 100], room.bb, ['5 / 10', '10 / 20', '25 / 50', '50 / 100']) +
          '</label>' +
          '<label>Стек' +
          select('stack', [500, 1000, 2000, 5000, 10000], room.stack) +
          '</label></div>'
        : '<p>Блайнды ' + room.bb / 2 + ' / ' + room.bb + ' · Стек ' + room.stack + '</p>') +
      roster(true) +
      (host()
        ? '<div class="row">' +
          (free ? btn('add', icon('plus') + 'Бот') : '') +
          btn('profile', 'Мой герой') +
          (link ? btn('copy', 'Ссылка') : free ? btn('invite', 'Пригласить') : '') +
          '</div>' +
          (link
            ? '<input id="link" readonly value="' +
              esc(link) +
              '"><p role="status" id="presence">' +
              esc(
                notice ||
                  (free
                    ? 'Вход автоматический. Держите лобби открытым до подключения друзей.'
                    : 'Все места заняты. Для нового игрока освободите место.'),
              ) +
              '</p>'
            : free
              ? '<p>Для игры по ссылке оставьте вкладку открытой.</p>'
              : '<p>Удалите бота или увеличьте число мест для приглашения друга.</p>')
        : '<div class="row">' + btn('profile', 'Мой герой') + btn('exit', 'Выйти') + '</div>') +
      '<div class="row">' +
      btn('ready', self()?.ready ? 'Не готов' : 'Я готов', self()?.ready ? '' : 'green') +
      (host()
        ? '<button data-do="start" class="gold" ' + (ready ? '' : 'disabled') + '>Начать игру</button>'
        : '') +
      '</div>',
    'lobby',
  )
  for (const key of ['bb', 'size', 'stack'])
    if ($('#' + key))
      $('#' + key).onchange = (e) => {
        room[key] = Number(e.target.value)
        while (room.seats.length > room.size)
          room.seats.splice(
            room.seats.findLastIndex((p) => p.bot),
            1,
          )
        for (const s of room.seats) if (!s.bot) s.ready = false
        publish()
      }
}
function updateProfile(key, p) {
  const seat = room.seats.find((s) => s.id === key)
  if (!seat) return
  const old = seat.hero,
    bot = room.seats.find((s) => s.bot && s.hero === p.hero)
  const change = (s, hero, name) => {
    for (const t of [s, room.h?.players.find((x) => x.id === s.id)])
      if (t) Object.assign(t, { hero, name })
  }
  if (bot && old !== p.hero) change(bot, old, cast[old].short)
  change(seat, p.hero, p.name || cast[p.hero].short)
}
function receive(key, msg) {
  if (!msg || typeof msg !== 'object') return
  const seat = room.seats.find((s) => s.id === key)
  if (msg.type === 'join') {
    if (seat) return false
    if (room.h) return 'started'
    if (room.seats.length >= room.size) return 'full'
    const guest = person(clean(msg.profile), key)
    room.seats.push(guest)
    notice = guest.name + ' за столом. Нажмите «Я готов», когда будете готовы начать.'
    play('ready')
    if (!modal.open) lobby()
  } else if (!seat || seat.bot || seat.id === id) return
  else if (msg.type === 'ready' && !room.h) seat.ready = !seat.ready
  else if (msg.type === 'move' && room.h && msg.rev === room.rev) return move(key, msg.kind, msg.to)
  else if (msg.type === 'profile') updateProfile(key, clean(msg.profile))
  else return
  publish()
}
function drop(key) {
  const s = room.seats.find((p) => p.id === key)
  if (!s) return
  if (room.h) {
    room.h.players.find((p) => p.id === key).bot = s.bot = s.ready = true
    toast('Игрок вышел. Его место занял бот.')
  } else {
    room.seats = room.seats.filter((p) => p.id !== key)
    notice = s.name + ' покидает лобби. Место свободно.'
  }
  publish()
}
function leave(message) {
  net.end()
  clearTimeout(timer)
  mode = 'solo'
  link = ''
  notice = ''
  id = 'me'
  room = local()
  history.replaceState(null, '', location.pathname)
  start()
  if (message)
    dialog(
      modalTitle('Комната') + '<p>' + esc(message) + '</p>' + btn('close', 'Играть с ботами', 'full'),
      'error',
    )
}
function invite() {
  if (location.protocol === 'file:')
    return dialog(
      modalTitle('Игра по сети') +
        '<p>В этом файле можно играть с ботами. Для комнаты с друзьями откройте <a href="https://poker.jalsan.ru/">poker.jalsan.ru</a>.</p>',
      'offline',
    )
  dialog(modalTitle('Подключение') + '<p>Создаём комнату…</p>', 'connecting')
  notice = ''
  net.connect(
    null,
    profile,
    (code) => {
      mode = 'host'
      link = location.origin + location.pathname + '?rooms=4#room=' + code
      lobby()
    },
    receive,
    drop,
    (message) => {
      mode = 'solo'
      link = ''
      for (const s of room.seats.slice(1)) if (!s.bot) drop(s.id)
      if (room.h) toast(message)
      else {
        lobby()
        modal.insertAdjacentHTML('beforeend', '<p>' + esc(message) + '</p>')
      }
    },
  )
}
function join() {
  const code = location.hash.slice(6)
  dialog(
    modalTitle('Подключение') + '<p>Подключаемся к комнате… Подтверждение ведущего не требуется.</p>',
    'connecting',
  )
  mode = 'guest'
  net.connect(
    code,
    profile,
    (key) => {
      id = key
      if (modal.dataset.key === 'connecting')
        modal.querySelector('p').textContent =
          'Ищем открытое лобби… Вход автоматический. Проверка займёт до 16 секунд.'
    },
    (_, msg) => {
      if (msg.type === 'denied')
        return joinError(
          msg.reason === 'full'
            ? 'Все места заняты. Попросите ведущего убрать бота или увеличить стол.'
            : 'Партия уже идёт. Попросите ведущего открыть лобби.',
        )
      if (msg.type !== 'state') return
      if (!net.validView(msg.room, id, cast.length)) return leave('Ошибка данных комнаты.')
      const old = room
      room = msg.room
      if (room.h && (!old.h || old.h.num !== room.h.num)) {
        modal.close()
        play('deal')
      }
      if (room.h && old.h && room.rev !== old.rev) audioFor(room.h)
      render()
      if (!room.h && (!modal.open || modal.dataset.key !== 'profile')) lobby()
    },
    () => {},
    joinError,
  )
}
function joinError(message) {
  net.end()
  dialog(
    modalTitle('Вход в комнату') +
      '<p>' +
      esc(message) +
      '</p>' +
      btn('joinAgain', 'Повторить вход', 'green full') +
      btn('exit', 'К игре с ботами', 'full'),
    'joinError',
  )
}
function close() {
  const k = modal.dataset.key
  modal.close()
  if (k === 'join' || k === 'connecting' || k === 'joinError') return leave()
  if (!room.h && k !== 'lobby') lobby()
}
modal.oncancel = (e) => {
  e.preventDefault()
  close()
}
modal.onclick = (e) => {
  if (
    e.target === modal &&
    (e.clientX < modal.getBoundingClientRect().left ||
      e.clientX > modal.getBoundingClientRect().right ||
      e.clientY < modal.getBoundingClientRect().top ||
      e.clientY > modal.getBoundingClientRect().bottom)
  )
    close()
}

document.addEventListener('click', async (e) => {
  const button = e.target.closest('button[data-do]')
  if (!button || button.disabled) return
  unlock()
  const a = button.dataset.do
  const key = modal.dataset.key
  if (!['call', 'fold', 'confirm', 'sound'].includes(a)) play('click')
  if (a === 'sound') {
    muted = !muted && volume > 0
    volume = volume || 0.55
    save('volume', volume)
    save('muted', muted)
    play('ready')
    render()
  }
  if (a === 'hints') {
    hints = !hints
    save('hints', hints)
    render()
    if (modal.open && key === 'settings') settings()
  }
  if (a === 'room') roomMenu()
  if (a === 'book') book()
  if (a === 'settings') settings()
  if (a === 'close') close()
  if (a === 'profile') profileMenu()
  if (a.startsWith('pick-')) {
    selection = Number(a.slice(5))
    document
      .querySelectorAll('.heroes button')
      .forEach((b, i) => b.classList.toggle('chosen', selection === i))
    $('#nickname').placeholder = cast[selection].short
  }
  if (a === 'save' || a === 'join') {
    profile = clean({ hero: selection, name: $('#nickname').value })
    save('profile', profile)
    if (a === 'join') return join()
    if (host()) {
      updateProfile(id, profile)
      publish()
    } else net.send({ type: 'profile', profile })
    close()
  }
  if (a === 'fold' || a === 'call') move(id, a)
  if (a === 'raise') raiseMenu()
  if (['min', 'half', 'pot', 'all'].includes(a)) {
    const r = $('#amountRange')
    r.value = {
      min: r.min,
      half: room.h.price + Math.floor(pot(room.h) / 2),
      pot: room.h.price + pot(room.h),
      all: r.max,
    }[a]
    r.oninput()
  }
  if (a === 'confirm') {
    const amount = Number($('#amountRange').value)
    modal.close()
    move(id, 'raise', amount)
  }
  if (a === 'start' && !room.seats.every((p) => p.ready)) return
  if (a === 'skip' || a === 'restart' || a === 'start') start()
  if (a === 'next') start(true)
  if (a === 'askRestart')
    dialog(
      modalTitle('Начать заново?') +
        '<p>Все игроки снова получат по ' +
        room.stack +
        ' фишек. Текущая партия завершится.</p>' +
        btn('restart', 'Новая партия', 'pink full'),
      'restart',
    )
  if (a === 'lobby') {
    room.h = null
    room.seats.forEach((p) => (p.ready = p.bot))
    publish()
    lobby()
  }
  if (a === 'ready') {
    play('ready')
    if (host()) {
      self().ready = !self().ready
      publish()
    } else net.send({ type: 'ready' })
  }
  if (a === 'add' && room.seats.length < room.size) {
    room.seats.push(makeBot(room.seats))
    publish()
  }
  if (a.startsWith('remove-')) {
    room.seats.splice(Number(a.slice(7)), 1)
    publish()
  }
  if (a === 'invite') invite()
  if (a === 'joinAgain') return join()
  if (a === 'exit') {
    if (!host() && self()) {
      net.send({ type: 'leave' })
      await new Promise((r) => setTimeout(r, 100))
    }
    leave()
  }
  if (a === 'copy') {
    try {
      await navigator.clipboard.writeText(link)
      button.textContent = 'Скопировано'
    } catch {
      $('#link').select()
    }
  }
})
if (/^#room=[a-zA-Z0-9_-]{8,100}$/.test(location.hash)) {
  render()
  profileMenu(true)
} else {
  const intro = !read('played', false)
  start(false, intro)
  save('played', true)
}
