// Vercel serverless function — POST /api/gemini
// All Gemini calls go through here; GEMINI_API_KEY never reaches the browser.

const MODELS = ['gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'] // tried in order; skips to the next on 503/404/timeout
const MAX_TEXT_LEN = 2000
const MAX_ITEMS = 50
const RL_WINDOW_MS = 60_000
const RL_MAX = 30

const VALID_CATEGORIES = [
  'Produce', 'Dairy', 'Protein', 'Frozen', 'Pantry',
  'Spices', 'Snacks', 'Beverages', 'Bakery', 'Household', 'Bulk',
]

// ─── In-memory per-IP rate limit (resets on cold start) ───────────────────────
const rlMap = new Map() // ip → { n, windowStart }

function checkRateLimit(ip) {
  const now = Date.now()
  const r = rlMap.get(ip)
  if (!r || now - r.w > RL_WINDOW_MS) {
    rlMap.set(ip, { n: 1, w: now })
    return true
  }
  if (r.n >= RL_MAX) return false
  r.n++
  return true
}

// ─── Origin guard ─────────────────────────────────────────────────────────────
function isAllowedOrigin(origin) {
  if (!origin) return false
  // Any localhost port (dev)
  if (/^https?:\/\/localhost(:\d+)?/.test(origin)) return true
  // Exact production URL
  if (origin === 'https://aisle-grocery-list.vercel.app') return true
  // Preview deployments: https://aisle-grocery-list-*.vercel.app
  if (/^https:\/\/aisle-grocery-list-[^.]+\.vercel\.app$/.test(origin)) return true
  // Custom production domain if configured
  const appUrl = process.env.APP_URL
  if (appUrl && origin.startsWith(appUrl)) return true
  return false
}

// ─── Task: sort (single-item store + category suggestion) ─────────────────────
async function handleSort(model, payload, res) {
  const { itemName, storeOptions } = payload ?? {}
  if (
    typeof itemName !== 'string' || !itemName.trim() || itemName.length > 200 ||
    !Array.isArray(storeOptions) || storeOptions.length === 0 || storeOptions.length > MAX_ITEMS
  ) return res.status(400).json({ error: 'Invalid payload' })

  const storeNames = storeOptions.map(s => s.fullName).join(', ')
  const prompt =
    `You are a grocery store assistant. Given an item name, return a JSON object with:\n` +
    `- "store": the most likely store from this list: ${storeNames}\n` +
    `- "category": one of: ${VALID_CATEGORIES.join(', ')}\n\n` +
    `Item: "${itemName.trim()}"\n\n` +
    `Reply with ONLY a valid JSON object. Example: {"store":"Trader Joe's","category":"Frozen"}`

  const result = await model.generateContent(prompt)
  let text = result.response.text().trim()
  if (text.startsWith('```')) text = text.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim()

  const json = JSON.parse(text)
  const matched = storeOptions.find(s => s.fullName === json.store)
  if (!matched) return res.status(200).json(null)

  const category = VALID_CATEGORIES.includes(json.category) ? json.category : 'Pantry'
  return res.status(200).json({ storeId: matched.id, category })
}

// ─── Task: parse (split spoken grocery list into items) ───────────────────────
async function handleParse(model, payload, res) {
  const { rawText, storeOptions, learned } = payload ?? {}
  if (
    typeof rawText !== 'string' || !rawText.trim() || rawText.length > MAX_TEXT_LEN ||
    !Array.isArray(storeOptions) || storeOptions.length === 0 || storeOptions.length > MAX_ITEMS
  ) return res.status(400).json({ error: 'Invalid payload' })

  const storeList = storeOptions.map(s => `${s.id} = ${s.fullName}`).join('\n')
  const storeIds = storeOptions.map(s => s.id).join(', ')
  const validIds = new Set(storeOptions.map(s => s.id))

  // The user's own past choices always win. Cap size and sanitise.
  const learnedLines = Object.entries(learned && typeof learned === 'object' ? learned : {})
    .filter(([k, v]) => typeof k === 'string' && k.length < 60 && validIds.has(v))
    .slice(0, 80)
    .map(([k, v]) => `${k.replace(/["\n]/g, ' ')} -> ${v}`)
    .join('\n')

  const prompt =
    `You split a spoken grocery list into items and sort them by store.\n\n` +
    `SPLITTING\n` +
    `- The transcript is speech-to-text. Any commas were inserted by pause detection; there is otherwise no punctuation.\n` +
    `- One item per product. Keep multi-word products whole ("Greek yogurt", "basmati rice", "cottage cheese", "dish soap", "peanut butter").\n` +
    `- Words like "and", "then", "also", "plus", "I need", "get some" are separators or filler, never part of a name.\n` +
    `- Do not invent items. Do not drop items. Do not merge two products into one.\n` +
    `- Commas in the transcript mark where the speaker PAUSED. A pause is a strong item boundary: "milk, paneer, dish soap" is three separate items. Never merge text across a comma into one item.\n` +
    `- Within a comma-free stretch there is no pause: split only where the words are clearly separate products ("milk and eggs" is two; "greek yogurt" and "dish soap" are one each).\n` +
    `- Only merge across a comma when one side is plainly an unfinished fragment that is not a product by itself (e.g. "lavender, tea" -> "Lavender tea"; "cottage, cheese" -> "Cottage cheese").\n` +
    `- Spoken asides that talk to the app are never items: e.g. "honey and lavender tea are different" means honey and lavender tea are two separate items (output Honey and Lavender tea; do not output the sentence).\n` +
    `- SPOKEN CORRECTIONS change the list, they are never items themselves. Apply them in order and return only the final list:\n` +
    `  * "actually remove the rice", "take off the rice", "scratch the rice", "never mind the rice", "forget the rice" -> delete rice if it was said earlier.\n` +
    `  * "actually make it X" / "change X to Y" / "no wait, Y instead" -> replace the earlier item.\n` +
    `  * "add X", "also X", "then add X", "I need X" -> X is a normal item; drop the lead-in words.\n` +
    `  * "scratch that" / "ignore that" removes the item mentioned just before it.\n` +
    `  If a removal names something never said, ignore the removal.\n` +
    `- Fix obvious mishearings only when the result is clearly a grocery item (e.g. "bear" -> "pear").\n` +
    `- Sentence-case each name; keep a quantity only if spoken ("2 lbs chicken" -> name "Chicken", keep it out of the name).\n\n` +
    `STORE RULES (use exactly one store id from the list: ${storeIds})\n` +
    `1. If the item appears in "User's past choices" below, use that store. Always.\n` +
    `2. Indian grocery store: Indian staples and specialty items (paneer, ghee, atta, dal, lentils, basmati rice, masala and spices, papad, pickles, chai, curry leaves, Indian snacks and sweets).\n` +
    `3. Costco: large bulk-pack staples (paper towels, toilet paper, rotisserie chicken, big bags of nuts, frozen berries, olive oil, batteries).\n` +
    `4. Trader Joe's: its signature packaged items (frozen meals, dips, snacks, nut butters, flowers, wine) and cheaper fresh basics.\n` +
    `5. Fred Meyer: everyday groceries, fresh produce, dairy, meat, household goods and pharmacy items, and the default when nothing else fits.\n` +
    `6. Only use stores that are in the list below; if the best store is missing, use the first store in the list.\n\n` +
    `CATEGORY: one of ${VALID_CATEGORIES.join(', ')}.\n\n` +
    `Stores:\n${storeList}\n\n` +
    (learnedLines ? `User's past choices (item -> store id):\n${learnedLines}\n\n` : '') +
    `Transcript: "${rawText.trim()}"\n\n` +
    `Return ONLY a JSON array, no prose, no code fences. Example:\n` +
    `[{"name":"Greek yogurt","storeId":"fredmeyer","category":"Dairy"},{"name":"Basmati rice","storeId":"indian","category":"Pantry"}]`

  const result = await model.generateContent(prompt)

  let text = result.response.text().trim()
  if (text.startsWith('```')) text = text.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim()

  const m = text.match(/\[[\s\S]*\]/)
  const arr = JSON.parse(m ? m[0] : text)
  if (!Array.isArray(arr)) return res.status(200).json([])

  const learnedMap = learned && typeof learned === 'object' ? learned : {}
  const items = arr
    .filter(item => item && typeof item.name === 'string' && item.name.trim())
    .map(item => {
      const name = item.name.trim()
      const forced = learnedMap[name.toLowerCase()]
      return {
        name,
        storeId: validIds.has(forced) ? forced : validIds.has(item.storeId) ? item.storeId : storeOptions[0].id,
        category: VALID_CATEGORIES.includes(item.category) ? item.category : 'Pantry',
      }
    })

  return res.status(200).json(items)
}

// ─── Main handler ─────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  // Origin check
  const origin = (req.headers.origin || req.headers.referer || '').split('/').slice(0, 3).join('/')
  if (!isAllowedOrigin(origin)) return res.status(403).json({ error: 'Forbidden' })

  // Rate limit
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'
  if (!checkRateLimit(ip)) return res.status(429).json({ error: 'Too many requests' })

  // Parse body (Vercel auto-parses JSON bodies, but guard against string)
  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { return res.status(400).json({ error: 'Invalid JSON' }) }
  }

  const { task, payload } = body ?? {}
  if (!task || !payload) return res.status(400).json({ error: 'Missing task or payload' })

  const key = process.env.GEMINI_API_KEY
  if (!key) return res.status(503).json({ error: 'Service unavailable' })

  if (task !== 'sort' && task !== 'parse') return res.status(400).json({ error: 'Unknown task' })

  // Direct REST call (no SDK) so we can turn off "thinking" for speed.
  const makeModel = (name) => ({
    async generateContent(input) {
      const base = typeof input === 'string'
        ? { contents: [{ role: 'user', parts: [{ text: input }] }] }
        : { ...input }
      const call = async (withThinking) => {
        const body = {
          ...base,
          generationConfig: {
            ...(base.generationConfig || {}),
            ...(withThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }
        const ctrl = new AbortController()
        const t = setTimeout(() => ctrl.abort(), 4500)
        try {
          return await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`,
            { method: 'POST', signal: ctrl.signal,
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
              body: JSON.stringify(body) })
        } finally { clearTimeout(t) }
      }
      let r = await call(true)
      if (r.status === 400) r = await call(false) // model rejects thinking config
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`)
      const data = await r.json()
      const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')
      return { response: { text: () => text } }
    },
  })
  const run = (model) =>
    task === 'sort' ? handleSort(model, payload, res) : handleParse(model, payload, res)

  // Try each model once; log how long each took.
  let lastErr
  for (const name of MODELS) {
    const t0 = Date.now()
    try {
      const out = await run(makeModel(name))
      console.log(`[api/gemini] ${name} ok in ${Date.now() - t0}ms`)
      return out
    } catch (err) {
      lastErr = err
      console.error(`[api/gemini] ${name} failed after ${Date.now() - t0}ms:`, err.message)
    }
  }
  // Never expose upstream errors or keys
  return res.status(502).json({ error: 'Service busy, try again' })
}
