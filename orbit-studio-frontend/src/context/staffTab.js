const staffPortalKey = 'orbit:staff-portal';

export function staffPortalForTab() {
    try {
        const portal = sessionStorage.getItem(staffPortalKey);
        return portal === 'admin' || portal === 'owner' ? portal : null;
    } catch {
        return null;
    }
}

export function rememberStaffPortal(portal) {
    try {
        if (portal === 'admin' || portal === 'owner') sessionStorage.setItem(staffPortalKey, portal);
        else sessionStorage.removeItem(staffPortalKey);
    } catch {
        // Navigation can still use the session's server-side permissions.
    }
}
