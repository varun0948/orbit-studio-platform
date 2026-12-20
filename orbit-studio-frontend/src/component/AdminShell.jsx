import {Suspense, useRef, useState} from 'react';
import {
    Activity, ArrowUpRight, Building2, CalendarDays, ClipboardCheck, LayoutDashboard, LogOut,
    Menu, MessageSquare, Settings, SlidersHorizontal, UserRoundCheck, UsersRound, X,
} from 'lucide-react';
import {Link, NavLink, Outlet, useLocation} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {prepareSkipTarget} from '../hooks/useNavigationScroll.js';
import {adminDashboardPath} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import './AdminShell.css';

const tools = [
    {to: adminDashboardPath, label: 'Dashboard', Icon: LayoutDashboard},
    {to: '/admin/live-workspaces', label: 'Live workspaces', Icon: Activity},
    {to: '/admin/owners', label: 'Owner applications', Icon: UserRoundCheck},
    {to: '/admin/workspaces', label: 'Listing review', Icon: ClipboardCheck},
    {to: '/admin/amenities', label: 'Amenities', Icon: SlidersHorizontal},
    {to: '/admin/users', label: 'Accounts', Icon: UsersRound},
    {to: '/admin/bookings', label: 'Bookings', Icon: CalendarDays},
    {to: '/admin/settings', label: 'Website settings', Icon: Settings},
    {to: '/admin/support', label: 'Help & support', Icon: MessageSquare},
];

export default function AdminShell({routeFallback}) {
    const {pathname} = useLocation();
    const menuButton = useRef(null);
    const [openPath, setOpenPath] = useState('');
    const menuOpen = openPath === pathname;
    const {user, signOut, logoutStatus, logoutError} = useAuth();

    function handleMenuKeyDown(event) {
        if (event.key === 'Escape' && menuOpen) {
            setOpenPath('');
            menuButton.current?.focus();
        }
    }

    return (
        <div className="admin-shell">
            <a className="admin-shell-skip" href="#main-content" onClick={prepareSkipTarget}>Skip to content</a>
            <aside className="admin-shell-sidebar" data-open={menuOpen} onKeyDown={handleMenuKeyDown}>
                <div className="admin-shell-sidebar-head">
                    <Link className="admin-shell-brand" to={adminDashboardPath} onClick={() => setOpenPath('')}>
                        <span className="admin-shell-brand-icon"><Building2 size={23} aria-hidden="true"/></span>
                        <span><strong>{brandName}</strong><small>Admin portal</small></span>
                    </Link>
                    <button className="admin-shell-menu" type="button" ref={menuButton}
                        aria-controls="admin-shell-nav" aria-expanded={menuOpen}
                        onClick={() => setOpenPath(menuOpen ? '' : pathname)}>
                        {menuOpen ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
                        {menuOpen ? 'Close' : 'Menu'}
                    </button>
                </div>
                <nav id="admin-shell-nav" className="admin-shell-nav" aria-label="Administration">
                    {tools.map(({to, label, Icon}) => (
                        <NavLink to={to} end={to === adminDashboardPath} key={to} onClick={() => setOpenPath('')}
                            className={({isActive}) => 'admin-shell-link' + (isActive ? ' is-current' : '')}>
                            <Icon size={19} strokeWidth={1.8} aria-hidden="true"/> {label}
                        </NavLink>
                    ))}
                </nav>
            </aside>
            <div className="admin-shell-main">
                <header className="admin-shell-topbar">
                    <div className="admin-shell-identity">
                        <span className="admin-shell-avatar" aria-hidden="true">
                            {user.full_name.trim().charAt(0).toLocaleUpperCase('en-IN')}
                        </span>
                        <div><strong>{user.full_name}</strong><small>Administrator</small></div>
                    </div>
                    <div className="admin-shell-actions">
                        <Link className="admin-shell-site-link" to="/">
                            View public site <ArrowUpRight size={16} aria-hidden="true"/>
                        </Link>
                        <button className="button-secondary admin-shell-signout" type="button"
                            disabled={logoutStatus === 'loading'} onClick={signOut}>
                            <LogOut size={16} aria-hidden="true"/> {logoutStatus === 'loading' ? 'Signing out…' : 'Sign out'}
                        </button>
                    </div>
                    {logoutError && <p className="admin-shell-error" role="alert">{logoutError}</p>}
                </header>
                <Suspense fallback={routeFallback}><Outlet/></Suspense>
            </div>
        </div>
    );
}
