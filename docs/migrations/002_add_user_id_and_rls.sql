-- Migration: Add user_id ownership column and Row Level Security to public.investigations.
-- Preserves all existing legacy records with user_id = NULL (never assigned to any user).

ALTER TABLE public.investigations
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id);

CREATE INDEX IF NOT EXISTS idx_investigations_user_id_created_at
ON public.investigations (user_id, created_at DESC);

ALTER TABLE public.investigations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own investigations" ON public.investigations;
CREATE POLICY "Users can view own investigations"
ON public.investigations
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own investigations" ON public.investigations;
CREATE POLICY "Users can insert own investigations"
ON public.investigations
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own investigations" ON public.investigations;
CREATE POLICY "Users can update own investigations"
ON public.investigations
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own investigations" ON public.investigations;
CREATE POLICY "Users can delete own investigations"
ON public.investigations
FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
