// POST /api/coach
// AI coach responses for any dasher market
// Requires an active subscription. Hustler: 10 questions per calendar month.
// Also rate limited: 10 requests per hour per user (per server instance)

export const dynamic = 'force-dynamic'

import { requireSubscriber } from '../../../lib/serverAuth'
import { getSupabaseAdmin } from '../../../lib/supabase'
import { aiMonthlyLimit } from '../../../lib/plans'

const asReply = ({ error }) => ({ reply: error })

// Records one question against a limited plan. Returns { allowed, used, usageId }.
async function consumeQuestion(userId, limit) {
  const { data, error } = await getSupabaseAdmin()
    .rpc('consume_ai_query', { p_user_id: userId, p_monthly_limit: limit })
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return { allowed: row?.usage_id != null, used: row?.used ?? limit, usageId: row?.usage_id ?? null }
}

// Gives the question back if the AI call failed, so it doesn't count.
async function refundQuestion(usageId) {
  if (!usageId) return
  const { error } = await getSupabaseAdmin().from('ai_usage').delete().eq('id', usageId)
  if (error) console.error('AI usage refund failed:', error.message)
}

// In-memory rate limit store: { userId -> [timestamps] }
const rateLimitStore = new Map()
const LIMIT = 10        // max requests
const WINDOW = 60 * 60 * 1000  // 1 hour in ms

function isRateLimited(key) {
  const now = Date.now()
  const recent = (rateLimitStore.get(key) || []).filter(t => now - t < WINDOW)
  if (recent.length >= LIMIT) return true
  rateLimitStore.set(key, [...recent, now])
  return false
}

export async function POST(req) {
  let usageId = null
  try {
    const auth = await requireSubscriber(req, asReply)
    if (auth.response) return auth.response

    if (isRateLimited(auth.user.id)) {
      return Response.json(
        { reply: "You've sent too many messages. Limit is 10 per hour — come back soon! 🚗" },
        { status: 429 }
      )
    }

    const { messages, city } = await req.json()

    if (!Array.isArray(messages) || messages.length > 20) {
      return Response.json({ reply: 'Invalid request.' }, { status: 400 })
    }

    const sanitizedMessages = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: String(m.content).slice(0, 2000) }))

    // Monthly question limit (Hustler)
    const limit = aiMonthlyLimit(auth.sub.plan)
    let usage = null
    if (limit !== null) {
      const result = await consumeQuestion(auth.user.id, limit)
      if (!result.allowed) {
        return Response.json({
          reply: `You've used all ${limit} AI coach questions for this month. They reset on the 1st, or upgrade to Pro Dasher for unlimited questions.`,
          usage: { used: result.used, limit },
          limitReached: true,
        }, { status: 429 })
      }
      usageId = result.usageId
      usage = { used: result.used, limit }
    }

    const sanitizedCity = city?.trim().replace(/[^\w\s\-\.,]/g, '').slice(0, 100) || 'their local market'

    const systemPrompt = `You are DasherPro's AI strategy coach — an expert on maximizing DoorDash earnings for dashers across the entire United States.

The user is dashing in: ${sanitizedCity}.

Your role: give direct, specific, actionable advice. No fluff. When you mention zones, use real neighborhood names for their city. When you mention earnings, use realistic dollar ranges. When you mention timing, be specific (e.g. "4:30–9 PM Friday" not "evenings").

Key knowledge you apply to every market:
- Peak hours are always lunch (11 AM–2 PM) and dinner (4:30–8:30 PM)
- Friday dinner is universally the best single shift of the week
- $2/mile is the minimum order threshold; $2.50+/mile is the target
- Bad weather = fewer dashers + more orders = your biggest opportunity
- Positioning near restaurant clusters (not in residential areas) is the #1 efficiency lever
- Mileage deduction is $0.67/mile for 2024 taxes (IRS rate)
- Texas has no state income tax; other states vary significantly
- Set aside 25–30% of gross for self-employment taxes

Keep responses concise: 2–4 short paragraphs max. Be like a veteran dasher mentor who knows every city — honest, direct, and specific to their market.`

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 800,
        system: systemPrompt,
        messages: sanitizedMessages,
      }),
    })

    const data = await response.json()
    const text = response.ok ? data.content?.[0]?.text : null
    if (!text) {
      console.error('Coach AI error:', response.status, data?.error?.message)
      await refundQuestion(usageId)
      return Response.json({ reply: "I'm having trouble right now — try again in a moment.", usage: usage && { ...usage, used: usage.used - 1 } }, { status: 502 })
    }

    return Response.json({ reply: text, usage })

  } catch (err) {
    console.error('Coach error:', err)
    await refundQuestion(usageId)
    return Response.json({ reply: 'Connection issue — please try again.' }, { status: 500 })
  }
}
