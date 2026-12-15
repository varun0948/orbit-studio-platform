ALTER TABLE public.users
    ADD COLUMN terms_accepted_at timestamptz,
    ADD COLUMN preferred_city text
        CHECK (preferred_city = btrim(preferred_city) AND char_length(preferred_city) BETWEEN 1 AND 120),
    ADD COLUMN preferred_locality text
        CHECK (preferred_locality = btrim(preferred_locality) AND char_length(preferred_locality) BETWEEN 1 AND 120),
    ADD CONSTRAINT users_preferred_locality_city
        CHECK (preferred_locality IS NULL OR preferred_city IS NOT NULL);
