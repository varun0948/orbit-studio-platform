ALTER TABLE public.workspaces ADD COLUMN slug text;

CREATE FUNCTION public.workspace_slug_base(title text, is_demo boolean) RETURNS text
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE
        WHEN base ~ '^([0-9]+|[0-9a-f]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
            THEN 'workspace-' || base
        ELSE base
    END
    FROM (
        SELECT trim(both '-' from left(regexp_replace(
            lower(regexp_replace(normalize(CASE WHEN is_demo THEN regexp_replace(title, U&'^Sample \00B7 ', '')
                ELSE title END, NFKD), U&'[\0300-\036F]', '', 'g') COLLATE "C"),
            '[^a-z0-9]+', '-', 'g'
        ), 100)) AS base
    ) normalized;
$$;

WITH bases AS (
    SELECT id, public.workspace_slug_base(name, demo_key IS NOT NULL) AS base FROM public.workspaces
), ranked AS (
    SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY id) AS position FROM bases
)
UPDATE public.workspaces w SET slug = CASE
    WHEN ranked.base = '' THEN 'workspace--' || w.id
    WHEN ranked.position = 1 THEN ranked.base
    ELSE ranked.base || '--' || w.id
END FROM ranked WHERE w.id = ranked.id;

ALTER TABLE public.workspaces ALTER COLUMN slug SET NOT NULL;
ALTER TABLE public.workspaces ADD CONSTRAINT workspace_slug_unique UNIQUE (slug);

CREATE FUNCTION public.assign_workspace_slug() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    base text := public.workspace_slug_base(NEW.name, NEW.demo_key IS NOT NULL);
BEGIN
    IF base = '' THEN
        NEW.slug := 'workspace--' || NEW.id;
    ELSE
        -- Serialize allocation for the same base. A double dash keeps generated suffixes out of the base namespace.
        PERFORM pg_advisory_xact_lock(201010820, hashtext(base));
        NEW.slug := CASE WHEN EXISTS (SELECT FROM public.workspaces WHERE slug = base)
            THEN base || '--' || NEW.id ELSE base END;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER assign_workspace_slug BEFORE INSERT ON public.workspaces
FOR EACH ROW EXECUTE FUNCTION public.assign_workspace_slug();
