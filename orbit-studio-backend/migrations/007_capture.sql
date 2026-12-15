ALTER TABLE public.phone_challenges
    ADD CONSTRAINT phone_challenge_code_hash CHECK (code_hash ~ '^[0-9a-f]{64}$');
CREATE INDEX phone_challenges_expiry ON public.phone_challenges (expires_at);

CREATE TABLE public.notification_captures (
    reference text PRIMARY KEY,
    channel text NOT NULL CHECK (channel IN ('email', 'sms')),
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX notification_capture_retention ON public.notification_captures (created_at);
