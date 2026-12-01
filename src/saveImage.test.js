// "Save image": the image each button hands over, the link and the credit that go with it, and the button and the
// footer's line as the prerender writes them (the share worker's rewrite of them is in workers/share/worker.test.ts).
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import App from './App.jsx'
import VG from './data/venue-games.json'
import { DEFAULT_BOARD } from './board.js'
import { boardImage, boardLink, coachImage, coachLink, fileName, creditPath } from './saveImage.js'

const venueGames = VG.coaches

test("the board's button hands over the card of the board on screen, and its link is that board's address", () => {
  expect(boardImage(DEFAULT_BOARD)).toBe('/hostile-territory/share/board.png')
  expect(boardLink(DEFAULT_BOARD)).toBe('https://drewhoover.com/hostile-territory/')
  const board = { venue: 'home', cut: 25, min: 10, all: true }
  expect(boardImage(board)).toBe('/hostile-territory/share/board.png?venue=home&cut=25&min=10&all=1')
  expect(boardLink(board)).toBe('https://drewhoover.com/hostile-territory/?venue=home&cut=25&min=10&all=1')
})

test("an open row's button carries the row: his card at the board's cut and venue, and his address", () => {
  expect(coachImage('Lane Kiffin', DEFAULT_BOARD, null)).toBe('/hostile-territory/share/coach/lane-kiffin.png')
  const board = { venue: 'all', cut: 25, min: 1, all: true }
  expect(coachImage('Lane Kiffin', board, venueGames)).toBe('/hostile-territory/share/coach/lane-kiffin.png?cut=25&venue=all')
  // the minimum and who's on the board aren't his card's
  expect(coachLink('Lane Kiffin', board)).toBe('https://drewhoover.com/hostile-territory/coach/lane-kiffin/?cut=25&venue=all')
  expect(coachImage("Bill O'Brien", DEFAULT_BOARD, null)).toBe('/hostile-territory/share/coach/bill-obrien.png')
})

test('a row whose card would show other games than the row has no button', () => {
  // away from the road his card draws Streak King's home and neutral-site games, and a coach with none of them gets
  // his road card (readVenue in coach.js), so the image wouldn't say what the row says
  const nobody = 'Paul Amen'
  expect(venueGames[nobody]).toBeUndefined()
  expect(coachImage(nobody, { venue: 'home', cut: 10 }, venueGames)).toBeNull()
  expect(coachImage(nobody, { venue: 'road', cut: 10 }, venueGames)).not.toBeNull()
  // and none until the home and neutral-site games have loaded
  expect(coachImage('Lane Kiffin', { venue: 'neutral', cut: 10 }, null)).toBeNull()
})

test("a saved file is named for its image's page", () => {
  expect(fileName('/hostile-territory/share/board.png')).toBe('hostile-territory.png')
  expect(fileName('/hostile-territory/share/board.png?venue=home&cut=25')).toBe('hostile-territory-venue-home-cut-25.png')
  expect(fileName('/hostile-territory/share/coach/lane-kiffin.png?cut=25&venue=all')).toBe('hostile-territory-coach-lane-kiffin-cut-25-venue-all.png')
})

test("the footer credits the page's own path", () => {
  expect(creditPath(null)).toBe('drewhoover.com/hostile-territory')
  expect(creditPath('Lane Kiffin')).toBe('drewhoover.com/hostile-territory/coach/lane-kiffin')
})

// what a reader with no script, and an assistant reading the HTML, gets
const html = renderToString(createElement(App))

// Drew, 2026-11-30: on a site whose lead is centered, the button is in the row of icons, never beside the lead
test("the prerendered board has its button as a plain link to its card, in the dateline's row of icons", () => {
  const icons = /<span class="dateline-acts">([\s\S]*?)<\/span><\/div>/.exec(html)?.[1]
  expect(icons).toMatch(/aria-label="Share">[\s\S]*<a class="save-image" href="\/hostile-territory\/share\/board\.png" download="hostile-territory\.png"[^>]*>/)
  expect(icons).toMatch(/<svg[^>]*>[\s\S]*<\/svg>Save image<\/a>/)
  // the lead is the sentence alone again
  const sub = /<p class="sub">([\s\S]*?)<\/p>/.exec(html)?.[1]
  expect(sub).toMatch(/^Lane Kiffin is/)
  expect(sub).not.toContain('save-image')
  // no row is open in the HTML, so there's one button, and the word "board" is never on it
  expect(html.match(/class="save-image/g)).toHaveLength(1)
  expect(/<a class="save-image[^>]*>([\s\S]*?)<\/a>/.exec(html)[1]).not.toMatch(/board/i)
})

test("the prerendered footer says how to credit a number, with the page's path", () => {
  const credit = /<div class="credit">([\s\S]*?)<\/div>/.exec(html)?.[1].replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '')
  expect(credit).toBe('Using a number from this page? Credit it as “Source: Hostile Territory, drewhoover.com/hostile-territory”.')
})
