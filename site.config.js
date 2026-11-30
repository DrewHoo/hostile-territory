import DATA from './src/data/site-data.json' with { type: 'json' }
import { kiffinDescription } from './src/kiffin.js'
import { DEFAULT_BOARD, boardCardAlt } from './src/board.js'

// The one file to edit when you start a project from this template.
// The URL slug is NOT here: it is the "name" in package.json, and it has to
// equal the GitHub repo name, because the site serves at https://<domain>/<repo>/.
export default {
  // The custom domain on your <owner>.github.io index site.
  domain: 'drewhoover.com',

  // <title>, og:title, twitter:title. Under 60 characters, phrased the way
  // someone would type the search.
  title: "Every Coach's Road Record vs Top-10 Teams Since 1936",

  // Meta description and og:description. The first ~155 characters are the
  // search snippet, so the payoff goes first: Kiffin's live record from the
  // board, with ESPN's 1-8 factoid (the searched phrase) kept beside it.
  description: kiffinDescription(DATA),

  // Display title on the OG image (the SEO title is too long to render big).
  ogTitle: 'Hostile Territory',

  // Second line on the OG image. Short.
  ogSubtitle: 'Every coach\'s true road record vs the AP top 10 since 1936',

  // Alt text for the OG image, for screen readers on social platforms.
  ogImageAlt: boardCardAlt(DEFAULT_BOARD),

  // Link-preview image (og:image and twitter:image): the board's card, which
  // the share worker draws from the data at this address (workers/share,
  // /share/board.png). The worker points a board at another venue, cut,
  // minimum or who at that board's card.
  ogImage: 'share/board.png',
  ogImageWidth: 1200,
  ogImageHeight: 630,

  // Used by the favicon and the OG image. Pick something from your data.
  accent: '#f3e2bc',
}
