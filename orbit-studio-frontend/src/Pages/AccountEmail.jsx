import {useId} from 'react';
import {ArrowLeft, ArrowRight, CircleCheck, KeyRound, Mail} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router';
import PasswordInput from '../component/PasswordInput.jsx';
import {rememberStaffPortal} from '../context/staffTab.js';
import useMutation from '../hooks/useMutation.js';
import {safeOwnerReturnTo, safeReturnTo} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import './Auth.css';

const signInPaths = new Map([
    ['member', {path: '/login', label: 'Sign in'}],
    ['owner', {path: '/owner/login', label: 'Owner sign in'}],
    ['admin', {path: '/admin/login', label: 'Admin sign in'}],
]);

function ResetRequestForm({initialEmail}) {
    const request = useMutation();

    async function sendLink(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const email = form.elements.namedItem('email');
        email.value = email.value.trim().toLowerCase();
        if (!form.reportValidity()) return;
        await request.run('/api/auth/password-reset/request', {
            method: 'POST',
            body: {email: email.value},
        }, 'If an account matches this address, check your inbox for a reset link.');
    }

    return (
        <form className="account-email-form" onSubmit={sendLink} aria-busy={request.pending} noValidate>
            <label className="field-label">
                Email address
                <span className="auth-input-wrap">
                    <Mail className="auth-input-icon" size={18} aria-hidden="true"/>
                    <input
                        className="field-control"
                        name="email"
                        type="email"
                        autoComplete="email"
                        defaultValue={initialEmail}
                        required
                        disabled={request.pending}
                    />
                </span>
            </label>
            {request.error && <p className="auth-error" role="alert">{request.error}</p>}
            {request.notice && <p className="account-email-notice" role="status">{request.notice}</p>}
            <button className="button-primary auth-submit" type="submit" disabled={request.pending}>
                {request.pending ? 'Sending...' : request.notice ? 'Send another link' : 'Send reset link'}
                <ArrowRight size={18} aria-hidden="true"/>
            </button>
        </form>
    );
}

function ResetConfirmationForm({token, onComplete, onRequestLink}) {
    const confirmation = useMutation();

    async function confirm(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const password = form.elements.namedItem('password');

        const length = [...password.value].length;
        password.setCustomValidity(length < 8 || length > 128 ? 'Use a password of 8 to 128 characters.' : '');
        if (!form.reportValidity()) return;

        const result = await confirmation.run('/api/auth/password-reset/confirm', {
            method: 'POST',
            body: {token, password: password.value},
        });
        if (result) onComplete(result.portal);
    }

    return (
        <form className="account-email-form" onSubmit={confirm} aria-busy={confirmation.pending} noValidate>
            <PasswordInput
                label="New password"
                autoComplete="new-password"
                disabled={confirmation.pending}
                hint="Use 8 to 128 characters."
            />
            {confirmation.error && <p className="auth-error" role="alert">{confirmation.error}</p>}
            <button className="button-primary auth-submit" type="submit" disabled={confirmation.pending}>
                {confirmation.pending ? 'Confirming...' : 'Update password'}
                <ArrowRight size={18} aria-hidden="true"/>
            </button>
            <button className="account-email-link" type="button" onClick={onRequestLink}
                    disabled={confirmation.pending}>
                Request a new link
            </button>
        </form>
    );
}

const verificationRequested = 'Check your inbox for the verification code. It may take a moment to arrive.';

function VerificationCodeForm({email, requested, onComplete, resumePath, resumeState}) {
    const codeHelpId = useId();
    const confirmation = useMutation();
    const request = useMutation();

    const pending = confirmation.pending || request.pending;
    const error = confirmation.error || request.error;
    const notice = request.notice || (
        requested ? verificationRequested : ''
    );

    const needsResume =
        confirmation.problem?.status === 403 ||
        request.problem?.status === 403;

    async function confirm(event) {
        event.preventDefault();

        if (pending || !event.currentTarget.reportValidity()) return;

        request.clear();

        const code = event.currentTarget.elements.namedItem('code').value;

        const result = await confirmation.run(
            '/api/auth/email-verification/confirm',
            {
                method: 'POST',
                body: {email, code},
            }
        );

        if (result) onComplete(result);
    }

    async function resend() {
        if (pending) return;

        confirmation.clear();

        await request.run(
            '/api/auth/email-verification/request',
            {
                method: 'POST',
                body: {email},
            },
            verificationRequested
        );
    }

    return (
        <form
            className="account-email-form"
            onSubmit={confirm}
            aria-busy={pending}
            noValidate
        >
            <label className="field-label">
                Verification code

                <input
                    className="field-control account-email-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    aria-describedby={codeHelpId}
                    aria-invalid={Boolean(confirmation.error)}
                    title="Enter the six-digit code"
                    required
                    disabled={pending}
                />
            </label>

            <p className="field-help" id={codeHelpId}>
                Use the six digits from your latest email.
                If the code expires, request another.
            </p>

            {error && (
                <p className="auth-error" role="alert">{error}</p>
            )}

            {notice && (
                <p className="account-email-notice" role="status">
                    {notice}
                </p>
            )}

            <button
                className="button-primary auth-submit"
                type="submit"
                disabled={pending}
            >
                {confirmation.pending ? 'Verifying...' : 'Verify email'}
                <ArrowRight size={18} aria-hidden="true"/>
            </button>

            <button
                className="account-email-link"
                type="button"
                onClick={resend}
                disabled={pending}
            >
                {request.pending ? 'Sending...' : 'Resend code'}
            </button>

            {needsResume && (
                <Link
                    className="account-email-link"
                    to={resumePath}
                    state={resumeState}
                    replace
                >
                    Resume signup
                </Link>
            )}
        </form>
    );
}

export default function AccountEmail({reset = false}) {
    const location = useLocation();
    const navigate = useNavigate();
    const fragment = new URLSearchParams(location.hash.slice(1));
    const token = reset ? fragment.get('token') : null;
    const portal = (reset ? fragment.get('portal') : null) ?? location.state?.portal;
    const signIn = signInPaths.get(portal) ?? signInPaths.get('member');
    const complete = reset && location.state?.complete === true && !token;
    const email = location.state?.email;
    const requested = location.state?.requested === true;
    const from = location.state?.from;
    const Icon = complete ? CircleCheck : reset ? KeyRound : Mail;
    const title = reset ? 'Reset your password' : 'Verify your email';

    function clearLink(confirmed, confirmedPortal = portal) {
        navigate(location.pathname, {
            replace: true,
            state: {portal: confirmedPortal, from, email, complete: confirmed}
        });
    }

    function finishSignup({portal: verifiedPortal}) {
        if (verifiedPortal === 'member') rememberStaffPortal(null);
        const destination = verifiedPortal === 'owner' ? safeOwnerReturnTo(from) : safeReturnTo(from);
        navigate(verifiedPortal === 'member' && /^\/(admin|owner)(?:[/?#]|$)/i.test(destination) ? '/account' : destination,
            {replace: true});
    }

    let intro;
    if (complete) intro = 'You can now sign in with your new password.';
    else if (reset) intro = token
        ? 'Choose a new password for your Orbit Studio account.'
        : 'Enter your account email to request a password reset link.';
    else if (!email) intro = 'Sign in with the email and password you used at signup to continue verification.';
    else intro = <>Enter the verification code for <strong className="break-all">{email}</strong>.</>;

    return (
        <main id="main-content" className="auth-page account-email-page">
            <section className="auth-card account-email-card" aria-labelledby="account-email-title">
                <header>
                    <Link className="account-email-brand" to="/">{brandName}</Link>
                    <span className="account-email-icon"><Icon size={25} aria-hidden="true"/></span>
                    <h1 id="account-email-title">{complete ? 'Password updated' : title}</h1>
                    <p className="auth-intro" role={complete || requested ? 'status' : undefined}>{intro}</p>
                </header>

                {!complete && reset && (token
                    ? <ResetConfirmationForm key={location.key} token={token}
                                             onComplete={confirmedPortal => clearLink(true, confirmedPortal)}
                                             onRequestLink={() => clearLink(false)}/>
                    : <ResetRequestForm key={location.key} initialEmail={email}/>)}
                {!complete && !reset && email && (
                    <VerificationCodeForm key={location.key} email={email} requested={requested}
                                          onComplete={finishSignup} resumePath={signIn.path}
                                          resumeState={{from, email, portal}}/>
                )}

                {(reset || !email) &&
                    <Link className="account-email-link" to={signIn.path} state={{from, email, portal}} replace>
                        <ArrowLeft size={16} aria-hidden="true"/>
                        {signIn.label}
                    </Link>}
            </section>
        </main>
    );
}
