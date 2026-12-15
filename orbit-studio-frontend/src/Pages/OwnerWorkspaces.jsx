import {useState} from 'react';
import {Link, useNavigate, useParams} from 'react-router';
import useResource from '../hooks/useResource.js';
import useMutation from '../hooks/useMutation.js';
import {CheckOptions, DashboardFrame, Feedback, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {distinctListingPhotos, minimumListingPhotos, money, styles, types} from '../lib/workspace.js';

export default function OwnerWorkspaces() {
    const [filter, setFilter] = useState({status: '', page: 1});
    const query = new URLSearchParams({page: String(filter.page), pageSize: '10'});
    if (filter.status) query.set('status', filter.status);
    const resource = useResource('/api/owner/workspaces?' + query);
    return <DashboardFrame eyebrow="Your spaces" title="Make room for the right teams."
                           intro="Keep your listings, amenities, rates, and opening hours accurate."
                           action={<Link className="button-primary" to="/owner/workspaces/new">Add a workspace</Link>}>
        <div className="queue-filters"><label className="field-label">Listing status<select className="field-control"
                                                                                            value={filter.status}
                                                                                            onChange={event => setFilter({
                                                                                                status: event.target.value,
                                                                                                page: 1
                                                                                            })}>
            <option value="">All listings</option>
            {['draft', 'pending_review', 'published', 'rejected', 'paused'].map(value => <option
                key={value}>{value}</option>)}</select></label>
            <button className="button-secondary" type="button" onClick={resource.refresh}>Refresh listings</button>
        </div>
        <ResourceState resource={resource} empty="Create a draft to introduce your first space.">
            <div className="data-list">{resource.data?.map(item => <article key={item.id} className="data-row">
                <div><h2>{item.name}</h2><p>{item.locality || 'Add a locality'}, {item.city || 'Add a city'}</p>
                    <p>{item.priceMinor == null ? 'Rate to add' : money(item.priceMinor) + ' / ' + (item.inventoryMode === 'shared' ? 'seat / hour' : 'workspace / hour')}</p>{item.reviewReason &&
                        <p className="review-reason">{item.reviewReason}</p>}</div>
                <div className="row-actions"><Status value={item.status}/><Link
                    to={'/owner/workspaces/' + item.id + '/edit'}>Edit listing</Link><Link
                    to={'/owner/workspaces/' + item.id + '/schedule'}>Hours & calendar</Link></div>
            </article>)}</div>
        </ResourceState><Pagination resource={resource} page={filter.page}
                                    onPage={page => setFilter({...filter, page})}/>
    </DashboardFrame>;
}

function formValues(workspace) {
    return {
        name: workspace?.name || '',
        description: workspace?.description || '',
        type: workspace?.type || 'shared_desk',
        inventoryMode: workspace?.inventoryMode || 'shared',
        capacity: String(workspace?.capacity ?? '8'),
        areaSqFt: String(workspace?.areaSqFt ?? '500'),
        city: workspace?.city || 'Ahmedabad',
        locality: workspace?.locality || '',
        addressLine: workspace?.addressLine || '',
        timeZone: workspace?.timeZone || 'Asia/Kolkata',
        price: String((workspace?.priceMinor ?? 15000) / 100),
        workStyles: workspace?.workStyles || [],
        amenityIds: workspace?.amenities?.map(item => item.id) || [],
        images: workspace?.images?.length ? workspace.images : [{url: '', alt: ''}],
        houseRules: workspace?.houseRules || '',
        version: workspace?.version || 1
    };
}

function Editor({workspace, refresh}) {
    const navigate = useNavigate();
    const [draft, setDraft] = useState(() => formValues(workspace));
    const [saved, setSaved] = useState(() => JSON.stringify(formValues(workspace)));
    const amenities = useResource('/api/amenities');
    const mutation = useMutation();
    const newListing = !workspace;
    const dirty = JSON.stringify(draft) !== saved;
    const hasEnoughPhotos = distinctListingPhotos(workspace?.images).length >= minimumListingPhotos;
    const options = Object.fromEntries([...(workspace?.amenities || []), ...(amenities.data || [])].map(item => [item.id, item.name]));

    function change(event) {
        const {name, value} = event.target;
        setDraft(current => ({
            ...current,
            [name]: value, ...(name === 'type' ? {inventoryMode: value === 'shared_desk' ? 'shared' : 'exclusive'} : {})
        }));
    }

    function adopt(data) {
        const next = formValues(data);
        setDraft(next);
        setSaved(JSON.stringify(next));
    }

    async function save(event) {
        event.preventDefault();
        const body = {
            name: draft.name.trim(),
            type: draft.type,
            inventoryMode: draft.inventoryMode,
            workStyles: draft.workStyles,
            amenityIds: draft.amenityIds,
            images: draft.images.filter(item => item.url || item.alt),
            description: draft.description.trim() || null,
            houseRules: draft.houseRules.trim() || null,
            currency: 'INR', ...(!newListing ? {version: draft.version} : {})
        };
        for (const key of ['city', 'locality', 'addressLine', 'timeZone']) if (draft[key].trim()) body[key] = draft[key].trim();
        for (const key of ['capacity', 'areaSqFt']) if (draft[key] !== '') body[key] = Number(draft[key]);
        if (draft.price !== '') body.priceMinor = Math.round(Number(draft.price) * 100);
        const result = await mutation.run('/api/owner/workspaces' + (newListing ? '' : '/' + workspace.id), {
            method: newListing ? 'POST' : 'PATCH',
            body
        }, 'Listing saved.');
        if (result) {
            adopt(result.data);
            if (newListing) navigate('/owner/workspaces/' + result.data.id + '/edit', {replace: true}); else refresh();
        }
    }

    async function status(action) {
        const result = await mutation.run('/api/owner/workspaces/' + workspace.id + '/status', {
            method: 'PATCH',
            body: {action, version: draft.version}
        }, action === 'submit' ? 'Submitted for manual review.' : 'Listing paused.');
        if (result) {
            adopt(result.data);
            refresh();
        }
    }

    return <>
        <form className="surface-card panel-pad stack-form" onSubmit={save} aria-label="Workspace listing">
            <fieldset disabled={mutation.pending}>
                {newListing &&
                    <p className="field-help">New listings open Monday to Friday, 9:00 AM to 6:00 PM in their local
                        time. Edit the schedule after saving your draft.</p>}
                {workspace && <div className="panel-heading"><Status value={workspace.status}/><span
                    className="field-help">Version {draft.version}</span></div>}{workspace?.reviewReason &&
                <p className="review-reason">{workspace.reviewReason}</p>}
                <div className="form-grid"><label className="field-label span-two">Workspace name<input
                    className="field-control" name="name" required maxLength="160" value={draft.name}
                    onChange={change}/></label><label className="field-label">Workspace type<select
                    className="field-control" name="type" value={draft.type}
                    onChange={change}>{Object.entries(types).map(([value, label]) => <option key={value}
                                                                                             value={value}>{label}</option>)}</select></label><label
                    className="field-label">Inventory<select className="field-control" name="inventoryMode"
                                                             value={draft.inventoryMode} onChange={change}>
                    <option value="shared">Shared seats</option>

                    <option value="exclusive">Exclusive workspace</option>
                </select></label><label className="field-label">Capacity (people)<input className="field-control"
                                                                                        name="capacity" type="number"
                                                                                        min="1" max="10000"
                                                                                        value={draft.capacity}
                                                                                        onChange={change}/></label><label
                    className="field-label">Area (sq ft)<input className="field-control" name="areaSqFt" type="number"
                                                               min="1" max="10000000" value={draft.areaSqFt}
                                                               onChange={change}/></label><label
                    className="field-label">Hourly rate (₹)<input className="field-control" name="price" type="number"
                                                                  min="0" max="1000000" step="0.01" value={draft.price}
                                                                  onChange={change}/><span
                    className="field-help">Per {draft.inventoryMode === 'shared' ? 'seat' : 'workspace'} per hour.</span></label><label
                    className="field-label">Time zone<input className="field-control" name="timeZone"
                                                            value={draft.timeZone} onChange={change}
                                                            placeholder="Asia/Kolkata"/></label><label
                    className="field-label">City<input className="field-control" name="city" maxLength="120"
                                                       value={draft.city} onChange={change}/></label><label
                    className="field-label">Locality<input className="field-control" name="locality" maxLength="120"
                                                           value={draft.locality} onChange={change}
                                                           placeholder="e.g. Bodakdev"/></label><label
                    className="field-label span-two">Visitor address<input className="field-control" name="addressLine"
                                                                           maxLength="300" value={draft.addressLine}
                                                                           onChange={change}/></label><label
                    className="field-label span-two">About the space<textarea className="field-control"
                                                                              name="description" rows="5"
                                                                              maxLength="5000" value={draft.description}
                                                                              onChange={change}/></label><label
                    className="field-label span-two">House rules<textarea className="field-control" name="houseRules"
                                                                          rows="3" maxLength="3000"
                                                                          value={draft.houseRules}
                                                                          onChange={change}/></label></div>
                <CheckOptions legend="Amenities offered" options={options} selected={draft.amenityIds}
                              onChange={amenityIds => setDraft({...draft, amenityIds})}/>{amenities.error &&
                <p role="alert">{amenities.error}</p>}<CheckOptions legend="Work styles" options={styles}
                                                                    selected={draft.workStyles}
                                                                    onChange={workStyles => setDraft({
                                                                        ...draft,
                                                                        workStyles
                                                                    })}/>
                <section className="image-editor"><h2 className="panel-title">Photographs</h2><p
                    className="field-help">Add at least two different photos before submitting for review. Use a site
                    image path or HTTPS photo URL and a helpful description for each. The first image is the
                    cover.</p>{draft.images.map((image, index) => <div className="image-editor-row" key={index}><label
                    className="field-label">Photo {index + 1} URL<input className="field-control" value={image.url}
                                                                        maxLength="1000" required={!!image.alt}
                                                                        onChange={event => setDraft({
                                                                            ...draft,
                                                                            images: draft.images.map((item, position) => position === index ? {
                                                                                ...item,
                                                                                url: event.target.value
                                                                            } : item)
                                                                        })}/></label><label className="field-label">Image
                    description<input className="field-control" value={image.alt} maxLength="200" required={!!image.url}
                                      onChange={event => setDraft({
                                          ...draft,
                                          images: draft.images.map((item, position) => position === index ? {
                                              ...item,
                                              alt: event.target.value
                                          } : item)
                                      })}/></label>
                    <button className="button-quiet" type="button" onClick={() => setDraft({
                        ...draft,
                        images: draft.images.filter((_, position) => position !== index)
                    })}>Remove photo {index + 1}</button>
                </div>)}
                    <button className="button-secondary" type="button" disabled={draft.images.length >= 12}
                            onClick={() => setDraft({...draft, images: [...draft.images, {url: '', alt: ''}]})}>Add a
                        photo
                    </button>
                </section>
                <Feedback mutation={mutation}/>
                <div className="action-row">
                    <button className="button-primary" type="submit"
                            disabled={mutation.pending}>{mutation.pending ? 'Saving…' : 'Save ' + (newListing ? 'draft' : 'listing')}</button>
                    {workspace &&
                        <Link className="button-secondary" to={'/owner/workspaces/' + workspace.id + '/schedule'}>Edit
                            hours & calendar</Link>}</div>
            </fieldset>
        </form>
        {workspace &&
            <section className="surface-card panel-pad publication-panel"><h2 className="panel-title">Publication</h2>
                <p>{workspace.status === 'published' ? 'Your listing is public. Pausing it stops discovery and new requests while existing bookings stay visible.' : 'Complete the details, add two photos and opening hours, then submit for human review.'}</p>{dirty &&
                    <p className="field-help">Save your edits before changing publication status.</p>}
                <div className="action-row">{['draft', 'rejected', 'paused'].includes(workspace.status) &&
                    <button className="button-primary" type="button"
                            disabled={dirty || mutation.pending || !hasEnoughPhotos}
                            onClick={() => status('submit')}>Submit for
                        review</button>}{workspace.status === 'published' &&
                    <button className="button-secondary" type="button" disabled={dirty || mutation.pending}
                            onClick={() => status('pause')}>Pause listing</button>}
                    <button className="button-quiet" type="button" disabled={mutation.pending} onClick={async () => {
                        const result = await mutation.run('/api/owner/workspaces/' + workspace.id, {}, 'Current listing loaded. Review it before saving.');
                        if (result) {
                            adopt(result.data);
                            refresh();
                        }
                    }}>Discard edits & load current listing
                    </button>
                </div>
            </section>}
    </>;
}

export function WorkspaceEditor() {
    const {id} = useParams();
    const resource = useResource(id ? '/api/owner/workspaces/' + encodeURIComponent(id) : null);
    return <DashboardFrame eyebrow="Workspace listing"
                           title={id ? 'A space worth getting right.' : 'Introduce your workspace.'}
                           intro="Save a draft at any stage. Publication follows manual review.">{id ?
        <ResourceState resource={resource}>{resource.data &&
            <Editor key={id} workspace={resource.data} refresh={resource.refresh}/>}</ResourceState> :
        <Editor/>}</DashboardFrame>;
}
