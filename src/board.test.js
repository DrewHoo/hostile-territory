// The board's state, rows and words (board.js), which the page and the share
// worker's card both read.
import { expect, test } from 'vitest'
import { DEFAULT_BOARD, VENUES, CUTS, MINS, readBoard, boardQuery, boardRows, recordWords, datelineWords, boardSentence, whoWords } from './board.js'

const read = (query) => readBoard(new URLSearchParams(query))

test('an address says its board, and anything it leaves out or says wrong is the default', () => {
  expect(read('')).toEqual(DEFAULT_BOARD)
  expect(DEFAULT_BOARD).toEqual({ venue: 'road', cut: 10, min: 4, all: false })
  expect(read('venue=neutral&cut=25&min=1&all=1')).toEqual({ venue: 'neutral', cut: 25, min: 1, all: true })
  // the board has no top-5 cut (a coach's card does), no minimum of 3, and `all` is 1 or nothing
  expect(read('venue=away&cut=5&min=3&all=true&utm_source=x')).toEqual(DEFAULT_BOARD)
})

test("a board's query string leaves the defaults out, in one order, and reads back as the same board", () => {
  expect(boardQuery(DEFAULT_BOARD)).toBe('')
  expect(boardQuery(read('all=1&min=10&cut=25&venue=home'))).toBe('venue=home&cut=25&min=10&all=1')
  for (const [venue] of VENUES) for (const cut of CUTS) for (const min of MINS) for (const all of [false, true]) {
    const board = { venue, cut, min, all }
    expect(read(boardQuery(board))).toEqual(board)
  }
})

// Each board in the page's words: the dateline (the card's heading), who is on
// it (the card's line) and the page's sentence (its share text, a shared link's title).
test.each([
  ['', 'Road games vs the AP Top 10', 'current coaches only · 4+ games', "Every coach's true road record vs the AP top 10 since 1936"],
  ['venue=home', 'Home games vs the AP Top 10', 'current coaches only · 4+ games', "Every coach's record at home vs the AP top 10 since 1936"],
  ['venue=neutral&min=10', 'Neutral-site games vs the AP Top 10', 'current coaches only · 10+ games', "Every coach's record at neutral sites vs the AP top 10 since 1936"],
  ['cut=25', 'Road games vs the AP Top 25', 'current coaches only · 4+ games', "Every coach's true road record vs the AP top 25 since 1936"],
  ['all=1', 'Road games vs the AP Top 10', 'every coach since 1936 · 4+ games', "Every coach's true road record vs the AP top 10 since 1936"],
  ['venue=all&cut=25&min=1&all=1', 'Every game vs the AP Top 25', 'every coach since 1936', "Every coach's record vs the AP top 25 since 1936"],
  ['min=1', 'Road games vs the AP Top 10', 'current coaches only', "Every coach's true road record vs the AP top 10 since 1936"],
])('the words of the board at "?%s"', (query, dateline, who, sentence) => {
  const board = read(query)
  expect(datelineWords(board)).toBe(dateline)
  expect(whoWords(board)).toBe(who)
  expect(boardSentence(board)).toBe(sentence)
})

// a site-data game row, as far as the board reads it: [date, school, opponent, the opponent's rank, result]
const game = (date, rank, res) => [date, 'State', 'Tech', rank, res]
const coach = (n, a, results, rank = 5) => ({ n, s: ['State'], a, g: [...results].map((res, i) => game(`20${10 + i}-10-01`, rank, res)) })
const COACHES = [
  coach('Two And Two', true, 'WWLL'),
  coach('Retired Great', false, 'WWWWL'),
  coach('Three And One', true, 'WLWW'),
  coach('Also Two And Two', true, 'LLWW'),
  coach('Six And Two', true, 'WWWLWWLW'),
  coach('One Game', true, 'W'),
  coach('Top 25 Only', true, 'WWWW', 20),
  coach('A Tie', true, 'WWLT'),
]
const names = (board, open) => boardRows(COACHES, null, { ...DEFAULT_BOARD, ...board }, open).map((c) => c.n)

test('the board ranks by percentage, then more wins, then fewer losses, then the name', () => {
  // .750 twice, six wins over three; then .625; then .500 twice, by name
  expect(names({})).toEqual(['Six And Two', 'Three And One', 'A Tie', 'Also Two And Two', 'Two And Two'])
  expect(recordWords(boardRows(COACHES, null, DEFAULT_BOARD).find((c) => c.n === 'A Tie'))).toBe('2–1–1')
})

test('the board holds current coaches with the minimum of games against the cut, unless the address says otherwise', () => {
  expect(names({ all: true })[0]).toBe('Retired Great')
  expect(names({ min: 1 })[0]).toBe('One Game')
  expect(names({ min: 10 })).toEqual([])
  expect(names({ cut: 25 })[0]).toBe('Top 25 Only')
  // the open coach's row stays whatever the filters say
  expect(names({}, 'Retired Great')[0]).toBe('Retired Great')
  expect(names({ min: 10 }, 'One Game')).toEqual(['One Game'])
})

test("another venue's games come from venue-games.json, and every venue is all three in date order", () => {
  const extra = { 'Two And Two': { h: [game('2009-09-01', 3, 'W'), game('2011-09-15', 3, 'W')], n: [game('2030-01-01', 1, 'L')] } }
  const row = (venue) => boardRows(COACHES, extra, { ...DEFAULT_BOARD, venue, min: 1 }).find((c) => c.n === 'Two And Two')
  expect(recordWords(row('home'))).toBe('2–0')
  expect(recordWords(row('neutral'))).toBe('0–1')
  expect(recordWords(row('all'))).toBe('4–3')
  expect(row('all').games.map((g) => g[0])).toEqual(['2009-09-01', '2010-10-01', '2011-09-15', '2011-10-01', '2012-10-01', '2013-10-01', '2030-01-01'])
  // a coach with no games there isn't on that board
  expect(boardRows(COACHES, extra, { ...DEFAULT_BOARD, venue: 'home', min: 1 }).map((c) => c.n)).toEqual(['Two And Two'])
})
