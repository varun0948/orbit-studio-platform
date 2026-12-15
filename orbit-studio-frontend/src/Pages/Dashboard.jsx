import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {normalizedRole} from '../lib/routes.js';
import {DashboardFrame, ResourceState} from '../component/WorkspaceUI.jsx';
import useResource from '../hooks/useResource.js';
import {BookingRows} from './Bookings.jsx';

export default function Dashboard() {
    const {user} = useAuth();
    const bookings = useResource('/api/bookings?pageSize=5', {live: true});
    return <DashboardFrame eyebrow="Your account" title="Your bookings"
        intro={'Welcome, ' + user.full_name + '. Follow your bookings and upcoming plans.'}
        action={<Link className="button-primary" to="/workspaces">Find a workspace</Link>}>
        <div className="summary-cards summary-cards--account">
            <Link to="/account/bookings"><span>Your bookings</span><strong>{bookings.payload?.total ?? '—'}</strong></Link>
            <Link to="/account/profile"><span>Profile &amp; preferences</span><strong className="summary-word">Make it yours</strong></Link>
        </div>
        <section>
            <div className="panel-heading"><h2>Recent bookings</h2><Link to="/account/bookings">View all</Link></div>
            <ResourceState resource={bookings} empty="Your bookings will appear here."><BookingRows items={bookings.data}/></ResourceState>
        </section>
        {normalizedRole(user.role) === 'user' && <section className="operator-prompt surface-card panel-pad">
            <h2>Have a workspace to share?</h2><p>Apply for owner verification and introduce your space to the right teams.</p>
            <Link className="button-secondary" to="/become-an-owner">Become a space owner</Link>
        </section>}
    </DashboardFrame>;
}
