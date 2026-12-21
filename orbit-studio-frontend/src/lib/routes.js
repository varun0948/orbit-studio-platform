export function normalizedRole(role) {
    return role === 'space_owner' ? 'owner' : role;
}

export const adminDashboardPath = '/admin/dashboard';
export const ownerDashboardPath = '/owner/dashboard';

export function workspacePath({id, slug}) {
    return '/workspaces/' + encodeURIComponent(slug || id);
}

export function workspaceDetailsEndpoint(reference) {
    const oldId = /^-?\d{1,19}$|^[a-f\d]{24}$|^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(reference);
    return '/api/workspaces/' + (oldId ? '' : 'by-slug/') + encodeURIComponent(reference);
}

export function dashboardPathFor(user) {
    const role = normalizedRole(user?.role);

    if (role === 'admin') return adminDashboardPath;
    if (role === 'owner') return ownerDashboardPath;
    return '/account';
}

export function safeReturnTo(value, fallback = '/account') {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
        return fallback;
    }

    try {
        const url = new URL(value, window.location.origin);

        if (url.origin !== window.location.origin) return fallback;
        if (['/login', '/register', '/admin/login', '/owner/login', '/owner/register', '/verify-email', '/reset-password'].includes(url.pathname.toLowerCase().replace(/\/+$/, ''))) return fallback;

        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return fallback;
    }
}

const adminPages = new Set([
    adminDashboardPath, '/admin/live-workspaces', '/admin/owners', '/admin/workspaces', '/admin/amenities', '/admin/users', '/admin/support', '/admin/bookings', '/admin/settings', '/admin/contact-us',
]);

export function safeAdminReturnTo(value) {
    const path = safeReturnTo(value, adminDashboardPath);
    const pathname = path.split(/[?#]/, 1)[0];
    const route = pathname.toLowerCase().replace(/\/+$/, '');
    if (route === '/admin') return adminDashboardPath + path.slice(pathname.length);
    return adminPages.has(route) || /^\/admin\/bookings\/[^/]+$/.test(route) ? path : adminDashboardPath;
}

export function safeOwnerReturnTo(value) {
    const path = safeReturnTo(value, ownerDashboardPath);
    const pathname = path.split(/[?#]/, 1)[0];
    if (/^\/owner\/?$/i.test(pathname)) return ownerDashboardPath + path.slice(pathname.length);
    const ownerPage = /^\/owner\/(?:dashboard|profile|gallery|about-us|contact-us|plans(?:\/[^/]+)?|(?:bookings|inquiries)(?:\/[^/]+)?|workspaces(?:\/new|\/[^/]+\/(?:edit|schedule))?)\/?$/i;
    return ownerPage.test(pathname) ? path : ownerDashboardPath;
}

export function accountActivityPath(search) {
    const params = new URLSearchParams(search);
    const booking = params.get('booking');
    const inquiry = params.get('inquiry');
    if (booking) return '/account/bookings/' + encodeURIComponent(booking);
    if (inquiry) return '/account/inquiries/' + encodeURIComponent(inquiry);
    return null;
}
