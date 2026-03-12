ALTER TABLE public.samiti_registry 
ADD COLUMN IF NOT EXISTS backend_type TEXT DEFAULT 'google_sheets',
ADD COLUMN IF NOT EXISTS mysql_api_url TEXT DEFAULT '',
ADD COLUMN IF NOT EXISTS mysql_api_token TEXT DEFAULT '';