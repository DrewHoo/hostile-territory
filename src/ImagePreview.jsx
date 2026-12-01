// The preview of a card before it's saved, over the page: a sheet from the
// bottom on a phone, a box in the middle on a desktop, holding the image,
// "Save image", "Copy link" and the credit. Radix's dialog keeps the keyboard
// inside it, closes it on Escape and on a tap behind it, and stops the page
// behind from scrolling. A swipe down on a phone is the one thing here that
// isn't the dialog's. Putting Up Numbers' preview is the same thing in its
// own look (Drew picked it there over three rounds, 2026-11-29 and 30).

import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState } from 'react'
import { trackImage } from './SaveImageButton.jsx'
import { CREDIT, SITE_PATH, fileName } from './saveImage.js'

/** a phone's sheet let go this far down, as a share of its height, or moving this fast in px a ms, closes */
const SWIPE_SHARE = 1 / 3
const SWIPE_SPEED = 0.5
const isPhone = () => matchMedia('(max-width: 640px)').matches

/** copies text where the browser will: the clipboard, else the old way through a selected box. False where neither works */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {}
  const box = document.createElement('textarea')
  box.value = text
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.append(box)
  box.select()
  let copied = false
  try { copied = document.execCommand('copy') } catch {}
  box.remove()
  return copied
}

/** saves a file the browser already holds, as a link that downloads does */
function download(file) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  // after the browser has taken the address, which a click doesn't wait for
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

export function ImagePreview({ open, onOpenChange, href, link, alt, props, opener }) {
  const content = useRef(null)
  const saveButton = useRef(null)
  const [copied, setCopied] = useState('no')
  const name = fileName(href)
  // the image as a file, for a phone's share sheet: read as the preview opens, since a share has to follow its tap at
  // once. The browser has the image from the preview's own picture, so this asks the network for nothing more
  const file = useRef(null)
  useEffect(() => {
    if (!open) return
    setCopied('no')
    let stale = false
    fetch(href)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => { if (blob && !stale) file.current = new File([blob], name, { type: 'image/png' }) })
      .catch(() => {})
    return () => { stale = true; file.current = null }
  }, [open, href, name])

  // a phone's share sheet with the file where the browser shares files; anywhere else the link's own download, and
  // where a browser ignores `download`, the image opens as the plain link would
  const save = (e) => {
    trackImage('save', props)
    const shared = file.current
    if (!shared || !matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files: [shared] })) return
    e.preventDefault()
    // a reader who shuts the share sheet has changed their mind; any other refusal downloads the file instead
    navigator.share({ files: [shared] }).catch((refused) => { if (refused?.name !== 'AbortError') download(shared) })
  }
  // the page's address with its state, never the image's
  const copyLink = async () => {
    trackImage('copy link', props)
    setCopied((await copy(link)) ? 'yes' : 'failed')
  }

  // a desktop's box grows out of the button that opened it. Its own place is the screen's middle, read from its size,
  // since its box is mid-movement by the time anything can measure it
  const growFrom = () => {
    const box = content.current
    if (!box || !opener || isPhone()) return
    const from = opener.getBoundingClientRect()
    const left = (innerWidth - box.offsetWidth) / 2
    const top = (innerHeight - box.offsetHeight) / 2
    box.style.transformOrigin = `${from.left + from.width / 2 - left}px ${from.top + from.height / 2 - top}px`
  }

  // a swipe down on a phone's sheet: it follows the finger, and leaves when let go a third of the way down or mid-flick
  const drag = useRef(null)
  const follow = (down) => {
    const box = content.current
    if (!box) return
    box.classList.toggle('dragging', down != null)
    box.style.setProperty('--dragged', `${down ?? 0}px`)
  }
  const onPointerDown = (e) => {
    if (!isPhone() || e.target.closest('a, button')) return
    drag.current = { y: e.clientY, at: e.timeStamp, down: 0, speed: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d) return
    const down = Math.max(0, e.clientY - d.y)
    d.speed = (down - d.down) / Math.max(1, e.timeStamp - d.at)
    d.down = down
    d.at = e.timeStamp
    follow(down)
  }
  const onPointerEnd = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const box = content.current
    if (box && (d.down > box.offsetHeight * SWIPE_SHARE || d.speed > SWIPE_SPEED)) {
      // it leaves from where the finger left it
      box.classList.remove('dragging')
      onOpenChange(false)
    } else follow(null)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="preview-dim" />
        <Dialog.Content
          ref={content}
          className="preview"
          aria-describedby={undefined}
          // the keyboard's place goes to what the reader came to do, and back to the button that opened the preview
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            follow(null)
            growFrom()
            saveButton.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            opener?.focus({ preventScroll: true })
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          <Dialog.Title className="sr-only">Save image</Dialog.Title>
          <Dialog.Close className="preview-x" aria-label="Close">×</Dialog.Close>
          <img className="preview-image" src={href} alt={alt} width={1200} height={630} draggable={false} />
          <div className="preview-actions">
            <a ref={saveButton} className="preview-button first" href={href} download={name} onClick={save}>Save image</a>
            <button type="button" className="preview-button second" onClick={copyLink}>
              {copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Couldn’t copy' : 'Copy link'}
            </button>
          </div>
          {/* the rule between the two phrases is drawn, never a character, so the space before it keeps them apart for a
              screen reader and in a copy of the text */}
          <p className="preview-credit">{`Source: ${CREDIT} `}<span className="rule" aria-hidden="true" /><span className="path">{SITE_PATH}</span></p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
