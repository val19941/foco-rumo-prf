CREATE TABLE public.account_data (user_id uuid PRIMARY KEY, payload jsonb NOT NULL, revision bigint NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_data TO authenticated;
GRANT ALL ON public.account_data TO service_role;
ALTER TABLE public.account_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own account data" ON public.account_data FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);