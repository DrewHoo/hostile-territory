import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { slugOf } from '../../src/coach.js'

// Every address serves the same HTML. The worker opens one coach, whose
// games and record can change independently of the other coaches on the board.
export function coachPages(site, coaches, venues, config) {
  const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
  const pages = new Map()
  for (const c of coaches) {
    pages.set(`${site}coach/${slugOf(c.n)}/`, hash([c, venues[c.n]]))
  }
  pages.set(site, hash([config.title, config.description, [...pages.values()]]))
  return pages
}

// The previous successful deploy is still live during the build. A missing
// baseline starts tracking changes without announcing the entire site.
async function previousPages(site) {
  if (!process.env.GITHUB_RUN_ID) return null
  try {
    const res = await fetch(`${site}indexnow.json?before=${process.env.GITHUB_RUN_ID}`, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const { pages } = await res.json()
    if (!pages?.[site]?.hash) throw new Error('missing root page')
    return pages
  } catch (e) {
    console.warn(`::warning::IndexNow has no previous build (${e.message}). Saving a baseline only.`)
    return null
  }
}

export async function writeSitemap(site, dir, hashes) {
  const previous = await previousPages(site)
  const today = new Date().toISOString().slice(0, 10)
  const pages = {}
  const changed = []
  for (const [url, hash] of hashes) {
    if (!hash || !url.startsWith(site)) throw new Error(`Missing or invalid sitemap page: ${url}`)
    const old = previous?.[url]
    const same = old?.hash === hash
    if (previous && !same) changed.push(url)
    pages[url] = { hash, lastmod: same ? old.lastmod : today }
  }
  // A removed URL also needs a recrawl. Keep it out of the new sitemap.
  for (const url of Object.keys(previous ?? {})) if (url.startsWith(site) && !hashes.has(url)) changed.push(url)
  const run = process.env.GITHUB_RUN_ID
  fs.writeFileSync(path.join(dir, 'indexnow.json'), JSON.stringify({ run, pages, changed }))
  const entries = Object.entries(pages).map(([url, p]) => `  <url>\n    <loc>${url}</loc>\n    <lastmod>${p.lastmod}</lastmod>\n  </url>`)
  fs.writeFileSync(path.join(dir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`)
}
