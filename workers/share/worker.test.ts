// The worker as it runs: in workerd, through wrangler, in front of a page that
// carries the prerender's head. It draws real PNGs and rewrites a real head,
// which the Node tests beside this one can't (no HTMLRewriter, no resvg).
// Nothing leaves the machine: the origin is a server this file starts, and
// NO_REPORT keeps every event from Mixpanel.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { unstable_dev, type Unstable_DevWorker } from 'wrangler';
import config from '../../site.config.js';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import App from '../../src/App.jsx';

const BASE = '/hostile-territory';
const SITE = `https://drewhoover.com${BASE}/`;
// the tags scripts/prerender.mjs writes, from the same site.config.js
const PAGE = `<!doctype html><html lang="en"><head>
<title>${config.title}</title>
<link rel="canonical" href="${SITE}" />
<meta property="og:title" content="${config.title}" />
<meta property="og:url" content="${SITE}" />
<meta property="og:image" content="${SITE}${config.ogImage}" />
<meta property="og:image:width" content="${config.ogImageWidth}" />
<meta property="og:image:height" content="${config.ogImageHeight}" />
<meta property="og:image:alt" content="${config.ogImageAlt}" />
<meta name="twitter:title" content="${config.title}" />
<meta name="twitter:image" content="${SITE}${config.ogImage}" />
</head><body><div id="root">${renderToString(createElement(App))}</div></body></html>`;

let pages: Server;
let origin: string;
let worker: Unstable_DevWorker;

beforeAll(async () => {
  process.env.WRANGLER_SEND_METRICS = 'false'; // wrangler's own usage report
  // GitHub Pages, as far as the worker can tell: the one page, and no file for anything else (a school's mark included)
  pages = createServer((req, res) => {
    if (new URL(req.url!, 'http://x').pathname !== `${BASE}/`) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE);
  });
  await new Promise<void>((done) => pages.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${(pages.address() as AddressInfo).port}`;
  worker = await unstable_dev('workers/share/index.ts', {
    config: 'workers/share/wrangler.jsonc',
    local: true,
    persist: false, // no card kept from an earlier run
    vars: { ORIGIN: origin, NO_REPORT: '1' },
    logLevel: 'error',
    experimental: { disableExperimentalWarning: true },
  });
}, 120_000);

afterAll(async () => {
  await worker?.stop();
  await new Promise((done) => pages?.close(done));
});

const meta = (html: string, name: string) =>
  new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1].replace(/&amp;/g, '&');

/** a PNG's width and height, from its IHDR */
function sizeOf(png: ArrayBuffer): [number, number] {
  const v = new DataView(png);
  expect(v.getUint32(0)).toBe(0x89504e47);
  return [v.getUint32(16), v.getUint32(20)];
}

test.each([
  ['the default board', ''],
  ['a venue', '?venue=home'],
  ['the top 25', '?cut=25'],
  ['everyone since 1936', '?all=1'],
  ['a minimum, at every venue', '?venue=all&min=10&all=1'],
])('the board card of %s is a 1200 by 630 PNG', async (_, query) => {
  const res = await worker.fetch(`${BASE}/share/board.png${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/png');
  expect(sizeOf(await res.arrayBuffer())).toEqual([1200, 630]);
});

test('a board away from its default names its own card and its own sentence', async () => {
  const html = await (await worker.fetch(`${BASE}/?utm_source=x&cut=25&venue=home`)).text();
  const card = `${origin}${BASE}/share/board.png?venue=home&cut=25`;
  expect(meta(html, 'og:image')).toBe(card);
  expect(meta(html, 'twitter:image')).toBe(card);
  expect(meta(html, 'og:image:width')).toBe('1200');
  expect(meta(html, 'og:image:height')).toBe('630');
  expect(meta(html, 'og:title')).toBe("Every coach's record at home vs the AP top 25 since 1936");
  expect(meta(html, 'twitter:title')).toBe("Every coach's record at home vs the AP top 25 since 1936");
  expect(meta(html, 'og:url')).toBe(`${SITE}?venue=home&cut=25`);
  expect(meta(html, 'og:image:alt')).toContain('Home games vs the AP Top 25, current coaches only · 4+ games');
  // the page is still the board's, for a search engine
  expect(html).toContain(`<link rel="canonical" href="${SITE}" />`);
  expect(html).toContain(`<title>${config.title}</title>`);
});

test("the default board's head is the prerender's, and it names the card", async () => {
  expect(config.ogImage).toBe('share/board.png');
  expect([config.ogImageWidth, config.ogImageHeight]).toEqual([1200, 630]);
  for (const query of ['', '?utm_source=x', '?venue=nowhere&cut=5&min=3']) {
    expect(await (await worker.fetch(`${BASE}/${query}`)).text()).toBe(PAGE);
  }
});

test("a coach's address keeps his card, whatever board it is on", async () => {
  const html = await (await worker.fetch(`${BASE}/coach/lane-kiffin/?cut=25&venue=all&min=10`)).text();
  expect(meta(html, 'og:image')).toBe(`${origin}${BASE}/share/coach/lane-kiffin.png?cut=25&venue=all`);
  expect(meta(html, 'og:title')).toBe("Lane Kiffin's record at every venue vs top-25 teams");
  const card = await worker.fetch(`${BASE}/share/coach/lane-kiffin.png?cut=25&venue=all`);
  expect(card.headers.get('content-type')).toBe('image/png');
  expect(sizeOf(await card.arrayBuffer())).toEqual([1200, 630]);
});

/** the board's "Save image" and the footer's credit, as text a reader with no script gets */
const button = (html: string) => /<span class="dateline-acts">[\s\S]*?<a class="save-image" href="([^"]*)" download="([^"]*)"/.exec(html)?.slice(1).map((v) => v.replace(/&amp;/g, '&'));
const credit = (html: string) => /<span class="credit-path">([^<]*)<\/span>/.exec(html)?.[1];

test("a board away from its default has its button on that board's card", async () => {
  const html = await (await worker.fetch(`${BASE}/?utm_source=x&cut=25&venue=home`)).text();
  expect(button(html)).toEqual([`${BASE}/share/board.png?venue=home&cut=25`, 'hostile-territory-venue-home-cut-25.png']);
  expect(credit(html)).toBe('drewhoover.com/hostile-territory');
});

test("a coach's address credits his path, and its board button is every coach's board, as the page opens it", async () => {
  const html = await (await worker.fetch(`${BASE}/coach/lane-kiffin/?cut=25&venue=all`)).text();
  expect(credit(html)).toBe('drewhoover.com/hostile-territory/coach/lane-kiffin');
  expect(button(html)).toEqual([`${BASE}/share/board.png?venue=all&cut=25&all=1`, 'hostile-territory-venue-all-cut-25-all-1.png']);
  expect(meta(html, 'og:image:alt')).toBe("Lane Kiffin's games vs top-25 teams at every venue, as cream and dark squares.");
});
