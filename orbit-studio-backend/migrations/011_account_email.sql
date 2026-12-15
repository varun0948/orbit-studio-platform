ALTER TABLE public.users
    ADD COLUMN email_verified_at timestamptz,
    ADD COLUMN password_changed_at timestamptz;

CREATE TABLE public.account_email_challenges (
    id uuid PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    email text NOT NULL,
    purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX account_email_challenges_user ON public.account_email_challenges (user_id, purpose, created_at);
CREATE INDEX account_email_challenges_expiry ON public.account_email_challenges (expires_at);
