import {useEffect, useRef} from 'react';
import {Activity, ArrowRight, CalendarClock, CalendarX2, ChartBar, CircleCheck, Clock3, MapPin, RefreshCw} from 'lucide-react';
import {Link, useSearchParams} from 'react-router';
import {DashboardFrame, Pagination, ResourceState} from '../component/WorkspaceUI.jsx';
import useResource from '../hooks/useResource.js';
import {localInput, types, when} from '../lib/workspace.js';
import './AdminLiveWorkspaces.css';

const monitorPath = '/admin/live-workspaces';
const monitorApi = '/api' + monitorPath;
const pageSize = 20;
const statuses = [
    {id: 'available', label: 'Available', icon: CircleCheck},
    {id: 'booked', label: 'Fully booked', icon: ChartBar},
    {id: 'blocked', label: 'Blocked', icon: CalendarX2},
    {id: 'closed', label: 'Outside hours', icon: Clock3},
    {id: 'unscheduled', label: 'Missing hours', icon: CalendarClock},
];
const dateLabel = new Intl.DateTimeFormat('en-IN', {dateStyle: 'long', timeZone: 'UTC'});

function listingName(workspace) {
    return workspace.isDemo ? workspace.name.replace(/^Sample · /, '') : workspace.name;
}

function dateTime(instant, zone) {
    return <time dateTime={instant}>{when(instant, zone)}</time>;
}

function minuteLabel(minute) {
    return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}

function statusLabel(status) {
    return statuses.find(item => item.id === status)?.label ?? status;
}

function StatusLabel({status}) {
    return <span className="monitor-status" data-tone={status}>{statusLabel(status)}</span>;
}

function Snapshot({resource, asOf, heading = false}) {
    return <div className="monitor-snapshot">
        <div>
            <span className="monitor-snapshot-status" data-fresh={resource.fresh}>
                <Activity size={16} aria-hidden="true"/> {resource.fresh ? 'Live updates' : 'Showing last update'}
            </span>
            <p>{heading ? 'Snapshot' : 'Last updated'} {dateTime(asOf)}</p>
        </div>
        <button type="button" className="button-secondary" onClick={resource.refresh}>
            <RefreshCw size={16} aria-hidden="true"/> Refresh
        </button>
    </div>;
}

function SnapshotWarning({resource}) {
    return resource.error && resource.data
        ? <p className="monitor-warning" role="alert">Refresh failed. {resource.error}</p>
        : null;
}

function MonitorFilters({city, locality, type, locations, update}) {
    const cities = locations.length ? locations.map(item => item.city) : city ? [city] : [];
    const areas = locations.find(item => item.city === city)?.localities ?? (locality ? [locality] : []);

    return <fieldset className="monitor-filters">
        <legend>Filter workspaces</legend>
        <div className="monitor-filter-grid">
            <label className="field-label">City
                <select className="field-control" name="city" value={city}
                    onChange={event => update({city: event.target.value, locality: ''})}>
                    <option value="">All cities</option>
                    {cities.map(name => <option key={name}>{name}</option>)}
                </select>
            </label>
            <label className="field-label">Neighbourhood
                <select className="field-control" name="locality" value={locality} disabled={!city}
                    onChange={event => update({locality: event.target.value})}>
                    <option value="">{city ? 'All neighbourhoods' : 'Select a city first'}</option>
                    {areas.map(area => <option key={area}>{area}</option>)}
                </select>
            </label>
            <label className="field-label">Workspace type
                <select className="field-control" name="type" value={type}
                    onChange={event => update({type: event.target.value})}>
                    <option value="">All types</option>
                    {Object.entries(types).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
            </label>
            <button type="button" className="button-quiet" disabled={!city && !locality && !type}
                onClick={() => update({city: '', locality: '', type: ''})}>Clear filters</button>
        </div>
    </fieldset>;
}

function Capacity({workspace}) {
    if (workspace.inventoryMode === 'shared') return <>{workspace.remainingCapacity} of {workspace.capacity} seats available</>;
    return workspace.status === 'available' ? 'Whole space available' : 'Whole space unavailable';
}

function WorkspaceTable({workspaces, timelineLink, selected}) {
    return <div className="monitor-table-shell">
        <table className="monitor-table" role="table" aria-label="Live workspace statuses">
            <thead role="rowgroup"><tr role="row">
                <th scope="col">Workspace</th>
                <th scope="col">Status</th>
                <th scope="col">Bookable capacity</th>
                <th scope="col">Pending</th>
                <th scope="col">Next booking</th>
                <th scope="col"><span className="sr-only">Timeline link</span></th>
            </tr></thead>
            <tbody role="rowgroup">
                {workspaces.map(workspace => <tr role="row" key={workspace.id} data-selected={String(workspace.id) === selected}>
                    <th scope="row" className="monitor-workspace-name">
                        <strong>{listingName(workspace)}</strong>
                        <span><MapPin size={13} aria-hidden="true"/> {workspace.locality}, {workspace.city}</span>
                        <small>{types[workspace.type] ?? 'Workspace'}{workspace.isDemo && ' · Demo'}</small>
                    </th>
                    <td><span className="monitor-mobile-label" aria-hidden="true">Status</span><StatusLabel status={workspace.status}/></td>
                    <td><span className="monitor-mobile-label" aria-hidden="true">Bookable capacity</span><Capacity workspace={workspace}/></td>
                    <td><span className="monitor-mobile-label" aria-hidden="true">Pending</span>{workspace.pendingCount}</td>
                    <td><span className="monitor-mobile-label" aria-hidden="true">Next booking</span>{workspace.nextBooking
                        ? dateTime(workspace.nextBooking.startAt, workspace.timeZone) : 'None upcoming'}</td>
                    <td className="monitor-row-action">
                        <Link to={timelineLink(workspace.id)} aria-label={'View timeline for ' + listingName(workspace)}
                            aria-current={String(workspace.id) === selected ? 'true' : undefined}>
                            Timeline <ArrowRight size={15} aria-hidden="true"/>
                        </Link>
                    </td>
                </tr>)}
            </tbody>
        </table>
    </div>;
}

function AttentionQueue({attention, timelineLink}) {
    const {pending, unscheduled, notifications} = attention;
    const categories = [
        {label: 'Requests starting within 2 hours', items: pending.map(item => ({
            id: item.id, name: item.workspaceName,
            detail: dateTime(item.startAt, item.timeZone),
            link: timelineLink(item.workspaceId, localInput(item.startAt, item.timeZone).slice(0, 10), 'pending-' + item.id),
        }))},
        {label: 'Published spaces without hours', items: unscheduled.map(item => ({
            id: item.workspaceId, name: item.workspaceName, detail: item.city,
            link: timelineLink(item.workspaceId, '', 'hours'),
        }))},
        {label: 'Failed notifications in the last 7 days', items: notifications.map(item => ({
            id: item.id, name: item.workspaceName, detail: <>{item.channel.toUpperCase()} · {dateTime(item.at)}</>,
            link: timelineLink(item.workspaceId, '', 'notification-' + item.id),
        }))},
    ];
    const open = categories.filter(category => category.items.length > 0);
    return <section className="monitor-section monitor-attention" aria-labelledby="monitor-attention-title">
        <h2 id="monitor-attention-title">Needs attention</h2>
        {open.length ? <div className="monitor-attention-grid">{open.map(category => <section key={category.label}>
            <h3>{category.label}</h3>
            <ul>{category.items.map(item => <li key={item.id}>
                <Link to={item.link}><strong>{item.name}</strong><span>{item.detail}</span><ArrowRight size={15} aria-hidden="true"/></Link>
            </li>)}</ul>
        </section>)}</div> : <p>No workspaces or requests need attention right now.</p>}
    </section>;
}

function TimelineEntry({item, kind, zone, highlighted}) {
    return <li data-kind={kind} data-highlighted={highlighted}>
        <div><strong>{kind === 'blocked' ? item.reason || 'Host block' : kind === 'confirmed' ? 'Confirmed booking' : 'Pending request'}</strong>
            {kind !== 'blocked' && <small>#{item.id} · {item.partySize} {item.partySize === 1 ? 'person' : 'people'}</small>}
        </div>
        <span>{dateTime(item.startAt, zone)} – {dateTime(item.endAt, zone)}</span>
    </li>;
}

function WorkspaceTimeline({id, date, highlight, setDate, close}) {
    const query = date ? '?' + new URLSearchParams({date}) : '';
    const resource = useResource(monitorApi + '/' + encodeURIComponent(id) + query, {live: true});
    const data = resource.data;
    const heading = useRef(null);

    useEffect(() => {
        heading.current?.focus({preventScroll: true});
        heading.current?.scrollIntoView({block: 'start'});
    }, [id, highlight]);

    return <section id="monitor-timeline" className="monitor-section monitor-timeline" aria-labelledby="monitor-timeline-title">
        <header className="monitor-timeline-heading">
            <h2 id="monitor-timeline-title" tabIndex={-1} ref={heading}>Workspace timeline</h2>
            <button className="button-quiet" type="button" onClick={close}>Close timeline</button>
        </header>
        <div className="monitor-date-control">
            <label className="field-label">Timeline date
                <input type="date" className="field-control" value={date || data?.day.date || ''}
                    onChange={event => setDate(event.target.value)}/>
            </label>
            <button className="button-quiet" type="button" disabled={!date} onClick={() => setDate('')}>Today</button>
        </div>
        <ResourceState resource={resource}>
            {data && <TimelineContent data={data} resource={resource} highlight={highlight}/>}
        </ResourceState>
    </section>;
}

function TimelineContent({data, resource, highlight}) {
    const {workspace, day, notifications} = data;
    const reserved = [
        ...day.confirmed.map(item => ({item, kind: 'confirmed'})),
        ...day.blocks.map(item => ({item, kind: 'blocked'})),
    ].sort((first, second) => Date.parse(first.item.startAt) - Date.parse(second.item.startAt));

    return <>
        <div className="monitor-timeline-top">
            <div>
                <h3>{listingName(workspace)}</h3>
                <p>{workspace.locality}, {workspace.city} · {workspace.timeZone}</p>
                <div className="monitor-current-space"><StatusLabel status={workspace.status}/><Capacity workspace={workspace}/></div>
            </div>
        </div>
        <Snapshot resource={resource} asOf={data.asOf} heading/>
        <SnapshotWarning resource={resource}/>
        <p className="monitor-day-label">{dateLabel.format(new Date(day.date + 'T12:00:00Z'))}</p>
        <div className="monitor-timeline-grid">
            <section className="monitor-day-part" data-highlighted={highlight === 'hours'} aria-label="Operating hours">
                <h4>Operating hours</h4>
                {day.weeklyHours.length ? <ul className="monitor-hours">
                    {day.weeklyHours.map(window => <li key={window.startMinute + ':' + window.endMinute}>
                        <Clock3 size={15} aria-hidden="true"/> {minuteLabel(window.startMinute)}–{minuteLabel(window.endMinute)}
                    </li>)}
                </ul> : <p>{workspace.status === 'unscheduled' ? 'Operating hours are missing for this listing.' : 'Closed on this day.'}</p>}
            </section>
            <section className="monitor-day-part" aria-label="Confirmed bookings and blocks">
                <h4>Confirmed bookings and blocks</h4>
                {reserved.length ? <ol className="monitor-timeline-entries">{reserved.map(({item, kind}) => (
                    <TimelineEntry key={kind + item.id} item={item} kind={kind} zone={workspace.timeZone}/>
                ))}</ol> : <p>No confirmed bookings or blocks on this day.</p>}
            </section>
            <section className="monitor-day-part" aria-label="Pending requests">
                <h4>Pending requests</h4>
                {day.pending.length ? <ol className="monitor-timeline-entries">{day.pending.map(item => (
                    <TimelineEntry key={item.id} item={item} kind="pending" zone={workspace.timeZone}
                        highlighted={highlight === 'pending-' + item.id}/>
                ))}</ol> : <p>No pending requests on this day.</p>}
            </section>
            {notifications.length > 0 && <section className="monitor-day-part" aria-label="Failed notifications">
                <h4>Failed notifications</h4>
                <ul className="monitor-timeline-entries">{notifications.map(item => (
                    <li key={item.id} data-kind="failed" data-highlighted={highlight === 'notification-' + item.id}>
                        <strong>{item.channel.toUpperCase()} for booking #{item.bookingId}</strong>
                        <span>{dateTime(item.at, workspace.timeZone)}</span>
                    </li>
                ))}</ul>
            </section>}
        </div>
    </>;
}

export default function AdminLiveWorkspaces() {
    const [params, setParams] = useSearchParams();
    const city = params.get('city') ?? '';
    const locality = city ? params.get('locality') ?? '' : '';
    const type = params.get('type') ?? '';
    const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
    const selected = params.get('workspace') ?? '';
    const date = params.get('date') ?? '';
    const highlight = params.get('record') ?? '';
    const apiQuery = new URLSearchParams({page: String(page), pageSize: String(pageSize)});
    if (city) apiQuery.set('city', city);
    if (locality) apiQuery.set('locality', locality);
    if (type) apiQuery.set('type', type);

    const resource = useResource(monitorApi + '?' + apiQuery, {live: true});
    const data = resource.data;

    function setValues(changes) {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        return next;
    }

    function updateFilters(changes) {
        setParams(setValues({...changes, page: '', workspace: '', date: '', record: ''}), {replace: true, preventScrollReset: true});
    }

    function timelineLink(workspace, day = '', record = '') {
        return {pathname: monitorPath, search: '?' + setValues({workspace, date: day, record}), hash: '#monitor-timeline'};
    }

    return <DashboardFrame admin eyebrow="Administration" title="Live workspace monitor"
        intro="See what’s available to book and which spaces need attention.">
        <div className="admin-live-monitor">
            <MonitorFilters city={city} locality={locality} type={type} locations={data?.locations ?? []} update={updateFilters}/>
            <ResourceState resource={resource}>
                {data && <>
                    <Snapshot resource={resource} asOf={data.asOf}/>
                    <SnapshotWarning resource={resource}/>
                    <dl className="monitor-totals" aria-label="Availability overview">
                        {statuses.map(({id, label, icon: Icon}) => <div key={id} data-tone={id}>
                            <dt><Icon size={18} aria-hidden="true"/> {label}</dt>
                            <dd>{data.counts[id]}</dd>
                        </div>)}
                    </dl>
                    <section className="monitor-section" aria-labelledby="monitor-list-title">
                        <header className="monitor-list-heading">
                            <div><h2 id="monitor-list-title">Workspace status</h2>
                                <p>Capacity reflects confirmed bookings. Pending requests are shown separately.</p></div>
                            <span>{resource.payload.total} {resource.payload.total === 1 ? 'workspace' : 'workspaces'}</span>
                        </header>
                        {data.workspaces.length ? <WorkspaceTable workspaces={data.workspaces} timelineLink={timelineLink} selected={selected}/>
                            : <p className="monitor-empty">No workspaces match these filters.</p>}
                        <Pagination resource={resource} page={resource.payload.page} size={resource.payload.pageSize}
                            onPage={next => setParams(setValues({page: next === 1 ? '' : String(next)}), {preventScrollReset: true})}/>
                    </section>
                </>}
            </ResourceState>
            {selected && <WorkspaceTimeline id={selected} date={date} highlight={highlight}
                setDate={day => setParams(setValues({date: day, record: ''}), {replace: true, preventScrollReset: true})}
                close={() => setParams(setValues({workspace: '', date: '', record: ''}), {preventScrollReset: true})}/>}
            {data && <AttentionQueue attention={data.attention} timelineLink={timelineLink}/>}
        </div>
    </DashboardFrame>;
}
