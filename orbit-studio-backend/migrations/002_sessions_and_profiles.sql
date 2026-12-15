ALTER TABLE public.users
    ADD COLUMN account_status text NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'disabled')),
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN self_registered boolean NOT NULL DEFAULT true,
    ADD COLUMN phone text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
    ADD COLUMN phone_verified_at timestamptz,
    ADD COLUMN email_notifications boolean NOT NULL DEFAULT true,
    ADD COLUMN sms_notifications boolean NOT NULL DEFAULT false,
    ADD COLUMN team_name text CHECK (length(team_name) BETWEEN 1 AND 120),
    ADD COLUMN work_styles text[] NOT NULL DEFAULT '{}' CHECK (
        array_position(work_styles, NULL) IS NULL
        AND work_styles <@ ARRAY['quiet', 'collaborative', 'client_facing', 'hybrid']
        AND cardinality(work_styles) <= 4
    ),
    ADD COLUMN intro_opt_in boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT verified_phone_required CHECK (
        (phone_verified_at IS NULL OR phone IS NOT NULL)
        AND (NOT sms_notifications OR phone_verified_at IS NOT NULL)
    ),
    ADD CONSTRAINT team_details_required CHECK (
        NOT intro_opt_in OR (team_name IS NOT NULL AND cardinality(work_styles) > 0)
    );

UPDATE public.users SET self_registered = false WHERE role = 'admin';

CREATE TABLE public.auth_upgrade (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    upgraded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO public.auth_upgrade DEFAULT VALUES;

CREATE TABLE public.sessions (
    token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL,
    revoked_at timestamptz,
    CHECK (expires_at > created_at)
);

CREATE INDEX sessions_expiry ON public.sessions (expires_at);
CREATE INDEX sessions_user ON public.sessions (user_id);

CREATE TABLE public.rate_limits (
    bucket text PRIMARY KEY,
    attempts integer NOT NULL CHECK (attempts > 0),
    expires_at timestamptz NOT NULL
);

CREATE INDEX rate_limits_expiry ON public.rate_limits (expires_at);

CREATE TABLE public.phone_challenges (
    id uuid PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
    code_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    used_at timestamptz
);

CREATE INDEX phone_challenges_user ON public.phone_challenges (user_id);
