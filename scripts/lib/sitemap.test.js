import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, vi } from 'vitest'
import { coachPages, writeSitemap } from './sitemap.mjs'

test('a new home game changes only that coach and the board', () => {
  const site = 'https://drewhoover.com/hostile-territory/'
  const coaches = [{ n: 'One', g: [] }, { n: 'Two', g: [] }]
  const before = coachPages(site, coaches, {}, {})
  const after = coachPages(site, coaches, { One: { h: [['2026-12-20']] } }, {})
  expect([...after.keys()].filter(url => before.get(url) !== after.get(url)).sort())
    .toEqual([site, `${site}coach/one/`])
})

test('the first deploy and an unchanged board submit nothing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hostile-territory-'))
  const site = 'https://drewhoover.com/hostile-territory/'
  const data = () => JSON.parse(fs.readFileSync(path.join(dir, 'indexnow.json')))
  const coaches = [{ n: 'One', g: [] }, { n: 'Two', g: [] }]
  const write = () => writeSitemap(site, dir, coachPages(site, coaches, {}, {}))
  vi.stubEnv('GITHUB_RUN_ID', '123')
  const live = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', live)
  try {
    await write()
    const first = data()
    expect(first.changed).toEqual([])
    first.pages[site + 'coach/two/'].lastmod = '2025-01-01'
    live.mockImplementation(async () => Response.json(first))
    await write()
    expect(data().changed).toEqual([])
    coaches[0].g.push(['2026-12-20'])
    await write()
    expect(data().changed.sort()).toEqual([site, site + 'coach/one/'])
    expect(data().pages[site + 'coach/two/'].lastmod).toBe('2025-01-01')
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    fs.rmSync(dir, { recursive: true })
  }
})
