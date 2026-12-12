import { suit, ranks } from './engine.js'
export const cast = [
  {
    id: 'jotaro',
    name: 'Джотаро Куджо',
    short: 'Джотаро',
    lines: [
      'Яре-яре дазе…',
      'Проверим твою выдержку.',
      'Ставлю на кон душу своей матери!',
      'Ора-ора-ора!',
    ],
  },
  {
    id: 'kylian',
    name: 'Килиан Мбаппе',
    short: 'Мбаппе',
    lines: ['Пас. Играем дальше.', 'Набираю скорость!', 'Всё на один удар!', 'Гол в девятку!'],
  },
  {
    id: 'oxxy',
    name: 'Оксимирон',
    short: 'Оксимирон',
    lines: [
      'Уйду в подполье.',
      'Пора поднять планку.',
      'Этот раунд решит всё!',
      'Я забираю этот раунд.',
    ],
  },
  {
    id: 'slava',
    name: 'Слава КПСС',
    short: 'Слава КПСС',
    lines: ['Ладно, мимо.', 'А вот и панч!', 'Ва-банк, господа!', 'Слава победителю!'],
  },
]
const sprite = (name) => window.offlineSprites?.[name] ?? 'assets/' + name + '.png'
export const face = (hero) =>
  '<img class="face" alt="' + cast[hero].name + '" src="' + sprite(cast[hero].id) + '">'
const shapes = {
  sound:
    'M1 6h3V5h2V3h2V2h1v12H8v-1H6v-2H4v-1H1z M11 5h1v1h1v4h-1v1h-1zM13 2h1v1h1v2h1v6h-1v2h-1v1h-1v-3h1V5h-1z',
  mute: 'M1 6h3V5h2V3h2V2h1v12H8v-1H6v-2H4v-1H1z M10 5h2v1h2V5h2v2h-2v2h2v2h-2v-1h-2v1h-2V9h2V7h-2z',
  settings:
    'M6 0h4v2h2V1h2v1h1v2h-1v2h2v4h-2v2h1v2h-1v1h-2v-1h-2v2H6v-2H4v1H2v-1H1v-2h1v-2H0V6h2V4H1V2h1V1h2v1h2zM6 5v1H5v4h1v1h4v-1h1V6h-1V5z',
  group:
    'M4 2h4v1h1v4H8v1H4V7H3V3h1zM2 9h8v1h1v1h1v3H0v-3h1v-1h1zM10 3h3v1h1v3h-1v1h-3V7h1V4h-1zM12 9h2v1h1v1h1v3h-3v-3h-1z',
  book: 'M0 2h6v1h1v1h2V3h1V2h6v11h-6v1H9v1H7v-1H6v-1H0zM2 4v7h4v1h1V6H6V4zM14 4h-4v2H9v6h1v-1h4z',
  bulb: 'M5 0h6v1h2v2h1v5h-1v1h-1v2h-1v1H5v-1H4V9H3V8H2V3h1V1h2zM5 3v1H4v3h1v1h1V5h1V3zM5 13h6v2h-1v1H6v-1H5z',
  edit: 'M12 0h1v1h1v1h1v1h1v1l-2 2-4-4zM9 3l4 4-8 8H1v-4z',
  x: 'M2 3h1V2h1l4 4 4-4h1v1h1v1l-4 4 4 4v1h-1v1h-1l-4-4-4 4H3v-1H2v-1l4-4-4-4z',
  check: 'M0 8l2-2 4 4 8-8 2 2L6 14z',
  up: 'M1 8l7-7 7 7-2 2-3-3v8H6V7l-3 3z',
  play: 'M3 1h2v1h2v1h2v2h2v1h2v1h2v2h-2v1h-2v1H9v2H7v1H5v1H3z',
  plus: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5z',
}
export function icon(name) {
  return (
    '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' +
    shapes[name] +
    '"/></svg>'
  )
}
export const chips =
  '<svg class="chips" viewBox="0 0 18 16" aria-hidden="true"><path fill="#9d471e" d="M1 7h3V3h12v10h-3v2H1z"/><path fill="#ffc33e" d="M2 8h10v1H2zm0 3h10v1H2zm0 3h10v1H2zM5 3h11v2H5zm9 3h2v2h-2zm0 3h2v2h-2z"/><path fill="#fff19a" d="M6 2h9v1H6zM3 7h8v1H3zm0 1h2v1H3zm0 3h2v1H3zm0 3h2v1H3z"/></svg>'
export const money = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const escapeText = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function card(c, highlight = false) {
  if (c == null) return '<div class="slot"></div>'
  const value = ranks[c % 13].replace('T', '10'),
    s = suit(c)
  return (
    '<div class="card ' +
    (s % 2 ? 'red ' : '') +
    (highlight ? 'hit' : '') +
    '" aria-label="' +
    value +
    ' ' +
    ['пики', 'червы', 'трефы', 'бубны'][s] +
    '"><b>' +
    value +
    '</b><img alt="" src="' +
    sprite('s' + s) +
    '"><i>' +
    value +
    '</i></div>'
  )
}
let context
export function unlock() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume()
}
const notes = {
  click: [560, 780],
  deal: [300, 450, 600],
  fold: [290, 145],
  check: [190, 185],
  chip: [1050, 1580, 1290],
  all: [220, 330, 440, 554, 660, 880],
  win: [392, 494, 587, 784, 988, 1175],
  loss: [330, 294, 220],
  turn: [650, 975],
  ready: [784, 1046, 1318],
}
export function sound(k, volume) {
  if (!context || !volume) return
  const gap = ['win', 'loss', 'all', 'ready'].includes(k) ? 0.09 : k === 'click' ? 0.025 : 0.055
  notes[k].forEach((freq, i) => {
    const start = context.currentTime + i * gap,
      osc = context.createOscillator(),
      gain = context.createGain()
    osc.type = ['chip', 'turn'].includes(k) ? 'sine' : k === 'check' ? 'triangle' : 'square'
    osc.frequency.value = freq
    if (['fold', 'deal', 'check'].includes(k))
      osc.frequency.exponentialRampToValueAtTime(freq * 0.34, start + 0.045)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(volume * (osc.type === 'square' ? 0.052 : 0.14), start + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + gap * 1.9)
    osc.connect(gain).connect(context.destination)
    osc.start(start)
    osc.stop(start + gap * 2)
  })
}
