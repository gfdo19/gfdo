
-- Create samiti_registry table for multi-tenant association management
CREATE TABLE public.samiti_registry (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  script_url TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.samiti_registry ENABLE ROW LEVEL SECURITY;

-- Anyone can read (to resolve samiti code to script URL)
CREATE POLICY "Anyone can read samiti registry"
ON public.samiti_registry
FOR SELECT
TO anon, authenticated
USING (true);

-- Only service role can insert/update (handled via edge function or direct)
CREATE POLICY "Service role can insert samiti registry"
ON public.samiti_registry
FOR INSERT
TO service_role
WITH CHECK (true);

CREATE POLICY "Service role can update samiti registry"
ON public.samiti_registry
FOR UPDATE
TO service_role
USING (true);
