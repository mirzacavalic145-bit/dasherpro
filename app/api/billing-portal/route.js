// POST /api/billing-portal
// Returns a Stripe Customer Portal link so a member can switch plans,
// update their card or cancel.

export const dynamic = 'force-dynamic'

import { getUserFromRequest } from '../../../lib/serverAuth'
import { findStripeCustomerId, createPortalUrl } from '../../../lib/billing'

export async function POST(req) {
  try {
    const user = await getUserFromRequest(req)
    if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 })

    const customerId = await findStripeCustomerId(user.id)
    if (!customerId) {
      return Response.json({ error: 'No billing account found. Pick a plan first.' }, { status: 404 })
    }

    const url = await createPortalUrl(customerId)
    return Response.json({ url })
  } catch (err) {
    // Common causes: customer portal not configured in Stripe, or NEXT_PUBLIC_APP_URL unset
    console.error('Billing portal error:', err?.message || err)
    return Response.json({ error: 'Could not open billing. Please try again.' }, { status: 500 })
  }
}
