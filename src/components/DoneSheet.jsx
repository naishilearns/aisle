import { useEffect, useRef } from 'react'
import Bag from './Bag'
import floatTomato from '../assets/float-tomato.svg'
import floatLemon  from '../assets/float-lemon.svg'
import floatCarrot from '../assets/float-carrot.svg'
import floatEgg    from '../assets/float-egg.svg'

// Floating grocery items — positions and sizes taken directly from the design reference.
// They sit in a height:0 container so they overlap the sheet's top edge, appearing
// to float above the sheet surface.
const FLOATS = [
  { src: floatTomato, size: 54, left: 16,  top: -92,  r: '-14deg', duration: '3.0s' },
  { src: floatLemon,  size: 58, left: 306, top: -84,  r: '12deg',  duration: '3.4s' },
  { src: floatCarrot, size: 50, left: 56,  top: -150, r: '10deg',  duration: '3.8s' },
  { src: floatEgg,    size: 44, left: 272, top: -148, r: '-10deg', duration: '4.2s' },
]

// All-done sheet:
// - Triggered when every item across all stores is checked (not on initial load).
// - Dismissable via "Not now", Escape, or backdrop tap.
// - Does not reappear until an item is unchecked (managed by parent via `open`).
// - "Clear all items" calls onClearAll, which opens the confirm dialog in the parent.
export default function DoneSheet({ open, onClose, onUncheckAll, onClearAll }) {
  const uncheckRef = useRef(null)
  const triggerRef = useRef(null)
  const sheetId = 'done-sheet-title'

  // Move focus in and restore on close
  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement
      const t = setTimeout(() => uncheckRef.current?.focus(), 0)
      return () => clearTimeout(t)
    } else {
      triggerRef.current?.focus()
      triggerRef.current = null
    }
  }, [open])

  // Escape + focus trap
  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key === 'Tab') {
        const sheet = document.getElementById('done-sheet-panel')
        if (!sheet) return
        const focusable = Array.from(
          sheet.querySelectorAll('button:not([disabled]), [tabindex="0"]')
        )
        if (focusable.length === 0) return
        const first = focusable[0], last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    // Backdrop: full-screen dim
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--overlay)',
        zIndex: 200,
      }}
      onClick={onClose}
      aria-hidden="true"
    >
      {/* Sheet panel — stops backdrop tap from propagating */}
      <div
        id="done-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={sheetId}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          boxSizing: 'border-box',
          padding: '12px 20px',
          paddingBottom: 'max(30px, env(safe-area-inset-bottom, 30px))',
          borderRadius: '32px 32px 0 0',
          backgroundColor: 'var(--sheet-bg)',
          color: 'var(--text)',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          animation: 'slideUpApp 320ms cubic-bezier(0.32,0.72,0,1) both',
          // Sheet must not clip the floating items that extend above its top edge
          overflow: 'visible',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Grip handle */}
        <div style={{
          width: 40,
          height: 5,
          borderRadius: 3,
          backgroundColor: 'var(--divider)',
          margin: '0 auto 0',
        }} />

        {/* Floating items + bag — in a height:0 container so they rise above the sheet */}
        <div style={{ position: 'relative', height: 0 }}>
          {FLOATS.map(({ src, size, left, top, r, duration }, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left,
                top,
                // CSS custom property for the confFloat rotation variance
                '--r': r,
                animation: `confFloat ${duration} ease-in-out infinite`,
                pointerEvents: 'none',
              }}
            >
              <img
                src={src}
                width={size}
                height={size}
                alt=""
                aria-hidden="true"
                style={{ display: 'block' }}
              />
            </div>
          ))}

          {/* Bag — centered above the sheet, bobbing */}
          <div style={{
            position: 'absolute',
            left: '50%',
            marginLeft: -85,
            top: -160,
            pointerEvents: 'none',
          }}>
            <Bag full size={170} bob />
          </div>
        </div>

        {/* Title — the 40px top margin creates space for the bag/items above */}
        <p
          id={sheetId}
          style={{
            margin: '40px 0 0',
            textAlign: 'center',
            fontFamily: '"Dela Gothic One", sans-serif',
            fontSize: 24,
            lineHeight: 1.15,
            color: 'var(--text)',
          }}
        >
          Everything's in the bag!
        </p>

        <p style={{
          margin: '8px 0 18px',
          textAlign: 'center',
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--text-mid)',
        }}>
          What should happen to this list?
        </p>

        {/* Primary: Uncheck all — keep the list */}
        <button
          ref={uncheckRef}
          onClick={onUncheckAll}
          style={{
            width: '100%',
            height: 68,
            borderRadius: 22,
            border: 'none',
            backgroundColor: 'var(--add-btn-bg)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '0 18px',
            textAlign: 'left',
            cursor: 'pointer',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
          </svg>
          <span>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 16 }}>Uncheck all</span>
            <span style={{ display: 'block', marginTop: 2, fontWeight: 600, fontSize: 12, opacity: 0.75 }}>
              Keep this list for your next trip
            </span>
          </span>
        </button>

        {/* Secondary: Clear all items — opens confirm dialog in parent */}
        <button
          onClick={onClearAll}
          style={{
            width: '100%',
            height: 68,
            borderRadius: 22,
            border: '1.5px solid var(--divider-strong)',
            backgroundColor: 'transparent',
            color: 'var(--text)',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '0 18px',
            textAlign: 'left',
            marginTop: 12,
            cursor: 'pointer',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
          </svg>
          <span>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 16 }}>Clear all items</span>
            <span style={{ display: 'block', marginTop: 2, fontWeight: 600, fontSize: 12, opacity: 0.75 }}>
              Start from a blank page
            </span>
          </span>
        </button>

        {/* Tertiary: Not now */}
        <button
          onClick={onClose}
          style={{
            display: 'block',
            margin: '8px auto 0',
            height: 44,
            padding: '0 20px',
            border: 'none',
            backgroundColor: 'transparent',
            color: 'var(--text-mid)',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: 14,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Not now
        </button>
      </div>
    </div>
  )
}
