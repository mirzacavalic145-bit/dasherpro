// Server-only: Stripe Customer Portal, where members switch plans, update
// their card or cancel. Configure it in Stripe: Settings → Billing → Customer portal.

import { getStripe } from './stripe'
import { getSupabaseAdmin } from './supabase'

/** Finds the user's Stripe customer ID from their profile or subscription. */
export async function findStripeCustomerId(userId) {
  const admin = getSupabaseAdmin()
  const { data: profile } = await admin
    .from('profiles')
    .select('stripe_customer_id')
    .eq('id', userId)
    .maybeSingle()
  if (profile?.stripe_customer_id) return profile.stripe_customer_id

  const { data: sub } = await admin
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('user_id', userId)
    .not('stripe_customer_id', 'is', null)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  return sub?.stripe_customer_id ?? null
}

/** @returns {Promise<string>} a one-time Stripe billing portal URL */
export async function createPortalUrl(customerId, returnPath = '/dashboard') {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) throw new Error('NEXT_PUBLIC_APP_URL is not set')
  const session = await getStripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appUrl}${returnPath}`,
  })
  return session.url
}
