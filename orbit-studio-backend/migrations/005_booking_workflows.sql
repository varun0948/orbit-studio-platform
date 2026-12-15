CREATE TABLE public.booking_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id bigint NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'completed')),
    actor_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reason text CHECK (length(reason) BETWEEN 1 AND 1000)
);
CREATE INDEX booking_status_history ON public.booking_history (booking_id, created_at, id);

CREATE TABLE public.booking_feedback (
    booking_id bigint PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
    requester_id bigint NOT NULL REFERENCES public.users(id),
    satisfaction_rating smallint NOT NULL CHECK (satisfaction_rating BETWEEN 1 AND 5),
    match_rating smallint CHECK (match_rating BETWEEN 1 AND 5),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX feedback_reporting ON public.booking_feedback (created_at);

CREATE TABLE public.idempotency_keys (
    actor_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    operation text NOT NULL CHECK (operation IN ('booking', 'inquiry')),
    request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
    fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    response_status smallint NOT NULL CHECK (response_status BETWEEN 200 AND 299),
    response_body text NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '24 hours',
    PRIMARY KEY (actor_id, operation, request_key)
);
CREATE INDEX idempotency_expiry ON public.idempotency_keys (expires_at);

CREATE TABLE public.notification_outbox (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id bigint NOT NULL REFERENCES public.audit_events(id),
    recipient_id bigint NOT NULL REFERENCES public.users(id),
    channel text NOT NULL CHECK (channel IN ('email', 'sms')),
    deduplication_key text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'captured', 'skipped', 'failed')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    lease_until timestamptz,
    lease_token uuid,
    provider_reference text,
    last_error text,
    finished_at timestamptz,
    UNIQUE (event_id, recipient_id, channel),
    CHECK ((status = 'sending') = (lease_until IS NOT NULL AND lease_token IS NOT NULL))
);
CREATE INDEX outbox_pending ON public.notification_outbox (next_attempt_at, id) WHERE status = 'pending';
CREATE INDEX outbox_lease ON public.notification_outbox (lease_until, id) WHERE status = 'sending';
