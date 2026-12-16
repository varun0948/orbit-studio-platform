import {useEffect, useRef} from 'react';
import {NavLink} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {normalizedRole, ownerDashboardPath} from '../lib/routes.js';

export function Feedback({mutation}) {
    const ref = useRef(null);
    useEffect(() => {if (mutation.error) ref.current?.focus();}, [mutation.error]);
    return <>{mutation.error && <div className="form-problem" role="alert" tabIndex="-1" ref={ref}><strong>{mutation.error}</strong>{Object.keys(mutation.fields ?? {}).length > 0 && <ul>{Object.entries(mutation.fields).map(([field,message]) => <li key={field}>{message}</li>)}</ul>}{mutation.problem?.payload?.error?.bookingIds && <p>Affected bookings: {mutation.problem.payload.error.bookingIds.join(', ')}</p>}</div>}{mutation.notice && <p className="form-notice" role="status">{mutation.notice}</p>}</>;
}
export function ResourceState({resource, children, empty = 'Nothing here yet.', allowEmpty = false}) {
    const {retrySession} = useAuth();
    if (resource.status === 'loading') return <p className="resource-state" role="status">Loading…</p>;
    if (resource.status === 'error') return <div className="resource-state" role="alert"><p>{resource.error}</p><button className="button-secondary" type="button" onClick={resource.problem?.status === 401 ? retrySession : resource.refresh}>{resource.problem?.status === 401 ? 'Refresh sign-in' : 'Try again'}</button></div>;
    if (!allowEmpty && Array.isArray(resource.data) && !resource.data.length) return <p className="resource-state">{empty}</p>;
    return children;
}
export function Status({value, label}) {return <span className={'status-badge status-' + value}>{label ?? String(value).replaceAll('_',' ')}</span>;}
export function Pagination({resource, page, onPage, size = 10}) {
    const total = resource.payload?.total ?? 0;
    if (total <= size) return null;
    return <nav className="list-pagination" aria-label="Results pagination"><button className="button-secondary" type="button" disabled={page <= 1} onClick={() => onPage(page-1)}>Previous</button><span>Page {page} of {Math.ceil(total/size)}</span><button className="button-secondary" type="button" disabled={page*size >= total} onClick={() => onPage(page+1)}>Next</button></nav>;
}
export function DashboardFrame({eyebrow, title, intro, children, action, admin = false}) {
    const {user, portal} = useAuth();
    const role = normalizedRole(user?.role);
    const heading = <header className="dashboard-heading">
        <div><p className="eyebrow">{eyebrow || 'Your workspace account'}</p><h1>{title}</h1>{intro && <p>{intro}</p>}</div>
        {action}
    </header>;

    if (admin) return <main id="main-content" className="dashboard-page">
        <div className="admin-page-content dashboard-content">{heading}{children}</div>
    </main>;

    const nav = portal === 'owner'
        ? [[ownerDashboardPath,'Overview'],['/owner/workspaces','My spaces'],['/owner/bookings','Booking requests'],['/owner/inquiries','Inquiries'],['/owner/profile','Profile & preferences']]
        : [['/account','Overview'], ...(role !== 'admin' ? [['/account/bookings','My bookings']] : []),
            ['/account/profile','Profile & preferences'], ...(role === 'owner' ? [[ownerDashboardPath,'Manage my spaces']] : [])];
    return <main id="main-content" className="dashboard-page">
        <div className="dashboard-bar"><nav className="page-wrap dashboard-navigation" aria-label="Account and workspace navigation">
            {nav.map(([to,label]) => <NavLink key={to} to={to} end className={({isActive}) => isActive ? 'active' : ''}>{label}</NavLink>)}
        </nav></div>
        <div className="page-wrap dashboard-content">{heading}{children}</div>
    </main>;
}
export function CheckOptions({legend, options, selected, onChange, disabled = false}) {
    return <fieldset className="check-options" disabled={disabled}><legend>{legend}</legend>{Object.entries(options).map(([value,label]) => <label key={value}><input type="checkbox" checked={selected.includes(value)} onChange={event => onChange(event.target.checked ? [...selected,value] : selected.filter(item=>item!==value))}/><span>{label}</span></label>)}</fieldset>;
}
