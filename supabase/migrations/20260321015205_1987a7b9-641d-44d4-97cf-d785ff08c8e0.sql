
-- Push subscription টেবিল তৈরি
CREATE TABLE public.push_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  samiti_code TEXT NOT NULL,
  member_id TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(samiti_code, member_id, endpoint)
);

-- RLS enable
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- যেকোনো ক্লায়েন্ট insert/select/delete করতে পারবে (samiti_code + member_id দিয়ে ফিল্টার)
CREATE POLICY "Anyone can insert push subscription"
ON public.push_subscriptions FOR INSERT WITH CHECK (true);

CREATE POLICY "Anyone can read push subscriptions"
ON public.push_subscriptions FOR SELECT USING (true);

CREATE POLICY "Anyone can delete push subscriptions"
ON public.push_subscriptions FOR DELETE USING (true);
