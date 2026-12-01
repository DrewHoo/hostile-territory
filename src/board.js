// The board: what an address says about it, its rows in order, and its words.
// One module for the page (App.jsx) and for the share worker's card of the
// board (workers/share), so a link's preview shows the rows and the title the
// page shows at that address. Pure: no window, no React.

import { D } from './coach.js'

// ---- the state: a venue, an opponent cut, a minimum of games, and who ----

/** the venue word and its button; the board is road games unless the reader picks another */
export const VENUES = [
  ['road', 'Road'],
  ['home', 'Home'],
  ['neutral', 'Neutral site'],
  ['all', 'All'],
]
/** the opponent's AP rank: within the top 10, or the top 25 */
export const CUTS = [10, 25]
/** the fewest games a coach needs to be on the board */
export const MINS = [1, 4, 10]
/** the board nobody has touched: `all` is everyone since 1936, where the default is current coaches only */
export const DEFAULT_BOARD = { venue: 'road', cut: 10, min: 4, all: false }

/** the board an address names (?venue=&cut=&min=&all=1); anything it leaves out, or says wrong, is the default */
export function readBoard(params) {
  const venue = params.get('venue')
  const min = params.get('min')
  return {
    venue: VENUES.some(([k]) => k === venue) ? venue : DEFAULT_BOARD.venue,
    cut: params.get('cut') === '25' ? 25 : DEFAULT_BOARD.cut,
    min: MINS.map(String).includes(min) ? +min : DEFAULT_BOARD.min,
    all: params.get('all') === '1',
  }
}

/** its query string, defaults left out, always in this order: "venue=home&cut=25", or '' for the default board */
export function boardQuery({ venue, cut, min, all }) {
  return [
    ...(venue !== DEFAULT_BOARD.venue ? [`venue=${venue}`] : []),
    ...(cut !== DEFAULT_BOARD.cut ? [`cut=${cut}`] : []),
    ...(min !== DEFAULT_BOARD.min ? [`min=${min}`] : []),
    ...(all ? ['all=1'] : []),
  ].join('&')
}

// ---- the rows ----

/** a coach's games at a venue: his road games are the board's own; the rest are venue-games.json's (`extra`, by coach name) */
export function gamesAt(c, venue, extra) {
  if (venue === 'road') return c.g
  const v = extra?.[c.n]
  if (venue === 'home') return v?.h ?? []
  if (venue === 'neutral') return v?.n ?? []
  return [...c.g, ...(v?.h ?? []), ...(v?.n ?? [])].sort((a, b) => (a[D.DATE] < b[D.DATE] ? -1 : a[D.DATE] > b[D.DATE] ? 1 : 0))
}

export function tally(games) {
  let w = 0, l = 0, t = 0
  for (const g of games) g[D.RES] === 'W' ? w++ : g[D.RES] === 'L' ? l++ : t++
  return { w, l, t, gp: games.length, pct: games.length ? (w + t / 2) / games.length : 0 }
}

/** "4–1", "2–3–1": a row's record, as the board prints it */
export const recordWords = ({ w, l, t }) => `${w}–${l}${t ? `–${t}` : ''}`

/**
 * The board's rows, in its order: the best percentage first, then more wins,
 * fewer losses, the name. Each is the coach with his `games` in the view and
 * their tally.
 * @param coaches every merged coach ({ n, s, a, g })
 * @param venueGames venue-games.json's `coaches`, or null while the board is road games
 * @param open a coach's name: his row stays whatever the filters say, so his address never lands on an empty board
 */
export function boardRows(coaches, venueGames, { venue, cut, min, all }, open = null) {
  return coaches
    .map((c) => {
      const games = gamesAt(c, venue, venueGames).filter((g) => g[D.RANK] <= cut)
      return { ...c, games, ...tally(games) }
    })
    .filter((c) => c.n === open || c.gp >= Math.max(min, 1))
    .filter((c) => c.n === open || all || c.a)
    .sort((a, b) => b.pct - a.pct || b.w - a.w || a.l - b.l || a.n.localeCompare(b.n))
}

// ---- the words ----

const DATELINE = { road: 'Road games', home: 'Home games', neutral: 'Neutral-site games', all: 'Every game' }
export const VENUE_WORDS = { road: 'on the road', home: 'at home', neutral: 'at neutral sites', all: '' }

/** the dateline's first words, and the card's heading: "Road games vs the AP Top 10" */
export const datelineWords = ({ venue, cut }) => `${DATELINE[venue]} vs the AP Top ${cut}`

/** the page's one sentence: its share text, and a shared board link's title */
export function boardSentence({ venue, cut }) {
  const where = VENUE_WORDS[venue]
  return venue === 'road'
    ? `Every coach's true road record vs the AP top ${cut} since 1936`
    : `Every coach's record${where ? ` ${where}` : ''} vs the AP top ${cut} since 1936`
}

/** the heading over the board */
export const EVERY_COACH = 'Every coach since 1936'
/** the checkbox that keeps the board to coaches who have a job today */
export const CURRENT_ONLY = 'current coaches only'
/** a minimum's button: "all", "4+ games" */
export const minLabel = (m) => (m === 1 ? 'all' : `${m}+ games`)
/** what the board says when the filters leave nobody */
export const NO_ROWS = 'No coaches match — loosen the filters.'

/** who is on the board, in the filters' words, for the card's line: "current coaches only · 4+ games", "every coach since 1936" */
export function whoWords({ min, all }) {
  const who = all ? EVERY_COACH[0].toLowerCase() + EVERY_COACH.slice(1) : CURRENT_ONLY
  return min > 1 ? `${who} · ${minLabel(min)}` : who
}

/** the board card's alt text: "The top of Hostile Territory's board: Road games vs the AP Top 10, current coaches only · 4+ games, each coach's games as cream and dark squares." */
export const boardCardAlt = (board) =>
  `The top of Hostile Territory's board: ${datelineWords(board)}, ${whoWords(board)}, each coach's games as cream and dark squares.`
