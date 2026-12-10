-- ══════════════════════════════════════════════════════════════
-- DasherPro — security fixes + Hustler AI coach limit
-- Run once in Supabase: SQL Editor → New Query → paste → Run
-- Safe to run more than once.
-- ══════════════════════════════════════════════════════════════

-- ── 1. Market guides: stop public writes ──────────────────────
-- The server writes guides with the service role, which bypasses RLS, so
-- no write policy is needed. The old "USING (true)" policy let anyone with
-- the public anon key edit or delete cached guides.
DROP POLICY IF EXISTS "Service role writes market guides" ON market_guides;
-- RLS was found switched off on this table in production; without it the
-- policies above are ignored. Turn it on and allow read-only access.
ALTER TABLE market_guides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Market guides are public" ON market_guides;
DROP POLICY IF EXISTS "Anyone can read market guides" ON market_guides;
CREATE POLICY "Market guides are public"
  ON market_guides FOR SELECT USING (true);

-- ── 2. Profiles: users can't change their Stripe customer ID ──
-- Signed-in users may still create/update their own profile, but
-- stripe_customer_id can only be set by the server (Stripe webhook).
CREATE OR REPLACE FUNCTION public.protect_profile_billing_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.stripe_customer_id := NULL;
    ELSE
      NEW.stripe_customer_id := OLD.stripe_customer_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_billing_fields ON profiles;
CREATE TRIGGER protect_profile_billing_fields
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_billing_fields();

-- ── 3. AI coach usage (Hustler: 10 questions per calendar month) ─
CREATE TABLE IF NOT EXISTS ai_usage (
  id       BIGSERIAL PRIMARY KEY,
  user_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  used_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_time ON ai_usage(user_id, used_at DESC);

ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own AI usage" ON ai_usage;
CREATE POLICY "Users read own AI usage"
  ON ai_usage FOR SELECT USING (auth.uid() = user_id);

-- Atomically records one question if the user is under their monthly limit.
-- Returns the new usage row id and how many they've used this month;
-- usage_id is NULL when the limit is already reached. Server-only.
CREATE OR REPLACE FUNCTION public.consume_ai_query(p_user_id UUID, p_monthly_limit INT)
RETURNS TABLE (usage_id BIGINT, used INT)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  month_start TIMESTAMPTZ := date_trunc('month', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  current_count INT;
  new_id BIGINT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ai_usage:' || p_user_id::text));
  SELECT count(*) INTO current_count
  FROM ai_usage
  WHERE user_id = p_user_id AND used_at >= month_start;

  IF current_count >= p_monthly_limit THEN
    RETURN QUERY SELECT NULL::BIGINT, current_count;
    RETURN;
  END IF;

  INSERT INTO ai_usage (user_id) VALUES (p_user_id) RETURNING id INTO new_id;
  RETURN QUERY SELECT new_id, current_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_query(UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_query(UUID, INT) TO service_role;

-- ── 4. Annual check prefers a live subscription row ───────────
CREATE OR REPLACE FUNCTION public.is_annual_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Uses the user's most recent subscription row, same as the app does
  SELECT COALESCE((
    SELECT plan = 'annual' AND status IN ('active', 'trialing')
    FROM subscriptions
    WHERE user_id = auth.uid()
    -- Prefer a live subscription over a newer cancelled one
    ORDER BY (status IN ('active', 'trialing', 'past_due', 'unpaid')) DESC, updated_at DESC NULLS LAST
    LIMIT 1
  ), false);
$$;

-- ── Check: tables with row level security OFF (should return no rows) ──
SELECT tablename AS rls_off_table
FROM pg_tables
WHERE schemaname = 'public' AND NOT rowsecurity;
