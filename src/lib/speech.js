import { useState, useRef, useCallback } from 'react'

const Recognition =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null

// Require HTTPS / localhost (isSecureContext is undefined on very old browsers — treat as ok)
export const speechSupported =
  typeof window !== 'undefined' &&
  (window.isSecureContext ?? true) &&
  !!(window.SpeechRecognition || window.webkitSpeechRecognition)

// A gap this long between new words counts as a pause between items.
// Lower = splits more eagerly. Tune here.
export const PAUSE_MS = 450
const DEBUG = typeof window !== 'undefined' && /[?&]debug\b/.test(window.location.search)

function mapError(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone is blocked. Allow it in browser settings.'
    case 'network':
      return "Speech service couldn't connect. Check your connection and try again."
    case 'audio-capture':
      return 'No microphone found.'
    case 'no-speech':
    case 'aborted':
      return null // handled silently — onend will restart
    default:
      return null // unknown: let onend restart
  }
}

export function useSpeech() {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [finalText, setFinalText] = useState('')
  const [error, setError] = useState(null)
  // Transcript with ', ' inserted wherever the speaker paused (pause = item boundary)
  const [marked, setMarked] = useState('')

  // ONE recognition instance, created lazily and reused for the entire session
  const recRef = useRef(null)
  // Tracks whether the browser's recognition is actually running right now
  const isRunningRef = useRef(false)
  // Set true when the user taps "start"; false only when they tap Done/close
  const wantListeningRef = useRef(false)
  // Consecutive restart attempts without a successful onresult — give up at 3
  const restartCountRef = useRef(0)
  // Accumulated final text across all restarts (not cleared on restart)
  const finalRef = useRef('')
  // word-level pause tracking: [{ w, gap }] — gap=true if a pause came before this word
  const wordsRef = useRef([])
  const baseWordsRef = useRef([])   // words captured in earlier sessions (after auto-restart)
  const lastWordsRef = useRef([])
  const debugRef = useRef([])
  const [debugLog, setDebugLog] = useState([])
  const lastEventRef = useRef(0)

  // Build (once) and return the single Recognition instance.
  // Defined as a plain function inside the hook — all state access goes through refs,
  // so the closure captured by useCallback is always correct.
  function ensureRec() {
    if (recRef.current) return recRef.current

    const rec = new Recognition()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = 'en-US'

    rec.onstart = () => {
      isRunningRef.current = true
      restartCountRef.current = 0 // successful start → reset backoff
      setListening(true)
    }

    rec.onresult = (e) => {
      restartCountRef.current = 0 // got a result → reset backoff
      let inter = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) {
          finalRef.current = (finalRef.current ? finalRef.current + ' ' : '') + t.trim()
          setFinalText(finalRef.current)
        } else {
          inter += t
        }
      }
      setInterim(inter)

      // ---- pause detection ----
      // Two signals mark an item boundary:
      //  1) the engine started a NEW result segment (iOS/Chrome do this after a pause)
      //  2) a long silence before a new word (timing)
      const now = Date.now()
      const gapMs = lastEventRef.current ? now - lastEventRef.current : 0
      lastEventRef.current = now

      const base = baseWordsRef.current           // words from earlier recognition sessions
      const words = [...base]
      const segStarts = new Set()
      if (base.length) segStarts.add(base.length) // restart = new segment
      for (let i = 0; i < e.results.length; i++) {
        const segWords = (e.results[i][0].transcript || '').trim().split(/\s+/).filter(Boolean)
        if (!segWords.length) continue
        if (words.length) segStarts.add(words.length)
        words.push(...segWords)
      }
      const inter2 = inter // (kept for clarity)
      void inter2

      const prev = wordsRef.current
      let k = 0
      while (k < words.length && k < prev.length && words[k].toLowerCase() === prev[k].w.toLowerCase()) k++
      const next = words.map((w, i) => {
        const timed = i < prev.length
          ? prev[i].timed
          : (i === prev.length && i > 0 && k >= prev.length && gapMs > PAUSE_MS)
        return { w, timed, gap: segStarts.has(i) || timed }
      })
      wordsRef.current = next
      lastWordsRef.current = next.map(o => o.w)
      const text = next.map((o, i) => (i === 0 ? '' : o.gap ? ', ' : ' ') + o.w).join('')
      setMarked(text)
      if (DEBUG) {
        const line = `+${gapMs}ms r=${e.results.length} idx=${e.resultIndex} fin=${[...e.results].map(r => (r.isFinal ? 'F' : 'i')).join('')} | ${text.slice(-60)}`
        debugRef.current = [...debugRef.current.slice(-9), line]
        setDebugLog(debugRef.current)
      }
    }

    rec.onerror = (e) => {
      console.warn('speech error', e.error)
      const msg = mapError(e.error)
      if (msg) {
        // Fatal error: stop trying
        wantListeningRef.current = false
        isRunningRef.current = false
        setListening(false)
        setError(msg)
      }
      // no-speech / aborted: onend fires next and will restart
    }

    rec.onend = () => {
      isRunningRef.current = false
      setInterim('')
      baseWordsRef.current = [...lastWordsRef.current]
      wordsRef.current = lastWordsRef.current.map((w, i) => ({ w, timed: wordsRef.current[i]?.timed || false, gap: false }))

      if (!wantListeningRef.current) {
        setListening(false)
        return
      }

      restartCountRef.current++
      if (restartCountRef.current > 3) {
        wantListeningRef.current = false
        setListening(false)
        setError('Speech service stopped. Tap the mic to try again.')
        return
      }

      // Restart after a short delay (iOS needs a breath between sessions)
      setTimeout(() => {
        if (!wantListeningRef.current) return
        try {
          rec.start()
        } catch (err) {
          console.warn('speech restart failed', err)
        }
      }, 250)
    }

    recRef.current = rec
    return rec
  }

  // start() must be called from a user gesture (tap).
  // It clears accumulated text and starts a fresh session.
  const start = useCallback(() => {
    if (!Recognition) return
    setError(null)
    setFinalText('')
    setInterim('')
    finalRef.current = ''
    wordsRef.current = []
    baseWordsRef.current = []
    lastWordsRef.current = []
    lastEventRef.current = 0
    setMarked('')
    wantListeningRef.current = true
    restartCountRef.current = 0

    const rec = ensureRec()
    if (isRunningRef.current) {
      // Already running (shouldn't normally happen on first tap) — abort so onend restarts
      try { rec.abort() } catch {}
    } else {
      try { rec.start() } catch (err) {
        console.warn('speech start failed', err)
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // stop() signals "user is done" — no more auto-restarts.
  const stop = useCallback(() => {
    wantListeningRef.current = false
    restartCountRef.current = 0
    if (recRef.current && isRunningRef.current) {
      try { recRef.current.abort() } catch {}
    }
    // Set listening=false immediately so the UI reflects the change before onend fires
    setListening(false)
    setInterim('')
  }, [])

  const reset = useCallback(() => {
    setFinalText('')
    setInterim('')
    setError(null)
    finalRef.current = ''
    wordsRef.current = []
    baseWordsRef.current = []
    lastWordsRef.current = []
    setMarked('')
  }, [])

  return { supported: speechSupported, listening, interim, finalText, marked, debugLog, start, stop, reset, error }
}
