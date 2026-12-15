import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, CheckCircle2, MapPin} from 'lucide-react';
import {Link, useLocation, useNavigate, useSearchParams} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {apiRequest, errorMessage} from '../lib/api.js';
import {attemptFor, inquiryDraftKey, inquiryPayload, inquiryTypes, readInquiryDraft, writeInquiryDraft} from '../lib/inquiryDraft.js';
import {normalizedRole} from '../lib/routes.js';
import usePublicCollection from '../hooks/usePublicCollection.js';
import useResource from '../hooks/useResource.js';
import {CheckOptions} from '../component/WorkspaceUI.jsx';
import {styles} from '../lib/workspace.js';
import {receptionPhoto} from '../assets/workspaces/photos.js';
import '../App.css';

function RequestForm({ownerId, guest}) {
    const [params] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const {retrySession, user} = useAuth();
    const profile = useResource(user ? '/api/profile' : null);
    const [draft, setDraft] = useState(() => readInquiryDraft(window.sessionStorage, ownerId, params));
    const [filter, setFilter] = useState({city: '', type: '', page: 1});
    const query = new URLSearchParams({sort: 'newest', page: String(filter.page), pageSize: '6', launchLocationsOnly: 'true'});
    if (filter.city) query.set('city', filter.city);
    if (filter.type) query.set('type', filter.type);
    const collection = usePublicCollection(`/api/workspaces?${query}`, 'We couldn’t load spaces. Please try again.');
    const [selection, setSelection] = useState({id: '', data: null, error: ''});
    const [selectionAttempt, setSelectionAttempt] = useState(0);
    const [problem, setProblem] = useState({message: '', fields: {}});
    const [pending, setPending] = useState(false);
    const [success, setSuccess] = useState(null);
    const submitLock = useRef(false);
    const attemptRef = useRef(draft.attempt);
    const errorRef = useRef(null);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const workspace = selection.id === draft.workspaceId ? selection.data : null;
    const selectionError = selection.id === draft.workspaceId ? selection.error : '';

    useEffect(() => {
        if (!success) writeInquiryDraft(window.sessionStorage, ownerId, draft);
    }, [draft, ownerId, success]);

    useEffect(() => {
        if (!draft.workspaceId) return;
        const controller = new AbortController();
        apiRequest(`/api/workspaces/${encodeURIComponent(draft.workspaceId)}`, {signal: controller.signal})
            .then(payload => {if (!controller.signal.aborted) setSelection({id: draft.workspaceId, data: payload.data, error: ''});})
            .catch(error => {if (!controller.signal.aborted) setSelection({id: draft.workspaceId, data: null, error: errorMessage(error, 'This workspace could not be loaded. Choose another space or try again.')});});
        return () => controller.abort();
    }, [draft.workspaceId, selectionAttempt]);

    useEffect(() => {if (problem.message) errorRef.current?.focus();}, [problem]);

    function change(event) {
        const {name, value} = event.target;
        setDraft(current => ({...current, [name]: value}));
        setProblem({message: '', fields: {}});
    }

    async function submit(event) {
        event.preventDefault();
        if (submitLock.current) return;
        const values = new FormData(event.currentTarget);
        const submittedDraft = {...draft, type: String(values.get('type') ?? draft.type), message: String(values.get('message') ?? draft.message), requestedLocal: String(values.get('requestedLocal') ?? '')};
        const {payload, fields} = inquiryPayload(submittedDraft);
        if (!workspace) fields.workspaceId = 'Choose a currently available workspace before continuing.';
        if (draft.type === 'team_intro' && user && !profile.data?.introOptIn) fields.type = 'Opt in to team introductions from your profile before sending this request.';
        if (Object.keys(fields).length) {setProblem({message: 'Check the details below.', fields}); return;}
        const attempt = attemptFor(payload, attemptRef.current);
        attemptRef.current = attempt;
        const nextDraft = {...submittedDraft, attempt};
        setDraft(nextDraft);
        writeInquiryDraft(window.sessionStorage, ownerId, nextDraft);
        if (guest) {navigate('/login', {state: {from: location.pathname + location.search}}); return;}
        submitLock.current = true;
        setPending(true);
        setProblem({message: '', fields: {}});
        try {
            const result = await apiRequest('/api/inquiries', {method: 'POST', headers: {'Idempotency-Key': attempt.key}, body: payload});
            if (!result?.data?.id) throw new Error('Missing inquiry confirmation.');
            try { sessionStorage.removeItem(inquiryDraftKey); } catch { /* Successful request remains visible. */ }
            setSuccess(result.data);
        } catch (error) {
            setProblem({message: errorMessage(error, 'We couldn’t confirm that the request was sent. Retry with the same details to safely check again.'), fields: error.fieldErrors ?? {}});
            if (error.status === 401) await retrySession();
        } finally {
            submitLock.current = false;
            setPending(false);
        }
    }

    if (success) return <div className="request-success surface-card" role="status"><CheckCircle2 size={44} strokeWidth={1.4} aria-hidden="true"/><p className="eyebrow">Request received</p><h2 className="home-heading">The conversation starts here.</h2><p>Your {inquiryTypes[success.type]?.toLowerCase() || 'request'} for <strong>{success.workspaceName}</strong> has been sent to the owner.</p><p>Track replies and proposed visit times in your account. A request does not reserve the space.</p><Link className="button-primary" to={`/account/inquiries/${success.id}`}>View your request <ArrowRight size={18} aria-hidden="true"/></Link></div>;

    return <form className="request-form" onSubmit={submit}>
        {problem.message && <div className="request-error" role="alert" tabIndex="-1" ref={errorRef}><strong>{problem.message}</strong>{Object.entries(problem.fields).length > 0 && <ul>{Object.values(problem.fields).map((message, index) => <li key={index}>{message}</li>)}</ul>}</div>}
        <fieldset disabled={pending} className="request-fields">
            <legend className="request-step-title"><span>01</span> Choose your space</legend>
            <div className="request-search"><label className="field-label">City<input type="search" className="field-control" placeholder="Search by city" value={filter.city} onChange={event => setFilter({...filter, city: event.target.value, page: 1})}/></label><label className="field-label">Workspace type<select className="field-control" value={filter.type} onChange={event => setFilter({...filter, type: event.target.value, page: 1})}><option value="">All workspace types</option><option value="shared_desk">Shared desks</option><option value="private_cabin">Private cabins</option><option value="meeting_room">Meeting rooms</option></select></label></div>
            <div className="workspace-picker" aria-busy={collection.status === 'loading'}>
                {collection.status === 'loading' && <p role="status">Loading available spaces…</p>}
                {collection.status === 'error' && <div role="alert"><p>{collection.error}</p><button type="button" className="button-secondary" onClick={collection.retry}>Try again</button></div>}
                {collection.status === 'success' && !collection.data.length && <p>No spaces match this search yet. Try another city or workspace type.</p>}
                {collection.data.map(item => <label key={item.id} className="workspace-option"><input type="radio" name="workspaceId" value={item.id} checked={draft.workspaceId === item.id} onChange={change} aria-describedby="workspace-choice-help"/><span><strong>{item.name}</strong><small>{item.locality}, {item.city} · Up to {item.capacity} people</small></span></label>)}
            </div>
            {collection.total > 6 && <div className="picker-pagination"><button className="button-quiet" type="button" disabled={filter.page <= 1} onClick={() => setFilter({...filter, page: filter.page - 1})}>Previous</button><span>Page {filter.page} of {Math.ceil(collection.total / 6)}</span><button className="button-quiet" type="button" disabled={filter.page * 6 >= collection.total} onClick={() => setFilter({...filter, page: filter.page + 1})}>Next</button></div>}
            <p id="workspace-choice-help" className="field-help">{workspace ? <>Selected: <strong>{workspace.name}</strong> in {workspace.city}.</> : 'Choose one space. Only currently published spaces can receive a request.'}</p>
            {selectionError && <div role="alert"><p>{selectionError}</p><button className="home-text-link" type="button" onClick={() => setSelectionAttempt(value => value + 1)}>Retry selected space</button></div>}
            <label className="field-label request-type"><span className="request-step-title"><span>02</span> What brings you here?</span><select name="type" className="field-control" value={draft.type} onChange={change}>{Object.entries(inquiryTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            {['tour','manager_meeting'].includes(draft.type) && <label className="field-label">Preferred visit time <span className="optional-label">(optional)</span><input className="field-control" type="datetime-local" name="requestedLocal" value={draft.requestedLocal} onInput={change} onChange={change} aria-describedby="visit-time-help" aria-invalid={!!problem.fields.requestedStartAt}/><span id="visit-time-help" className="field-help">Enter the time in your local time zone: {zone}. The owner will confirm a time with you.</span></label>}
            {draft.type === 'team_intro' && <section className="team-intro-options"><h2 className="panel-title">Find teams with a shared rhythm</h2><p className="field-help">You need a team name, saved work styles, and introduction consent in your profile. The owner can suggest an eligible opted-in team with a confirmed or completed booking in this space.</p><Link className="text-link" to="/account/profile">Edit introduction preferences</Link><CheckOptions legend="Work styles to match" options={styles} selected={draft.workStyles || []} onChange={workStyles => setDraft(current => ({...current, workStyles}))}/><p className="field-help">Leave unchecked to use your saved styles. Contact details are shared only after both teams accept.</p></section>}
            <label className="field-label request-message"><span className="request-step-title"><span>03</span> Tell us a little more</span><textarea className="field-control" name="message" rows="5" maxLength="3000" required value={draft.message} onChange={change} placeholder="Your team size, what you’re looking for, and any questions for the owner…" aria-invalid={!!problem.fields.message}/><span className="field-help">{draft.message.length} / 3,000 characters</span></label>
            <p className="field-help">Your account name and message will be shared with the workspace owner. A tour or meeting request does not reserve a workspace.</p>
            <div className="request-submit"><button className="button-primary" type="submit" disabled={pending}>{pending ? 'Sending request…' : guest ? 'Sign in to send request' : 'Send request'}<ArrowRight size={18} aria-hidden="true"/></button><button className="button-quiet" type="button" onClick={() => {attemptRef.current = null; setDraft({workspaceId: '', type: 'tour', message: '', requestedLocal: '', workStyles: [], attempt: null}); setProblem({message: '', fields: {}});}}>Clear draft</button></div>
        </fieldset>
    </form>;
}

export default function TourRequest() {
    const {status, user, retrySession, error} = useAuth();
    const {search} = useLocation();
    return <main id="main-content" className="home-page">
        <section className="request-intro"><div className="page-wrap"><p className="eyebrow">Let’s make it personal</p><h1 className="home-heading">Come and find<br/>your kind of workday.</h1><p className="home-body">See a space for yourself, meet the manager, or ask a question. Start a conversation with the people behind the workspace.</p></div></section>
        <div className="page-wrap request-layout"><section aria-label="Workspace visit request">
            {status === 'loading' ? <p role="status">Checking your session…</p> : status === 'error' ? <div className="collection-message" role="alert"><p>{error}</p><button className="button-primary" type="button" onClick={retrySession}>Retry session</button></div> : normalizedRole(user?.role) === 'admin' ? <div className="surface-card p-8"><h2 className="font-display text-3xl">Visit requests are for members and owners.</h2><Link className="button-secondary mt-6" to="/admin/dashboard">Open administration</Link></div> : <RequestForm key={(user ? String(user.id) : 'guest') + search} ownerId={user ? String(user.id) : null} guest={!user}/>}
        </section><aside className="request-aside"><img src={receptionPhoto.src} srcSet={receptionPhoto.srcSet} sizes="(min-width: 1024px) 400px, 100vw" width="1200" height="800" alt={receptionPhoto.alt}/><div><p className="eyebrow">A good first visit</p><h2>Bring your questions.<br/>We’ll make room.</h2><ul><li>Choose a currently available space.</li><li>Tell the owner what matters to you.</li><li>Check your account for the reply.</li></ul><p><MapPin size={17} aria-hidden="true"/> Visit times are confirmed by the owner.</p><Link className="home-text-link" to="/workspaces"><ArrowLeft size={17} aria-hidden="true"/> Back to all spaces</Link></div></aside></div>
    </main>;
}
