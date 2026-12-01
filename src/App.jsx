import { Fragment, useEffect, useMemo, useState } from 'react'
import DATA from './data/site-data.json'
import LOGO_IDS from './data/team-ids.json'
import { readParam, writeParam, writeCoachPath, readCoachPath } from './urlState.js'
import { slugOf } from './coach.js'
import { VENUES, MINS, DEFAULT_BOARD, readBoard, gamesAt, tally, recordWords, boardRows, VENUE_WORDS, datelineWords, boardSentence, EVERY_COACH, CURRENT_ONLY, minLabel, NO_ROWS, boardCardAlt } from './board.js'
import { kiffinRecord, kiffinSteps, rec } from './kiffin.js'
import { useShare } from './useShare.js'
import { ShareIcon, CoffeeIcon } from './Icons.jsx'
import { Notes, KOFI_URL } from './Notes.jsx'
import { setSubject } from './readNext.js'
import { FindCoach } from './FindCoach.jsx'
import { SaveImage, preloadPreview } from './SaveImageButton.jsx'
import { boardImage, boardLink, coachImage, coachLink, coachCardAlt, creditPath } from './saveImage.js'

const KIFFIN_STEPS = kiffinSteps(DATA)
const KIFFIN_25 = kiffinRecord(DATA, 25)

// site-data game row: [date, school, opponent, opp_rank, result, away_pts,
// home_pts, interim, home_coach|null, overtimes (0 = regulation/unknown),
// receipt_url|null, receipt_quote|null, credit|null, poll|null]
// receipt_url is a Sports-Reference capture (an independent check) or, before
// 1990, 'h:<file>#<season>', the visitor's row on Howell's page (the source).
// poll is [CPA poll id, the host's row in the poll in effect], before 1990.
// A home or neutral-site game (venue-games.json, from College Football Streak
// King's payload) has the same shape with the coach's points first, no
// receipt, and its venue last: 'h' or 'n'.
const [D_DATE, D_SCHOOL, D_OPP, D_RANK, D_RES, D_AP, D_HP, D_INT, D_HC, D_OT, D_URL, D_QUOTE, D_CREDIT, D_POLL, D_VENUE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

// The board's state, its rows and its words are src/board.js, which the share
// worker's card of the board reads too.
/** "at", "vs" or "vs … (neutral)" between his school and the opponent */
const siteWord = (g) => (g[D_VENUE] ? 'vs' : 'at')

// site-data.json holds the 1990+ rows and is all the prerender renders;
// site-data-1936.json (the earlier rows) loads after mount and is merged in
// here, oldest games first.
function mergeEras(modern, early) {
  if (!early) return modern
  const byName = new Map(modern.map((c) => [c.n, c]))
  const merged = modern.map((c) => c)
  for (const e of early) {
    const m = byName.get(e.n)
    const c = m ? { n: e.n, s: [...new Set([...e.s, ...m.s])], a: m.a, g: [...e.g, ...m.g] } : e
    if (m) merged[merged.indexOf(m)] = c
    else merged.push(c)
  }
  return merged
}

const isHowell = (g) => g[D_URL]?.startsWith('h:')
const receiptHref = (g) => (isHowell(g) ? `https://www.jhowell.net/cf/scores/${g[D_URL].slice(2)}` : g[D_URL])
const receiptTitle = (g) => (isHowell(g) ? `Howell's page, the source row (not an independent check): ${g[D_QUOTE]}` : g[D_QUOTE])
const pollHref = (g) => `https://www.collegepollarchive.com/football/ap/seasons.cfm?appollid=${g[D_POLL][0]}`

const logoSrc = (team) => (LOGO_IDS[team] ? `${import.meta.env.BASE_URL}logos/${LOGO_IDS[team]}.png` : null)

const fmtDate = (iso) => {
  const [y, m, d] = iso.split('-')
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${+d}, ${y}`
}

const fmtPct = (p) => (p >= 1 ? '1.000' : p.toFixed(3).replace(/^0/, ''))

// One popover at a time, anchored to the hovered/tapped stamp. Fixed
// positioning, clamped to the viewport, flipped below when near the top.
function GamePopover({ pop, onClose }) {
  useEffect(() => {
    const close = (e) => { if (!e.target.closest?.('.popover') && !e.target.closest?.('.chip')) onClose() }
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    window.addEventListener('scroll', onClose, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', onClose)
    }
  }, [onClose])
  if (!pop) return null
  const { g, coach, rect } = pop
  const W = 264
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - W / 2), window.innerWidth - W - 8)
  const above = rect.top > 150
  const style = above
    ? { left, bottom: window.innerHeight - rect.top + 8 }
    : { left, top: rect.bottom + 8 }
  const ot = g[D_OT] ? ` (${g[D_OT] > 1 ? g[D_OT] : ''}OT)` : ''
  return (
    <div className="popover" style={style} role="tooltip">
      <div className="pop-date mono">{fmtDate(g[D_DATE])}</div>
      <div className="pop-match">{g[D_SCHOOL]} {siteWord(g)} #{g[D_RANK]} {g[D_OPP]}{g[D_VENUE] === 'n' ? ' (neutral)' : ''}</div>
      <div className={`pop-score mono ${g[D_RES] === 'W' ? 'win' : ''}`}>{g[D_RES]} {g[D_AP]}–{g[D_HP]}{ot}</div>
      <div className="pop-coaches">
        <span><i>{g[D_SCHOOL]}:</i> {coach}{g[D_INT] ? ' (interim)' : ''}</span>
        {g[D_HC] ? <span><i>{g[D_OPP]}:</i> {g[D_HC]}</span> : null}
      </div>
      {g[D_CREDIT] ? <div className="pop-credit mono">{g[D_CREDIT]}</div> : null}
    </div>
  )
}

export default function App() {
  const [cut, setCut] = useState(DEFAULT_BOARD.cut) // opponent ranked within this
  const [minGames, setMinGames] = useState(DEFAULT_BOARD.min)
  const [activeOnly, setActiveOnly] = useState(true)
  const [open, setOpen] = useState(null)
  const [pop, setPop] = useState(null)
  const [early, setEarly] = useState(null)
  const [venue, setVenue] = useState(DEFAULT_BOARD.venue)
  const [fromAddress, setFromAddress] = useState(null) // the coach slug the address opened, until his row is found
  const [scrollToOpen, setScrollToOpen] = useState(false)
  const [venueGames, setVenueGames] = useState(null) // venue-games.json, loaded the first time a venue other than the road is picked
  const coaches = useMemo(() => mergeEras(DATA.coaches, early?.coaches), [early])
  const { copied, share } = useShare()

  const showPop = (e, g, coach) => setPop({ g, coach, rect: e.currentTarget.getBoundingClientRect() })
  const chipHandlers = (g, coach) => ({
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') showPop(e, g, coach) },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse') setPop(null) },
    onClick: (e) => e.stopPropagation(),
    onPointerUp: (e) => {
      if (e.pointerType === 'mouse') return
      const rect = e.currentTarget.getBoundingClientRect()
      setPop((p) => (p && p.g === g ? null : { g, coach, rect }))
    },
  })

  useEffect(() => {
    const board = readBoard(new URLSearchParams(window.location.search))
    setCut(board.cut)
    setMinGames(board.min)
    if (board.all) setActiveOnly(false)
    setVenue(board.venue)
    const coach = readCoachPath() ?? (readParam('coach') && slugOf(readParam('coach')))
    if (coach) { setFromAddress(coach); setActiveOnly(false) }
    import('./data/site-data-1936.json').then((m) => setEarly(m.default))
    // the preview's code, once the page has painted, so the first tap on "Save image" shows the image at once
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 1500))
    idle(preloadPreview)
  }, [])

  useEffect(() => {
    if (venue !== 'road' && !venueGames) import('./data/venue-games.json').then((m) => setVenueGames(m.default.coaches))
  }, [venue, venueGames])
  const waiting = venue !== 'road' && !venueGames

  // The address's coach opens once the board is whole (the 1936 file, and the
  // venue's games when it isn't the road), so his row is where it stays, and
  // it scrolls to the top so his record is in view.
  useEffect(() => {
    if (!fromAddress || !early || waiting) return
    const c = coaches.find((c) => slugOf(c.n) === fromAddress)
    if (!c) return
    setFromAddress(null)
    setOpen(c.n)
    setScrollToOpen(true)
    writeCoachPath(slugOf(c.n))
  }, [fromAddress, coaches, early, waiting])
  // after the open row has rendered
  useEffect(() => {
    if (!scrollToOpen || !open) return
    setScrollToOpen(false)
    document.querySelector('.row-btn[aria-expanded="true"]')?.scrollIntoView({ block: 'start' })
  }, [scrollToOpen, open])

  // What to read next is about the coach the reader has open, and his school
  // (the back-bar embed reads it off <html>)
  useEffect(() => {
    // the address's coach, until his row opens: the share worker named him on <html> already
    if (fromAddress && !open) return
    const coach = open ? coaches.find((c) => c.n === open) : null
    setSubject(coach?.n, coach ? coach.s[coach.s.length - 1] : null)
  }, [open, coaches, fromAddress])

  const setAndWrite = (setter, key, value, defaultValue) => {
    setter(value)
    writeParam(key, String(value) === String(defaultValue) ? null : String(value))
  }

  const rows = useMemo(
    () => boardRows(coaches, venueGames, { venue, cut, min: minGames, all: !activeOnly }, open),
    [coaches, cut, minGames, activeOnly, venue, venueGames, open],
  )

  // Highlight every OTHER coach's road game at the same host while a game is
  // hovered or selected. The active coach's own row stays unlit.
  const hlOpp = pop ? pop.g[D_OPP] : null
  const toggleOpen = (name) => {
    const next = open === name ? null : name
    setOpen(next)
    writeCoachPath(next && slugOf(next))
    window.dhAnalytics?.track('coach_open', { coach: name })
  }
  // the search icon's pick: his row opens (it stays whatever the filters say) and scrolls into view
  const findCoach = (name) => {
    setOpen(name)
    setScrollToOpen(true)
    writeCoachPath(slugOf(name))
    window.dhAnalytics?.track('coach_open', { coach: name, from: 'find' })
  }
  // the board on screen, which its "Save image" hands over as the board's card
  const board = { venue, cut, min: minGames, all: !activeOnly }
  // and the open coach's, his card at the board's cut and venue; none where his card would show other games than his
  // row (saveImage.js)
  const openImage = open && coachImage(open, board, venueGames)
  const recordOf = (c) => recordWords(tally(gamesAt(c, venue, venueGames).filter((g) => g[D_RANK] <= cut)))

  // The share text is the page's one sentence, or the open coach's record line.
  const onShare = () => {
    const c = open && coaches.find((c) => c.n === open)
    const r = c && tally(gamesAt(c, venue, venueGames).filter((g) => g[D_RANK] <= cut))
    const where = VENUE_WORDS[venue]
    const text = c
      ? `${c.n} is ${recordWords(r)}${where ? ` ${where}` : ''} against top-${cut} teams`
      : boardSentence({ venue, cut })
    window.dhAnalytics?.track('share', { from: 'dateline', coach: c ? c.n : undefined, cut, venue })
    share(text, window.location.href)
  }

  return (
    <main>
      <div className="dateline">
        <span>{datelineWords({ venue, cut })}<span className="dateline-yrs"> · 1936 – present</span><span className="dateline-upd"> · updated {DATA.generated}</span></span>
        <span className="dateline-acts">
          <FindCoach coaches={coaches} onPick={findCoach} recordOf={recordOf} />
          <a className="ico" href={KOFI_URL} onClick={() => window.dhAnalytics?.track('kofi', { from: 'icons' })} aria-label="Buy me a coffee"><CoffeeIcon /></a>
          <button className="ico" onClick={onShare} aria-label="Share"><ShareIcon /></button>
          {/* the board's card, in the row of icons beside the other way of sharing the page: a centered lead wraps
              unevenly around a button beside it (Drew, 2026-11-30) */}
          <SaveImage
            href={boardImage(board)}
            link={boardLink(board)}
            alt={boardCardAlt(board)}
            props={{ from: 'board', cut, venue, min: minGames, all: !activeOnly }}
          />
          {copied && <span className="toast">copied</span>}
        </span>
      </div>
      <h1>Hostile Territory</h1>
      {/* Pinned to the ESPN factoid that started the site, then his record after each top-10 road game since,
          each struck through on its own, the last one live. The factoid is a top-10 number, so the top-25 cut
          shows Kiffin's live top-25 record alone. */}
      <p className="sub">
        {cut === 10
          ? <>Lane Kiffin is {KIFFIN_STEPS.map((k, i) => (i < KIFFIN_STEPS.length - 1
              ? <Fragment key={i}><s>{rec(k, '–')}</s>{' '}</Fragment>
              : <Fragment key={i}>{rec(k, '–')}</Fragment>))} on the road against top 10 teams.</>
          : <>Lane Kiffin is {KIFFIN_25.w}–{KIFFIN_25.l}{KIFFIN_25.t ? `–${KIFFIN_25.t}` : ''} on the road against top 25 teams.</>}
        {' '}Here's how his record matches up against everyone else.
      </p>

      <h2>{EVERY_COACH}</h2>
      <div className="h2-note">
        {cut === 25 ? 'The AP ranked 20 teams before 1989 (10 in 1961–67), so earlier seasons stop there. ' : ''}
        Tap a game for details or the coach for the full record.
      </div>

      <div className="filters">
        <div className="toggle" role="group" aria-label="Venue">
          {VENUES.map(([k, label]) => (
            <button key={k} className={venue === k ? 'on' : ''} onClick={() => { setAndWrite(setVenue, 'venue', k, DEFAULT_BOARD.venue); window.dhAnalytics?.track('venue', { venue: k }) }}>{label}</button>
          ))}
        </div>
        <div className="toggle" role="group" aria-label="Opponent rank cut">
          <button className={cut === 10 ? 'on' : ''} onClick={() => setAndWrite(setCut, 'cut', 10, DEFAULT_BOARD.cut)}>Top 10</button>
          <button className={cut === 25 ? 'on' : ''} onClick={() => setAndWrite(setCut, 'cut', 25, DEFAULT_BOARD.cut)}>Top 25</button>
        </div>
        <div className="toggle" role="group" aria-label="Minimum games">
          {MINS.map((m) => (
            <button key={m} className={minGames === m ? 'on' : ''} onClick={() => setAndWrite(setMinGames, 'min', m, DEFAULT_BOARD.min)}>{minLabel(m)}</button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={activeOnly} onChange={(e) => { setActiveOnly(e.target.checked); writeParam('all', e.target.checked ? null : '1') }} />
          {CURRENT_ONLY}
        </label>
      </div>

      <div className="board">
        {[rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))].map((col, ci) => (
          <div className="bcol" key={ci}>
        {col.map((c) => (
          <div key={c.n}>
            <button className="row-btn" onClick={() => toggleOpen(c.n)} aria-expanded={open === c.n}>
              <span className="coach-cell">
                <span className="coach">{c.n}</span>
                {c.s.map((sch) =>
                  logoSrc(sch)
                    ? <img key={sch} src={logoSrc(sch)} alt={sch} title={sch} loading="lazy" width="15" height="15" />
                    : <span key={sch} className="school">{sch}</span>
                )}
              </span>
              <span className="dots" aria-label={`${c.w} wins, ${c.l} losses`}>
                {c.games.map((g, i) => (
                  <span
                    key={i}
                    className={`chip ${g[D_RES].toLowerCase()}${hlOpp && c.n !== pop.coach && g[D_OPP] === hlOpp ? ' hl' : ''}`}
                    {...chipHandlers(g, c.n)}
                  >
                    {logoSrc(g[D_OPP])
                      ? <img src={logoSrc(g[D_OPP])} alt="" loading="lazy" width="18" height="18" />
                      : g[D_RES]}
                  </span>
                ))}
              </span>
              <span className="rec">
                {recordWords(c)}
                <span className="pct">{fmtPct(c.pct)}</span>
              </span>
            </button>
            {open === c.n && (
              <div className="detail">
                {/* at the right, level with his first game */}
                {openImage && (
                  <SaveImage
                    href={openImage}
                    link={coachLink(c.n, board)}
                    alt={coachCardAlt(c.n, board)}
                    props={{ from: 'row', coach: c.n, cut, venue }}
                  />
                )}
                <div className="log">
                  {c.games.map((g, i) => (
                    <div key={i} className="log-row">
                      <span className="d">
                        {g[D_URL]
                          ? <a href={receiptHref(g)} className={isHowell(g) ? 'src' : null} target="_blank" rel="noopener" title={receiptTitle(g)}>{fmtDate(g[D_DATE])}</a>
                          : fmtDate(g[D_DATE])}
                      </span>
                      <span className="m">
                        <b>{g[D_SCHOOL]}</b> {siteWord(g)} {g[D_POLL]
                          ? <a href={pollHref(g)} className="poll" target="_blank" rel="noopener" title={`AP poll in effect at kickoff: ${g[D_POLL][1]}`}>#{g[D_RANK]}</a>
                          : `#${g[D_RANK]}`} <b>{g[D_OPP]}</b>
                        {g[D_VENUE] === 'n' ? <span className="int"> · neutral site</span> : null}
                        {g[D_INT] ? <span className="int"> · interim</span> : null}
                        {g[D_CREDIT] ? <span className="credit"> · {g[D_CREDIT]}</span> : null}
                      </span>
                      <span className={`sc ${g[D_RES] === 'W' ? 'w' : ''}`}>{g[D_RES]} {g[D_AP]}–{g[D_HP]}{g[D_OT] ? ` (${g[D_OT] > 1 ? g[D_OT] : ''}OT)` : ''}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
          </div>
        ))}
        {waiting && <p className="h2-note">Reading every home and neutral-site game…</p>}
        {!waiting && !rows.length && <p className="h2-note">{NO_ROWS}</p>}
      </div>
      <div className="legend">
        <span><span className="chip w">W</span> Win</span>
        <span><span className="chip l">L</span> Loss</span>
        <span><span className="chip t">T</span> Tie</span>
        <span className="legend-note">each mark is the host team</span>
      </div>

      <Notes creditPath={creditPath(open)} />
      <GamePopover pop={pop} onClose={() => setPop(null)} />
    </main>
  )
}
