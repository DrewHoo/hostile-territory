// The board's card, read as markup at the rasterizer boundary (worker.test.ts
// draws the PNGs): its heading and its line are the page's words for the board
// the address names, its rows are the page's first rows in the page's order,
// and a request for it is counted.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import worker from './index.ts';
import { BOARD_CARD_ROWS } from './card.ts';
import * as B from '../../src/board.js';
import { mergeEras, fmtPct } from '../../src/coach.js';
import DATA from '../../src/data/site-data.json';
import EARLY from '../../src/data/site-data-1936.json';
import VG from '../../src/data/venue-games.json';

vi.mock('workers-og', () => ({ ImageResponse: Response }));

const base = 'https://drewhoover.com/hostile-territory';
const ctx = { waitUntil() {} } as unknown as ExecutionContext;
const card = (query = '', env: { NO_REPORT?: string } = { NO_REPORT: '1' }) =>
  worker.fetch(new Request(`${base}/share/board.png${query}`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/130.0' } }), env, ctx);

/** every request the worker made; a school's mark isn't there, so a row draws without one */
let asked: { url: string; body: string | null }[];
let kept: Map<string, Response>;
beforeEach(() => {
  asked = [];
  kept = new Map();
  vi.stubGlobal('fetch', async (input: string | Request, init?: RequestInit) => {
    asked.push({ url: typeof input === 'string' ? input : input.url, body: (init?.body as string) ?? null });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('caches', { default: {
    match: (key: Request) => kept.get(key.url)?.clone(),
    put: (key: Request, res: Response) => void kept.set(key.url, res),
  } });
});
afterEach(() => vi.unstubAllGlobals());

/** the page's rows for a board, from the same files the page loads */
const pageRows = (board: ReturnType<typeof B.readBoard>) =>
  B.boardRows(mergeEras(DATA.coaches, EARLY.coaches), (VG as { coaches: Record<string, unknown> }).coaches, board);

test.each([
  ['the default board', '', 'ROAD GAMES VS THE AP TOP 10', 'current coaches only · 4+ games'],
  ['a venue', '?venue=home', 'HOME GAMES VS THE AP TOP 10', 'current coaches only · 4+ games'],
  ['the top 25', '?cut=25', 'ROAD GAMES VS THE AP TOP 25', 'current coaches only · 4+ games'],
  ['everyone since 1936', '?all=1', 'ROAD GAMES VS THE AP TOP 10', 'every coach since 1936 · 4+ games'],
  ['a minimum, at every venue', '?venue=all&min=10&all=1', 'EVERY GAME VS THE AP TOP 10', 'every coach since 1936 · 10+ games'],
  ['neutral sites, no minimum', '?venue=neutral&min=1', 'NEUTRAL-SITE GAMES VS THE AP TOP 10', 'current coaches only'],
])('the card of %s says that board in the page\'s words, over the page\'s first rows', async (_, query, heading, who) => {
  const res = await card(query);
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/png');
  const html = await res.text();
  const board = B.readBoard(new URLSearchParams(query.slice(1)));
  // the words: the dateline's as the heading, the filters' under it
  expect(B.datelineWords(board).toUpperCase()).toBe(heading);
  expect(B.whoWords(board)).toBe(who);
  expect(html).toContain(`>${heading}<`);
  expect(html).toContain(`>${who}<`);
  // the poster's subtitle, true of no board the site has now
  expect(html).not.toMatch(/1990|head coaches/i);
  if (board.all) expect(html).not.toContain(B.CURRENT_ONLY);
  // the rows: the page's first, in its order, each with his record
  const rows = pageRows(board);
  const top = rows.slice(0, BOARD_CARD_ROWS);
  expect(top.length).toBe(BOARD_CARD_ROWS);
  const at = top.map((c) => html.indexOf(`>${c.n}<`));
  expect(at.every((i) => i > 0)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
  top.forEach((c, i) => {
    const row = html.slice(at[i], at[i + 1] ?? html.indexOf('MORE<'));
    expect(row).toContain(`>${B.recordWords(c)}<`);
    expect(row).toContain(`>${fmtPct(c.pct)}<`);
  });
  if (rows[BOARD_CARD_ROWS]) expect(html).not.toContain(`>${rows[BOARD_CARD_ROWS].n}<`);
  expect(html).toContain(`+${rows.length - top.length} MORE`);
  // the site, its address and the day the data was built, as the dateline's "updated" says it
  expect(html).toContain('>HOSTILE TERRITORY<');
  expect(html).toContain(`>DREWHOOVER.COM/HOSTILE-TERRITORY · UPDATED ${DATA.generated}<`);
});

test('the default board is current coaches only, so nobody on its card has left the game', async () => {
  const html = await (await card()).text();
  const current = new Set(DATA.coaches.filter((c) => c.a).map((c) => c.n));
  for (const c of pageRows(B.DEFAULT_BOARD).slice(0, BOARD_CARD_ROWS)) expect(current.has(c.n)).toBe(true);
  expect(html).toContain(B.CURRENT_ONLY);
});

test('two addresses of one board are one card, drawn once', async () => {
  const first = await (await card('?cut=25&venue=home')).text();
  expect(kept.size).toBe(1);
  const again = await card('?venue=home&cut=25&min=4&utm_source=x');
  expect(await again.text()).toBe(first);
  expect(kept.size).toBe(1);
  // an address that names no board the page has is the default board's card
  expect(await (await card('?venue=away&cut=5')).text()).toBe(await (await card()).text());
});

test('a request for the board card is counted as a share card, with the board as its props', async () => {
  await card('?venue=home&cut=25', {});
  const sent = asked.filter((r) => r.url.startsWith('https://api.mixpanel.com/'));
  expect(sent.length).toBe(1);
  const [{ event, properties }] = JSON.parse(sent[0].body!);
  expect(event).toBe('share card');
  expect(properties).toMatchObject({ site: 'hostile-territory', path: '/share/board.png', venue: 'home', cut: 25, min: 4, all: false, cached: false, agent: 'browser', crawler: null });
  // a local run, and every other test here, reports nothing
  asked = [];
  await card('?venue=home&cut=25');
  expect(asked.filter((r) => r.url.startsWith('https://api.mixpanel.com/'))).toEqual([]);
});

test.each([
  ['image', 'image'],
  ['empty', 'fetch'],
  ['document', 'navigation'],
  [null, 'bare'],
])('a card asked for with Sec-Fetch-Dest %s is counted with how: %s', async (dest, how) => {
  const headers: Record<string, string> = { 'user-agent': 'Mozilla/5.0 Chrome/130.0' };
  if (dest) headers['sec-fetch-dest'] = dest;
  for (const path of ['/share/board.png?venue=home', '/share/coach/lane-kiffin.png?cut=25']) {
    asked = [];
    await worker.fetch(new Request(`${base}${path}`, { headers }), {}, ctx);
    const sent = asked.filter((r) => r.url.startsWith('https://api.mixpanel.com/'));
    expect(sent.length).toBe(1);
    expect(JSON.parse(sent[0].body!)[0].properties.how).toBe(how);
  }
});
