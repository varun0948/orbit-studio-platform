import {useEffect, useRef, useState} from 'react';
import {ArrowRight, Search} from 'lucide-react';
import useResource from '../hooks/useResource.js';
import {apiRequest} from '../lib/api.js';
import {availabilityPath, bookingDate, bookingTime, nearbyBookingWindows, nextAvailabilityPath} from '../lib/bookingSchedule.js';
import {localInput} from '../lib/workspace.js';

export default function BookingAlternatives({workspace, startAt, duration, partySize, onSelect}) {
    const next = useResource(nextAvailabilityPath(workspace.id, startAt, duration, partySize), {focus: false});
    const [result, setResult] = useState({status: 'idle', options: []});
    const lookup = useRef(null);
    useEffect(() => () => lookup.current?.abort(), []);

    async function findNearbyTimes() {
        lookup.current?.abort();
        const controller = new AbortController();
        lookup.current = controller;
        setResult({status: 'loading', options: []});

        const candidates = nearbyBookingWindows(startAt, duration, workspace.timeZone);
        const options = [];
        let failed = false;
        for (let offset = 0; offset < candidates.length && options.length < 3; offset += 3) {
            const batch = candidates.slice(offset, offset + 3);
            const checked = await Promise.allSettled(batch.map(candidate =>
                apiRequest(availabilityPath(workspace.id, candidate, partySize), {signal: controller.signal})));
            if (controller.signal.aborted) return;

            for (const [index, response] of checked.entries()) {
                if (response.status === 'rejected') failed = true;
                else if (response.value?.data?.status === 'available') options.push(batch[index]);
            }
        }
        setResult({status: 'ready', options: options.slice(0, 3), failed});
    }

    const options = result.options.filter(option => option.startAt !== next.data?.startAt);

    return <div className="booking-alternatives">
        <div aria-live="polite">
            {next.status === 'loading' && <p className="field-help">Looking for the next available slot…</p>}
            {next.status === 'success' && (next.data ? <>
                <p className="booking-alternative-title">Next available slot</p>
                <ul><li>
                    <button type="button" onClick={() => onSelect(localInput(next.data.startAt, workspace.timeZone))}>
                        <span>{bookingDate(next.data.startAt, workspace.timeZone)}</span>
                        <strong>{bookingTime(next.data.startAt, workspace.timeZone)}</strong>
                        <ArrowRight size={16} aria-hidden="true"/>
                    </button>
                </li></ul>
            </> : <p className="field-help">No later slots for this duration and group size within the booking window.</p>)}
            {next.error && <button className="button-quiet" type="button" onClick={next.refresh}>Retry next slot check</button>}
        </div>
        {!result.options.length && <button className="button-secondary" type="button" disabled={result.status === 'loading'}
            onClick={findNearbyTimes}>
            <Search size={16} aria-hidden="true"/> {result.status === 'loading' ? 'Checking nearby times…' : 'Find other nearby times'}
        </button>}
        <div aria-live="polite">
            {result.status === 'ready' && (options.length ? <>
                <p className="booking-alternative-title">Available nearby times</p>
                <p className="field-help">For the same duration and group size. We’ll check again when you choose one.</p>
            </> : <p className="field-help">
                {result.failed ? 'Some times couldn’t be checked. Try again or choose a different date.' :
                    'No other nearby times found. Try a different date or a shorter duration.'}
            </p>)}
        </div>
        {options.length > 0 && <ul>
            {options.map(option => <li key={option.startAt}>
                <button type="button" onClick={() => onSelect(option.startLocal)}>
                    <span>{bookingDate(option.startAt, workspace.timeZone)}</span>
                    <strong>{bookingTime(option.startAt, workspace.timeZone)}</strong>
                    <ArrowRight size={16} aria-hidden="true"/>
                </button>
            </li>)}
        </ul>}
    </div>;
}
