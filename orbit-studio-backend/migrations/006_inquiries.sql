CREATE TABLE public.inquiries (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id bigint NOT NULL REFERENCES public.workspaces(id),
    requester_id bigint NOT NULL REFERENCES public.users(id),
    type text NOT NULL CHECK (type IN ('general', 'tour', 'manager_meeting', 'team_intro')),
    message text NOT NULL CHECK (length(message) BETWEEN 1 AND 3000),
    requested_start_at timestamptz,
    work_styles text[] NOT NULL DEFAULT '{}' CHECK (
        array_position(work_styles, NULL) IS NULL
        AND work_styles <@ ARRAY['quiet', 'collaborative', 'client_facing', 'hybrid']
        AND cardinality(work_styles) <= 4
    ),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'responded', 'closed')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (requested_start_at IS NULL OR type IN ('tour', 'manager_meeting')),
    CHECK ((type = 'team_intro') = (cardinality(work_styles) > 0))
);
CREATE INDEX inquiries_workspace ON public.inquiries (workspace_id, status, updated_at DESC, id DESC);
CREATE INDEX inquiries_requester ON public.inquiries (requester_id, updated_at DESC, id DESC);

CREATE TABLE public.inquiry_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inquiry_id bigint NOT NULL REFERENCES public.inquiries(id) ON DELETE CASCADE,
    author_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    message text NOT NULL CHECK (length(message) BETWEEN 1 AND 3000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX inquiry_message_history ON public.inquiry_messages (inquiry_id, created_at, id);

CREATE TABLE public.inquiry_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inquiry_id bigint NOT NULL REFERENCES public.inquiries(id) ON DELETE CASCADE,
    actor_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    status text NOT NULL CHECK (status IN ('open', 'responded', 'closed')),
    event text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX inquiry_status_history ON public.inquiry_history (inquiry_id, created_at, id);

CREATE TABLE public.inquiry_proposals (
    inquiry_id bigint PRIMARY KEY REFERENCES public.inquiries(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('meeting', 'team_intro')),
    status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'declined', 'withdrawn')),
    proposed_start_at timestamptz,
    target_user_id bigint REFERENCES public.users(id),
    requester_decision text CHECK (requester_decision IN ('accepted', 'declined')),
    requester_decided_at timestamptz,
    target_decision text CHECK (target_decision IN ('accepted', 'declined')),
    target_decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((kind = 'meeting' AND proposed_start_at IS NOT NULL AND target_user_id IS NULL AND target_decision IS NULL)
        OR (kind = 'team_intro' AND target_user_id IS NOT NULL AND proposed_start_at IS NULL)),
    CHECK ((requester_decision IS NULL) = (requester_decided_at IS NULL)),
    CHECK ((target_decision IS NULL) = (target_decided_at IS NULL)),
    CHECK (status <> 'accepted' OR (requester_decision IS NOT DISTINCT FROM 'accepted'
        AND (kind = 'meeting' OR target_decision IS NOT DISTINCT FROM 'accepted')))
);
CREATE INDEX intro_targets ON public.inquiry_proposals (target_user_id, inquiry_id) WHERE target_user_id IS NOT NULL;
