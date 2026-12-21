ALTER TABLE public.users
    DROP CONSTRAINT users_account_status_check,
    ADD CONSTRAINT users_account_status_check CHECK (account_status IN ('active', 'disabled', 'suspended'));
