CREATE TABLE public.pending_signups (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    full_name text NOT NULL,
    password_hash text NOT NULL,
    terms_accepted_at timestamptz NOT NULL,
    code_id uuid NOT NULL UNIQUE,
    code_issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    code_expires_at timestamptz NOT NULL,
    failed_attempts smallint NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
    expires_at timestamptz NOT NULL,
    CHECK (code_expires_at > code_issued_at AND expires_at >= code_expires_at)
);

CREATE INDEX pending_signups_expiry ON public.pending_signups (expires_at);

ALTER TABLE public.notification_outbox
    ALTER COLUMN recipient_id DROP NOT NULL,
    ADD COLUMN pending_signup_id uuid REFERENCES public.pending_signups(id) ON DELETE CASCADE,
    ADD CONSTRAINT outbox_one_recipient CHECK ((recipient_id IS NULL) <> (pending_signup_id IS NULL));

CREATE INDEX outbox_pending_signup_recipient ON public.notification_outbox (pending_signup_id)
    WHERE pending_signup_id IS NOT NULL;
