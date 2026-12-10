'use client'
// Reads the signed-in user's plan and founding member number from Supabase.
// Row Level Security limits both queries to the user's own rows.

import { useEffect, useState } from 'react'
import { getSupabase } from './supabase'
import { isAnnualMember } from './plans'

const INITIAL = Object.freeze({
  loading: true,
  plan: null,
  status: null,
  isAnnual: false,
  foundingNumber: null,
  error: '',
})

async function loadPlan() {
  const supabase = getSupabase()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) throw new Error('Not signed in')

  // Prefer a live subscription over a newer cancelled one (same rule as the server)
  const newest = query => query
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  const live = await newest(supabase.from('subscriptions').select('plan, status').in('status', ['active', 'trialing']))
  if (live.error) throw live.error
  let sub = live.data
  if (!sub) {
    const any = await newest(supabase.from('subscriptions').select('plan, status'))
    if (any.error) throw any.error
    sub = any.data
  }

  const isAnnual = isAnnualMember(sub)
  let foundingNumber = null
  if (isAnnual) {
    const { data: founding, error: foundingError } = await supabase
      .from('founding_members')
      .select('member_number')
      .eq('user_id', user.id)
      .maybeSingle()
    // Missing table/number just hides the badge; the rest still works
    if (foundingError) console.error('Founding number lookup failed:', foundingError.message)
    foundingNumber = founding?.member_number ?? null
  }

  return { plan: sub?.plan ?? null, status: sub?.status ?? null, isAnnual, foundingNumber }
}

export function usePlan() {
  const [state, setState] = useState(INITIAL)

  useEffect(() => {
    let cancelled = false
    let requestId = 0
    const refresh = () => {
      const id = ++requestId
      loadPlan()
        .then(result => {
          if (!cancelled && id === requestId) setState({ ...INITIAL, ...result, loading: false })
        })
        .catch(err => {
          console.error('Plan lookup failed:', err)
          if (!cancelled && id === requestId) setState({ ...INITIAL, loading: false, error: 'Could not load your plan.' })
        })
    }

    // Reload when the user comes back to the tab (e.g. from the Stripe
    // billing portal after switching plans) or the page is restored from
    // the browser's back/forward cache.
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    const onPageShow = event => { if (event.persisted) refresh() }

    refresh()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  return state
}
