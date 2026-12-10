'use client'
// Browser helpers for calling our API routes as the signed-in user.

import { getSupabase } from './supabase'

/**
 * POSTs JSON with the user's Supabase access token.
 * @returns {Promise<{ok: boolean, status: number, data: any}>}
 */
export async function authedPost(url, body = {}) {
  const { data: { session } } = await getSupabase().auth.getSession()
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

/** Sends the user to Stripe's billing portal (switch plan, update card, cancel). */
export async function openBillingPortal() {
  const { ok, data } = await authedPost('/api/billing-portal')
  if (ok && data.url) {
    window.location.href = data.url
    return null
  }
  return data.error || 'Could not open billing. Please try again.'
}
