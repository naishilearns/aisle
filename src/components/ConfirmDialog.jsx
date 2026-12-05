import { useEffect, useRef } from 'react'

// Reusable confirm dialog with full accessibility:
// - role="dialog" aria-modal="true" with aria-labelledby
// - Focus moves to Cancel button on open; restored to trigger on close
// - Focus is trapped within; Escape closes
// - Backdrop tap closes (Cancel behavior)
// - No backdrop blur per design spec; soft dim only
export default function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null)
  const confirmRef = useRef(null)
  const triggerRef = useRef(null) // remembers what had focus when dialog opened
  const titleId = useRef(`dialog-title-${Math.random().toString(36).slice(2)}`)

  // Move focus in / restore on close
  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement
      // Defer one tick so the element is fully mounted
      const t = setTimeout(() => cancelRef.current?.focus(), 0)
      return () => clearTimeout(t)
    } else {
      triggerRef.current?.focus()
      triggerRef.current = null
    }
  }, [open])

  // Escape closes the dialog (Cancel semantics)
  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onCancel() }
      // Focus trap: Tab / Shift+Tab cycle between Cancel and Confirm
      if (e.key === 'Tab') {
        const els = [cancelRef.current, confirmRef.current].filter(Boolean)
        if (els.length < 2) return
        const first = els[0], last = els[els.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  if (!open) return null

  return (
    // Backdrop: soft dim, no blur
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--overlay)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 24px',
        zIndex: 300,
        boxSizing: 'border-box',
      }}
      onClick={onCancel}
    >
      {/* Dialog card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId.current}
        style={{
          width: '100%',
          maxWidth: 320,
          backgroundColor: 'var(--sheet-bg)',
          borderRadius: 24,
          padding: '28px 24px 24px',
          boxSizing: 'border-box',
          boxShadow: '0 20px 60px rgba(0,0,0,.35)',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
        }}
        onClick={e => e.stopPropagation()}
      >
        <h2
          id={titleId.current}
          style={{
            fontFamily: '"Dela Gothic One", sans-serif',
            fontSize: 22,
            lineHeight: 1.1,
            color: 'var(--text)',
            margin: '0 0 10px',
          }}
        >
          {title}
        </h2>
        {body && (
          <p style={{
            color: 'var(--text-mid)',
            fontSize: 14,
            fontWeight: 600,
            lineHeight: 1.5,
            margin: '0 0 24px',
          }}>
            {body}
          </p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Destructive confirm — danger color, white text */}
          <button
            ref={confirmRef}
            onClick={onConfirm}
            style={{
              height: 52,
              borderRadius: 26,
              border: 'none',
              backgroundColor: 'var(--danger)',
              color: '#FFFFFF',
              fontSize: 15,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: '"Plus Jakarta Sans", sans-serif',
            }}
          >
            {confirmLabel}
          </button>

          {/* Quiet cancel */}
          <button
            ref={cancelRef}
            onClick={onCancel}
            style={{
              height: 52,
              borderRadius: 26,
              border: '1.5px solid var(--divider-strong)',
              backgroundColor: 'transparent',
              color: 'var(--text)',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: '"Plus Jakarta Sans", sans-serif',
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
