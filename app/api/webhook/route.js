// POST /api/webhook
// Handles Stripe webhook events — links subscriptions to Supabase users

export const dynamic = 'force-dynamic'

import { getStripe, PLANS } from '../../../lib/stripe'
import { planKeyFromPriceId } from '../../../lib/plans'
import { getSupabaseAdmin } from '../../../lib/supabase'

// Gives a paying annual member their permanent founding number (#1, #2, ...).
// Checks first so Stripe retries never skip numbers.
async function assignFoundingNumber(supabaseAdmin, stripeSubscriptionId) {
  const { data: sub } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id, plan')
    .eq('stripe_subscription_id', stripeSubscriptionId)
    .maybeSingle()
  if (!sub?.user_id || sub.plan !== 'annual') return

  const { data: existing } = await supabaseAdmin
    .from('founding_members')
    .select('user_id')
    .eq('user_id', sub.user_id)
    .maybeSingle()
  if (existing) return

  const { error } = await supabaseAdmin.from('founding_members').insert({ user_id: sub.user_id })
  // 23505 = a concurrent event already assigned it; anything else is logged.
  // Re-running supabase-annual-perks.sql backfills any missed numbers.
  if (error && error.code !== '23505') {
    console.error('Founding member assignment failed:', error.message)
  }
}

export async function POST(req) {
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')

  let event
  try {
    event = getStripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET)
  } catch (err) {
    console.error('Webhook signature failed:', err.message)
    return new Response('Invalid signature', { status: 400 })
  }

  const supabaseAdmin = getSupabaseAdmin()

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        const { planKey, userId } = session.metadata

        if (userId) {
          // No free trial: a completed checkout is paid up front
          const paid = session.payment_status === 'paid'
          const customerEmail =
            session.customer_email || session.customer_details?.email || null

          // Link Stripe customer to user profile
          await supabaseAdmin.from('profiles').upsert(
            {
              id: userId,
              email: customerEmail,
              stripe_customer_id: session.customer,
            },
            { onConflict: 'id' }
          )

          // Create the subscription record once. ignoreDuplicates: a late or
          // retried event must not overwrite a newer plan/status.
          const { error: subInsertError } = await supabaseAdmin.from('subscriptions').upsert(
            {
              stripe_customer_id: session.customer,
              stripe_subscription_id: session.subscription,
              plan: planKey,
              status: paid ? 'active' : 'incomplete',
              user_id: userId,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'stripe_subscription_id', ignoreDuplicates: true }
          )
          if (subInsertError) throw subInsertError

          if (paid && session.subscription) {
            await assignFoundingNumber(supabaseAdmin, session.subscription)
          }
        }
        break
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object
        // Plan switches in the billing portal change the subscription's price
        const pricesByPlan = Object.fromEntries(Object.entries(PLANS).map(([key, p]) => [key, p.priceId]))
        const planKey = planKeyFromPriceId(sub.items?.data?.[0]?.price?.id, pricesByPlan)
        const { error: updateError } = await supabaseAdmin
          .from('subscriptions')
          .update({
            status: sub.status,
            ...(planKey ? { plan: planKey } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_subscription_id', sub.id)
        if (updateError) throw updateError

        // Founding numbers go to members who actually pay
        if (sub.status === 'active') {
          await assignFoundingNumber(supabaseAdmin, sub.id)
        }
        break
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object
        const { error: cancelError } = await supabaseAdmin
          .from('subscriptions')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('stripe_subscription_id', sub.id)
        if (cancelError) throw cancelError
        break
      }
    }

    return Response.json({ received: true })
  } catch (err) {
    console.error('Webhook handler error:', err)
    return new Response('Webhook error', { status: 500 })
  }
}
