import {useState} from 'react';
import {LogIn, Mail} from 'lucide-react';
import {Link, Navigate, useLocation, useNavigate} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {rememberStaffPortal} from '../context/staffTab.js';
import {brandName} from '../lib/siteDetails.js';
import {apiRequest, errorMessage} from '../lib/api.js';
import {dashboardPathFor, normalizedRole, safeAdminReturnTo, safeOwnerReturnTo, safeReturnTo} from '../lib/routes.js';
import PasswordInput from '../component/PasswordInput.jsx';
import AuthShowcase from '../component/AuthShowcase.jsx';
import {SessionError, SessionPending} from '../component/RouteStates.jsx';
import './Auth.css';

export default function Login({portal = 'member'}) {
    const location = useLocation();
    const authState = {from: location.state?.from ?? new URLSearchParams(location.search).get('returnTo')};
    const requestedReturn = safeReturnTo(authState.from, '');
    const owner = portal === 'owner';
    const admin = portal === 'admin';
    const navigate = useNavigate();
    const {user, status, setAuthenticatedUser} = useAuth();
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (portal === 'member' && (location.state?.portal === 'admin' || /^\/admin(?:[/?#]|$)/i.test(requestedReturn))) {
        return <Navigate to="/admin/login" state={{from: safeAdminReturnTo(authState.from)}} replace/>;
    }
    if (status === 'loading') return <SessionPending/>;
    if (status === 'error') return <SessionError/>;
    if (admin && status === 'authenticated' && normalizedRole(user?.role) === 'admin') {
        return <Navigate to={safeAdminReturnTo(authState.from)} replace/>;
    }
    if (owner && status === 'authenticated' && normalizedRole(user?.role) === 'owner') {
        return <Navigate to={safeOwnerReturnTo(authState.from)} replace/>;
    }
    if (portal === 'member' && requestedReturn && status === 'authenticated') {
        return <Navigate to={requestedReturn} replace/>;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;

        const form = event.currentTarget;
        const emailField = form.elements.namedItem('email');
        const passwordField = form.elements.namedItem('password');

        emailField.value = emailField.value.trim().toLowerCase();
        setError('');

        if (!form.reportValidity()) return;

        setIsSubmitting(true);

        try {
            const credentials = {
                method: 'POST',
                body: {
                    email: emailField.value,
                    password: passwordField.value,
                },
            };
            const endpoint = portal === 'member' ? '/api/auth/login' : '/api/auth/' + portal + '/login';
            const data = await apiRequest(endpoint, credentials);

            if (!data?.user) {
                setError('The server returned an unexpected response. Please try again.');
                return;
            }

            const destination = admin ? safeAdminReturnTo(authState.from)
                : owner ? safeOwnerReturnTo(authState.from)
                    : safeReturnTo(authState.from, dashboardPathFor(data.user));
            form.reset();
            if (portal === 'member') rememberStaffPortal(null);
            setAuthenticatedUser(data.user);
            navigate(destination, {replace: true});
        } catch (requestError) {
            if (requestError.code === 'EMAIL_VERIFICATION_REQUIRED') {
                navigate('/verify-email', {state: {...authState, portal, email: emailField.value}});
                return;
            }
            if (portal === 'member' && requestError.code === 'ADMIN_PORTAL_REQUIRED') {
                navigate('/admin/login', {replace: true, state: {from: safeAdminReturnTo(authState.from), email: emailField.value}});
                return;
            }
            if (portal === 'member' && requestError.code === 'OWNER_PORTAL_REQUIRED') {
                navigate('/owner/login', {replace: true, state: {from: safeOwnerReturnTo(authState.from), email: emailField.value}});
                return;
            }
            setError(errorMessage(requestError, 'Unable to complete sign-in. Please try again.'));
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main id="main-content" className="auth-page">
            <div className="auth-layout auth-layout-login">
                <AuthShowcase variant={owner ? 'owner' : 'login'}/>

                <div className="auth-form-panel">
                    <nav className="auth-mode-switch" aria-label="Account access">
                        {owner ? <>
                            <Link to="/owner/login" state={authState} aria-current="page">Owner sign in</Link>
                            <Link to="/owner/register">Owner registration</Link>
                        </> : admin ? <>
                            <Link to="/admin/login" state={authState} aria-current="page">Admin sign in</Link>
                            <Link to="/login">Member sign in</Link>
                        </> : <>
                            <Link to="/login" state={authState} aria-current="page">Sign in</Link>
                            <Link to="/register" state={authState}>Create account</Link>
                        </>}
                    </nav>

                    <form
                        className="auth-card"
                        aria-labelledby="login-title"
                        aria-busy={isSubmitting}
                        noValidate
                        onSubmit={handleSubmit}
                        onChange={() => setError('')}
                    >
                        <header>
                            <p className="eyebrow">{owner ? 'Workspace owners' : admin ? 'Administration' : 'Welcome back'}</p>
                            <h1 id="login-title">{owner ? 'Owner sign in' : admin ? 'Admin sign in' : 'Sign in'}</h1>
                            <p className="auth-intro">{owner
                                ? 'Sign in with your approved owner account to manage your spaces and booking requests.'
                                : admin ? 'Sign in with your administrator account.' : 'Your next workday is waiting. Pick up where you left off.'}</p>
                        </header>

                        <label className="field-label">
                            Email address
                            <span className="auth-input-wrap">
                                <Mail className="auth-input-icon" size={18} strokeWidth={1.6} aria-hidden="true"/>
                                <input
                                    className="field-control"
                                    name="email"
                                    type="email"
                                    autoComplete="username"
                                    placeholder="you@example.com"
                                    defaultValue={location.state?.email}
                                    required
                                    disabled={isSubmitting}
                                />
                            </span>
                        </label>

                        <PasswordInput autoComplete="current-password" disabled={isSubmitting}/>
                        <Link className="account-email-link sign-in-reset-link" to="/reset-password"
                              state={{...authState, portal}}>Forgot password?</Link>

                        {error && <p className="auth-error" role="alert">{error}</p>}

                        <button className="button-primary auth-submit" type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Signing in…' : <><LogIn size={18} aria-hidden="true"/> Sign in</>}
                        </button>

                        {owner ? <p className="auth-footer">
                            Have a workspace to list? <Link to="/become-an-owner">Apply for owner access</Link>
                        </p> : !admin && <>
                            <p className="auth-footer">New to {brandName}? <Link to="/register" state={authState}>Create an account</Link></p>
                            <p className="auth-footer">Manage a workspace? <Link to="/owner/login">Owner sign in</Link></p>
                        </>}
                    </form>
                </div>
            </div>
        </main>
    );
}
