import {useEffect, useState} from 'react';
import {Bell, LoaderCircle, Mail, RefreshCw, ShieldCheck, Smartphone, UserRound} from 'lucide-react';
import {apiRequest, errorMessage} from '../lib/api.js';

function valueOrNotSet(value) {
    return value || 'Not set';
}

export default function Account() {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState({attempt: -1, status: 'loading', profile: null, error: ''});

    useEffect(() => {
        const controller = new AbortController();

        apiRequest('/api/profile', {signal: controller.signal})
            .then((payload) => setState({attempt, status: 'success', profile: payload?.data, error: ''}))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setState({attempt, status: 'error', profile: null, error: errorMessage(error, 'Unable to load your profile.')});
            });

        return () => controller.abort();
    }, [attempt]);

    const viewState = state.attempt === attempt
        ? state
        : {status: 'loading', profile: null, error: ''};

    return (
        <main id="main-content" className="page-wrap py-12 pb-20 sm:py-16">
            <p className="eyebrow">Account</p>
            <h1 className="mt-3 font-display text-[clamp(3rem,7vw,5rem)] leading-none">Your profile.</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-ink/68">
                Profile data comes from the private API and is never inferred from a stale page.
            </p>

            {viewState.status === 'loading' && (
                <p className="flex min-h-72 items-center justify-center gap-3 font-bold" role="status">
                    <LoaderCircle className="animate-spin text-forest" size={24} aria-hidden="true"/> Loading profile…
                </p>
            )}

            {viewState.status === 'error' && (
                <section className="surface-card mt-10 max-w-xl p-8" role="alert">
                    <h2 className="font-display text-3xl">Profile unavailable</h2>
                    <p className="mt-3 text-ink/68">{viewState.error}</p>
                    <button className="button-primary mt-6" type="button" onClick={() => setAttempt((value) => value + 1)}>
                        <RefreshCw size={17} aria-hidden="true"/> Try again
                    </button>
                </section>
            )}

            {viewState.status === 'success' && viewState.profile && (
                <div className="mt-10 grid gap-5 lg:grid-cols-2">
                    <section className="surface-card p-7 sm:p-9" aria-labelledby="identity-heading">
                        <UserRound className="text-forest" size={28} aria-hidden="true"/>
                        <h2 id="identity-heading" className="mt-5 font-display text-3xl">Profile details</h2>
                        <dl className="mt-6 grid gap-5">
                            <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/50">Full name</dt><dd className="mt-1 font-bold">{viewState.profile.full_name}</dd></div>
                            <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/50">Email</dt><dd className="mt-1 font-bold">{viewState.profile.email}</dd></div>
                            <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/50">Team</dt><dd className="mt-1 font-bold">{valueOrNotSet(viewState.profile.teamName)}</dd></div>
                            <div><dt className="text-xs font-extrabold uppercase tracking-wider text-ink/50">Work styles</dt><dd className="mt-1 font-bold">{viewState.profile.workStyles?.length ? viewState.profile.workStyles.join(', ').replaceAll('_', ' ') : 'Not set'}</dd></div>
                        </dl>
                    </section>

                    <section className="surface-card p-7 sm:p-9" aria-labelledby="contact-heading">
                        <Bell className="text-terracotta" size={28} aria-hidden="true"/>
                        <h2 id="contact-heading" className="mt-5 font-display text-3xl">Contact preferences</h2>
                        <div className="mt-6 grid gap-4">
                            <div className="flex items-center justify-between gap-4 rounded-2xl bg-sage-light p-4">
                                <span className="inline-flex items-center gap-3 font-bold"><Mail className="text-forest" size={20} aria-hidden="true"/> Email updates</span>
                                <span className="text-sm font-extrabold text-forest">{viewState.profile.emailNotifications ? 'On' : 'Off'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4 rounded-2xl bg-sage-light p-4">
                                <span className="inline-flex items-center gap-3 font-bold"><Smartphone className="text-forest" size={20} aria-hidden="true"/> SMS updates</span>
                                <span className="text-sm font-extrabold text-forest">{viewState.profile.smsNotifications ? 'On' : 'Off'}</span>
                            </div>
                            <div className="rounded-2xl border border-line p-4">
                                <p className="text-sm text-ink/55">Mobile number</p>
                                <p className="mt-1 font-bold">{valueOrNotSet(viewState.profile.phone)}</p>
                                <p className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-forest">
                                    <ShieldCheck size={15} aria-hidden="true"/> {viewState.profile.phoneVerified ? 'Verified' : 'Not verified'}
                                </p>
                            </div>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
