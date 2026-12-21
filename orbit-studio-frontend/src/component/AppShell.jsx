import {Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {Building2, LogOut, Mail, Menu, Phone, X} from 'lucide-react';
import {Link, NavLink, Outlet, useLocation, useNavigate} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {prepareSkipTarget} from '../hooks/useNavigationScroll.js';
import {normalizedRole, ownerDashboardPath} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import {launchLocations, workspaceLocationPath} from '../lib/workspaceLocations.js';
import NavDropdown from './NavDropdown.jsx';
import HomepageFooter from './HomepageFooter.jsx';
import useWebsiteSettings from '../hooks/useWebsiteSettings.js';
import {websiteDefaults} from '../lib/websiteSettings.js';

function navClassName({isActive}) {
    return `site-nav-link${isActive ? ' is-active' : ''}`;
}

function roleLabel(role) {
    if (role === 'owner') return 'Space owner';
    return 'Member';
}

function PublicNav({pathname, isPlansPage, openDropdown, setOpen, closeDropdown}) {
    return <>
        <NavLink to="/workspaces" className={navClassName}>Find a workspace</NavLink>
        <NavDropdown label="Plans we offer" to="/plans" open={openDropdown === 'plans'} active={isPlansPage} onOpen={() => setOpen('plans')} onClose={closeDropdown}>
            <Link className="nav-dropdown-overview" to="/plans"><strong>Find your kind of workday</strong><span>Explore all our workspace plans</span></Link>
            <Link to="/plans/shared-desks"><strong>Shared desks</strong><span>Your desk, with a little more energy.</span></Link>
            <Link to="/plans/private-cabins"><strong>Private cabins</strong><span>A quieter base for your whole team.</span></Link>
            <Link to="/plans/meeting-rooms"><strong>Meeting rooms</strong><span>Make room for the next big idea.</span></Link>
        </NavDropdown>
        <NavDropdown label="Facilities" open={openDropdown === 'facilities'} active={['/amenities', '/perks'].includes(pathname)} onOpen={() => setOpen('facilities')} onClose={closeDropdown}>
            <Link to="/amenities"><strong>Amenities</strong><span>The practical things your workday needs.</span></Link>
            <Link to="/perks"><strong>Perks</strong><span>A little less coordination. More possibility.</span></Link>
        </NavDropdown>
        <NavDropdown label="Locations" wide open={openDropdown === 'locations'} active={pathname === '/locations'} onOpen={() => setOpen('locations')} onClose={closeDropdown}>
            <Link className="nav-dropdown-overview" to="/locations"><strong>Explore all locations</strong><span>Find somewhere closer to your everyday.</span></Link>
            {launchLocations.map(location => <div className="nav-location-group" key={location.id}>
                <Link to={workspaceLocationPath(location)}><strong>{location.city}</strong><span>{location.locality}</span></Link>
            </div>)}
        </NavDropdown>
        <NavLink to="/gallery" className={navClassName}>Gallery</NavLink>
        <NavLink to="/about-us" className={navClassName}>About us</NavLink>
        <NavLink to="/contact-us" className={navClassName}>Contact us</NavLink>
    </>;
}

export default function AppShell({routeFallback}) {
    const location = useLocation();
    const isPlansPage = location.pathname === '/plans' || location.pathname.startsWith('/plans/');
    const navigate = useNavigate();
    const {
        user,
        portal,
        status,
        signOut,
        logoutStatus,
        logoutError,
        clearLogoutError,
    } = useAuth();
    const ownerPortal = portal === 'owner';
    const website = useWebsiteSettings();
    const contactEmail = website?.contactEmail ?? websiteDefaults.contactEmail;
    const contactPhone = website?.contactPhone ?? websiteDefaults.contactPhone;
    const signInPath = ownerPortal ? '/owner/login' : '/login';
    const signOutPath = ownerPortal ? signInPath : '/';
    const role = normalizedRole(user?.role);
    const [menuState, setMenuState] = useState({key: location.key, open: false});
    const menuOpen = menuState.key === location.key && menuState.open;
    const [dropdownState, setDropdownState] = useState({key: location.key, id: null});
    const openDropdown = dropdownState.key === location.key ? dropdownState.id : null;
    const closeDropdown = useCallback(() => setDropdownState({key: location.key, id: null}), [location.key]);
    const [scrolled, setScrolled] = useState(false);
    const headerSentinel = useRef(null);
    const menuButtonRef = useRef(null);
    useEffect(() => {
        if (!headerSentinel.current || !('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
        observer.observe(headerSentinel.current);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (logoutStatus === 'success' && status === 'unauthenticated' && location.pathname === signOutPath) {
            clearLogoutError();
        }
    }, [logoutStatus, status, location.pathname, signOutPath, clearLogoutError]);

    function handleHeaderKeyDown(event) {
        if (event.key === 'Escape' && menuOpen) {
            setMenuState({key: location.key, open: false});
            closeDropdown();
            menuButtonRef.current?.focus();
        }
    }

    async function handleSignOut() {
        const signedOut = await signOut();

        if (signedOut) {
            navigate(signOutPath, {replace: true});
        }
    }

    return (
        <div className="min-h-screen bg-ivory text-ink">
            <a
                href="#main-content"
                onClick={prepareSkipTarget}
                className="fixed left-3 top-3 z-50 -translate-y-24 rounded-full bg-white px-4 py-2 font-bold text-forest shadow-lg transition-transform focus:translate-y-0"
            >
                Skip to content
            </a>

            {!ownerPortal && <div className="site-topbar">
                <div className="page-wrap">
                    <div className="site-topbar-contacts">
                        {contactEmail && <a href={'mailto:' + encodeURIComponent(contactEmail).replaceAll('%40', '@')}>
                            <Mail size={15} aria-hidden="true"/> {contactEmail}
                        </a>}
                        {contactPhone && <a href={'tel:' + contactPhone}><Phone size={15} aria-hidden="true"/> {contactPhone}</a>}
                    </div>
                    <Link className="site-topbar-tour" to="/request-tour">Let’s plan your first visit</Link>
                </div>
            </div>}
            <div ref={headerSentinel} className="site-header-sentinel" aria-hidden="true"/>
            <header className={`site-header${scrolled ? ' is-scrolled' : ''}`} onKeyDown={handleHeaderKeyDown}>
                <div className="site-header-inner page-wrap flex min-h-18 items-center justify-between gap-4 py-3">
                    <Link
                        to={ownerPortal ? ownerDashboardPath : '/'}
                        className="site-brand inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-forest no-underline"
                        aria-label={brandName + (ownerPortal ? ' owner dashboard' : ' home')}
                    >
                        <span className="grid size-9 place-items-center rounded-full bg-forest text-white">
                            <Building2 size={18} aria-hidden="true"/>
                        </span>
                        <span>{brandName}</span>
                    </Link>

                    <button
                        ref={menuButtonRef}
                        className="button-quiet site-menu-toggle"
                        type="button"
                        aria-expanded={menuOpen}
                        aria-controls="primary-navigation"
                        onClick={() => {setMenuState({key: location.key, open: !menuOpen}); closeDropdown();}}
                    >
                        {menuOpen ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
                        <span>{menuOpen ? 'Close' : 'Menu'}</span>
                    </button>

                    <nav
                        id="primary-navigation"
                        aria-label="Primary navigation"
                        className={`site-nav${menuOpen ? ' is-mobile-open' : ''}`}
                        onClickCapture={event => {if (event.target.closest('a[href]')) {setMenuState({key: location.key, open: false}); closeDropdown();}}}
                    >
                        {ownerPortal ? <>
                            {user && <>
                                <NavLink to={ownerDashboardPath} className={navClassName}>Dashboard</NavLink>
                                <NavLink to="/owner/workspaces" className={navClassName}>My listings</NavLink>
                                <NavLink to="/owner/bookings" className={navClassName}>Bookings</NavLink>
                                <NavLink to="/owner/inquiries" className={navClassName}>Inquiries</NavLink>
                            </>}
                            <NavLink to="/owner/plans" className={navClassName}>Plans we offer</NavLink>
                            <NavLink to="/owner/gallery" className={navClassName}>Gallery</NavLink>
                            <NavLink to="/owner/about-us" className={navClassName}>About us</NavLink>
                            <NavLink to="/owner/contact-us" className={navClassName}>Contact us</NavLink>
                        </> : <PublicNav pathname={location.pathname} isPlansPage={isPlansPage}
                            openDropdown={openDropdown} setOpen={id => setDropdownState({key: location.key, id})}
                            closeDropdown={closeDropdown}/>}

                        <span className="site-nav-divider" aria-hidden="true"/>

                        {status === 'loading' && (
                            <span className="px-3 py-2 text-sm text-forest" role="status">
                                Checking session…
                            </span>
                        )}

                        {status === 'error' && (
                            <NavLink to={signInPath} className={navClassName}>
                                Sign in
                            </NavLink>
                        )}

                        {status === 'unauthenticated' && (
                            <>
                                <NavLink to={signInPath} className={navClassName}>Sign in</NavLink>
                                {!ownerPortal && <Link to="/register" className="button-primary text-sm">
                                    Join us
                                </Link>}
                            </>
                        )}

                        {status === 'authenticated' && user && (
                            <>
                                <NavLink to={ownerPortal ? '/owner/profile' : '/account'} className={navClassName}>
                                    {ownerPortal ? 'Profile' : 'Account'}
                                </NavLink>
                                <span className="site-role-label">
                                    {roleLabel(role)}
                                </span>
                                <button
                                    className="button-secondary text-sm"
                                    type="button"
                                    disabled={logoutStatus === 'loading'}
                                    onClick={handleSignOut}
                                >
                                    <LogOut size={17} aria-hidden="true"/>
                                    {logoutStatus === 'loading' ? 'Signing out…' : logoutError ? 'Retry sign out' : 'Sign out'}
                                </button>
                            </>
                        )}
                    </nav>
                </div>

                {logoutError && (
                    <div className="border-t border-red-200 bg-red-50" role="alert">
                        <div className="page-wrap flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-red-800">
                            <span>{logoutError}</span>
                            <button className="font-bold underline underline-offset-4" type="button" onClick={handleSignOut}>
                                Try again
                            </button>
                        </div>
                    </div>
                )}
            </header>

            <Suspense fallback={routeFallback}>
                <Outlet/>
            </Suspense>

            {!ownerPortal && <HomepageFooter settings={website}/>}
        </div>
    );
}
