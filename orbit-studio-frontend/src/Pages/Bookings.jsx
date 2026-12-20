import {useEffect, useRef, useState} from 'react';
import {Link, useParams, useSearchParams} from 'react-router';
import {ArrowLeft, ArrowRight, CalendarDays, CircleCheck, CircleHelp, CircleX, Clock3, RefreshCw, UsersRound} from 'lucide-react';
import {useAuth} from '../context/authContext.js';
import useResource from '../hooks/useResource.js';
import useMutation from '../hooks/useMutation.js';
import useClock from '../hooks/useClock.js';
import {DashboardFrame, Feedback, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {bookingDate, bookingTime, bookingZoneName, durationLabel} from '../lib/bookingSchedule.js';
import {workspacePath} from '../lib/routes.js';
import {localInput, money, when} from '../lib/workspace.js';
import './BookingDetails.css';

const bookingPaths = {
    admin: '/admin/bookings',
    owner: '/owner/bookings',
    member: '/account/bookings',
};
const bookingApiPaths = {
    admin: '/api/admin/bookings',
    owner: '/api/owner/bookings',
    member: '/api/bookings',
};
const bookingStatuses = ['pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'completed'];

export function BookingRows({items}) {
    const {portal} = useAuth();
    const management = portal === 'owner' || portal === 'admin';
    const path = bookingPaths[portal] + '/';
    return <div className="data-list">
        {items?.map(item => <Link className="data-row" key={item.id} to={path + item.id}>
            <div>
                <strong>{item.workspaceName}</strong>
                {management && item.booker && <p className="booking-booker">
                    Booked by {item.booker.fullName} <small>{item.booker.email}</small>
                </p>}
                <p>{when(item.startAt, item.timeZone)} · {item.partySize} people</p>
                <small>{item.timeZone} · {money(item.quote.totalMinor, item.quote.currency)}</small>
            </div>
            <Status value={item.status}/>
        </Link>)}
    </div>;
}
export default function Bookings() {
    const {portal} = useAuth();
    const owner = portal === 'owner';
    const admin = portal === 'admin';
    const [search, setSearch] = useSearchParams();
    const selectedStatus = search.get('status');
    const status = bookingStatuses.includes(selectedStatus) ? selectedStatus : '';
    const [filter, setFilter] = useState({workspaceId: '', page: 1});
    const params = new URLSearchParams({page: String(filter.page), pageSize: '10'});
    if (status) params.set('status', status);
    if (owner && filter.workspaceId) params.set('workspaceId', filter.workspaceId);
    const resource = useResource(bookingApiPaths[portal] + '?' + params, {live: true});
    const spaces = useResource(owner ? '/api/owner/workspaces?pageSize=50' : null, {allPages: true});

    return <DashboardFrame admin={admin} eyebrow={admin ? 'Administration' : undefined}
        title={admin ? 'Bookings' : owner ? 'Welcome your next visitors.' : 'Your workspace plans.'}
        intro={admin ? 'Review booking activity across all workspaces.' : owner
            ? 'Review pending requests and keep confirmed visits clear.'
            : 'Follow approvals, confirmations, cancellations, and completed workdays.'}
        action={portal === 'member' && <Link className="button-primary" to="/workspaces">Find a workspace</Link>}>
        <div className="queue-filters">
            <label className="field-label">Status
                <select className="field-control" value={status} onChange={event => {
                    const next = new URLSearchParams(search);
                    if (event.target.value) next.set('status', event.target.value);
                    else next.delete('status');
                    setSearch(next, {replace: true});
                    setFilter({...filter, page: 1});
                }}>
                    <option value="">All statuses</option>
                    {bookingStatuses.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
            </label>
            {owner && <label className="field-label">Workspace
                <select className="field-control" value={filter.workspaceId}
                    onChange={event => setFilter({...filter, workspaceId: event.target.value, page: 1})}>
                    <option value="">All my spaces</option>
                    {spaces.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
            </label>}
            <button className="button-secondary" type="button" onClick={resource.refresh}>Refresh requests</button>
        </div>
        {resource.error && resource.data && <p className="form-problem" role="alert">{resource.error} Showing the last saved results.</p>}
        <ResourceState resource={resource} empty="No bookings match this view."><BookingRows items={resource.data}/></ResourceState>
        <Pagination resource={resource} page={filter.page} onPage={page => setFilter({...filter, page})}/>
    </DashboardFrame>;
}

const bookingStates = {
    pending: {
        label: 'Request sent',
        title: 'Awaiting host approval',
        member: 'The space owner will review your request. Your time is reserved once they approve it.',
        owner: 'Review the requested time and group size before approving or rejecting.',
        Icon: Clock3,
    },
    confirmed: {
        label: 'Confirmed',
        title: 'Booking confirmed',
        member: 'The space owner approved your request. Your time is reserved.',
        owner: 'This time is reserved for the customer.',
        Icon: CircleCheck,
    },
    rejected: {
        label: 'Declined',
        title: 'Request declined',
        member: 'The space owner declined this request. Check the activity below for any reason they shared.',
        owner: 'The customer can see your decision in their booking activity.',
        Icon: CircleX,
    },
    cancelled: {
        label: 'Cancelled',
        title: 'Booking cancelled',
        member: 'This booking was cancelled. Check the activity below for the latest update.',
        owner: 'This booking was cancelled and the time is available for other requests.',
        Icon: CircleX,
    },
    expired: {
        label: 'Expired',
        title: 'Request expired',
        member: 'The requested start time passed before the host approved the booking.',
        owner: 'The start time passed before this request was approved.',
        Icon: Clock3,
    },
    completed: {
        label: 'Completed',
        title: 'Booking completed',
        member: 'Your visit has ended. You can leave feedback below.',
        owner: 'This booking is recorded as completed.',
        Icon: CircleCheck,
    },
};

function BookingStatus({booking, owner, admin}) {
    const status = bookingStates[booking.status];
    const Icon = status.Icon;
    return <section className="booking-status-card" data-status={booking.status} aria-labelledby="booking-current-status">
        <span className="booking-status-icon"><Icon size={26} aria-hidden="true"/></span>
        <div aria-live="polite">
            <h2 id="booking-current-status">{owner && booking.status === 'pending' ? 'Booking request to review' : status.title}</h2>
            {!admin && <p>{owner ? status.owner : status.member}</p>}
        </div>
    </section>;
}

function VisitDetails({booking, booker}) {
    const {startAt, endAt, timeZone, partySize} = booking;
    const date = new Intl.DateTimeFormat('en-IN', {dateStyle: 'full', timeZone}).format(new Date(startAt));
    const crossesMidnight = localInput(startAt, timeZone).slice(0, 10) !== localInput(endAt, timeZone).slice(0, 10);
    const duration = durationLabel((Date.parse(endAt) - Date.parse(startAt)) / 60_000);

    return <dl className="booking-visit-facts">
        {booker && <div>
            <dt>Booked by</dt>
            <dd className="booking-booker">{booker.fullName}<small>{booker.email}</small></dd>
        </div>}
        <div><dt><CalendarDays size={17} aria-hidden="true"/> Date</dt><dd>{date}</dd></div>
        <div><dt><Clock3 size={17} aria-hidden="true"/> Time</dt>
            <dd>
                {bookingTime(startAt, timeZone)} to {bookingTime(endAt, timeZone)}
                {crossesMidnight && <small>Ends {bookingDate(endAt, timeZone)}</small>}
                <small>{duration} · {bookingZoneName(startAt, timeZone)}</small>
            </dd>
        </div>
        <div><dt><UsersRound size={17} aria-hidden="true"/> Group size</dt><dd>{partySize} {partySize === 1 ? 'person' : 'people'}</dd></div>
    </dl>;
}

function BookingQuote({quote}) {
    return <section className="surface-card booking-information-card" aria-labelledby="booking-quote-title">
        <h2 id="booking-quote-title">Booking quote</h2>
        <dl className="booking-price-list">
            <div><dt>Hourly rate</dt><dd>{money(quote.priceMinor, quote.currency)}
                <small>Per {quote.pricePer === 'seat' ? 'seat' : 'workspace'} / hour</small></dd></div>
            <div className="booking-price-total"><dt>Total quote</dt><dd>{money(quote.totalMinor, quote.currency)}</dd></div>
        </dl>
    </section>;
}

function BookingTimeline({booking, refresh}) {
    const history = booking.history?.length ? booking.history : [{status: 'pending', at: booking.createdAt}];
    const events = booking.status === 'expired' && history.at(-1)?.status !== 'expired'
        ? [...history, {status: 'expired', at: booking.startAt}] : history;
    return <section className="surface-card booking-information-card" aria-labelledby="booking-activity-title">
        <div className="booking-section-heading">
            <h2 id="booking-activity-title">Booking activity</h2>
            <button className="button-quiet booking-status-refresh" type="button" onClick={refresh}>
                <RefreshCw size={16} aria-hidden="true"/> Refresh status
            </button>
        </div>
        <ol className="booking-activity">
            {events.map(({status, at, reason}, index) => <li key={status + ':' + at + ':' + index}
                aria-current={index === events.length - 1 ? 'step' : undefined}>
                <span className="booking-activity-dot" aria-hidden="true"/>
                <div>
                    <strong>{bookingStates[status]?.label ?? status}</strong>
                    {at && <time dateTime={at}>{when(at, booking.timeZone)}</time>}
                    {reason && <p className="pre-wrap">{reason}</p>}
                </div>
            </li>)}
        </ol>
    </section>;
}

function BookingRating({booking, mutation, path, refresh}) {
    if (booking.feedbackSubmitted) return <p className="form-notice">Your feedback has been recorded.</p>;
    if (booking.status !== 'completed') return null;

    async function submit(event) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        await mutation.run(path + '/feedback', {method: 'POST', body: {
            satisfactionRating: Number(values.get('satisfaction')),
            ...(booking.searchAttributed ? {matchRating: Number(values.get('match'))} : {}),
        }}, 'Thank you. Your ratings have been recorded.');
        refresh();
    }

    const ratingOptions = <>
        <option value="" disabled>Choose a rating</option>
        {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value} / 5</option>)}
    </>;

    return <form className="feedback-form" onSubmit={submit}>
        <h3>How was your workday?</h3>
        <label className="field-label">Overall satisfaction
            <select className="field-control" name="satisfaction" required defaultValue="">{ratingOptions}</select>
        </label>
        {booking.searchAttributed && <label className="field-label">How well did this space match your search?
            <select className="field-control" name="match" required defaultValue="">{ratingOptions}</select>
        </label>}
        <button type="submit" className="button-primary" disabled={mutation.pending}>Submit ratings</button>
    </form>;
}

export function BookingDetail() {
    const {id} = useParams();
    const {user, portal} = useAuth();
    return <BookingDetailView key={id + ':' + user.id + ':' + portal} id={id} portal={portal}/>;
}

function BookingDetailView({id, portal}) {
    const owner = portal === 'owner';
    const admin = portal === 'admin';
    const management = owner || admin;
    const clock = useClock();
    const path = bookingApiPaths[portal] + '/' + encodeURIComponent(id);
    const resource = useResource(path, {live: true});
    const mutation = useMutation();
    const [action, setAction] = useState(null);
    const dialog = useRef(null);

    useEffect(() => {
        if (action && dialog.current && !dialog.current.open) dialog.current.showModal();
    }, [action]);

    const booking = resource.data;
    const future = booking && Date.parse(booking.startAt) > clock;
    const canDecide = owner && booking?.status === 'pending' && future;
    const canCancel = booking && ['pending', 'confirmed'].includes(booking.status) && future;
    const canComplete = owner && booking?.status === 'confirmed' && Date.parse(booking.endAt) <= clock;
    const isRequester = !management && !booking?.customerId;
    const reasonRequired = action === 'reject' || (action === 'cancel' && !isRequester);
    const listPath = bookingPaths[portal];
    const supportPath = '/account/support?' + new URLSearchParams({bookingId: id});

    function openAction(next) {
        mutation.clear();
        setAction(next);
    }

    async function apply(suffix, body) {
        const notice = {
            decision: 'Booking decision saved.',
            complete: 'Booking marked completed.',
            cancel: 'Booking cancelled.',
        };
        const result = await mutation.run(path + '/' + suffix, {method: 'PATCH', body}, notice[suffix]);
        if (result) dialog.current?.close();
        resource.refresh();
    }

    function submitAction(event) {
        event.preventDefault();
        const reason = String(new FormData(event.currentTarget).get('reason') || '').trim();
        void apply(action === 'cancel' ? 'cancel' : 'decision', {
            ...(action !== 'cancel' ? {decision: action} : {}),
            ...(reason ? {reason} : {}),
        });
    }

    return <DashboardFrame admin={admin} eyebrow={admin ? 'Administration' : owner ? 'Booking requests' : 'My bookings'}
        title={booking?.workspaceName || 'Booking details'}
        action={<Link className="button-secondary booking-list-link" to={listPath}><ArrowLeft size={16} aria-hidden="true"/> All bookings</Link>}>
        <ResourceState resource={resource}>
            {booking && <div className="booking-overview">
                {resource.error && <p className="form-problem" role="alert">{resource.error} Showing the last saved status.</p>}
                <BookingStatus booking={booking} owner={owner} admin={admin}/>
                <div className="booking-overview-grid">
                    <div className="booking-overview-main">
                        <section className="surface-card booking-information-card" aria-labelledby="booking-visit-title">
                            <h2 id="booking-visit-title">{management ? 'Visit details' : 'Your visit'}</h2>
                            <VisitDetails booking={booking} booker={management ? booking.booker : null}/>
                            {booking.notes && <div className="booking-host-note">
                                <h3>Notes for the host</h3>
                                <p className="pre-wrap">{booking.notes}</p>
                            </div>}
                            {!action && <Feedback mutation={mutation}/>}
                            <div className="action-row booking-detail-actions">
                                {canDecide && <>
                                    <button className="button-primary" type="button" disabled={mutation.pending} onClick={() => openAction('approve')}>Approve request</button>
                                    <button className="button-secondary" type="button" disabled={mutation.pending} onClick={() => openAction('reject')}>Reject request</button>
                                </>}
                                {canComplete && <button className="button-primary" type="button" disabled={mutation.pending}
                                    onClick={() => apply('complete', {})}>Mark completed</button>}
                                {!management && <Link className="button-secondary" to={workspacePath({id: booking.workspaceId})}>View workspace</Link>}
                                {canCancel && <button className="button-quiet booking-cancel-action" type="button"
                                    disabled={mutation.pending} onClick={() => openAction('cancel')}>
                                    {booking.status === 'pending' ? 'Cancel request' : 'Cancel booking'}
                                </button>}
                            </div>
                            {isRequester && <BookingRating booking={booking} mutation={mutation} path={path} refresh={resource.refresh}/>}
                        </section>
                        <BookingTimeline booking={booking} refresh={resource.refresh}/>
                    </div>
                    <aside className="booking-overview-side" aria-label="Quote and support">
                        <BookingQuote quote={booking.quote}/>
                        {isRequester && <section className="surface-card booking-information-card booking-help-card" aria-labelledby="booking-help-title">
                            <CircleHelp size={21} aria-hidden="true"/>
                            <h2 id="booking-help-title">Need help?</h2>
                            <p>Send a message to the Orbit Studio team about this booking.</p>
                            <Link className="text-link" to={supportPath}>Help &amp; Support <ArrowRight size={17} aria-hidden="true"/></Link>
                        </section>}
                    </aside>
                </div>
            </div>}
        </ResourceState>
        <dialog ref={dialog} className="confirmation-dialog" aria-labelledby="booking-action-title"
            onCancel={event => {if (mutation.pending) event.preventDefault();}} onClose={() => setAction(null)}>
            {action && <>
                <h2 id="booking-action-title">{action === 'approve' ? 'Approve this booking?' :
                    action === 'reject' ? 'Reject this request?' : 'Cancel this booking?'}</h2>
                <form key={action} onSubmit={submitAction}>
                    <p>{action === 'approve' ? 'Approval reserves the requested time at the saved quote, subject to current availability.' :
                        'The booking timeline will show the reason you provide.'}</p>
                    {action !== 'approve' && <label className="field-label">Reason {reasonRequired ? '(required)' : '(optional)'}
                        <textarea name="reason" className="field-control" rows="3" required={reasonRequired} maxLength="1000"/>
                    </label>}
                    <Feedback mutation={mutation}/>
                    <div className="action-row">
                        <button className="button-primary" type="submit" disabled={mutation.pending}>
                            {mutation.pending ? 'Saving…' : 'Confirm ' + action}
                        </button>
                        <button className="button-secondary" type="button" disabled={mutation.pending}
                            onClick={() => dialog.current.close()}>Keep current status</button>
                    </div>
                </form>
            </>}
        </dialog>
    </DashboardFrame>;
}
