// Server-only helpers for API routes that need a signed-in, paying user.
// Clients send their Supabase access token as "Authorization: Bearer <token>".

import { getSupabaseAdmin } from './supabase'
import { isActiveSubscription } from './plans'

/** @param {Request} req */
export async function getUserFromRequest(req) {
  const authHeader = req.headers.get('authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return null
  const { data: { user }, error } = await getSupabaseAdmin().auth.getUser(token)
  return error ? null : user
}

const SUB_COLUMNS = 'plan, status, stripe_customer_id, stripe_subscription_id'
const LIVE_FIRST_STATUSES = ['active', 'trialing', 'past_due', 'unpaid']

/**
 * The user's current subscription: the newest live one (active, trialing,
 * past_due, unpaid) if any, else the newest row. Preferring live rows means a
 * late "cancelled" event for an old subscription can't hide a paid one.
 */
export async function getLatestSubscription(userId) {
  const admin = getSupabaseAdmin()
  const newest = query => query
    .eq('user_id', userId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  const live = await newest(admin.from('subscriptions').select(SUB_COLUMNS).in('status', LIVE_FIRST_STATUSES))
  if (live.error) throw live.error
  if (live.data) return live.data

  const any = await newest(admin.from('subscriptions').select(SUB_COLUMNS))
  if (any.error) throw any.error
  return any.data
}

/**
 * Resolves to { user, sub } for an active or trialing subscriber, or
 * { response } holding the 401/403 to return.
 * @param {Request} req
 * @param {(body: {error: string}) => object} [shapeError] adapt the error body (e.g. coach uses `reply`)
 */
export async function requireSubscriber(req, shapeError = body => body) {
  const user = await getUserFromRequest(req)
  if (!user) {
    return { response: Response.json(shapeError({ error: 'Please sign in again.' }), { status: 401 }) }
  }
  const sub = await getLatestSubscription(user.id)
  if (!isActiveSubscription(sub)) {
    return { response: Response.json(shapeError({ error: 'An active DasherPro plan is required.' }), { status: 403 }) }
  }
  return { user, sub }
}
