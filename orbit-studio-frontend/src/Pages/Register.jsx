import {useId, useRef, useState} from 'react';
import {ArrowRight, Mail, UserRound} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {apiRequest, errorMessage} from '../lib/api.js';
import {dashboardPathFor, safeReturnTo} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import PasswordInput from '../component/PasswordInput.jsx';
import AuthShowcase from '../component/AuthShowcase.jsx';
import './Auth.css';

function SignupTerms({disabled}) {
    const dialog = useRef(null);
    const id = useId();
    const checkboxId = id + '-consent';
    const textId = id + '-consent-text';
    const dialogId = id + '-terms';
    const titleId = id + '-terms-title';

    return (
        <>
            <div className="signup-consent">
                <input id={checkboxId} name="termsAccepted" type="checkbox" aria-labelledby={textId}
                       required disabled={disabled}/>
                <div id={textId}>
                    <label htmlFor={checkboxId}>I agree to the</label>{' '}
                    <button type="button" className="signup-terms-link" aria-haspopup="dialog"
                            aria-controls={dialogId} disabled={disabled} onClick={() => dialog.current.showModal()}>
                        Terms and Conditions
                    </button>.
                </div>
            </div>
            <dialog id={dialogId} ref={dialog} className="signup-terms-dialog" aria-labelledby={titleId}>
                <div>
                    <p className="eyebrow">Draft for local use</p>
                    <h2 id={titleId}>Terms and Conditions</h2>
                    <ul>
                        <li>Use accurate contact details and keep your sign-in credentials private.</li>
                        <li>A booking request needs the space owner's approval. Check My Bookings for confirmation before visiting.</li>
                        <li>Follow the opening hours and any house rules shown on the workspace listing.</li>
                        <li>Use My Bookings to review your requests and cancel when that option is available.</li>
                    </ul>
                    <button type="button" className="button-secondary" onClick={() => dialog.current.close()} autoFocus>
                        Close
                    </button>
                </div>
            </dialog>
        </>
    );
}

export default function Register({owner = false}) {
    const location = useLocation();
    const from = owner ? '/become-an-owner' : location.state?.from ?? new URLSearchParams(location.search).get('returnTo');
    const authState = {from};
    const navigate = useNavigate();
    const {setAuthenticatedUser} = useAuth();
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    function handleChange(event) {
        event.currentTarget.elements.namedItem('password').setCustomValidity('');
        event.currentTarget.elements.namedItem('passwordConfirmation').setCustomValidity('');
        setError('');
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;

        const form = event.currentTarget;
        const nameField = form.elements.namedItem('full_name');
        const emailField = form.elements.namedItem('email');
        const passwordField = form.elements.namedItem('password');
        const confirmationField = form.elements.namedItem('passwordConfirmation');

        nameField.value = nameField.value.trim();
        emailField.value = emailField.value.trim().toLowerCase();
        passwordField.setCustomValidity('');
        confirmationField.setCustomValidity('');

        const passwordLength = [...passwordField.value].length;
        if (passwordLength < 8 || passwordLength > 128) {
            passwordField.setCustomValidity('Use a password of 8–128 characters.');
        }
        if (confirmationField.value && confirmationField.value !== passwordField.value) {
            confirmationField.setCustomValidity('Your passwords do not match.');
        }

        if (!form.reportValidity()) return;

        const from = safeReturnTo(authState.from, '');

        setError('');
        setIsSubmitting(true);

        try {
            const data = await apiRequest('/api/auth/register', {
                method: 'POST',
                body: {
                    full_name: nameField.value,
                    email: emailField.value,
                    password: passwordField.value,
                    termsAccepted: form.elements.namedItem('termsAccepted').checked,
                },
            });

            if (data?.verificationRequired) {
                navigate('/verify-email', {replace: true, state: {from, email: emailField.value, requested: true}});
                return;
            }

            if (!data?.user) {
                setError('The server returned an unexpected response. Please try again.');
                return;
            }

            const destination = from || dashboardPathFor(data.user);
            form.reset();
            setAuthenticatedUser(data.user);
            navigate(destination, {replace: true});
        } catch (requestError) {
            setError(errorMessage(requestError, 'Unable to create your account. Please try again.'));
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main id="main-content" className="auth-page">
            <div className="auth-layout auth-layout-register">
                <AuthShowcase variant={owner ? 'owner' : 'register'}/>

                <div className="auth-form-panel">
                    <nav className="auth-mode-switch" aria-label="Account access">
                        <Link to={owner ? '/owner/login' : '/login'} state={authState}>{owner ? 'Owner sign in' : 'Sign in'}</Link>
                        <Link to={owner ? '/owner/register' : '/register'} state={authState} aria-current="page">Create account</Link>
                    </nav>

                    <form
                        className="auth-card"
                        aria-labelledby="register-title"
                        aria-busy={isSubmitting}
                        noValidate
                        onSubmit={handleSubmit}
                        onChange={handleChange}
                    >
                        <header>
                            <p className="eyebrow">{owner ? 'Workspace owners' : 'Join ' + brandName}</p>
                            <h1 id="register-title">{owner ? 'Create your space owner account' : 'Create your account'}</h1>
                            <p className="auth-intro">{owner
                                ? 'Verify your email to start your owner application.'
                                : "Next, we'll send a verification code to your email."}</p>
                        </header>

                        <label className="field-label">
                            Full name
                            <span className="auth-input-wrap">
                                <UserRound className="auth-input-icon" size={18} strokeWidth={1.6} aria-hidden="true"/>
                                <input
                                    className="field-control"
                                    name="full_name"
                                    type="text"
                                    autoComplete="name"
                                    placeholder="Your full name"
                                    maxLength="120"
                                    required
                                    disabled={isSubmitting}
                                />
                            </span>
                        </label>

                        <label className="field-label">
                            Email address
                            <span className="auth-input-wrap">
                                <Mail className="auth-input-icon" size={18} strokeWidth={1.6} aria-hidden="true"/>
                                <input
                                    className="field-control"
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    placeholder="you@example.com"
                                    required
                                    disabled={isSubmitting}
                                />
                            </span>
                        </label>

                        <PasswordInput
                            autoComplete="new-password"
                            disabled={isSubmitting}
                            hint="Use 8–128 characters. Spaces are allowed."
                        />

                        <PasswordInput
                            name="passwordConfirmation"
                            label="Confirm password"
                            placeholder="Enter your password again"
                            autoComplete="new-password"
                            disabled={isSubmitting}
                        />

                        <SignupTerms disabled={isSubmitting}/>

                        {error && <p className="auth-error" role="alert">{error}</p>}

                        <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Sending verification email…' : <>Next <ArrowRight size={18} aria-hidden="true"/></>}
                        </button>

                        <p className="auth-footer">
                            Already have an account? <Link to="/login" state={authState}>{owner ? 'Sign in to apply' : 'Sign in'}</Link>
                        </p>
                    </form>
                </div>
            </div>
        </main>
    );
}
