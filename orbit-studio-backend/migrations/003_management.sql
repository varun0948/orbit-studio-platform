ALTER TABLE public.owner_applications
    ADD COLUMN contact_phone text CHECK (contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
    ADD COLUMN message text CHECK (length(message) BETWEEN 1 AND 2000),
    ADD COLUMN review_reason text CHECK (length(review_reason) BETWEEN 1 AND 1000);

DROP INDEX public.owner_applications_one_active_per_applicant;
CREATE UNIQUE INDEX owner_applications_one_pending ON public.owner_applications (applicant_id)
    WHERE status = 'pending';
CREATE INDEX owner_applications_applicant ON public.owner_applications (applicant_id, applied_at DESC, id DESC);
CREATE INDEX owner_applications_review ON public.owner_applications (status, applied_at DESC, id DESC);

CREATE TABLE public.audit_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    actor_role text CHECK (actor_role IN ('user', 'owner', 'admin')),
    resource_type text NOT NULL,
    resource_id text NOT NULL,
    event_type text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    metadata jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX audit_event_chronology ON public.audit_events (created_at DESC, id DESC);

CREATE TABLE public.workspaces (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner_id bigint NOT NULL REFERENCES public.users(id),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
    description text CHECK (length(btrim(description)) BETWEEN 1 AND 5000),
    type text CHECK (type IN ('private_cabin', 'shared_desk', 'meeting_room')),
    inventory_mode text CHECK (inventory_mode IN ('exclusive', 'shared')),
    capacity integer CHECK (capacity BETWEEN 1 AND 10000),
    area_sq_ft integer CHECK (area_sq_ft BETWEEN 1 AND 10000000),
    city text CHECK (length(btrim(city)) BETWEEN 1 AND 120),
    locality text CHECK (length(btrim(locality)) BETWEEN 1 AND 120),
    address_line text CHECK (length(btrim(address_line)) BETWEEN 1 AND 300),
    time_zone text CHECK (length(time_zone) BETWEEN 1 AND 100),
    price_minor integer CHECK (price_minor BETWEEN 0 AND 100000000),
    currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    work_styles text[] NOT NULL DEFAULT '{}' CHECK (
        array_position(work_styles, NULL) IS NULL
        AND work_styles <@ ARRAY['quiet', 'collaborative', 'client_facing', 'hybrid']
        AND cardinality(work_styles) <= 4
    ),
    images jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(images) = 'array'),
    house_rules text CHECK (length(btrim(house_rules)) BETWEEN 1 AND 3000),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'published', 'rejected', 'paused')),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    schedule_version integer NOT NULL DEFAULT 1 CHECK (schedule_version > 0),
    review_reason text CHECK (length(review_reason) BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (status NOT IN ('pending_review', 'published') OR (
        description IS NOT NULL AND type IS NOT NULL AND inventory_mode IS NOT NULL AND capacity IS NOT NULL
        AND area_sq_ft IS NOT NULL AND city IS NOT NULL AND locality IS NOT NULL AND address_line IS NOT NULL
        AND time_zone IS NOT NULL AND price_minor IS NOT NULL AND jsonb_array_length(images) > 0
    ))
);

CREATE INDEX owner_workspaces ON public.workspaces (owner_id, id);
CREATE INDEX published_workspace_location ON public.workspaces (lower(city), lower(locality), type) WHERE status = 'published';
CREATE INDEX published_workspace_type ON public.workspaces (type) WHERE status = 'published';
CREATE INDEX workspace_review ON public.workspaces (status, updated_at DESC, id DESC);

CREATE TABLE public.amenities (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 60),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    active boolean NOT NULL DEFAULT true
);

INSERT INTO public.amenities (slug, name) VALUES
    ('wifi', 'Wi-Fi'), ('meeting-rooms', 'Meeting rooms'), ('parking', 'Parking'),
    ('power-backup', 'Power backup'), ('cafeteria', 'Cafeteria'), ('security', 'Security');

CREATE TABLE public.workspace_amenities (
    workspace_id bigint NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    amenity_id bigint NOT NULL REFERENCES public.amenities(id),
    PRIMARY KEY (workspace_id, amenity_id)
);

CREATE INDEX amenity_workspace_assignments ON public.workspace_amenities (amenity_id, workspace_id);

CREATE TABLE public.workspace_weekly_hours (
    workspace_id bigint NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1410 AND start_minute % 30 = 0),
    end_minute smallint NOT NULL CHECK (end_minute BETWEEN 30 AND 1440 AND end_minute % 30 = 0),
    PRIMARY KEY (workspace_id, weekday, start_minute),
    CHECK (start_minute < end_minute)
);

CREATE TABLE public.workspace_blocks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id bigint NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    reason text CHECK (length(reason) BETWEEN 1 AND 1000),
    CHECK (start_at < end_at)
);

CREATE INDEX workspace_block_interval ON public.workspace_blocks (workspace_id, start_at, end_at);
