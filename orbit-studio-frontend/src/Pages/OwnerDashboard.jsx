import {ArrowRight, ArrowUpRight, Building2, CalendarClock, CalendarDays, MessageSquare, Plus} from 'lucide-react';
import {Link} from 'react-router';
import {DashboardFrame, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {useAuth} from '../context/authContext.js';
import useResource from '../hooks/useResource.js';
import {inquiryTypes} from '../lib/inquiryDraft.js';
import {when} from '../lib/workspace.js';
import {BookingRows} from './Bookings.jsx';
import './OwnerDashboard.css';

function SummaryCard({icon: Icon, label, path, resource, priority}) {
    return (
        <Link className="owner-overview-summary" data-priority={priority || undefined} to={path}>
            <span className="owner-overview-summary-icon"><Icon size={20} aria-hidden="true"/></span>
            <span className="owner-overview-summary-info">
                <strong>{resource.payload?.total ?? '—'}</strong>
                <span>{label}</span>
            </span>
            <ArrowUpRight className="owner-overview-summary-arrow" size={17} aria-hidden="true"/>
        </Link>
    );
}

function QueuePanel({id, title, link, path, resource, empty, children}) {
    return (
        <section className="owner-overview-panel" aria-labelledby={id}>
            <header className="owner-overview-panel-header">
                <h2 id={id}>{title}</h2>
                <Link to={path}>{link} <ArrowRight size={16} aria-hidden="true"/></Link>
            </header>
            {resource.error && resource.data && (
                <p className="owner-overview-warning" role="status">Refresh failed. Showing the last saved results.</p>
            )}
            <ResourceState resource={resource} empty={empty}>{children}</ResourceState>
        </section>
    );
}

export default function OwnerDashboard() {
    const {user} = useAuth();
    const bookings = useResource('/api/owner/bookings?status=pending&pageSize=5', {live: true});
    const inquiries = useResource('/api/owner/inquiries?status=open&pageSize=5');
    const spaces = useResource('/api/owner/workspaces?pageSize=5');

    return (
        <DashboardFrame
            eyebrow="Workspace management"
            title="Owner dashboard"
            intro={'Welcome, ' + user.full_name + '.'}
            action={<Link className="button-primary" to="/owner/workspaces/new"><Plus size={17} aria-hidden="true"/> Add a workspace</Link>}
        >
            <div className="owner-overview">
                <nav className="owner-overview-summaries" aria-label="Owner dashboard shortcuts">
                    <SummaryCard icon={CalendarClock} label="Pending booking requests" path="/owner/bookings" resource={bookings} priority/>
                    <SummaryCard icon={MessageSquare} label="Open inquiries" path="/owner/inquiries" resource={inquiries}/>
                    <SummaryCard icon={Building2} label="Workspace listings" path="/owner/workspaces" resource={spaces}/>
                </nav>

                <div className="owner-overview-queues">
                    <QueuePanel id="owner-pending-bookings" title="Pending bookings" link="All booking requests" path="/owner/bookings"
                        resource={bookings} empty="There are no pending booking requests.">
                        <BookingRows items={bookings.data}/>
                    </QueuePanel>
                    <QueuePanel id="owner-open-inquiries" title="Open inquiries" link="All inquiries" path="/owner/inquiries"
                        resource={inquiries} empty="There are no open inquiries.">
                        <ul className="owner-overview-list">
                            {inquiries.data?.map(item => (
                                <li key={item.id}>
                                    <Link className="data-row" to={'/owner/inquiries/' + item.id}>
                                        <div>
                                            <strong>{item.workspaceName}</strong>
                                            <p>{inquiryTypes[item.type] || item.type}</p>
                                            <small>Updated {when(item.updatedAt)}</small>
                                        </div>
                                        <Status value={item.status}/>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </QueuePanel>
                </div>

                <QueuePanel id="owner-workspace-list" title="My spaces" link="Manage listings" path="/owner/workspaces"
                    resource={spaces} empty="Add a workspace to start your first listing.">
                    <ul className="owner-overview-list">
                        {spaces.data?.map(space => (
                            <li key={space.id} className="owner-overview-space">
                                <div className="owner-overview-space-head">
                                    <span className="owner-overview-space-icon"><Building2 size={19} aria-hidden="true"/></span>
                                    <div>
                                        <h3>{space.name}</h3>
                                        <p>{[space.locality, space.city].filter(Boolean).join(', ') || 'Location to add'}</p>
                                    </div>
                                </div>
                                <div className="owner-overview-space-actions">
                                    <Status value={space.status}/>
                                    <Link to={'/owner/workspaces/' + space.id + '/edit'}>Edit listing</Link>
                                    <Link to={'/owner/workspaces/' + space.id + '/schedule'}>
                                        <CalendarDays size={16} aria-hidden="true"/> Hours &amp; calendar
                                    </Link>
                                </div>
                            </li>
                        ))}
                    </ul>
                </QueuePanel>
            </div>
        </DashboardFrame>
    );
}
