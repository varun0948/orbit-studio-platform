import {useRef, useState} from 'react';
import {Link, useLocation, useSearchParams} from 'react-router';
import {Activity, ArrowUpRight, Building2, CalendarDays, Maximize2, UserRoundCheck, X} from 'lucide-react';
import useResource from '../hooks/useResource.js';
import useMutation from '../hooks/useMutation.js';
import {DashboardFrame, Feedback, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {distinctListingPhotos, minimumListingPhotos, money, when} from '../lib/workspace.js';
import './AdminOverview.css';

export default function AdminDashboard(){
    const [today] = useState(() => new Date().toISOString().slice(0,10));
    const [range,setRange]=useState(()=>({from:new Date(Date.now()-30*86400000).toISOString(),endAt:new Date().toISOString()}));
    const [page,setPage]=useState(1);
    const ownerQueue = useResource('/api/admin/owner-applications?status=pending&pageSize=1');
    const listingQueue = useResource('/api/admin/workspaces?status=pending_review&pageSize=1');
    const monitor = useResource('/api/admin/live-workspaces?pageSize=1');
    const bookingQueue = useResource('/api/admin/bookings?status=pending&pageSize=1');
    const metrics=useResource('/api/admin/metrics?'+new URLSearchParams(range));
    const activity=useResource('/api/admin/activity?page='+page+'&pageSize=10');
    const data=metrics.data;
    const cards=data?[
        ['Registered users',String(data.registeredUsers),data.counts.registeredUsers+' self-registered non-admin accounts'],
        ['Search-to-booking',data.searchToBookingRate==null?'Insufficient data':(data.searchToBookingRate*100).toFixed(1)+'%',data.counts.convertedSearches+' converted / '+data.counts.trackedSearches+' searches'],
        ['Match accuracy',data.averageMatchAccuracyScore==null?'Insufficient data':data.averageMatchAccuracyScore.toFixed(1)+' / 5',data.counts.matchRatingCount+' attributed ratings'],
        ['Booking completion',data.bookingCompletionRate==null?'Insufficient data':(data.bookingCompletionRate*100).toFixed(1)+'%',data.counts.completedBookings+' completed / '+data.counts.eligibleConfirmedBookings+' eligible bookings'],
        ['User satisfaction',data.userSatisfactionScore==null?'Insufficient data':data.userSatisfactionScore.toFixed(1)+' / 5',data.counts.satisfactionRatingCount+' satisfaction ratings'],
    ]:[];
    const hasAlerts = monitor.data && Object.values(monitor.data.attention).some(items => items.length > 0);
    const priority = [
        {label: 'Owner applications', icon: UserRoundCheck, value: ownerQueue.payload?.total ?? '—',
            detail: ownerQueue.error ? 'Check the queue' : 'Awaiting verification', to: '/admin/owners?status=pending'},
        {label: 'Listing review', icon: Building2, value: listingQueue.payload?.total ?? '—',
            detail: listingQueue.error ? 'Check the queue' : 'Awaiting a decision', to: '/admin/workspaces?status=pending_review'},
        {label: 'Pending bookings', icon: CalendarDays, value: bookingQueue.payload?.total ?? '—',
            detail: 'Awaiting owner review', to: '/admin/bookings?status=pending'},
        {label: 'Live workspaces', icon: Activity, value: monitor.data?.counts.available ?? '—',
            detail: hasAlerts ? 'Available · alerts to review' : 'Available now', to: '/admin/live-workspaces'},
    ];

    return <DashboardFrame admin eyebrow="Administration" title="Admin overview"
        intro="Review requests, monitor workspaces, and track platform performance.">
        <section className="admin-overview-priority" aria-labelledby="admin-priority-heading">
            <h2 id="admin-priority-heading" className="panel-title">Needs attention</h2>
            <div className="admin-overview-priority-grid">
                {priority.map(({label, icon: Icon, value, detail, to}) => (
                    <Link key={label} to={to} className="admin-overview-card">
                        <span className="admin-overview-card-label"><Icon size={20} aria-hidden="true"/>{label}</span>
                        <strong>{value}</strong>
                        <span className="admin-overview-card-detail">{detail}<ArrowUpRight size={17} aria-hidden="true"/></span>
                    </Link>
                ))}
            </div>
        </section>
        <nav className="action-row" aria-label="Platform management">
            <Link className="button-secondary" to="/admin/users">Manage accounts</Link>
            <Link className="button-secondary" to="/admin/amenities">Manage amenities</Link>
            <Link className="button-secondary" to="/admin/settings">Website settings</Link>
        </nav>
        <section className="dashboard-section" aria-labelledby="admin-performance-heading">
        <h2 id="admin-performance-heading" className="panel-title">Platform performance</h2>
        <form className="queue-filters" onSubmit={event=>{event.preventDefault();const values=new FormData(event.currentTarget);const from=new Date(String(values.get('from'))+'T00:00:00Z');const end=new Date(Math.min(Date.parse(String(values.get('end'))+'T00:00:00Z')+86400000,Date.now()));setRange({from:from.toISOString(),endAt:end.toISOString()});}}><label className="field-label">From (UTC date)<input className="field-control" type="date" name="from" required defaultValue={range.from.slice(0,10)} max={today}/></label><label className="field-label">Through (UTC date)<input className="field-control" type="date" name="end" required defaultValue={range.endAt.slice(0,10)} max={today}/></label><button type="submit" className="button-primary">Update snapshot</button><button type="button" className="button-secondary" onClick={()=>{setRange(current=>({...current,endAt:new Date().toISOString()}));activity.refresh();}}>Refresh</button></form>
        <ResourceState resource={metrics}>{data&&<><p className="field-help">Snapshot as of {when(data.asOf,'UTC')} UTC. Reporting interval: {range.from.slice(0,10)} to {new Date(range.endAt).toISOString().slice(0,10)}. Maximum 365 days.</p><div className="metric-grid">{cards.map(([label,value,context])=><article className="surface-card panel-pad" key={label}><h2>{label}</h2><strong>{value}</strong><p>{context}</p></article>)}</div></>}</ResourceState>
        </section>
        <section className="dashboard-section"><h2 className="panel-title">Recent activity</h2><ResourceState resource={activity} empty="No activity recorded yet."><div className="data-list">{activity.data?.map(event=><article className="data-row" key={event.id}><div><strong>{event.eventType.replaceAll('.',' ').replaceAll('_',' ')}</strong><p>{event.resourceType} #{event.resourceId} · {event.actorRole||'system'}</p>{event.metadata?.channel&&<p>{event.metadata.channel} delivery{event.metadata.code?' · '+event.metadata.code:''}</p>}{event.eventType === 'user.access_updated' && <p>{event.metadata.role} · {event.metadata.status === 'disabled' ? 'deactivated' : event.metadata.status}{event.metadata.pausedListings > 0 && ' · Paused listings '+event.metadata.pausedListings}</p>}</div><time dateTime={event.at}>{when(event.at)}</time></article>)}</div></ResourceState><Pagination resource={activity} page={page} onPage={setPage}/></section>
    </DashboardFrame>;
}
function ApplicationRow({item,mutation,refresh}){
    return <article className="surface-card panel-pad review-card"><div className="panel-heading"><h2>{item.organisationName}</h2><Status value={item.status}/></div><dl className="detail-list"><div><dt>City</dt><dd>{item.city}</dd></div><div><dt>Contact phone</dt><dd>{item.contactPhone}</dd></div><div><dt>Applicant</dt><dd>Account #{item.userId}</dd></div><div><dt>Applied</dt><dd>{when(item.appliedAt)}</dd></div></dl><p className="pre-wrap">{item.message}</p>{item.reviewReason&&<p className="review-reason">{item.reviewReason}</p>}{item.status==='pending'&&<form className="stack-form" onSubmit={async event=>{event.preventDefault();const values=new FormData(event.currentTarget);const decision=String(values.get('decision'));const reason=String(values.get('reason')||'').trim();const result=await mutation.run('/api/admin/owner-applications/'+item.id,{method:'PATCH',body:{decision,...(reason?{reason}:{})}},'Owner application reviewed.');if(result)refresh();}}><label className="field-label">Decision<select className="field-control" name="decision" required><option value="approve">Approve owner access</option><option value="reject">Reject application</option></select></label><label className="field-label">Review reason (required for rejection)<textarea className="field-control" name="reason" rows="2" maxLength="1000"/></label><button className="button-primary" type="submit" disabled={mutation.pending}>Save application decision</button></form>}</article>;
}
function ListingReviewPhotos({photos}) {
    const dialog = useRef(null);
    const [photo, setPhoto] = useState(null);

    function enlarge(photo) {
        setPhoto(photo);
        dialog.current.showModal();
    }

    return <section className="review-photo-section" aria-label="Workspace photos">
        <div className="review-photo-heading">
            <h3>Workspace photos</h3>
            <p>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</p>
        </div>
        {photos.length > 0 && <ul className="review-photos">
            {photos.map((image, index) => (
                <li key={image.url}>
                    <button type="button" className="review-photo-thumb" onClick={() => enlarge(image)}
                        aria-label={'Enlarge photo ' + (index + 1) + ' of ' + photos.length}>
                        <img src={image.url} alt={image.alt || 'Workspace photo'} width="144" height="96" loading="lazy" decoding="async"/>
                        <Maximize2 size={14} aria-hidden="true"/>
                    </button>
                </li>
            ))}
        </ul>}
        {photos.length < minimumListingPhotos && <p className="review-photo-requirement">
            Publication requires at least {minimumListingPhotos} different photos.
        </p>}
        <dialog ref={dialog} className="review-photo-dialog" aria-label="Full size workspace photo" onClose={() => setPhoto(null)}>
            <header>
                <p>{photo?.alt || 'Workspace photo'}</p>
                <button type="button" className="button-quiet" aria-label="Close photo" onClick={() => dialog.current.close()} autoFocus>
                    <X size={20} aria-hidden="true"/>
                </button>
            </header>
            {photo && <img src={photo.url} alt={photo.alt || 'Workspace photo'}/>}
        </dialog>
    </section>;
}

function ListingReview({item, mutation, refresh}) {
    const photos = distinctListingPhotos(item.images);
    const canPublish = photos.length >= minimumListingPhotos;
    const pending = item.status === 'pending_review';

    async function saveDecision(event) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const action = String(values.get('action') || '');
        if (!action || (action === 'publish' && !canPublish)) return;
        const reason = String(values.get('reason') || '').trim();
        await mutation.run('/api/admin/workspaces/' + item.id + '/status', {
            method: 'PATCH', body: {action, version: item.version, ...(reason ? {reason} : {})},
        }, 'Listing review saved.');
        refresh();
    }

    return <article className="surface-card panel-pad review-card">
        <div className="panel-heading"><h2>{item.name}</h2><Status value={item.status}/></div>

        <p>{item.addressLine}, {item.locality}, {item.city}</p>
        <dl className="detail-list">
            <div><dt>Owner</dt><dd>Account #{item.ownerId}</dd></div>
            <div><dt>Capacity &amp; area</dt><dd>{item.capacity} people · {item.areaSqFt} sq ft</dd></div>
            <div><dt>Rate</dt><dd>{money(item.priceMinor)} / {item.pricePer} / hour</dd></div>
            <div><dt>Time zone</dt><dd>{item.timeZone}</dd></div>
            <div><dt>Operating schedule</dt><dd>{item.scheduleSummary?.weeklyWindows || 0} weekly windows · {item.scheduleSummary?.upcomingBlocks || 0} upcoming blocks</dd></div>
            <div><dt>Version</dt><dd>{item.version}</dd></div>
        </dl>
        <p className="pre-wrap">{item.description}</p>
        <p>Amenities: {item.amenities?.map(amenity => amenity.name).join(', ') || 'None assigned'}</p>
        {item.houseRules && <p className="pre-wrap">House rules: {item.houseRules}</p>}
        <ListingReviewPhotos photos={photos}/>
        {item.reviewReason && <p className="review-reason">{item.reviewReason}</p>}
        {(pending || item.status === 'published') && <form className="stack-form" onSubmit={saveDecision}>
            <label className="field-label">Decision
                <select className="field-control" name="action" required defaultValue={pending ? (canPublish ? 'publish' : '') : 'pause'}>
                    {pending ? <>
                        {!canPublish && <option value="" disabled>Choose a decision</option>}
                        <option value="publish" disabled={!canPublish}>Publish listing</option>
                        <option value="reject">Reject listing</option>
                    </> : <option value="pause">Pause published listing</option>}
                </select>
            </label>
            <label className="field-label">Reason (required for rejection or pause)
                <textarea className="field-control" name="reason" rows="2" maxLength="1000"/>
            </label>
            <button className="button-primary" type="submit" disabled={mutation.pending}>Save listing decision</button>
        </form>}
    </article>;
}
function AmenityRow({item,mutation,refresh}){
    return <form className="surface-card panel-pad amenity-editor" onSubmit={async event=>{event.preventDefault();const values=new FormData(event.currentTarget);const result=await mutation.run('/api/admin/amenities/'+item.id,{method:'PATCH',body:{name:String(values.get('name')).trim(),active:values.get('active')==='on'}},'Amenity updated.');if(result)refresh();}}><label className="field-label">Amenity name<input key={item.name} className="field-control" name="name" required maxLength="120" defaultValue={item.name}/><span className="field-help">Stable identifier: {item.slug}</span></label><label className="check-line"><input key={String(item.active)} type="checkbox" name="active" defaultChecked={item.active}/>Active for new assignments</label><button className="button-secondary" type="submit" disabled={mutation.pending}>Save amenity</button></form>;
}
export function AdminManagement(){
    const path = useLocation().pathname;
    const section = path.toLowerCase().replace(/\/+$/, '').split('/').at(-1);
    const [search, setSearch] = useSearchParams();
    const options = {
        owners: ['pending', 'approved', 'rejected'],
        workspaces: ['draft', 'pending_review', 'published', 'rejected', 'paused'],
        amenities: ['true', 'false'],
    }[section];
    const key = section === 'amenities' ? 'active' : 'status';
    const selected = search.get(key);
    const filter = {value: options.includes(selected) ? selected : '', page: Number(search.get('page')) || 1};
    const mutation = useMutation();
    const query = new URLSearchParams({page: String(filter.page), pageSize: '10'});
    if (filter.value) query.set(key, filter.value);
    const resource = useResource('/api/admin/' + (section === 'owners' ? 'owner-applications' : section) + '?' + query);

    function setFilter({value, page}) {
        const next = new URLSearchParams();
        if (value) next.set(key, value);
        if (page > 1) next.set('page', String(page));
        setSearch(next, {replace: true, preventScrollReset: true});
    }
    const title={owners:'Give good operators a clear start.',workspaces:'Review the spaces people will find.',amenities:'Keep the essentials well defined.'}[section];
    return <DashboardFrame admin eyebrow="Administration" title={title}><div className="queue-filters"><label className="field-label">{section==='amenities'?'Active status':'Status'}<select className="field-control" value={filter.value} onChange={event=>setFilter({value:event.target.value,page:1})}><option value="">All</option>{options.map(value=><option key={value} value={value}>{value==='true'?'Active':value==='false'?'Inactive':value.replaceAll('_',' ')}</option>)}</select></label><button className="button-secondary" type="button" onClick={resource.refresh}>Refresh queue</button></div><Feedback mutation={mutation}/>
        {section==='amenities'&&<form className="surface-card panel-pad stack-form amenity-create" onSubmit={async event=>{event.preventDefault();const form=event.currentTarget;const values=new FormData(form);const result=await mutation.run('/api/admin/amenities',{method:'POST',body:{name:String(values.get('name')).trim(),slug:String(values.get('slug')).trim(),active:true}},'Amenity created.');if(result){form.reset();resource.refresh();}}}><h2 className="panel-title">Add an amenity</h2><div className="two-fields"><label className="field-label">Display name<input className="field-control" name="name" required maxLength="120"/></label><label className="field-label">Stable identifier<input className="field-control" name="slug" required maxLength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. standing-desks"/></label></div><button type="submit" className="button-primary" disabled={mutation.pending}>Create amenity</button></form>}
        <ResourceState resource={resource} empty="No records match this view."><div className="data-list">{resource.data?.map(item=>section==='owners'?<ApplicationRow key={item.id} item={item} mutation={mutation} refresh={resource.refresh}/>:section==='workspaces'?<ListingReview key={item.id} item={item} mutation={mutation} refresh={resource.refresh}/>:<AmenityRow key={item.id} item={item} mutation={mutation} refresh={resource.refresh}/>)}</div></ResourceState><Pagination resource={resource} page={filter.page} onPage={page=>setFilter({...filter,page})}/>
    </DashboardFrame>;
}
