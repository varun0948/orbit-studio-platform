import {useEffect, useState} from 'react';
import {ArrowRight, CheckCircle2, Clock3, LoaderCircle, RefreshCw, ShieldCheck} from 'lucide-react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {apiRequest, errorMessage} from '../lib/api.js';
import {normalizedRole} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import {conferencePhoto} from '../assets/workspaces/homepagePhotos.js';
import PageIntro from '../component/PageIntro.jsx';

function ApplicationStatus({application, onApplyAgain, onRefreshRole}) {
    const content = {
        pending: {
            icon: Clock3,
            eyebrow: 'Application received',
            title: 'Your details are under review.',
            copy: 'An administrator will verify the application before owner tools become available.',
        },
        approved: {
            icon: CheckCircle2,
            eyebrow: 'Approved',
            title: 'Your owner access is ready.',
            copy: 'Refresh your session to open the owner workspace with the latest role.',
        },
        rejected: {
            icon: ShieldCheck,
            eyebrow: 'Needs another look',
            title: 'This application was not approved.',
            copy: application.reviewReason || 'Review the details and submit a new application when you are ready.',
        },
    }[application.status];
    const Icon = content.icon;

    return (
        <section className="surface-card p-7 sm:p-10">
            <span className="grid size-12 place-items-center rounded-full bg-sage-light text-forest">
                <Icon size={24} aria-hidden="true"/>
            </span>
            <p className="eyebrow mt-6">{content.eyebrow}</p>
            <h2 className="mt-3 font-display text-4xl">{content.title}</h2>
            <p className="mt-4 leading-7 text-ink/68">{content.copy}</p>
            <dl className="mt-7 grid gap-4 rounded-2xl bg-ivory p-5 sm:grid-cols-2">
                <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/45">Organisation</dt><dd className="mt-1 font-bold">{application.organisationName}</dd></div>
                <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/45">City</dt><dd className="mt-1 font-bold">{application.city}</dd></div>
            </dl>
            {application.status === 'rejected' && (
                <button className="button-primary mt-6" type="button" onClick={onApplyAgain}>Apply again</button>
            )}
            {application.status === 'approved' && (
                <button className="button-primary mt-6" type="button" onClick={onRefreshRole}>
                    <RefreshCw size={17} aria-hidden="true"/> Refresh access
                </button>
            )}
        </section>
    );
}

export default function OwnerApplication() {
    const {user, status, error: sessionError, retrySession} = useAuth();
    const [lookup, setLookup] = useState({userId: null, status: 'idle', application: null, error: ''});
    const [showForm, setShowForm] = useState(false);
    const [formError, setFormError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (status !== 'authenticated' || normalizedRole(user?.role) !== 'user') return;

        const controller = new AbortController();

        apiRequest('/api/owner-applications/me', {signal: controller.signal})
            .then((payload) => {
                setLookup({userId: String(user.id), status: 'success', application: payload?.data ?? null, error: ''});
                setShowForm(!payload?.data);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setLookup({userId: String(user.id), status: 'error', application: null, error: errorMessage(error, 'Unable to load your application.')});
            });

        return () => controller.abort();
    }, [status, user?.id, user?.role]);

    async function handleSubmit(event) {
        event.preventDefault();
        if (submitting) return;

        const form = event.currentTarget;
        const fields = new FormData(form);
        const payload = {
            organisationName: String(fields.get('organisationName') ?? '').trim(),
            city: String(fields.get('city') ?? '').trim(),
            contactPhone: String(fields.get('contactPhone') ?? '').trim(),
            message: String(fields.get('message') ?? '').trim(),
        };

        setSubmitting(true);
        setFormError('');

        try {
            const response = await apiRequest('/api/owner-applications', {
                method: 'POST',
                body: payload,
            });
            form.reset();
            setLookup({userId: String(user.id), status: 'success', application: response.data, error: ''});
            setShowForm(false);
        } catch (error) {
            setFormError(errorMessage(error, 'Unable to submit your application. Please try again.'));
        } finally {
            setSubmitting(false);
        }
    }

    const role = normalizedRole(user?.role);
    const lookupStatus = lookup.userId === String(user?.id) ? lookup.status : 'loading';

    return (
        <main id="main-content" className="pb-20">
            <PageIntro
                variant="owner"
                photo={conferencePhoto}
                eyebrow="For workspace operators"
                title="Put your space in front of the right teams."
                description="Owner access is verified manually. Tell us about the organisation and a reviewer will confirm the next step."
            />

            <section className="page-wrap grid gap-10 py-12 lg:grid-cols-[0.78fr_1.22fr]">
                <div>
                    <p className="eyebrow">How it works</p>
                    <p className="mt-4">Already approved? <Link className="text-link" to="/owner/login">Owner sign in</Link></p>
                    <ol className="mt-6 grid gap-5">
                        {[
                            'Create an account or sign in.',
                            'Share your organisation and contact details.',
                            'Wait for manual verification before publishing inventory.',
                        ].map((step, index) => (
                            <li key={step} className="flex gap-4 leading-7 text-ink/70">
                                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest text-sm font-extrabold text-white">{index + 1}</span>
                                {step}
                            </li>
                        ))}
                    </ol>
                </div>

                <div>
                    {status === 'loading' && (
                        <div className="surface-card grid min-h-72 place-items-center p-8" role="status">
                            <p className="flex items-center gap-3 font-bold"><LoaderCircle className="animate-spin text-forest" size={23} aria-hidden="true"/> Checking your account…</p>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="surface-card p-8" role="alert">
                            <h2 className="font-display text-3xl">We couldn’t check your account</h2>
                            <p className="mt-3 text-ink/68">{sessionError}</p>
                            <button className="button-primary mt-6" type="button" onClick={retrySession}>Try again</button>
                        </div>
                    )}

                    {status === 'unauthenticated' && (
                        <div className="surface-card p-8 sm:p-10">
                            <p className="eyebrow">Start securely</p>
                            <h2 className="mt-3 font-display text-4xl">Start your owner application.</h2>
                            <p className="mt-4 leading-7 text-ink/68">New here? Create an account and verify your email to apply.</p>
                            <div className="mt-6 flex flex-wrap items-center gap-3">
                                <Link className="button-primary" to="/register" state={{from: '/become-an-owner'}}>
                                    Create an account <ArrowRight size={17} aria-hidden="true"/>
                                </Link>
                                <Link className="button-secondary" to="/login" state={{from: '/become-an-owner'}}>
                                    Sign in to apply
                                </Link>
                            </div>
                        </div>
                    )}

                    {status === 'authenticated' && role === 'owner' && (
                        <div className="surface-card p-8 sm:p-10">
                            <CheckCircle2 className="text-forest" size={34} aria-hidden="true"/>
                            <p className="eyebrow mt-6">Owner access active</p>
                            <h2 className="mt-3 font-display text-4xl">You’re already verified.</h2>
                            <p className="mt-4 leading-7 text-ink/68">Open the owner dashboard to continue managing your workspaces on {brandName}.</p>
                            <Link className="button-primary mt-6" to="/owner">Open owner dashboard</Link>
                        </div>
                    )}

                    {status === 'authenticated' && role === 'admin' && (
                        <div className="surface-card p-8 sm:p-10">
                            <ShieldCheck className="text-forest" size={34} aria-hidden="true"/>
                            <h2 className="mt-5 font-display text-4xl">Administrator accounts don’t apply.</h2>
                            <p className="mt-4 leading-7 text-ink/68">Use the administration area to review member applications.</p>
                            <Link className="button-primary mt-6" to="/admin/dashboard">Open administration</Link>
                        </div>
                    )}

                    {status === 'authenticated' && role === 'user' && lookupStatus === 'loading' && (
                        <div className="surface-card grid min-h-72 place-items-center p-8" role="status">
                            <p className="flex items-center gap-3 font-bold"><LoaderCircle className="animate-spin text-forest" size={23} aria-hidden="true"/> Loading your application…</p>
                        </div>
                    )}

                    {status === 'authenticated' && role === 'user' && lookupStatus === 'error' && (
                        <div className="surface-card p-8" role="alert">
                            <h2 className="font-display text-3xl">Application unavailable</h2>
                            <p className="mt-3 text-ink/68">{lookup.error}</p>
                            <button className="button-primary mt-6" type="button" onClick={() => window.location.reload()}>Try again</button>
                        </div>
                    )}

                    {status === 'authenticated' && role === 'user' && lookupStatus === 'success' && lookup.application && !showForm && (
                        <ApplicationStatus
                            application={lookup.application}
                            onApplyAgain={() => setShowForm(true)}
                            onRefreshRole={retrySession}
                        />
                    )}

                    {status === 'authenticated' && role === 'user' && lookupStatus === 'success' && showForm && (
                        <form className="surface-card grid gap-5 p-7 sm:p-10" aria-busy={submitting} onSubmit={handleSubmit}>
                            <div>
                                <p className="eyebrow">Owner application</p>
                                <h2 className="mt-3 font-display text-4xl">Tell us about your space.</h2>
                            </div>
                            <label className="field-label">Organisation name<input className="field-control" name="organisationName" type="text" maxLength="160" required disabled={submitting}/></label>
                            <label className="field-label">City<input className="field-control" name="city" type="text" maxLength="120" required disabled={submitting}/></label>
                            <label className="field-label">Contact phone<span className="text-xs font-normal text-ink/55">Use international format, for example +919876543210.</span><input className="field-control" name="contactPhone" type="tel" autoComplete="tel" pattern="\+[1-9][0-9]{7,14}" required disabled={submitting}/></label>
                            <label className="field-label">About the workspace<textarea className="field-control min-h-32 resize-y" name="message" maxLength="2000" required disabled={submitting}/></label>
                            {formError && <p className="text-sm font-bold text-red-700" role="alert">{formError}</p>}
                            <div className="flex flex-wrap gap-3">
                                <button className="button-primary" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit application'}</button>
                                {lookup.application?.status === 'rejected' && <button className="button-secondary" type="button" disabled={submitting} onClick={() => setShowForm(false)}>Cancel</button>}
                            </div>
                        </form>
                    )}
                </div>
            </section>
        </main>
    );
}
