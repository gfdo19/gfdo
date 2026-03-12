ALTER TABLE public.samiti_registry
  ADD COLUMN IF NOT EXISTS dual_sync boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS file_storage text DEFAULT 'google_drive';