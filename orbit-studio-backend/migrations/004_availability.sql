CREATE TABLE public.search_events (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX search_event_dates ON public.search_events (created_at, id);

CREATE TABLE public.bookings (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id bigint NOT NULL REFERENCES public.workspaces(id),
    customer_id bigint NOT NULL REFERENCES public.users(id),
    workspace_name text NOT NULL,
    time_zone text NOT NULL,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    party_size integer NOT NULL CHECK (party_size BETWEEN 1 AND 10000),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'completed')),
    price_minor integer NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
    total_minor bigint NOT NULL CHECK (total_minor BETWEEN 0 AND 8000000000000),
    currency text NOT NULL CHECK (currency = 'INR'),
    price_per text NOT NULL CHECK (price_per IN ('seat', 'workspace')),
    notes text CHECK (length(notes) BETWEEN 1 AND 2000),
    search_id uuid REFERENCES public.search_events(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    confirmed_at timestamptz,
    completed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (start_at < end_at AND end_at - start_at <= interval '8 hours'),
    CHECK (status NOT IN ('confirmed', 'completed') OR confirmed_at IS NOT NULL),
    CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);

CREATE INDEX bookings_inventory ON public.bookings (workspace_id, end_at, start_at) WHERE status = 'confirmed';
CREATE INDEX bookings_by_workspace ON public.bookings (workspace_id, status, start_at, end_at);
CREATE INDEX bookings_by_customer ON public.bookings (customer_id, status, created_at DESC, id DESC);
CREATE INDEX bookings_pending_expiry ON public.bookings (start_at, id) WHERE status = 'pending';
CREATE INDEX bookings_reporting ON public.bookings (end_at, confirmed_at) WHERE confirmed_at IS NOT NULL;
CREATE INDEX bookings_attribution ON public.bookings (search_id, confirmed_at) WHERE search_id IS NOT NULL;
