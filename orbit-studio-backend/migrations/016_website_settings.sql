CREATE TABLE public.website_settings (
    id integer PRIMARY KEY CHECK (id = 1),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    content jsonb CHECK (jsonb_typeof(content) = 'object')
);

INSERT INTO public.website_settings (id) VALUES (1);
