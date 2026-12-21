import {useEffect, useState} from 'react';
import {Navigate, useLocation} from 'react-router';
import {rememberStaffPortal, staffPortalForTab} from '../context/staffTab.js';
import {apiRequest, ApiError} from '../lib/api.js';
import {adminDashboardPath, ownerDashboardPath} from '../lib/routes.js';
import {SessionPending} from './RouteStates.jsx';

function StaffCatalogRedirect({portal, children}) {
    const [outcome, setOutcome] = useState('checking');

    useEffect(() => {
        const controller = new AbortController();
        apiRequest('/api/' + portal + '/auth/me', {signal: controller.signal})
            .then(() => {
                if (!controller.signal.aborted) setOutcome('staff');
            })
            .catch(error => {
                if (controller.signal.aborted) return;
                if (error instanceof ApiError && error.status === 401) {
                    if (staffPortalForTab() === portal) rememberStaffPortal(null);
                    setOutcome('public');
                } else {
                    setOutcome('staff');
                }
            });
        return () => controller.abort();
    }, [portal]);

    if (outcome === 'checking') return <SessionPending/>;
    if (outcome === 'staff') return <Navigate to={portal === 'admin' ? adminDashboardPath : ownerDashboardPath} replace/>;
    return children;
}

export default function WorkspaceCatalogAccess({children}) {
    const {key, pathname} = useLocation();
    const portal = staffPortalForTab();
    if (!portal || !/^\/workspaces(?:\/|$)/i.test(pathname)) return children;

    return <StaffCatalogRedirect key={portal + ':' + key} portal={portal}>{children}</StaffCatalogRedirect>;
}
