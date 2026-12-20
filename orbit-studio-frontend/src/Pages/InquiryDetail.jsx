import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, Check, MessageSquare} from 'lucide-react';
import {Link, useParams} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {apiRequest, errorMessage} from '../lib/api.js';
import {inquiryTypes} from '../lib/inquiryDraft.js';
import useResource from '../hooks/useResource.js';
import '../App.css';

function dateLabel(value) {
    return new Intl.DateTimeFormat('en-IN', {year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}).format(new Date(value));
}

function InquiryView({id, user, owner}) {
    const {retrySession} = useAuth();
    const path = (owner ? '/api/owner/inquiries/' : '/api/inquiries/') + encodeURIComponent(id);
    const backPath = owner ? '/owner/inquiries' : '/account/inquiries';
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState({attempt: -1, status: 'loading', data: null, error: ''});
    const [action, setAction] = useState({pending: false, error: '', success: ''});
    const actionLock = useRef(false);
    const closeDialog = useRef(null);
    const actionErrorRef = useRef(null);
    const candidates = useResource(owner && result.data?.type === 'team_intro' && !result.data.proposal && result.data.status !== 'closed' ? path+'/team-candidates' : null);
    useEffect(() => {
        function refresh() {if(!document.hidden) setAttempt(value=>value+1);}
        window.addEventListener('focus',refresh); document.addEventListener('visibilitychange',refresh);
        const timer=setInterval(refresh,10000);
        return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);clearInterval(timer);};
    }, []);
    useEffect(() => {
        const controller = new AbortController();
        apiRequest(path, {signal: controller.signal})
            .then(payload => {if (!controller.signal.aborted) setResult({attempt, status: 'success', data: payload.data, error: ''});})
            .catch(error => {
                if (controller.signal.aborted) return;
                const denied = [401,403].includes(error.status);
                setResult(previous => ({attempt, status: !denied && previous.data ? 'success' : 'error', data: denied ? null : previous.data, error: errorMessage(error, 'We couldn’t load this request.')}));
                if (denied) retrySession();
            });
        return () => controller.abort();
    }, [path, attempt, retrySession]);
    useEffect(() => {if (action.error) actionErrorRef.current?.focus();}, [action.error]);

    async function update(suffix, body, message) {
        if (actionLock.current) return;
        actionLock.current = true;
        setAction({pending: true, error: '', success: ''});
        try {
            const response = await apiRequest(path+'/'+suffix, {method: 'PATCH', body});
            setResult({attempt, status: 'success', data: response.data, error: ''});
            setAction({pending: false, error: '', success: message});
            if (suffix === 'close') closeDialog.current?.close();
        } catch (error) {
            setAction({pending: false, error: errorMessage(error, 'The change could not be confirmed. Refresh the request before trying again.'), success: ''});
            setAttempt(value => value + 1);
        } finally { actionLock.current = false; }
    }

    if (!result.data && (result.attempt !== attempt || result.status === 'loading')) return <p role="status">Loading your request…</p>;
    if (result.status === 'error' || !result.data) return <div className="collection-message" role="alert"><h1 className="home-heading">This request couldn’t be opened.</h1><p>{result.error}</p><button className="button-primary" type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button><Link className="home-text-link" to={backPath}>Back to your requests</Link></div>;
    const inquiry = result.data;
    const proposal = inquiry.proposal;
    const canReply = !owner && inquiry.status !== 'closed' && proposal?.status === 'proposed' && Object.hasOwn(proposal, 'myDecision') && !proposal.myDecision;
    return <>
        <Link className="home-text-link" to={backPath}><ArrowLeft size={17} aria-hidden="true"/> All requests</Link>
        <div className="inquiry-heading"><div><p className="eyebrow">{inquiryTypes[inquiry.type] || 'Team introduction'} · Request #{inquiry.id}</p><h1 className="home-heading">{inquiry.workspaceName}</h1></div><span className="inquiry-status">{inquiry.status}</span></div>
        <p className="field-help">Times shown in your local time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
        {action.error && <div className="request-error" role="alert" tabIndex="-1" ref={actionErrorRef}>{action.error}</div>}
        {result.error && <div className="request-error" role="alert">{result.error} Your current draft is kept. <button className="home-text-link" type="button" onClick={() => setAttempt(value=>value+1)}>Refresh request</button></div>}
        {action.success && <p className="action-success" role="status"><Check size={18} aria-hidden="true"/>{action.success}</p>}
        <div className="inquiry-detail-layout"><section className="surface-card inquiry-conversation" aria-labelledby="conversation-heading"><MessageSquare size={25} strokeWidth={1.4} aria-hidden="true"/><h2 id="conversation-heading">The conversation</h2>
            {inquiry.message && <article className="inquiry-message"><p className="message-author">{String(inquiry.requesterId) === String(user.id) ? 'You' : 'Visitor'} <time dateTime={inquiry.createdAt}>{dateLabel(inquiry.createdAt)}</time></p><p>{inquiry.message}</p>{inquiry.requestedStartAt && <p className="field-help">Preferred visit: {dateLabel(inquiry.requestedStartAt)}</p>}</article>}
            {inquiry.messages?.map(message => <article className="inquiry-message" key={message.id}><p className="message-author">{String(message.authorId) === String(user.id) ? 'You' : 'Workspace owner'} <time dateTime={message.createdAt}>{dateLabel(message.createdAt)}</time></p><p>{message.message}</p></article>)}
            {!inquiry.messages?.length && inquiry.status === 'open' && <p className="field-help">{owner ? 'The visitor is waiting to hear from you.' : 'The owner’s response will appear here. You can return from your account any time.'}</p>}
            {owner && inquiry.status !== 'closed' && <form className="owner-response" onSubmit={event => {
                event.preventDefault(); const values = new FormData(event.currentTarget); const body = {message: String(values.get('message') || '').trim()};
                const time = values.get('proposedTime');
                const target = values.get('targetUserId');
                if(target) body.targetUserId = String(target);
                if (time) {const date = new Date(String(time)); if (Number.isNaN(+date) || +date <= Date.now()) {setAction({pending: false, error: 'Choose a future visit time or leave it blank.', success: ''}); return;} body.proposedStartAt = date.toISOString();}
                update('respond', body, 'Your response has been sent.');
            }}><fieldset disabled={action.pending}><legend>Reply to the visitor</legend><label className="field-label">Your message<textarea className="field-control" name="message" rows="4" maxLength="3000" required/></label>{!proposal && ['tour', 'manager_meeting'].includes(inquiry.type) && <label className="field-label">Propose a visit time (optional)<input className="field-control" name="proposedTime" type="datetime-local"/><span className="field-help">Enter a time in your local time zone, shown above.</span></label>}{!proposal && inquiry.type === 'team_intro' && <div><label className="field-label">Suggest an eligible team (optional)<select className="field-control" name="targetUserId" defaultValue=""><option value="">Reply without an introduction</option>{candidates.data?.map(team => <option key={team.userId} value={team.userId}>{team.teamName} · {team.workStyles.filter(style => inquiry.workStyles?.includes(style)).map(style => style.replaceAll('_',' ')).join(', ')}</option>)}</select></label>{candidates.error && <p role="alert">{candidates.error}</p>}{candidates.status==='success' && !candidates.data?.length && <p className="field-help">No eligible opted-in teams currently share these work styles and a confirmed or completed booking here.</p>}</div>}<button className="button-primary" type="submit">{action.pending ? 'Sending…' : 'Send response'}</button></fieldset></form>}
        </section><aside>
            {proposal && <section className="surface-card inquiry-proposal"><p className="eyebrow">Owner proposal</p><h2>{proposal.kind === 'meeting' ? 'A time to meet.' : 'A team to meet.'}</h2>{proposal.proposedStartAt && <p>{dateLabel(proposal.proposedStartAt)}</p>}{proposal.counterparty && <div><p>{proposal.counterparty.teamName}</p><p>{proposal.counterparty.workStyles?.join(' · ')}</p>{!result.error && proposal.counterparty.email && <a className="home-text-link" href={`mailto:${proposal.counterparty.email}`}>{proposal.counterparty.email}</a>}</div>}<p className="inquiry-status">{proposal.status}</p>{canReply && <div className="proposal-actions"><button type="button" className="button-primary" disabled={action.pending} onClick={() => update('reply', {decision: 'accepted'}, 'Proposal accepted.')}>Accept proposal</button><button type="button" className="button-secondary" disabled={action.pending} onClick={() => update('reply', {decision: 'declined'}, 'Proposal declined.')}>Decline proposal</button></div>}</section>}
            <section className="surface-card inquiry-timeline"><h2>Request activity</h2><ol>{inquiry.history?.map((event, index) => <li key={index}><strong>{event.event.replace(/^inquiry\./, '').replaceAll('_', ' ').replaceAll('.', ' ')}</strong><time dateTime={event.at}>{dateLabel(event.at)}</time></li>)}</ol><p className="field-help">A visit request does not reserve inventory.</p><Link className="home-text-link" to={owner ? `/owner/workspaces/${inquiry.workspaceId}/edit` : `/workspaces/${inquiry.workspaceId}`}>{owner ? "Manage workspace" : "View workspace"}</Link>
                {inquiry.status !== 'closed' && (owner || String(inquiry.requesterId) === String(user.id)) && <button className="button-secondary" type="button" disabled={action.pending} onClick={() => closeDialog.current.showModal()}>Close request</button>}
            </section>
        </aside></div>
        <dialog ref={closeDialog} className="confirmation-dialog" aria-labelledby="close-request-heading"><h2 id="close-request-heading">Close this request?</h2><p>This ends the conversation and withdraws any pending proposal.</p><div><button className="button-primary" type="button" disabled={action.pending} onClick={() => update('close', {}, 'Request closed.')}>{action.pending ? 'Closing…' : 'Close request'}</button><button className="button-secondary" type="button" disabled={action.pending} autoFocus onClick={() => closeDialog.current.close()}>Keep it open</button></div>{action.error && <p role="alert">{action.error}</p>}</dialog>
    </>;
}

export default function InquiryDetail() {
    const {id} = useParams();
    const {user, portal} = useAuth();
    return <main id="main-content" className="home-page page-wrap inquiry-page"><InquiryView key={id + ':' + user.id} id={id} user={user} owner={portal === 'owner'}/></main>;
}
