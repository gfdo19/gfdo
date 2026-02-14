-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Anyone can read samiti registry" ON public.samiti_registry;
DROP POLICY IF EXISTS "Service role can insert samiti registry" ON public.samiti_registry;
DROP POLICY IF EXISTS "Service role can update samiti registry" ON public.samiti_registry;

-- Create permissive policies
CREATE POLICY "Anyone can read samiti registry"
ON public.samiti_registry FOR SELECT
USING (true);

CREATE POLICY "Anyone can insert samiti registry"
ON public.samiti_registry FOR INSERT
WITH CHECK (true);

CREATE POLICY "Anyone can update samiti registry"
ON public.samiti_registry FOR UPDATE
USING (true);