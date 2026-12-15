import {useEffect, useState} from 'react';
import {CircleCheck} from 'lucide-react';
import {useAuth} from '../context/authContext.js';
import {normalizedRole} from '../lib/routes.js';
import {styles} from '../lib/workspace.js';
import useResource from '../hooks/useResource.js';
import useMutation from '../hooks/useMutation.js';
import {CheckOptions, DashboardFrame, Feedback, ResourceState} from '../component/WorkspaceUI.jsx';

function ProfileForm({profile, refresh, path}) {
    const {user, setAuthenticatedUser} = useAuth();
    const [draft, setDraft] = useState({...profile, phone: profile.phone || '', teamName: profile.teamName || ''});
    const save = useMutation();
    const emailVerified = profile.emailVerified ?? profile.email_verified ?? user.email_verified;

    function update(event) {
        const {name, value, type, checked} = event.target;
        setDraft(current => ({...current, [name]: type === 'checkbox' ? checked : value}));
    }

    async function persist(event) {
        event.preventDefault();
        const body = {
            full_name: draft.full_name.trim(),
            phone: draft.phone.trim() || null,
            emailNotifications: draft.emailNotifications,
            teamName: draft.teamName.trim() || null,
            workStyles: draft.workStyles,
            introOptIn: draft.introOptIn,
        };
        const result = await save.run(path, {method: 'PATCH', body}, 'Your profile and preferences have been saved.');
        if (result) {
            const updated = result.data;
            setDraft({...updated, phone: updated.phone || '', teamName: updated.teamName || ''});
            setAuthenticatedUser({
                ...user,
                id: updated.id,
                full_name: updated.full_name,
                email: updated.email,
                role: updated.role,
                email_verified: updated.emailVerified ?? updated.email_verified ?? emailVerified,
            });
            refresh();
        }
    }

    return (
        <div className="profile-layout">
            <form className="surface-card panel-pad stack-form" onSubmit={persist} aria-label="Profile settings">
                <fieldset disabled={save.pending}>
                    <h2 className="panel-title">About you and your team</h2>
                    <label className="field-label">Full name
                        <input className="field-control" name="full_name" required maxLength="120" autoComplete="name"
                               value={draft.full_name} onChange={update}/>
                    </label>
                    <p className="field-help">Account role is {normalizedRole(profile.role)}.</p>
                    <label className="field-label">Phone number (optional)
                        <input className="field-control" type="tel" name="phone" autoComplete="tel"
                               placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" value={draft.phone}
                               onChange={update}/>
                        <span className="field-help">Include the country code.</span>
                    </label>
                    <label className="field-label">Team name (optional)
                        <input className="field-control" name="teamName" maxLength="120" value={draft.teamName}
                               onChange={update}/>
                    </label>
                    <CheckOptions legend="How does your team work?" options={styles} selected={draft.workStyles}
                                  onChange={workStyles => setDraft(current => ({...current, workStyles}))}/>
                    <label className="check-line">
                        <input type="checkbox" name="introOptIn" checked={draft.introOptIn} onChange={update}
                               disabled={normalizedRole(profile.role) === 'admin'}/>
                        Allow owner-mediated team introductions
                    </label>
                    <p className="field-help">Opt in with a team name and work style. Your email is shared with another team only after both teams accept. Opting out withdraws existing introductions and stops contact sharing.</p>
                    <h2 className="panel-title">Notifications</h2>
                    <label className="check-line">
                        <input type="checkbox" name="emailNotifications" checked={draft.emailNotifications} onChange={update}/>
                        Email updates for bookings and inquiries
                    </label>
                    <Feedback mutation={save}/>
                    <button className="button-primary" type="submit" disabled={save.pending}>
                        {save.pending ? 'Saving...' : 'Save profile & preferences'}
                    </button>
                </fieldset>
            </form>
            <section className="surface-card panel-pad stack-form" aria-labelledby="email-heading">
                <h2 id="email-heading" className="panel-title">Account email</h2>
                <p className="break-all">{profile.email}</p>
                {emailVerified === true && <p className="inline-flex items-center gap-2 font-semibold text-forest">
                    <CircleCheck size={18} aria-hidden="true"/> Verified
                </p>}
                <p className="field-help">You can always check your booking status in your account.</p>
            </section>
        </div>
    );
}

export default function ProfileSettings() {
    const {user, portal, setAuthenticatedUser} = useAuth();
    const path = portal === 'owner' ? '/api/owner/profile' : '/api/profile';
    const resource = useResource(path);

    useEffect(() => {
        const profile = resource.data;
        if (profile && normalizedRole(profile.role) !== normalizedRole(user.role)) {
            setAuthenticatedUser({
                id: profile.id,
                full_name: profile.full_name,
                email: profile.email,
                role: profile.role,
                email_verified: profile.emailVerified ?? profile.email_verified ?? user.email_verified,
            });
        }
    }, [resource.data, user.role, user.email_verified, setAuthenticatedUser]);

    return (
        <DashboardFrame eyebrow="Account" title="Make your account feel like you."
                        intro="Manage your profile, team introductions, and how you receive updates.">
            <ResourceState resource={resource}>
                {resource.data && <ProfileForm key={String(user.id)} profile={resource.data} refresh={resource.refresh}
                                              path={path}/>}
            </ResourceState>
        </DashboardFrame>
    );
}
