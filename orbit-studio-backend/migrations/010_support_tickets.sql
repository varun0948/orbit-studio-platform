CREATE TABLE public.support_tickets (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requester_id bigint NOT NULL REFERENCES public.users(id),
    booking_id bigint REFERENCES public.bookings(id) ON DELETE SET NULL,
    subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 120),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX support_tickets_requester_recent
    ON public.support_tickets (requester_id, updated_at DESC, id DESC);
CREATE INDEX support_tickets_recent
    ON public.support_tickets (updated_at DESC, id DESC);
CREATE INDEX support_tickets_status_recent
    ON public.support_tickets (status, updated_at DESC, id DESC);

CREATE TABLE public.support_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id bigint NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    author_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    role text NOT NULL CHECK (role IN ('member', 'admin')),
    message text NOT NULL CHECK (length(message) BETWEEN 1 AND 3000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX support_messages_ticket ON public.support_messages (ticket_id, created_at, id);

ALTER TABLE public.idempotency_keys DROP CONSTRAINT idempotency_keys_operation_check;
ALTER TABLE public.idempotency_keys ADD CONSTRAINT idempotency_keys_operation_check
    CHECK (operation IN ('booking', 'inquiry', 'support-ticket', 'support-message'));
