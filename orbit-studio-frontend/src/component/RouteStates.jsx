import {AlertCircle, ArrowLeft, LoaderCircle, LockKeyhole} from 'lucide-react';
import {Link, Navigate, Outlet, useLocation} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {dashboardPathFor, normalizedRole, safeReturnTo} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';

function StateCard({icon, eyebrow, title, children}) {
    return (
        <main id="main-content" className="page-wrap grid min-h-[68vh] place-items-center py-16">
            <section className="surface-card w-full max-w-xl p-7 text-center sm:p-10">
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-sage-light text-forest">
                    {icon}
                </span>
                <p className="eyebrow mt-5">{eyebrow}</p>
                <h1 className="mt-3 font-display text-4xl leading-tight text-ink">{title}</h1>
                <div className="mx-auto mt-4 max-w-md leading-7 text-ink/70">{children}</div>
            </section>
        </main>
    );
}

export function SessionPending() {
    return (
        <StateCard
            icon={<LoaderCircle className="animate-spin" size={24} aria-hidden="true"/>}
            eyebrow="One moment"
            title="Checking your session"
        >
            <p role="status">We’re securely restoring your {brandName} account.</p>
        </StateCard>
    );
}

export function SessionError() {
    const {error, retrySession} = useAuth();

    return (
        <StateCard
            icon={<AlertCircle size={24} aria-hidden="true"/>}
            eyebrow="Connection issue"
            title="We couldn’t check your sign-in"
        >
            <p role="alert">{error}</p>
            <button className="button-primary mt-6" type="button" onClick={retrySession}>
                Try again
            </button>
        </StateCard>
    );
}

export function GuestOnlyRoute({authenticatedPath}) {
    const {user, status} = useAuth();
    const location = useLocation();

    if (status === 'loading') return <SessionPending/>;
    if (status === 'error') return <SessionError/>;
    if (status === 'authenticated') {
        if (authenticatedPath) return <Navigate to={authenticatedPath} replace/>;
        const requestedReturn = location.state?.from ?? new URLSearchParams(location.search).get('returnTo');
        return <Navigate to={safeReturnTo(requestedReturn, dashboardPathFor(user))} replace/>;
    }

    return <Outlet/>;
}

export function ProtectedRoute({roles, loginPath = '/login', logoutPath = '/'}) {
    const location = useLocation();
    const {user, status, logoutStatus, portal} = useAuth();

    if (status === 'loading') return <SessionPending/>;
    if (status === 'error') return <SessionError/>;

    if (status !== 'authenticated') {
        if (logoutStatus === 'success') return <Navigate to={logoutPath} replace/>;
        const from = location.pathname + location.search + location.hash;
        return <Navigate to={loginPath} replace state={{from, portal}}/>;
    }

    if (roles && !roles.includes(normalizedRole(user.role))) {
        return (
            <StateCard
                icon={<LockKeyhole size={24} aria-hidden="true"/>}
                eyebrow="Access limited"
                title="This area belongs to another role"
            >
                <p>Your account is signed in, but it does not have permission to open this page.</p>
                <Link className="button-primary mt-6" to={dashboardPathFor(user)}>
                    <ArrowLeft size={17} aria-hidden="true"/> Return to your signed-in home
                </Link>
                {(portal === 'admin' || portal === 'owner') && <p className="mt-4">
                    <Link className="text-link" to={loginPath} state={{from: location.pathname + location.search + location.hash, portal}}>
                        {portal === 'owner' ? 'Sign in with an owner account' : 'Sign in with an admin account'}
                    </Link>
                </p>}
            </StateCard>
        );
    }

    return <Outlet/>;
}
