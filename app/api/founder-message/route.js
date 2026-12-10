// POST /api/founder-message
// Pro Annual perk: lets an annual member send a message straight to the founder.
// Saves it in Supabase and emails it (Reply-To = the member).

export const dynamic = 'force-dynamic'

import { getSupabaseAdmin } from '../../../lib/supabase'
import { isAnnualMember, formatFoundingNumber } from '../../../lib/plans'
import { validateFounderMessage, MAX_MESSAGES_PER_DAY } from '../../../lib/founderMessage'
import { sendFounderMessageEmail } from '../../../lib/email'

const MAX_CITY_LENGTH = 100

export async function POST(req) {
  try {
    const authHeader = req.headers.get('authorization')
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    if (!token) return Response.json({ error: 'Not authenticated' }, { status: 401 })

    const admin = getSupabaseAdmin()
    const { data: { user }, error: userError } = await admin.auth.getUser(token)
    if (userError || !user) return Response.json({ error: 'Not authenticated' }, { status: 401 })

    const body = (await req.json().catch(() => null)) ?? {}
    const check = validateFounderMessage(body.message)
    if (!check.ok) return Response.json({ error: check.error }, { status: 400 })
    const city = typeof body.city === 'string'
      ? body.city.replace(/\u0000/g, '').trim().slice(0, MAX_CITY_LENGTH)
      : ''

    const { data: sub } = await admin
      .from('subscriptions')
      .select('plan, status')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle()
    if (!isAnnualMember(sub)) {
      return Response.json({ error: 'The founder line is a Pro Annual perk.' }, { status: 403 })
    }

    // Count + insert happen atomically in the database (see supabase-annual-perks.sql)
    const { data: accepted, error: submitError } = await admin.rpc('submit_founder_message', {
      p_user_id: user.id,
      p_email: user.email,
      p_city: city || null,
      p_message: check.message,
      p_max_per_day: MAX_MESSAGES_PER_DAY,
    })
    if (submitError) throw submitError
    if (!accepted) {
      return Response.json(
        { error: `You can send up to ${MAX_MESSAGES_PER_DAY} messages a day. Try again tomorrow.` },
        { status: 429 }
      )
    }

    const { data: founding } = await admin
      .from('founding_members')
      .select('member_number')
      .eq('user_id', user.id)
      .maybeSingle()

    // Message is already saved, so an email failure doesn't fail the request.
    const email = await sendFounderMessageEmail({
      memberEmail: user.email,
      emailVerified: Boolean(user.email_confirmed_at),
      memberNumber: formatFoundingNumber(founding?.member_number),
      city,
      message: check.message,
    }).catch(err => ({ sent: false, reason: err.message }))
    if (!email.sent) console.error('Founder message email not sent:', email.reason)

    return Response.json({ ok: true })
  } catch (err) {
    console.error('Founder message error:', err)
    return Response.json({ error: 'Could not send your message. Please try again.' }, { status: 500 })
  }
}
