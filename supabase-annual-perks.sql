-- ══════════════════════════════════════════════════════════════
-- DasherPro — Pro Annual perks
-- Run once in Supabase: SQL Editor → New Query → paste → Run
-- Safe to run more than once.
-- ══════════════════════════════════════════════════════════════

-- ── Helper: is the signed-in user an active Pro Annual member? ─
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

-- ── Founding members ──────────────────────────────────────────
-- One permanent number per annual member (#1, #2, ...). Never reused.
CREATE TABLE IF NOT EXISTS founding_members (
  user_id        UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  member_number  BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  joined_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE founding_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own founding number" ON founding_members;
CREATE POLICY "Users read own founding number"
  ON founding_members FOR SELECT USING (auth.uid() = user_id);

-- Give numbers to paying (not trial) annual members who don't have one yet,
-- in the order they subscribed. The NOT EXISTS filter keeps re-runs from
-- skipping numbers.
INSERT INTO founding_members (user_id)
SELECT s.user_id
FROM subscriptions s
WHERE s.plan = 'annual' AND s.status = 'active' AND s.user_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM founding_members f WHERE f.user_id = s.user_id)
GROUP BY s.user_id
ORDER BY MIN(s.created_at);

-- ── Messages to the founder ───────────────────────────────────
-- Written only by the server (/api/founder-message).
CREATE TABLE IF NOT EXISTS founder_messages (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT,
  city        TEXT,
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_founder_messages_user_time
  ON founder_messages(user_id, created_at DESC);

ALTER TABLE founder_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own founder messages" ON founder_messages;
CREATE POLICY "Users read own founder messages"
  ON founder_messages FOR SELECT USING (auth.uid() = user_id);

-- Atomic rate limit: lock per user, count the last 24h, insert only if under
-- the limit. Returns false when the limit is reached. Server-only.
CREATE OR REPLACE FUNCTION public.submit_founder_message(
  p_user_id UUID, p_email TEXT, p_city TEXT, p_message TEXT, p_max_per_day INT
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  recent INT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('founder_messages:' || p_user_id::text));
  SELECT count(*) INTO recent
  FROM founder_messages
  WHERE user_id = p_user_id AND created_at > NOW() - INTERVAL '24 hours';
  IF recent >= p_max_per_day THEN
    RETURN false;
  END IF;
  INSERT INTO founder_messages (user_id, email, city, message)
  VALUES (p_user_id, p_email, p_city, p_message);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_founder_message(UUID, TEXT, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_founder_message(UUID, TEXT, TEXT, TEXT, INT) TO service_role;

-- ── Shift log (feeds the yearly tax report) ───────────────────
CREATE TABLE IF NOT EXISTS shift_logs (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  shift_date  DATE NOT NULL,
  earnings    NUMERIC(10,2) NOT NULL CHECK (earnings >= 0 AND earnings <= 100000),
  miles       NUMERIC(8,1)  NOT NULL CHECK (miles >= 0 AND miles <= 2000),
  hours       NUMERIC(5,2)  CHECK (hours IS NULL OR (hours >= 0 AND hours <= 24)),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shift_logs_user_date ON shift_logs(user_id, shift_date);

ALTER TABLE shift_logs ENABLE ROW LEVEL SECURITY;

-- Members can always see and delete their own history, even after cancelling.
DROP POLICY IF EXISTS "Users read own shifts" ON shift_logs;
CREATE POLICY "Users read own shifts"
  ON shift_logs FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own shifts" ON shift_logs;
CREATE POLICY "Users delete own shifts"
  ON shift_logs FOR DELETE USING (auth.uid() = user_id);

-- Adding shifts is a Pro Annual perk.
DROP POLICY IF EXISTS "Annual members add shifts" ON shift_logs;
CREATE POLICY "Annual members add shifts"
  ON shift_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id AND public.is_annual_member());

-- Cap each member's shift log so the table can't be flooded.
CREATE OR REPLACE FUNCTION public.enforce_shift_log_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('shift_logs:' || NEW.user_id::text));
  IF (SELECT count(*) FROM shift_logs WHERE user_id = NEW.user_id) >= 5000 THEN
    RAISE EXCEPTION 'Shift log limit reached (5000 shifts)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS shift_log_cap ON shift_logs;
CREATE TRIGGER shift_log_cap
  BEFORE INSERT ON shift_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_shift_log_cap();
