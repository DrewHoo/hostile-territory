// "Save image": which image a button hands over, the page link that goes with
// it, the file's name and the credit. The image is the link-preview card the
// share worker draws (workers/share): the board's at share/board.png, a
// coach's at share/coach/<slug>.png. Pure, so the page, the prerender and the
// worker say the same thing.

import { boardQuery } from './board.js'
import { slugOf, CUT, VENUE_PHRASE } from './coach.js'

export const BASE = '/hostile-territory/'
const ORIGIN = 'https://drewhoover.com'
/** the name a credit uses, and the site's own path */
export const CREDIT = 'Hostile Territory'
export const SITE_PATH = 'drewhoover.com/hostile-territory'

const withQuery = (path, q) => (q ? `${path}?${q}` : path)

/** the board's card at this board: "/hostile-territory/share/board.png?venue=home&cut=25" */
export const boardImage = (board) => withQuery(`${BASE}share/board.png`, boardQuery(board))

/** the board's own address at this board, what "Copy link" copies beside its image */
export const boardLink = (board) => withQuery(`${ORIGIN}${BASE}`, boardQuery(board))

/** a coach's cut and venue as his card's query, defaults left out, in the worker's order */
const coachQuery = ({ cut, venue }) =>
  [...(cut !== CUT ? [`cut=${cut}`] : []), ...(venue !== 'road' ? [`venue=${venue}`] : [])].join('&')

/**
 * A coach's card at the board's cut and venue, or null where his card can't say what his row says: away from the road
 * his card draws only Streak King's home and neutral-site games, and a coach with none of those falls back to the road
 * (readVenue in coach.js). `venueGames` is venue-games.json's `coaches`, or null until it has loaded.
 */
export function coachImage(name, { cut, venue }, venueGames) {
  if (venue !== 'road' && !venueGames?.[name]) return null
  return withQuery(`${BASE}share/coach/${slugOf(name)}.png`, coachQuery({ cut, venue }))
}

/** his card's alt text, the worker's og:image:alt for his address too */
export const coachCardAlt = (name, { cut, venue }) => `${name}'s games vs top-${cut} teams ${VENUE_PHRASE[venue]}, as cream and dark squares.`

/** a coach's address at the board's cut and venue, what "Copy link" copies beside his image */
export const coachLink = (name, board) => withQuery(`${ORIGIN}${BASE}coach/${slugOf(name)}/`, coachQuery(board))

/** the saved file's name, from the image's address: "hostile-territory-venue-home-cut-25.png", "hostile-territory-coach-lane-kiffin.png" */
export function fileName(href) {
  const [path, q = ''] = href.split('?')
  const words = path
    .replace(BASE, '')
    .replace(/^share\//, '')
    .replace(/\.png$/, '')
    .replace(/^board$/, '')
  return `${['hostile-territory', words, q].filter(Boolean).join('-').replace(/[^a-z0-9]+/gi, '-')}.png`
}

/** the footer's credit: the page's own path, the coach's where one is open */
export const creditPath = (coach) => (coach ? `${SITE_PATH}/coach/${slugOf(coach)}` : SITE_PATH)
