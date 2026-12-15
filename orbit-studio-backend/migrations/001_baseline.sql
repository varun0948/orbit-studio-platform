CREATE TABLE IF NOT EXISTS public.users (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name text NOT NULL CHECK (btrim(full_name) <> ''),
    email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(btrim(email))),
    password_hash text NOT NULL CHECK (password_hash <> ''),
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'space_owner', 'admin')),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.owner_applications (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    applicant_id bigint NOT NULL REFERENCES public.users(id),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by bigint REFERENCES public.users(id),
    reviewed_at timestamptz,
    workspace_name text NOT NULL CHECK (btrim(workspace_name) <> ''),
    city text NOT NULL CHECK (btrim(city) <> ''),
    CONSTRAINT owner_application_review_details CHECK (
        (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL)
        OR (status IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS owner_applications_one_active_per_applicant
    ON public.owner_applications (applicant_id) WHERE status IN ('pending', 'approved');
