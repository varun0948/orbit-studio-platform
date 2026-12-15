ALTER TABLE public.notification_captures
    ADD COLUMN recipient text,
    ADD COLUMN subject text;
