import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, CircleAlert, Clock3, Minus, Plus, RefreshCw} from 'lucide-react';
import {Link, useLocation, useNavigate, useSearchParams} from 'react-router';
import {useAuth} from '../context/authContext.js';
import useClock from '../hooks/useClock.js';
import useResource from '../hooks/useResource.js';
import useMutation from '../hooks/useMutation.js';
import {
    availabilityPath, bookingDate, bookingDurations, bookingStartTimes, bookingTime, bookingWindow,
    bookingZoneName, durationLabel, savedBookingDuration,
} from '../lib/bookingSchedule.js';
import {attemptFor} from '../lib/inquiryDraft.js';
import {localInput, money, restoreBookingSelection, safeDraft, saveDraft, when, workspaceDisplayName, zonedInstant} from '../lib/workspace.js';
import BookingAlternatives from './BookingAlternatives.jsx';
import {Feedback} from './WorkspaceUI.jsx';
import './BookingPanel.css';

const draftKey = 'flexo:booking-draft';
const dayMs = 24 * 60 * 60_000;
const startOptions = bookingStartTimes.map(value => ({
    value, label: bookingTime('2000-01-01T' + value + ':00Z', 'UTC'),
}));
const reasons = {
    reserved: 'Confirmed bookings use the available capacity.',
    blocked: 'The host has blocked this time.',
    outside_hours: 'This time falls outside the workspace’s opening hours.',
    outside_slot_grid: 'Choose a time on the hour or half-hour.',
    time_passed: 'This time has already started.',
    party_exceeds_capacity: 'This space cannot fit your group.',
};

function initialDraft(workspace, ownerId, params) {
    const today = localInput(Date.now(), workspace.timeZone).slice(0, 10);
    const tomorrow = new Date(Date.parse(today + 'T00:00:00Z') + dayMs).toISOString().slice(0, 10);
    const initial = {
        workspaceId: workspace.id, startLocal: tomorrow + 'T09:00', endLocal: tomorrow + 'T10:00',
        partySize: params.get('partySize') || '1', notes: '', attempt: null, reviewedSignature: '',
    };
    let fromSearch = {};
    try {
        if (params.get('startAt') && params.get('endAt')) fromSearch = {
            startLocal: localInput(params.get('startAt'), workspace.timeZone),
            endLocal: localInput(params.get('endAt'), workspace.timeZone),
        };
    } catch { /* Invalid URL dates use the default or saved selection. */ }

    const saved = safeDraft(draftKey, ownerId, initial);
    const {startLocal, endLocal, ...restored} = restoreBookingSelection(initial, saved, fromSearch, params.toString());
    const [date, startTime] = String(startLocal).split('T');
    return {...restored, date, startTime: bookingStartTimes.includes(startTime) ? startTime : '', duration: savedBookingDuration(startLocal, endLocal, restored.duration, workspace.timeZone)};
}

function BookingTotal({quote, duration, partySize}) {
    const perSeat = quote.pricePer === 'seat';
    return <div className="booking-total">
        <div><span>Request total</span><strong>{money(quote.totalMinor, quote.currency)}</strong></div>
        <p>{money(quote.priceMinor, quote.currency)} per {perSeat ? 'seat' : 'workspace'} per hour
            {perSeat && ' × ' + partySize + (partySize === 1 ? ' seat' : ' seats')} × {durationLabel(duration)}</p>
    </div>;
}

function BookingRequestDialog({booking, workspaceName, onContinue}) {
    const dialog = useRef(null);
    const {startAt, endAt, timeZone} = booking;
    const day = new Intl.DateTimeFormat('en-IN', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone})
        .format(new Date(startAt));
    const crossesMidnight = localInput(startAt, timeZone).slice(0, 10) !== localInput(endAt, timeZone).slice(0, 10);

    useEffect(() => {
        if (dialog.current && !dialog.current.open) dialog.current.showModal();
    }, []);

    return <dialog ref={dialog} className="confirmation-dialog booking-success-dialog"
        aria-labelledby="booking-success-title" aria-describedby="booking-success-status booking-success-summary" onClose={onContinue}>
        <header className="booking-success-header">
            <span className="booking-success-icon"><CheckCircle2 size={25} aria-hidden="true"/></span>
            <div>
                <h2 id="booking-success-title">Booking request sent</h2>
                <span id="booking-success-status" className="booking-success-status">Awaiting host approval</span>
            </div>
        </header>
        <div className="booking-success-summary" id="booking-success-summary">
            <strong>{workspaceName}</strong>
            <div><CalendarDays size={17} aria-hidden="true"/><time dateTime={startAt}>{day}</time></div>
            <div><Clock3 size={17} aria-hidden="true"/><span>
                {bookingTime(startAt, timeZone)} to {bookingTime(endAt, timeZone)}
                {crossesMidnight && ' on ' + bookingDate(endAt, timeZone)}
                <small>{bookingZoneName(startAt, timeZone)}</small>
            </span></div>
        </div>
        <button className="button-primary" type="button" autoFocus onClick={() => dialog.current.close()}>
            View request <ArrowRight size={17} aria-hidden="true"/>
        </button>
    </dialog>;
}

function BookingForm({workspace, ownerId}) {
    const [params] = useSearchParams();
    const {user, status} = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const timeZone = workspace.timeZone;
    const clock = useClock(10_000);
    const [draft, setDraft] = useState(() => initialDraft(workspace, ownerId, params));
    const [inputError, setInputError] = useState('');
    const [sentBooking, setSentBooking] = useState(null);
    const attemptRef = useRef(draft.attempt);
    const headingRef = useRef(null);
    const startTimeRef = useRef(null);
    const focusHeading = useRef(false);
    const mutation = useMutation();

    const startLocal = draft.date + 'T' + draft.startTime;
    const selection = useMemo(() => {
        try {
            return {range: bookingWindow(startLocal, draft.duration, timeZone, clock), error: ''};
        } catch (error) {
            let elapsedStart = null;
            try {
                const preferred = zonedInstant(startLocal, timeZone);
                if (Date.parse(preferred) <= clock) elapsedStart = preferred;
            } catch { /* A malformed or ambiguous time has no lookup start. */ }
            return {range: null, error: error.message, elapsedStart};
        }
    }, [startLocal, draft.duration, timeZone, clock]);
    const {range} = selection;
    const endLocal = range?.endLocal ?? '';
    const partySize = Number(draft.partySize);
    const validParty = Number.isInteger(partySize) && partySize >= 1 && partySize <= workspace.capacity;
    const path = range && validParty ? availabilityPath(workspace.id, range, partySize) : null;
    const availability = useResource(path, {live: true});
    const slot = availability.fresh ? availability.data : null;
    const quote = slot?.status === 'available' ? slot.quote : null;
    const searchId = params.get('searchId');
    const notes = draft.notes.trim();
    const body = quote && range ? {
        workspaceId: workspace.id, startAt: range.startAt, endAt: range.endAt, partySize,
        quotedTotalMinor: quote.totalMinor, ...(notes ? {notes} : {}), ...(searchId ? {searchId} : {}),
    } : null;
    const signature = body ? JSON.stringify(body) : '';
    const reviewed = Boolean(body && draft.reviewedSignature === signature);
    const atCapacity = partySize >= workspace.capacity;
    const timeZoneName = bookingZoneName(range?.startAt ?? clock, timeZone);
    const requestUrl = '/request-tour?' + new URLSearchParams({workspaceId: workspace.id});
    const bookingHelpId = 'booking-approval-help';

    useEffect(() => {
        if (!sentBooking) saveDraft(draftKey, ownerId, {...draft, startLocal, endLocal});
    }, [draft, ownerId, startLocal, endLocal, sentBooking]);

    useEffect(() => {
        if (focusHeading.current) {
            focusHeading.current = false;
            headingRef.current?.focus({preventScroll: true});
            headingRef.current?.scrollIntoView({block: 'nearest'});
        }
    }, [draft.reviewedSignature]);

    function revise(changes) {
        setDraft(current => ({...current, ...changes, reviewedSignature: ''}));
        setInputError('');
        mutation.clear();
    }

    function editSelection() {
        focusHeading.current = true;
        revise({});
    }

    async function submit(event) {
        event.preventDefault();
        if (mutation.pending || sentBooking) return;
        if (!body) {
            setInputError(selection.error || 'Choose an available time before continuing.');
            return;
        }
        if (!reviewed) {
            focusHeading.current = true;
            setDraft(current => ({...current, reviewedSignature: signature}));
            return;
        }
        if (!user) {
            saveDraft(draftKey, ownerId, {...draft, startLocal, endLocal});
            navigate('/login', {state: {from: location.pathname + location.search + '#workspace-booking'}});
            return;
        }
        if (user.role === 'admin') return;
        const attempt = attemptFor(body, attemptRef.current);
        attemptRef.current = attempt;
        const saved = {...draft, attempt};
        setDraft(saved);
        saveDraft(draftKey, ownerId, {...saved, startLocal, endLocal});
        const result = await mutation.run('/api/bookings', {
            method: 'POST', headers: {'Idempotency-Key': attempt.key}, body,
        }, '');
        if (result?.data?.id) {
            try {sessionStorage.removeItem(draftKey);} catch { /* Browser storage is optional. */ }
            setSentBooking(result.data);
        } else {
            setDraft(current => ({...current, reviewedSignature: ''}));
            availability.refresh();
        }
    }

    const available = slot?.status === 'available';
    const availabilityHeading = available ? 'Available to request'
        : slot ? 'This time is unavailable'
        : availability.error ? 'Availability could not be checked'
        : availability.status === 'loading' ? 'Checking availability…' : 'Check availability again';
    const AvailabilityIcon = available ? CheckCircle2 : slot || availability.error ? CircleAlert : Clock3;
    const nextStart = validParty && (selection.elapsedStart ||
        (slot && ['reserved', 'blocked', 'outside_hours', 'time_passed'].includes(slot.reason) && range.startAt));
    const requestDisabled = !body || mutation.pending || Boolean(sentBooking) || status === 'loading' || status === 'error' || user?.role === 'admin';

    return <div className="booking-panel request-panel">
        <header className="booking-panel-heading">
            <h2 id="listing-booking-title" tabIndex={-1} ref={headingRef}>{reviewed ? 'Review your request' : 'Check availability'}</h2>
            {!reviewed && <p className="field-help">Times are shown in {timeZoneName}.</p>}
                </header>

        <form onSubmit={submit}><fieldset disabled={mutation.pending || Boolean(sentBooking)}>
            {reviewed ? <>
                <dl className="booking-request-summary">
                    <div><dt>Workspace</dt><dd>{workspace.isDemo ? workspace.name.replace(/^Sample · /, '') : workspace.name}</dd></div>
                    <div><dt>Date</dt><dd>{bookingDate(body.startAt, timeZone)}</dd></div>
                    <div><dt>Time</dt><dd>{bookingTime(body.startAt, timeZone)}–{bookingTime(body.endAt, timeZone)}
                        {endLocal.slice(0, 10) !== draft.date && ' · ends ' + bookingDate(body.endAt, timeZone)}
                        <small>{durationLabel(draft.duration)} · {timeZoneName}</small></dd></div>
                    <div><dt>Group</dt><dd>{partySize} {partySize === 1 ? 'person' : 'people'}</dd></div>
                    {notes && <div><dt>Host notes</dt><dd className="booking-request-note">{notes}</dd></div>}
                </dl>
                <BookingTotal quote={quote} duration={draft.duration} partySize={partySize}/>
                <button type="button" className="button-quiet booking-edit" onClick={editSelection}>
                    <ArrowLeft size={16} aria-hidden="true"/> Edit selection
                </button>
            </> : <>
                <div className="booking-slot-fields">
                    <label className="field-label booking-date-field">Date
                        <input className="field-control" type="date" name="date" required value={draft.date}
                            min={localInput(clock, timeZone).slice(0, 10)} max={localInput(clock + 90 * dayMs, timeZone).slice(0, 10)}
                            onChange={event => revise({date: event.target.value})}/>
                    </label>
                    <label className="field-label">Start time
                        <select className="field-control" name="startTime" ref={startTimeRef} required value={draft.startTime}
                            onChange={event => revise({startTime: event.target.value})}>
                            <option value="" disabled>Choose a time</option>
                            {startOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                    </label>
                    <label className="field-label">Duration
                        <select className="field-control" name="duration" value={draft.duration}
                            onChange={event => revise({duration: Number(event.target.value)})}>
                            {bookingDurations.map(minutes => <option key={minutes} value={minutes}>{durationLabel(minutes)}</option>)}
                        </select>
                    </label>
                </div>
                {range && <p className="booking-end-time" aria-live="polite"><Clock3 size={16} aria-hidden="true"/>
                    Ends at {bookingTime(range.endAt, timeZone)}
                    {endLocal.slice(0, 10) !== draft.date && ' on ' + bookingDate(range.endAt, timeZone)}
                </p>}
                {selection.error && <p role="status" className="booking-input-error">{selection.error}</p>}
                <div className="booking-people">
                    <div><label className="field-label" htmlFor="booking-people">People</label>
                        <p className="field-help" id="booking-capacity">Up to {workspace.capacity} {workspace.capacity === 1 ? 'person' : 'people'}</p></div>
                    <div className="booking-stepper">
                        <button type="button" aria-label="Remove one person" disabled={partySize <= 1}
                            onClick={() => revise({partySize: String(Math.max(1, partySize - 1))})}><Minus size={17} aria-hidden="true"/></button>
                        <input className="field-control" type="number" id="booking-people" name="partySize" min="1"
                            max={workspace.capacity} step="1" value={draft.partySize} aria-describedby="booking-capacity" required
                            onChange={event => revise({partySize: event.target.value})}/>
                        <button type="button" aria-label="Add one person" disabled={atCapacity}
                            onClick={() => revise({partySize: String(Math.min(workspace.capacity, Math.floor(partySize) + 1))})}>
                            <Plus size={17} aria-hidden="true"/>
                        </button>
                    </div>
                </div>
                {!validParty && <p className="booking-input-error" role="status">Enter a whole number from 1 to {workspace.capacity}.</p>}

                {path && <div className="booking-live" data-availability={slot?.status}>
                    <AvailabilityIcon size={20} aria-hidden="true"/>
                    <div aria-live="polite">
                        <strong>{availabilityHeading}</strong>
                        {availability.error && <p>{availability.error}</p>}
                        {reasons[slot?.reason] && <p>{reasons[slot.reason]}</p>}
                        {available && workspace.inventoryMode === 'shared' &&
                            <p>{slot.remainingCapacity} {slot.remainingCapacity === 1 ? 'seat' : 'seats'} remaining</p>}
                        {slot && <p className="booking-checked">Checked {when(slot.checkedAt || availability.receivedAt, timeZone)}</p>}
                    </div>
                    <button type="button" className="booking-refresh" onClick={availability.refresh}
                        title="Refresh availability" aria-label="Refresh availability">
                        <RefreshCw size={17} aria-hidden="true"/>
                    </button>
                </div>}
                {nextStart && <BookingAlternatives key={JSON.stringify([nextStart, draft.duration, partySize])}
                    workspace={workspace} startAt={nextStart}
                    duration={draft.duration} partySize={partySize} onSelect={value => {
                        const [date, startTime] = value.split('T');
                        revise({date, startTime});
                        if (date === draft.date && startTime === draft.startTime) availability.refresh();
                        startTimeRef.current?.focus();
                    }}/>}
                <div aria-live="polite">
                    {quote && <BookingTotal quote={quote} duration={draft.duration} partySize={partySize}/>}
                </div>
                <details className="booking-notes" open={Boolean(notes) || undefined}>
                    <summary>Add a note for the host <span>Optional</span></summary>
                    <textarea className="field-control" name="notes" rows="3" maxLength="2000" value={draft.notes}
                        aria-label="Note for the host" placeholder="Equipment, access needs, or anything else to help the host prepare"
                        onChange={event => revise({notes: event.target.value})}/>
                </details>
                {body && draft.reviewedSignature && !reviewed &&
                    <p className="booking-input-error" role="status">Availability or pricing changed. Review the current quote before sending.</p>}
            </>}

            {inputError && <p role="alert" className="form-problem">{inputError}</p>}
            <Feedback mutation={mutation}/>
            <div className="booking-submit">
                <button className="button-primary" type="submit" aria-describedby={bookingHelpId} disabled={requestDisabled}>
                    {sentBooking ? 'Request sent' : mutation.pending ? 'Sending request…' : !reviewed ? 'Review request' :
                        user ? 'Send booking request' : 'Sign in to continue'}
                    <ArrowRight size={17} aria-hidden="true"/>
                </button>
                <p id={bookingHelpId}>
                    {user?.role === 'admin' ? 'Booking requests are available to members and hosts.' :
                        'The host must approve your request before the slot is reserved.'}
                </p>
            </div>
        </fieldset></form>
        {!reviewed && <div className="booking-secondary">
            <Link to={requestUrl + '&type=general'}>Ask a question</Link>
            <Link to={requestUrl}>Request a tour</Link>
            <Link to={requestUrl + '&type=manager_meeting'}>Meet the manager</Link>
            <Link to={requestUrl + '&type=team_intro'}>Connect with a similar team</Link>
        </div>}
        {sentBooking && <BookingRequestDialog booking={sentBooking} workspaceName={workspaceDisplayName(workspace)}
            onContinue={() => navigate('/account/bookings/' + encodeURIComponent(sentBooking.id))}/>}
    </div>;
}

export default function BookingPanel({workspace}) {
    const {user} = useAuth();
    const {search} = useLocation();
    const ownerId = user ? String(user.id) : null;
    return <BookingForm key={JSON.stringify([workspace.id, ownerId, search])} workspace={workspace} ownerId={ownerId}/>;
}
