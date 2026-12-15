ALTER TABLE public.users
    ADD COLUMN email_verification_required boolean NOT NULL DEFAULT false;

-- Keep unfinished public registrations from the verification-link rollout pending.
UPDATE public.users u
SET email_verification_required = true
FROM public.schema_migrations initial_verification
WHERE initial_verification.version = '011_account_email.sql'
    AND u.created_at >= initial_verification.applied_at
    AND u.self_registered
    AND u.role IN ('user', 'space_owner')
    AND u.email_verified_at IS NULL;

ALTER TABLE public.account_email_challenges
    ADD COLUMN failed_attempts smallint NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5);

DELETE FROM public.account_email_challenges WHERE purpose = 'verify';
