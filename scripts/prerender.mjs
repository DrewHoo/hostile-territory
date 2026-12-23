// Runs after `vite build`. Bakes the rendered app into dist/index.html and
// writes the <head> from site.config.js.
//
// Without this the deployed page is `<div id="root"></div>` and every word on
// it exists only after React runs. Google usually renders JS in a deferred
// second pass; Bing, DuckDuckGo, social unfurlers, and the LLM crawlers
// largely don't. Prerendering makes the content plain HTML.
import { createServer } from 'vite'
import { renderToString } from 'react-dom/server'
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import config from '../site.config.js'
import pkg from '../package.json' with { type: 'json' }
import DATA from '../src/data/site-data.json' with { type: 'json' }
import EARLY from '../src/data/site-data-1936.json' with { type: 'json' }
import VENUES from '../src/data/venue-games.json' with { type: 'json' }
import { llmsText } from './lib/llms.mjs'
import { writeSitemap, coachPages } from './lib/sitemap.mjs'
import { mergeEras } from '../src/coach.js'
import { readNextLinks, bakeReadNext, READ_NEXT_ORIGIN } from './lib/readNext.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SLUG = pkg.name
const ORIGIN = `https://${config.domain}`
const SITE = `${ORIGIN}/${SLUG}/`
const OUT = path.join(ROOT, 'dist/index.html')

if (config.domain === 'example.com') {
  console.warn('prerender: site.config.js still says example.com; the canonical and OG URLs will be wrong until you set your domain')
}

const vite = await createServer({
  root: ROOT,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'warn',
})
const { default: App } = await vite.ssrLoadModule('/src/App.jsx')
// What to read next, baked: the sport's list (scripts/lib/readNext.mjs); a coach's address is this page too, so it gets the same
const { setBaked } = await vite.ssrLoadModule('/src/readNext.js')
const readNext = bakeReadNext(await readNextLinks('/cfb/links.json', SLUG))
console.log(`read next: ${readNext.length} baked from ${READ_NEXT_ORIGIN}/cfb/links.json`)
setBaked(readNext)
const appHtml = renderToString(React.createElement(App))
await vite.close()

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Add page-specific structured data here (an ItemList of the rows, a Dataset,
// a TheaterEvent) generated from the same data the page renders, so it can't
// drift from what is on screen.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': SITE,
      url: SITE,
      name: config.title,
      description: config.description,
      isPartOf: { '@type': 'WebSite', url: `${ORIGIN}/`, name: config.domain },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: config.domain, item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: config.title, item: SITE },
      ],
    },
  ],
}

const head = `
    <meta name="description" content="${esc(config.description)}" />
    <link rel="canonical" href="${SITE}" />

    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${esc(config.domain)}" />
    <meta property="og:title" content="${esc(config.title)}" />
    <meta property="og:description" content="${esc(config.description)}" />
    <meta property="og:url" content="${SITE}" />
    <meta property="og:image" content="${SITE}${config.ogImage ?? 'og.png'}" />
    <meta property="og:image:width" content="${config.ogImageWidth ?? 1200}" />
    <meta property="og:image:height" content="${config.ogImageHeight ?? 630}" />
    <meta property="og:image:alt" content="${esc(config.ogImageAlt)}" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(config.title)}" />
    <meta name="twitter:description" content="${esc(config.description)}" />
    <meta name="twitter:image" content="${SITE}${config.ogImage ?? 'og.png'}" />

    <!-- Cross-site chrome served by the index site: back bar, comments, analytics. -->
    <script src="${ORIGIN}/embed/back-bar.js" data-section="sports" data-read-next="cfb" async></script>
    <script src="${ORIGIN}/embed/giscus.js" async></script>
    <script src="${ORIGIN}/embed/analytics.js" async></script>

    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  </head>`

let html = fs.readFileSync(OUT, 'utf8')

// Throw rather than no-op: a Vite change that renames the marker would
// otherwise quietly ship an empty page again.
if (!html.includes('<div id="root"></div>')) {
  throw new Error('prerender: could not find an empty #root in dist/index.html')
}
if (!/<title>[^<]*<\/title>/.test(html)) {
  throw new Error('prerender: could not find <title> in dist/index.html')
}
html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(config.title)}</title>`)
html = html.replace('</head>', head)
const readNextData = readNext.length ? `<script type="application/json" id="readnext-data">${JSON.stringify(readNext).replace(/</g, '\\u003c')}</script>` : ''
html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>${readNextData}`)
fs.writeFileSync(OUT, html)

const coaches = mergeEras(DATA.coaches, EARLY.coaches)
await writeSitemap(SITE, path.join(ROOT, 'dist'), coachPages(SITE, coaches, VENUES.coaches, config))

// llms.txt (llmstxt.org): the site in plain markdown for a language model.
fs.writeFileSync(path.join(ROOT, 'dist/llms.txt'), llmsText({ site: SITE, title: config.title, description: config.description, generated: DATA.generated, coaches: new Set([...DATA.coaches, ...EARLY.coaches].map((c) => c.n)).size }))

// data.json: which data this build shows, for the deploy's check that it isn't
// older than the live site's (scripts/check-not-older-than-live.mjs).
const gameCount = (file) => file.coaches.reduce((n, c) => n + c.g.length, 0)
fs.writeFileSync(path.join(ROOT, 'dist/data.json'), JSON.stringify({ generated: DATA.generated, games: gameCount(DATA) + gameCount(EARLY) }) + '\n')

const words = appHtml.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
console.log(`prerendered ${(appHtml.length / 1024).toFixed(0)}KB into #root (~${words} words); head written for ${SITE}`)
