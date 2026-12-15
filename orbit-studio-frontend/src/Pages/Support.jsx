import {useRef, useState} from 'react';
import {ChevronRight, MessageSquare, Plus, Send} from 'lucide-react';
import {Link, useSearchParams} from 'react-router';
import {DashboardFrame, Feedback, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {useAuth} from '../context/authContext.js';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import {attemptFor} from '../lib/inquiryDraft.js';
import {when} from '../lib/workspace.js';
import './Support.css';

const memberPath = '/account/support';
const pageSize = 10;

function ticketLink(path, id) {
    return path + '?' + new URLSearchParams({ticket: id}) + '#support-thread';
}

function BookingReference({ticket, admin}) {
    if (!ticket.bookingId) return <span>General support</span>;

    const reference = `Booking #${ticket.bookingId}`;
    return <span>{ticket.workspaceName && `${ticket.workspaceName} · `}
        {admin ? reference : <Link to={'/account/bookings/' + encodeURIComponent(ticket.bookingId)}>{reference}</Link>}
    </span>;
}

function NewRequest({path, bookingId, onCreated}) {
    const [selectedBooking, setSelectedBooking] = useState(bookingId);
    const mutation = useMutation();
    const attempt = useRef(null);
    const bookings = useResource('/api/bookings?pageSize=25', {focus: false});
    const bookingOptions = bookings.data ?? [];
    const includesSelection = bookingOptions.some(booking => booking.id === selectedBooking);

    async function submit(event) {
        event.preventDefault();
        if (mutation.pending) return;
        const form = new FormData(event.currentTarget);
        const body = {subject: String(form.get('subject')).trim(), message: String(form.get('message')).trim()};
        if (selectedBooking) body.bookingId = selectedBooking;
        attempt.current = attemptFor(body, attempt.current);
        const result = await mutation.run(path, {
            method: 'POST', body, headers: {'Idempotency-Key': attempt.current.key},
        });
        if (result?.data?.id) onCreated(result.data.id);
    }

    return <section id="support-thread" className="surface-card support-panel support-new" aria-labelledby="support-new-title">
        <header className="support-panel-heading">
            <h2 id="support-new-title">New support request</h2>
            <p>Ask the Orbit Studio team about a booking or your account.</p>
        </header>
        <form className="stack-form" onSubmit={submit} aria-label="Send a support request">
            <fieldset className="stack-form" disabled={mutation.pending}>
                <label className="field-label">Related booking <span className="support-optional">Optional</span>
                    <select name="bookingId" className="field-control" value={selectedBooking}
                        onChange={event => setSelectedBooking(event.target.value)}>
                        <option value="">General support</option>
                        {selectedBooking && !includesSelection && <option value={selectedBooking}>Booking #{selectedBooking}</option>}
                        {bookingOptions.map(booking => <option key={booking.id} value={booking.id}>
                            {booking.workspaceName} · #{booking.id}
                        </option>)}
                    </select>
                </label>
                <label className="field-label">Subject
                    <input className="field-control" name="subject" maxLength={120} required/>
                </label>
                <label className="field-label">Message
                    <textarea className="field-control" name="message" maxLength={3000} rows={5} required/>
                </label>
                <Feedback mutation={mutation}/>
                <div className="support-actions">
                    <button className="button-primary" type="submit">
                        {mutation.pending ? 'Sending…' : 'Send support request'} <Send size={16} aria-hidden="true"/>
                    </button>
                </div>
            </fieldset>
        </form>
    </section>;
}

function TicketThread({path, id, admin, onUpdate}) {
    const requestPath = path + '/' + encodeURIComponent(id);
    const resource = useResource(requestPath, {live: true});
    const ticket = resource.data;
    const mutation = useMutation();
    const attempt = useRef(null);
    const [message, setMessage] = useState('');

    function refresh() {
        resource.refresh();
        onUpdate();
    }

    async function reply(event) {
        event.preventDefault();
        if (mutation.pending) return;
        const body = {message: message.trim()};
        attempt.current = attemptFor(body, attempt.current);
        const result = await mutation.run(requestPath + '/messages', {
            method: 'POST', body, headers: {'Idempotency-Key': attempt.current.key},
        }, 'Reply sent.');
        if (result?.data) {
            setMessage('');
            attempt.current = null;
            refresh();
        }
    }

    async function setStatus(status) {
        if (mutation.pending) return;
        const result = await mutation.run(requestPath, {method: 'PATCH', body: {status}},
            status === 'closed' ? 'Request closed.' : 'Request reopened.');
        if (result?.data) refresh();
    }

    return <section id="support-thread" className="surface-card support-panel" aria-label="Support conversation">
        <ResourceState resource={resource}>{ticket && <>
            <header className="support-panel-heading">
                <div className="support-thread-title">
                    <h2>{ticket.subject}</h2>
                    <Status value={ticket.status}/>
                </div>
                <p className="support-thread-meta"><BookingReference ticket={ticket} admin={admin}/></p>
                {admin && <p className="support-thread-meta">{ticket.requesterName} · {ticket.requesterEmail}</p>}
            </header>

            <ol className="support-messages">
                {ticket.messages.map(entry => <li key={entry.id}
                    className={entry.role === (admin ? 'admin' : 'member') ? 'support-message is-own' : 'support-message'}>
                    <div className="support-message-heading">
                        <strong>{entry.role === 'admin' ? 'Orbit Studio support' : admin ? ticket.requesterName : 'You'}</strong>
                        <time dateTime={entry.createdAt}>{when(entry.createdAt)}</time>
                    </div>
                    <p>{entry.message}</p>
                </li>)}
            </ol>

            {ticket.status === 'open' ? <form className="stack-form support-reply" onSubmit={reply} aria-label="Reply to this request">
                <label className="field-label">Reply
                    <textarea className="field-control" rows={3} maxLength={3000} value={message}
                        onChange={event => setMessage(event.target.value)} required disabled={mutation.pending}/>
                </label>
                <div className="support-actions">
                    <button className="button-primary" type="submit" disabled={mutation.pending || !message.trim()}>
                        Send reply <Send size={16} aria-hidden="true"/>
                    </button>
                    {admin && <button className="button-secondary" type="button" disabled={mutation.pending}
                        onClick={() => setStatus('closed')}>Close request</button>}
                </div>
            </form> : <div className="support-actions support-reply">
                <p>This request is closed.</p>
                {admin && <button className="button-secondary" type="button" disabled={mutation.pending}
                    onClick={() => setStatus('open')}>Reopen request</button>}
            </div>}
            <Feedback mutation={mutation}/>
        </>}</ResourceState>
    </section>;
}

export default function Support() {
    const {portal} = useAuth();
    const admin = portal === 'admin';
    const path = admin ? '/admin/support' : memberPath;
    const apiPath = (admin ? '/api/admin/support' : '/api/support') + '/tickets';
    const [search, setSearch] = useSearchParams();
    const id = search.get('ticket');
    const bookingId = search.get('bookingId') ?? '';
    const [filter, setFilter] = useState({page: 1, status: ''});
    const query = new URLSearchParams({page: filter.page, pageSize});
    if (filter.status) query.set('status', filter.status);
    const tickets = useResource(apiPath + '?' + query, {live: true});

    function selectNew(ticketId) {
        setFilter({page: 1, status: ''});
        setSearch({ticket: ticketId}, {replace: true});
        tickets.refresh();
    }

    return <DashboardFrame admin={admin} eyebrow={admin ? 'Administration' : 'Your account'} title="Help & support"
        intro={admin ? 'Reply to member requests and track resolved issues.' : 'Get help with bookings or your account.'}
        action={!admin && id && <Link to={memberPath + '#support-thread'} className="button-primary">
            <Plus size={17} aria-hidden="true"/> New support request
        </Link>}>
        <div className="support-layout">
            <section className="surface-card support-panel support-inbox" aria-labelledby="support-inbox-title">
                <header className="support-panel-heading">
                    <h2 id="support-inbox-title">{admin ? 'Support inbox' : 'Your requests'}</h2>
                    <label className="field-label">Status
                        <select className="field-control" value={filter.status}
                            onChange={event => setFilter({page: 1, status: event.target.value})}>
                            <option value="">All requests</option><option value="open">Open</option><option value="closed">Closed</option>
                        </select>
                    </label>
                </header>
                <ResourceState resource={tickets} empty={filter.status ? 'No requests match this status.' : 'No support requests yet.'}>
                    <ul className="support-ticket-list">
                        {tickets.data?.map(ticket => <li key={ticket.id}>
                            <Link to={ticketLink(path, ticket.id)} aria-current={String(ticket.id) === id ? 'true' : undefined}>
                                <div className="support-ticket-info">
                                    <strong>{ticket.subject}</strong>
                                    <small>{admin ? ticket.requesterName : when(ticket.updatedAt)}</small>
                                    <Status value={ticket.status}/>
                                </div>
                                <ChevronRight size={17} aria-hidden="true"/>
                            </Link>
                        </li>)}
                    </ul>
                </ResourceState>
                <Pagination resource={tickets} page={filter.page} size={pageSize} onPage={page => setFilter({...filter, page})}/>
            </section>

            {id ? <TicketThread key={id} path={apiPath} id={id} admin={admin} onUpdate={tickets.refresh}/>
                : admin ? <section id="support-thread" className="surface-card support-panel support-placeholder">
                    <MessageSquare size={27} aria-hidden="true"/>
                    <h2>Select a request</h2>
                    <p>Open a request from the inbox to view the conversation and reply.</p>
                </section> : <NewRequest key={bookingId} path={apiPath} bookingId={bookingId} onCreated={selectNew}/>}
        </div>
    </DashboardFrame>;
}
