// "Save image": the way to a link-preview card as an image a reader can post.
// In the page's HTML it's a plain link to the image with `download`, so it
// works with no script and a reader of the text alone gets the address. With
// script, a tap shows the image over the page first (ImagePreview.jsx), where
// it's saved or the page's link is copied. The preview is Radix's dialog,
// loaded in idle time once the page has painted, or on the first tap.

import { useState } from 'react'
import { PictureIcon } from './Icons.jsx'
import { fileName } from './saveImage.js'

let Loaded = null
let loading = null
const loadPreview = () =>
  (loading ??= import('./ImagePreview.jsx').then((m) => {
    Loaded = m.ImagePreview
    return Loaded
  }))

/** start loading the preview's code; the page calls this in idle time */
export const preloadPreview = () => { loadPreview().catch(() => {}) }

/** `save image`: the preview opened, the image saved, the page's link copied, with what the image is of */
export const trackImage = (step, props) => window.dhAnalytics?.track('save image', { step, ...props })

/**
 * The button. `href` is the image's address, `link` the page address that goes with it (what "Copy link" copies),
 * `alt` the image in words, and `props` what the count says the image is of ({ from, coach, cut, venue, min, all }).
 */
export function SaveImage({ href, link, alt, props }) {
  const [open, setOpen] = useState(false)
  const [Preview, setPreview] = useState(() => Loaded)
  const [opener, setOpener] = useState(null)
  const show = (e) => {
    // a click that asks for a new tab or a download is the plain link's
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    setOpener(e.currentTarget)
    setOpen(true)
    trackImage('preview', props)
    if (!Preview) loadPreview().then((P) => setPreview(() => P))
  }
  return (
    <>
      {/* lit while the preview's code is still on its way, so a tap never looks dead */}
      <a
        className={`save-image${open && !Preview ? ' loading' : ''}`}
        href={href}
        download={fileName(href)}
        onClick={show}
        aria-haspopup="dialog"
      >
        <PictureIcon />
        Save image
      </a>
      {Preview && <Preview open={open} onOpenChange={setOpen} href={href} link={link} alt={alt} props={props} opener={opener} />}
    </>
  )
}
